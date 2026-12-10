/**
 * The stepper that opens when someone presses «Cerrar la comunidad» (D-131, 2026-12-09, Pablo:
 * «when you press destroy […] different steps must come that explain what will happen as time
 * goes on, before you write the name and press delete»). One dialog, one step per stage of the
 * closing — today, the trash, the night, the locked books, after — each saying what happens to each
 * kind of data, why, and on which law it rests; the last step shows the whole path at a glance
 * and asks for the community's id, the one thing that confirms.
 *
 * The table and the dates are `lib/closure-timeline.ts` (pure, tested); the words are
 * `i18n/community-closure-timeline.ts`, loaded only when the dialog opens so no page carries
 * them. No framework; text goes in as text, never as markup. Keyboard: the buttons are buttons,
 * focus moves to the step's heading on every step, Escape closes the dialog (the browser's own
 * `cancel`), and Enter in the id field confirms only once the id is right.
 */

import type { SupportedLocale } from '@numinia/domain';
import type { CommunityFaceWords } from '../../i18n/community-face';
import {
  closureTimeline,
  describeTimeline,
  type ClosureTimelineWords,
  type StageView,
} from '../../lib/closure-timeline';

export interface ClosureStepperOptions {
  /** The community's id: what the last step asks to be typed. */
  readonly id: string;
  readonly name: string;
  readonly words: CommunityFaceWords;
  readonly locale: string;
  /** Sends the closing; true when it was done. */
  readonly close: () => Promise<boolean>;
  /** Runs once the community is closed (the dialog is gone). */
  readonly done: () => void;
  /** The instant the dates count from; now by default. */
  readonly now?: Date;
}

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className !== undefined) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function button(text: string, metric: string, className: string): HTMLButtonElement {
  const el = make('button', className, text);
  el.type = 'button';
  el.dataset['metric'] = metric;
  return el;
}

/** The timeline's words for a locale; English when the locale is none of the five. */
async function timelineWords(locale: string): Promise<ClosureTimelineWords> {
  const { CLOSURE_TIMELINE_UI } = await import('../../i18n/community-closure-timeline');
  return CLOSURE_TIMELINE_UI[locale as SupportedLocale] ?? CLOSURE_TIMELINE_UI.en;
}

/** One line of a stage: what kind of data, what happens to it, why it may, and whether it is done yet. */
function itemRow(entry: StageView['items'][number], pendingLabel: string): HTMLElement {
  const row = make('li', 'paso-dato');
  const head = make('div', 'paso-dato-cabecera');
  const chip = make('span', `paso-etiqueta paso-efecto-${entry.effect}`, entry.effectLabel);
  head.append(make('strong', undefined, entry.kinds), chip);
  if (entry.pending) head.append(make('span', 'paso-etiqueta paso-pendiente', pendingLabel));
  row.append(head, make('p', undefined, entry.text));
  if (entry.legal !== null) row.append(make('p', 'paso-legal', entry.legal));
  return row;
}

/**
 * Opens the stepper. Resolves once the dialog is on screen; the closing itself runs when the id is
 * typed and confirmed.
 */
