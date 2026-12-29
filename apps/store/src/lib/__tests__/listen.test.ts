/**
 * One thing sounds at a time (lib/listen.ts) and the audio-file engine
 * (lib/listen-audio.ts), against a fake audio element and a fake bar.
 */
import { describe, expect, it, vi } from 'vitest';
import { createDesk, type ListenSource, type ListenView } from '../listen';
import { AUDIO_STEP, createAudioSource, type AudioLike } from '../listen-audio';

const strings = {
  player: 'Bar',
  position: 'Position',
  positionText: '{at} of {total}',
  play: 'Listen',
  pause: 'Pause',
  stop: 'Close',
  rateAria: 'Rate {rate}',
};

class FakeAudio implements AudioLike {
  paused = true;
  duration = 100;
  currentTime = 0;
  playbackRate = 1;
  failure: Error | null = null;
  unloaded = false;
  private handlers = new Map<string, Set<() => void>>();
  play(): Promise<void> {
    this.paused = false;
    return this.failure ? Promise.reject(this.failure) : Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
  addEventListener(type: string, listener: () => void): void {
    const set = this.handlers.get(type) ?? new Set();
    this.handlers.set(type, set.add(listener));
  }
  removeEventListener(type: string, listener: () => void): void {
    this.handlers.get(type)?.delete(listener);
  }
  emit(type: string): void {
    for (const listener of this.handlers.get(type) ?? []) listener();
  }
  removeAttribute(): void {}
  load(): void {
    this.unloaded = true;
  }
}

const fakeView = () => ({ show: vi.fn(), draw: vi.fn(), hide: vi.fn() }) satisfies ListenView;

const setup = () => {
  const view = fakeView();
  const desk = createDesk(view);
  const file = (title: string, onError?: () => void) => {
    const audio = new FakeAudio();
    return { audio, source: createAudioSource({ audio, desk, title, strings, onError }) };
  };
  return { view, desk, file };
};

describe('one thing at a time', () => {
  it('silences whoever held the bar when another takes it', () => {
    const { desk, file, view } = setup();
    const a = file('a');
    const b = file('b');
    a.source.toggle();
    b.source.toggle();
    expect(a.audio.paused).toBe(true);
    expect(a.source.state()).toBe('paused');
    expect(b.audio.paused).toBe(false);
    expect(desk.current()).toBe(b.source);
    expect(view.show).toHaveBeenLastCalledWith(b.source);
    a.source.toggle();
    expect(b.audio.paused).toBe(true);
    expect(desk.current()).toBe(a.source);
  });

  it('silences a text reader too, and ignores what a non-holder draws or leaves', () => {
    const { desk, file, view } = setup();
    const reader = { strings, silence: vi.fn() } as unknown as ListenSource;
    desk.take(reader);
    desk.take(reader);
    expect(view.show).toHaveBeenCalledTimes(1);
    const a = file('a');
    a.source.toggle();
    expect(reader.silence).toHaveBeenCalledTimes(1);
    view.draw.mockClear();
    desk.draw(reader);
    desk.leave(reader);
    expect(view.draw).not.toHaveBeenCalled();
    expect(view.hide).not.toHaveBeenCalled();
  });

  it('clears the bar when something outside it sounds', () => {
    const { desk, file, view } = setup();
    desk.clear();
    expect(view.hide).not.toHaveBeenCalled();
    const a = file('a');
    a.source.toggle();
    desk.clear();
    expect(a.audio.paused).toBe(true);
    expect(desk.current()).toBeNull();
    expect(view.hide).toHaveBeenCalledTimes(1);
  });
});

describe('the audio-file engine', () => {
  it('plays, pauses, resumes and tells its button', () => {
    const { file, desk } = setup();
    const { audio, source } = file('Song');
    const heard = vi.fn();
    const forget = source.subscribe(heard);
    expect(source.state()).toBe('idle');
    source.toggle();
    expect(source.state()).toBe('playing');
    expect(source.frame()).toEqual({ state: 'playing', title: 'Song', at: 0, total: 100, rate: 1 });
    source.toggle();
    expect(source.state()).toBe('paused');
    expect(source.frame().state).toBe('paused');
    expect(desk.current()).toBe(source);
    source.toggle();
    expect(audio.paused).toBe(false);
    expect(heard).toHaveBeenCalled();
    forget();
    heard.mockClear();
    source.toggle();
    expect(heard).not.toHaveBeenCalled();
  });

  it('seeks, steps, previews and changes speed', () => {
    const { file } = setup();
    const { audio, source } = file('Song');
    source.seek(0.5);
    expect(audio.currentTime).toBe(50);
    source.step('forward');
    expect(audio.currentTime).toBe(50 + AUDIO_STEP);
    source.step('back');
    expect(audio.currentTime).toBe(50);
    source.step('start');
    expect(audio.currentTime).toBe(0);
    source.seek(2);
    expect(audio.currentTime).toBe(100);
    expect(source.preview(0.25)).toEqual({ when: '0:25', text: '' });
    source.cycleRate();
    expect(audio.playbackRate).toBe(1.25);
    audio.duration = NaN;
    expect(source.frame().total).toBe(0);
  });

  it('stops from the close button and at the end, rewinding', () => {
    const { file, view, desk } = setup();
    const { audio, source } = file('Song');
    source.toggle();
    audio.currentTime = 30;
    source.stop();
    expect([source.state(), audio.currentTime, desk.current()]).toEqual(['idle', 0, null]);
    expect(view.hide).toHaveBeenCalledTimes(1);
    source.toggle();
    audio.emit('ended');
    expect(source.state()).toBe('idle');
  });

  it('takes the floor when started from outside the page, not on a stale event', () => {
    const { file, desk } = setup();
    const { audio, source } = file('Song');
    audio.emit('play');
    expect(desk.current()).toBeNull();
    audio.paused = false;
    audio.emit('play');
    expect(desk.current()).toBe(source);
    for (const type of ['timeupdate', 'durationchange', 'ratechange', 'pause']) audio.emit(type);
    expect(source.state()).toBe('playing');
  });

  it('gives up on a file that cannot play, but not on an overtaken start', async () => {
    const { file } = setup();
    const onError = vi.fn();
    const a = file('a', onError);
    a.audio.failure = Object.assign(new Error('x'), { name: 'AbortError' });
    a.source.toggle();
    await Promise.resolve();
    await Promise.resolve();
    expect(a.source.state()).toBe('playing');
    a.source.stop();
    a.audio.failure = new Error('nope');
    a.source.toggle();
    await Promise.resolve();
    await Promise.resolve();
    expect(a.source.state()).toBe('idle');
    a.audio.emit('error');
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('lets go of the file and the bar when its button goes away', () => {
    const { file, desk } = setup();
    const { audio, source } = file('Song');
    source.toggle();
    source.destroy();
    expect([audio.paused, audio.unloaded, desk.current()]).toEqual([true, true, null]);
    audio.paused = false;
    audio.emit('play');
    expect(desk.current()).toBeNull();
  });
});
