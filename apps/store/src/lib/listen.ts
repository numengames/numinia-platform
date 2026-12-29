/**
 * Listening, the part no engine owns: what the common bar needs from whatever
 * is sounding, and the desk that lets only one thing sound at a time.
 * The bar itself is scripts/listen-bar.ts; the engines are the text reader
 * (scripts/speech-player.ts) and the audio file (lib/listen-audio.ts).
 */

export type ListenState = 'idle' | 'playing' | 'paused';

/** What the bar draws at a given moment. */
export interface ListenFrame {
  readonly state: 'playing' | 'paused';
  /** What is sounding. */
  readonly title: string;
  /** Seconds heard and seconds in all (0 while the length is unknown). */
  readonly at: number;
  readonly total: number;
  readonly rate: number;
}

export interface ListenStrings {
  /** The bar's name for screen readers. */
  readonly player: string;
  readonly position: string;
  /** «{at} of {total}». */
  readonly positionText: string;
  readonly play: string;
  readonly pause: string;
  readonly stop: string;
  /** Carries «{rate}». */
  readonly rateAria: string;
  /** «Back to the reading», for an engine the page can follow. */
  readonly back?: string | undefined;
}

export interface ListenPreview {
  readonly when: string;
  readonly text: string;
}

/** Something that can hold the bar. */
export interface ListenSource {
  readonly strings: ListenStrings;
  /** The button that started it: focus returns there, and a modal it sits in hosts the bar. */
  readonly element?: Element | undefined;
  /** Selector of the column the bar sits under; the window when absent. */
  readonly column?: string | undefined;
  frame(): ListenFrame;
  /** Section marks on the ruler, as fractions of the whole. */
  marks?(): readonly number[];
  toggle(): void;
  stop(): void;
  cycleRate(): void;
  seek(fraction: number): void;
  step(to: 'back' | 'forward' | 'start'): void;
  preview(fraction: number): ListenPreview;
  /** Scroll back to what is sounding. */
  back?(): void;
  /** Something else takes the floor: fall silent, keeping the place. */
  silence(): void;
}

/** The drawing side of the bar. */
export interface ListenView {
  show(source: ListenSource): void;
  draw(source: ListenSource): void;
  hide(): void;
}

export interface ListenDesk {
  current(): ListenSource | null;
  /** `source` sounds now: whoever held the bar falls silent. */
  take(source: ListenSource): void;
  /** Redraws, only for the holder. */
  draw(source: ListenSource): void;
  /** The holder is done: the bar leaves. */
  leave(source: ListenSource): void;
  /** Something outside the bar sounds, or the page goes away. */
  clear(): void;
}

export function createDesk(view: ListenView): ListenDesk {
  let holder: ListenSource | null = null;
  return {
    current: () => holder,
    take(source) {
      if (holder === source) {
        view.draw(source);
        return;
      }
      const previous = holder;
      // Set first: what the previous one redraws while falling silent is ignored.
      holder = source;
      previous?.silence();
      view.show(source);
    },
    draw(source) {
      if (holder === source) view.draw(source);
    },
    leave(source) {
      if (holder !== source) return;
      holder = null;
      view.hide();
    },
    clear() {
      const previous = holder;
      if (!previous) return;
      holder = null;
      previous.silence();
      view.hide();
    },
  };
}