export async function openClosureStepper(options: ClosureStepperOptions): Promise<void> {
  const { id, name, words, locale } = options;
  const text = await timelineWords(locale);
  const stages = describeTimeline(closureTimeline(options.now ?? new Date()), text, locale);
  const last = stages.length;

  const dialog = make('dialog', 'zona-dialogo zona-dialogo-pasos');
  dialog.dataset['dangerDialog'] = '';
  const form = make('form');
  form.method = 'dialog';
  const counter = make('p', 'paso-contador');
  const progress = make('ol', 'paso-progreso');
  progress.setAttribute('aria-label', text.progress);
  const body = make('div', 'paso-cuerpo');
  const status = make('p', 'zona-estado');
  status.setAttribute('role', 'status');
  status.hidden = true;

  const input = make('input');
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.dataset['dangerConfirmInput'] = '';
  const [before = '', after = ''] = words.closeType.split('{id}');
  const label = make('label');
  const typed = make('p');
  typed.append(before, make('code', undefined, id), after);
  label.append(typed, input);

  const back = button(text.back, 'community-danger-close-back', 'btn btn-fantasma');
  const next = button(text.next, 'community-danger-close-next', 'zona-peligro zona-siguiente');
  const go = button(words.closeConfirm, 'community-danger-close-confirm', 'zona-peligro');
  go.type = 'submit';
  const cancel = button(words.cancel, 'community-danger-close-cancel', 'btn btn-fantasma');
  const buttons = make('div', 'zona-dialogo-botones');
  buttons.append(back, next, go, cancel);
  form.append(counter, progress, body, status, buttons);
  dialog.append(form);

  let step = 0;

  const drawProgress = (): void => {
    progress.replaceChildren();
    stages.forEach((stage, index) => {
      const li = make('li', 'paso-hito');
      if (index < step) li.classList.add('paso-hecho');
      if (index === step) {
        li.classList.add('paso-actual');
        li.setAttribute('aria-current', 'step');
      }
      li.append(
        make('span', 'paso-punto', String(index + 1)),
        make('span', 'paso-corto', stage.short),
        make('span', 'paso-fecha', stage.shortDate),
      );
      progress.append(li);
    });
  };

  const drawStage = (stage: StageView): void => {
    const title = make('h2', undefined, stage.title);
    title.id = 'zona-dialogo-titulo';
    const when = make('p', 'paso-cuando', stage.when);
    when.append(
      ' ',
      make(
        'span',
        `paso-etiqueta ${stage.reversible ? 'paso-reversible' : 'paso-definitivo'}`,
        stage.reversible ? text.reversibleLabel : text.finalLabel,
      ),
    );
    const why = make('p', 'paso-porque');
    why.append(make('strong', undefined, `${text.whyLabel}: `), stage.why);
    const list = make('ul', 'paso-datos');
    for (const entry of stage.items) list.append(itemRow(entry, text.pendingLabel));
    body.replaceChildren(title, when, why, list);
  };

  const drawLast = (): void => {
    const title = make('h2', undefined, words.closeAsk.replace('{name}', name));
    title.id = 'zona-dialogo-titulo';
    const path = make('ol', 'paso-camino');
    for (const stage of stages) {
      const li = make('li');
      const head = make('strong', undefined, stage.title);
      li.append(head);
      // The heading already says the day when it carries one; otherwise the day follows it.
      if (!stage.dated) li.append(make('span', 'paso-fecha', ` · ${stage.shortDate}`));
      li.append(make('p', undefined, stage.summary));
      path.append(li);
    }
    body.replaceChildren(
      title,
      make('p', undefined, text.lastLead),
      make('h3', 'paso-subtitulo', text.allTitle),
      path,
      label,
    );
  };

  const draw = (): void => {
    counter.textContent = text.stepOf
      .replace('{n}', String(step + 1))
      .replace('{total}', String(last + 1));
    drawProgress();
    const stage = stages[step];
    if (stage === undefined) drawLast();
    else drawStage(stage);
    dialog.setAttribute('aria-labelledby', 'zona-dialogo-titulo');
    back.hidden = step === 0;
    next.hidden = step === last;
    go.hidden = step !== last;
    go.disabled = input.value.trim() !== id;
    body.scrollTop = 0;
    dialog.scrollTop = 0;
    // The heading takes the focus on every step, so a screen reader reads where it is.
    const heading = body.querySelector('h2');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus();
  };

  input.addEventListener('input', () => {
    go.disabled = input.value.trim() !== id;
  });
  back.addEventListener('click', () => {
    step = Math.max(0, step - 1);
    draw();
  });
  next.addEventListener('click', () => {
    step = Math.min(last, step + 1);
    draw();
  });
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (step !== last || input.value.trim() !== id) return;
    go.disabled = true;
    back.disabled = true;
    cancel.disabled = true;
    status.hidden = false;
    status.textContent = words.closing;
    void options.close().then((done) => {
      if (done) {
        dialog.close();
        options.done();
        return;
      }
      status.textContent = words.closeFailed;
      back.disabled = false;
      cancel.disabled = false;
      go.disabled = false;
    });
  });

  document.body.append(dialog);
  draw();
  dialog.showModal();
  // showModal focuses the first control; the heading is where this step starts.
  body.querySelector('h2')?.focus();
}
