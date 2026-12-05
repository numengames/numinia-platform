/**
 * «Editar» on a world's page (D-124, 2026-12-05): whoever runs the community
 * that keeps the world turns the section «Sobre este mundo» into a form —
 * the card (the line the lists show, in Spanish and in English, 140
 * characters each) and the description (a document, 4000 characters) — under
 * the same `.cara` classes and counters as the community's cover editor
 * (face-form.css, counter-dom.ts). Guardar waits for a change and for a form
 * with nothing wrong; then the server commits the file to the community's
 * archive and the page shows it at once. The button is drawn only when the
 * server says the session may (GET /api/world-description); a visitor who may
 * not never sees it, and the server judges every save again. Texts go in as
 * text; the rendered description is the server's, every character escaped.
 * No framework.
 */

import type { WorldDescriptionWords } from '../../i18n/world-description';
import {
  WORLD_LIMITS,
  cardLine,
  changed,
  draftOf,
  loadDescription,
  oneLine,
  problemsOf,
  saveDescription,
  saveOf,
  type DescriptionProblems,
  type DescriptionView,
  type Failure,
} from '../../lib/world-description-client';
import { counterLabel } from '../counter-dom';
import '../face-form.css';

type Control = HTMLInputElement | HTMLTextAreaElement;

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

function button(text: string, metric: string, primary = false): HTMLButtonElement {
  const el = make('button', primary ? 'btn btn-primario' : 'btn btn-fantasma', text);
  el.type = 'button';
  el.dataset['metric'] = metric;
  return el;
}

const FAILED: Readonly<Record<Failure, keyof WorldDescriptionWords>> = {
  refused: 'refused',
  forbidden: 'forbidden',
  'not-configured': 'notConfigured',
  'not-implemented': 'notImplemented',
  failed: 'failed',
};

interface Page {
  readonly section: HTMLElement;
  readonly text: HTMLElement;
  readonly none: HTMLElement;
  readonly opener: HTMLButtonElement;
  readonly lead: HTMLElement | null;
  readonly locale: string;
  readonly words: WorldDescriptionWords;
}

/** Puts a saved description where the page draws it: the document, and the lead's card line. */
function paint(page: Page, view: DescriptionView, html: string): void {
  // `html` is the server's rendering of the markdown (lib/archive-render.ts): every character of the
  // text is escaped there and only the tags it draws are markup, so it is safe to set as HTML.
  page.text.innerHTML = html;
  const filled = view.description !== '';
  page.text.hidden = !filled;
  page.none.hidden = filled;
  page.section.hidden = false;
  if (page.lead !== null) {
    const line = cardLine(view.card, page.locale);
    page.lead.textContent = line ?? page.lead.dataset['fallback'] ?? '';
  }
}

