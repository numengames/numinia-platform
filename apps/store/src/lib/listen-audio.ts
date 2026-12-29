/**
 * The audio-file engine of the listening bar: an HTMLAudioElement with no
 * native controls. Same bar and same desk as the text reader.
 */
import type { ListenDesk, ListenSource, ListenState, ListenStrings } from './listen';
import { clock, nextRate } from './speech-position';

/** The part of HTMLAudioElement the engine uses. */
export interface AudioLike {
  readonly paused: boolean;
  readonly duration: number;
  currentTime: number;
  playbackRate: number;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
  removeAttribute(name: string): void;
  load(): void;
}

/** Seconds an arrow key moves on the ruler. */
export const AUDIO_STEP = 10;

export interface AudioSourceOptions {
  readonly audio: AudioLike;
  readonly desk: ListenDesk;
  readonly title: string;
  readonly strings: ListenStrings;
  readonly element?: Element | undefined;
  /** The file cannot be played. */
  readonly onError?: (() => void) | undefined;
}

export interface AudioSource extends ListenSource {
  state(): ListenState;
  /** Called on every change of state; returns the way to stop hearing of it. */
  subscribe(listener: () => void): () => void;
  /** The button is gone: silence, leave the bar and let go of the file. */
  destroy(): void;
}

export function createAudioSource(options: AudioSourceOptions): AudioSource {
  const { audio, desk, title, strings, element, onError } = options;
  const listeners = new Set<() => void>();
  let started = false;
  const length = (): number => (Number.isFinite(audio.duration) ? audio.duration : 0);
  const state = (): ListenState => (!started ? 'idle' : audio.paused ? 'paused' : 'playing');
  const changed = (): void => {
    desk.draw(source);
    for (const listener of listeners) listener();
  };
  const stop = (): void => {
    started = false;
    audio.pause();
    if (audio.currentTime > 0) audio.currentTime = 0;
    desk.leave(source);
    changed();
  };
  const play = (): void => {
    const playing = audio.play();
    started = true;
    desk.take(source);
    changed();
    playing.catch((error: unknown) => {
      // A pause that overtakes the start is not a failure.
      if (!(error instanceof Error && error.name === 'AbortError')) stop();
    });
  };
  const seekTo = (seconds: number): void => {
    audio.currentTime = Math.min(length(), Math.max(0, seconds));
    changed();
  };
  const events: Readonly<Record<string, () => void>> = {
    // Also a start from outside the page (media keys): it takes the floor too.
    play: () => {
      if (audio.paused) return;
      started = true;
      desk.take(source);
      changed();
    },
    pause: changed,
    timeupdate: changed,
    durationchange: changed,
    ratechange: changed,
    ended: stop,
    error: () => {
      stop();
      onError?.();
    },
  };
  for (const [type, listener] of Object.entries(events)) audio.addEventListener(type, listener);

  const source: AudioSource = {
    strings,
    element,
    state,
    frame: () => ({
      state: state() === 'playing' ? 'playing' : 'paused',
      title,
      at: audio.currentTime,
      total: length(),
      rate: audio.playbackRate,
    }),
    toggle: () => {
      if (state() === 'playing') {
        audio.pause();
        changed();
      } else play();
    },
    stop,
    cycleRate: () => {
      audio.playbackRate = nextRate(audio.playbackRate);
      changed();
    },
    seek: (fraction) => seekTo(fraction * length()),
    step: (to) =>
      seekTo(to === 'start' ? 0 : audio.currentTime + (to === 'back' ? -AUDIO_STEP : AUDIO_STEP)),
    preview: (fraction) => ({ when: clock(fraction * length()), text: '' }),
    silence: () => {
      audio.pause();
      changed();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy: () => {
      for (const [type, listener] of Object.entries(events))
        audio.removeEventListener(type, listener);
      stop();
      listeners.clear();
      audio.removeAttribute('src');
      audio.load();
    },
  };
  return source;
}
