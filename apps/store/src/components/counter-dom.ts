/**
 * The counter beside a text field, for the editors that draw their own DOM
 * (the cover's, face-edit-client.ts): one helper, the same numbers and the
 * same look as Ajustes' `CharCounter`. The text is `counterOf`'s
 * (lib/community-limits.ts); it is set as text, never as markup.
 */

import { counterOf } from '../lib/community-limits';
import './char-counter.css';

type Control = HTMLInputElement | HTMLTextAreaElement;

let seq = 0;

/** Writes the counter's text and its warning into `span`, for what `control` holds. */
function paint(span: HTMLElement, control: Control, max: number): void {
  const state = counterOf(control.value.length, max);
  span.textContent = state.text;
  span.toggleAttribute('data-warn', state.warn);
}

/** Keeps `span` telling how much of `max` the control holds, now and as it is typed in. */
function follow(span: HTMLElement, control: Control, max: number): void {
  span.className = 'cuenta';
  span.dataset['counter'] = '';
  control.maxLength = max;
  paint(span, control, max);
  control.addEventListener('input', () => paint(span, control, max));
}

/**
 * A label for `control` with its counter beside it: «Name  23/45». Gives the
 * control an id the label points at; the caller puts the label before it.
 */
export function counterLabel(control: Control, text: string, max: number): HTMLLabelElement {
  seq += 1;
  control.id = `cara-${seq}`;
  const label = document.createElement('label');
  label.className = 'cara-etiqueta';
  label.htmlFor = control.id;
  const words = document.createElement('span');
  words.textContent = text;
  const count = document.createElement('span');
  follow(count, control, max);
  label.append(words, count);
  return label;
}

/** An input with its counter inside its right edge, for a field that has no visible label. */
export function counterInside(input: HTMLInputElement, max: number): HTMLSpanElement {
  const wrap = document.createElement('span');
  wrap.className = 'cara-con-cuenta';
  const count = document.createElement('span');
  follow(count, input, max);
  wrap.append(input, count);
  return wrap;
}

/**
 * A counter for what is not a text — how many cities, how many links — to
 * sit at the right of a legend. Returns the span and what repaints it.
 */
export function counterCount(
  max: number,
  start: number,
): {
  readonly span: HTMLSpanElement;
  readonly set: (count: number) => void;
} {
  const span = document.createElement('span');
  span.className = 'cuenta';
  span.dataset['counter'] = '';
  const set = (count: number): void => {
    const state = counterOf(count, max);
    span.textContent = state.text;
    span.toggleAttribute('data-warn', state.warn);
  };
  set(start);
  return { span, set };
}

/**
 * A counter inside a label that already stands in the page's markup (the
 * house's editor): appended to `host`, the text before the field. Returns what
 * repaints it, for a field whose value the page sets without typing.
 */
export function counterBeside(control: Control, max: number, host: HTMLElement): () => void {
  const count = document.createElement('span');
  host.append(' ', count);
  follow(count, control, max);
  return () => paint(count, control, max);
}