function begin(page: Page, view: DescriptionView): void {
  const { words, opener } = page;
  const root = make('div', 'cara cara-form');
  root.dataset['worldDescriptionForm'] = '';
  const draft = { card: { ...view.card }, description: view.description };
  const marks = new Map<string, { note: HTMLElement; control: Control }>();

  const field = (
    key: 'card-es' | 'card-en' | 'description',
    label: string,
    max: number,
    rows: number,
    value: string,
    lang: string,
  ): HTMLElement => {
    const control = make('textarea');
    control.rows = rows;
    control.value = value;
    control.lang = lang;
    control.dataset['worldDescriptionControl'] = key;
    // A card is one line: Enter does nothing, a paste folds to spaces. (Before the counter listens.)
    if (key !== 'description') {
      control.addEventListener('keydown', (event: Event) => {
        if (event instanceof KeyboardEvent && event.key === 'Enter') event.preventDefault();
      });
      control.addEventListener('input', () => {
        const folded = oneLine(control.value);
        if (folded !== control.value) control.value = folded;
      });
    }
    const named = counterLabel(control, label, max);
    const note = make('p', 'cara-error');
    note.hidden = true;
    note.id = `${control.id}-p`;
    marks.set(key, { note, control });
    control.addEventListener('input', () => {
      if (key === 'description') draft.description = control.value;
      else draft.card = { ...draft.card, [key === 'card-es' ? 'es' : 'en']: control.value };
      refresh();
    });
    const box = make('div', 'gente-campo cara-campo');
    box.append(named, control, note);
    return box;
  };

  const pair = make('div', 'cara-par');
  pair.append(
    field('card-es', `${words.card} · ${words.spanish}`, WORLD_LIMITS.card, 3, view.card.es, 'es'),
    field('card-en', `${words.card} · ${words.english}`, WORLD_LIMITS.card, 3, view.card.en, 'en'),
  );
  const long = field(
    'description',
    words.description,
    WORLD_LIMITS.description,
    12,
    view.description,
    '',
  );
  const archive = make('p', 'nota small', words.archiveNote);

  const bar = make('div', 'cara-acciones');
  const save = button(words.save, 'world-description-save', true);
  const cancel = button(words.cancel, 'world-description-cancel');
  const status = make('span', 'cara-estado');
  status.setAttribute('role', 'status');
  status.dataset['worldDescriptionStatus'] = 'idle';
  status.dataset['faceStatus'] = 'idle';
  bar.append(save, cancel, status);
  root.append(pair, long, archive, bar);

  let busy = false;
  const mark = (problems: DescriptionProblems): void => {
    for (const [key, { note, control }] of marks) {
      const problem = problems[key];
      note.hidden = problem === undefined;
      note.textContent =
        problem === undefined ? '' : problem === 'empty' ? words.problemEmpty : words.problemLong;
      if (problem === undefined) {
        control.removeAttribute('aria-invalid');
        control.removeAttribute('aria-describedby');
      } else {
        control.setAttribute('aria-invalid', 'true');
        control.setAttribute('aria-describedby', note.id);
      }
    }
  };
  function refresh(keepStatus = false): void {
    const dirty = changed(view, draft);
    const problems = problemsOf(draft);
    // What is wrong shows once something was touched; Guardar waits for a change and a clean form.
    mark(dirty ? problems : {});
    save.disabled = busy || !dirty || Object.keys(problems).length > 0;
    if (!busy && !keepStatus) {
      status.textContent = '';
      status.dataset['worldDescriptionStatus'] = 'idle';
      status.dataset['faceStatus'] = 'idle';
    }
  }

  const end = (filled: boolean): void => {
    root.remove();
    page.text.hidden = !filled;
    page.none.hidden = filled;
    opener.hidden = false;
    opener.focus();
  };

  cancel.addEventListener('click', () => end(view.description !== ''));
  save.addEventListener('click', () => {
    busy = true;
    save.disabled = true;
    status.textContent = words.saving;
    status.dataset['worldDescriptionStatus'] = 'saving';
    status.dataset['faceStatus'] = 'saving';
    void saveDescription(fetch, saveOf(view.world, draftOf({ ...view, ...draft }))).then(
      (result) => {
        busy = false;
        if (!result.ok) {
          status.textContent = words[FAILED[result.problem]];
          status.dataset['worldDescriptionStatus'] = result.problem;
          status.dataset['faceStatus'] = result.problem === 'refused' ? 'refused' : 'failed';
          refresh(true);
          return;
        }
        paint(page, result.view, result.html);
        end(result.view.description !== '');
        const line = make('span', 'cara-estado', words.saved);
        line.setAttribute('role', 'status');
        line.dataset['worldDescriptionSaved'] = '';
        line.dataset['faceStatus'] = 'saved';
        opener.after(line);
        window.setTimeout(() => line.remove(), 6000);
      },
    );
  });

  opener.parentElement?.querySelector('[data-world-description-saved]')?.remove();
  page.text.hidden = true;
  page.none.hidden = true;
  opener.hidden = true;
  page.section.hidden = false;
  page.section.append(root);
  refresh();
  root.querySelector<HTMLElement>('[data-world-description-control]')?.focus();
}

/** Draws the button once the session may; the page's script runs it. */
async function run(): Promise<void> {
  const section = document.querySelector<HTMLElement>('[data-world-description]');
  const opener = section?.querySelector<HTMLButtonElement>('[data-world-desc-edit]') ?? null;
  const text = section?.querySelector<HTMLElement>('[data-world-desc-text]') ?? null;
  const none = section?.querySelector<HTMLElement>('[data-world-desc-none]') ?? null;
  const world = section?.dataset['world'];
  if (
    section === null ||
    opener === null ||
    text === null ||
    none === null ||
    world === undefined
  ) {
    return;
  }
  let words: WorldDescriptionWords;
  try {
    words = JSON.parse(section.dataset['words'] ?? '{}') as WorldDescriptionWords;
  } catch {
    return;
  }
  const page: Page = {
    section,
    text,
    none,
    opener,
    lead: document.querySelector<HTMLElement>('[data-world-lead-text]'),
    locale: section.dataset['locale'] ?? 'en',
    words,
  };
  let checked = false;
  const check = async (): Promise<void> => {
    if (checked || document.documentElement.getAttribute('data-session') !== 'in') return;
    checked = true;
    const view = await loadDescription(fetch, world);
    if (view === null) return;
    opener.hidden = false;
    section.hidden = false;
    none.hidden = text.hidden === false;
    opener.addEventListener('click', () => {
      // What the page shows may be newer than what was loaded: ask again for the editing.
      void loadDescription(fetch, world).then((fresh) => {
        if (fresh !== null) begin(page, fresh);
      });
    });
  };
  await check();
  if (!checked) {
    new MutationObserver(() => void check()).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-session'],
    });
  }
}

void run();
