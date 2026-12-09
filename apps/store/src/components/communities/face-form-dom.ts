/**
 * The form of the cover's «Editar» (2026-12-04), drawn from the same field
 * list as Ajustes (lib/community-face-fields.ts: Nombre, Ciudades, Qué hace,
 * Tipo, Resumen, Enlaces), under the same `.cara` classes (face-form.css), so
 * the two editors look and behave alike: every text in Spanish and English,
 * its counter at the right of its label, what is wrong under the field it
 * concerns. The logo is edited on the sphere itself (face-edit-client.ts).
 * No framework; text goes in as text, never as markup.
 */

import type { CommunityFaceWords } from '../../i18n/community-face';
import { iconoClass } from '../../lib/icono-size';
import { PLACE_IDS, PLACES, pick, placeShort, type PlaceId } from '../../lib/communities';
import {
  FACE_FIELDS,
  FACE_LANGS,
  LINK_START,
  oneLine,
  problemWords,
  type FaceDraft,
  type FaceFieldSpec,
  type FaceProblems,
  type Lang,
} from '../../lib/community-face-fields';
import type { FaceView } from '../../lib/community-face-client';
import { COMMUNITY_LIMITS } from '../../lib/community-limits';
import { counterCount, counterInside, counterLabel } from '../counter-dom';
import '../face-form.css';
import plus from '../../../../../packages/ui/src/icons/plus.svg?raw';
import trash from '../../../../../packages/ui/src/icons/trash.svg?raw';

type Control = HTMLInputElement | HTMLTextAreaElement;
type Pairs = 'does' | 'kind' | 'summary';

export interface FaceForm {
  readonly root: HTMLElement;
  /** What the form holds now, as a draft (the logo is the one set with `setLogo`). */
  readonly draft: () => FaceDraft;
  readonly setLogo: (key: string | null) => void;
  /** Writes what is wrong beside the fields it concerns; `{}` clears it. */
  readonly mark: (problems: FaceProblems) => void;
  readonly focus: () => void;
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

/**
 * An icon of the design system's set: our own bundled SVG (a constant of the
 * build, never user text), drawn through the site's `.icono` rules, as the
 * panel's PanelGlyph does.
 */
function glyph(svg: string): HTMLElement {
  const span = make('span', iconoClass(16));
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = svg;
  return span;
}

/** A button of the form: its words, its metric, and its look (the primary or the quiet one). */
export function formButton(text: string, metric: string, primary = false): HTMLButtonElement {
  const el = make('button', primary ? 'btn btn-primario' : 'btn btn-fantasma', text);
  el.type = 'button';
  el.dataset['metric'] = metric;
  return el;
}

/**
 * The form for `face`. `changed` is called after every edit; the caller asks
 * for the `draft`, judges it and sends back what is wrong with `mark`.
 */
export function buildForm(
  face: FaceView,
  words: CommunityFaceWords,
  locale: string,
  changed: () => void,
): FaceForm {
  const root = make('div', 'cara cara-form');
  root.dataset['faceForm'] = '';
  const state: {
    name: string;
    places: string[];
    pairs: Record<Pairs, { es: string; en: string }>;
    links: { label: string; href: string }[];
    logoKey: string | null;
  } = {
    name: face.name,
    places: [...face.places],
    pairs: {
      does: { ...face.does },
      kind: { ...face.kind },
      summary: { ...face.summary },
    },
    links: face.links.map(({ label, href }) => ({ label, href })),
    logoKey: face.logoKey,
  };
  /** What marks a problem: the message element and the controls it concerns. */
  const marks = new Map<string, { note: HTMLElement; controls: readonly HTMLElement[] }>();
  const langName: Record<Lang, string> = { es: words.spanish, en: words.english };
  const title: Record<'name' | Pairs, string> = {
    name: words.name,
    does: words.does,
    kind: words.kind,
    summary: words.summary,
  };

  const note = (): HTMLElement => {
    const p = make('p', 'cara-error');
    p.hidden = true;
    return p;
  };

  /** One text: label with its counter, the box, and the line that says what is wrong. */
  const text = (
    spec: FaceFieldSpec,
    lang: Lang | null,
    key: string,
    label: string,
  ): HTMLElement => {
    const control: Control = spec.rows > 1 ? make('textarea') : make('input');
    if (control instanceof HTMLTextAreaElement) control.rows = spec.rows;
    if (control instanceof HTMLInputElement) control.autocomplete = 'off';
    const sentence = spec.id === 'does';
    const field = spec.id as Pairs;
    control.value = lang === null ? state.name : state.pairs[field][lang];
    control.lang = lang ?? '';
    control.required = spec.required;
    control.dataset['faceControl'] = key;
    // A sentence is one line: Enter does nothing, a paste folds to spaces. (Before the counter listens.)
    if (sentence) {
      control.addEventListener('keydown', (event: Event) => {
        if (event instanceof KeyboardEvent && event.key === 'Enter') event.preventDefault();
      });
      control.addEventListener('input', () => {
        const folded = oneLine(control.value);
        if (folded !== control.value) control.value = folded;
      });
    }
    const named = counterLabel(control, label, spec.max);
    const problem = note();
    problem.id = `${control.id}-p`;
    marks.set(key, { note: problem, controls: [control] });
    control.addEventListener('input', () => {
      if (lang === null) state.name = control.value;
      else state.pairs[field] = { ...state.pairs[field], [lang]: control.value };
      changed();
    });
    const box = make('div', 'gente-campo cara-campo');
    box.append(named, control, problem);
    return box;
  };

  const cities = (spec: FaceFieldSpec): HTMLElement => {
    const set = make('fieldset', 'cara-ciudades saldo-fieldset');
    set.dataset['facePlaces'] = '';
    const legend = make('legend', 'cara-etiqueta');
    const count = counterCount(spec.max, state.places.length);
    legend.append(make('span', undefined, words.places), count.span);
    const list = make('div', 'cara-ciudades-lista');
    const boxes = new Map<string, HTMLInputElement>();
    const problem = note();
    problem.id = 'cara-ciudades-p';
    marks.set('places', { note: problem, controls: [set] });
    const refresh = (): void => {
      count.set(state.places.length);
      for (const [id, box] of boxes) {
        box.disabled = !state.places.includes(id) && state.places.length >= spec.max;
        box.closest('label')?.classList.toggle('on', box.checked);
      }
    };
    for (const id of PLACE_IDS as readonly PlaceId[]) {
      const box = make('input');
      box.type = 'checkbox';
      box.checked = state.places.includes(id);
      box.dataset['metric'] = 'community-face-place-toggle';
      box.addEventListener('change', () => {
        state.places = box.checked
          ? [...state.places, id]
          : state.places.filter((own) => own !== id);
        refresh();
        changed();
      });
      boxes.set(id, box);
      const chip = make('label', 'cara-ciudad');
      chip.title = pick(PLACES[id], locale);
      chip.append(box, make('span', undefined, placeShort(id, locale)));
      list.append(chip);
    }
    refresh();
    set.append(legend, list, problem);
    return set;
  };

  const links = (spec: FaceFieldSpec): HTMLElement => {
    const set = make('fieldset', 'cara-enlaces saldo-fieldset');
    const legend = make('legend', 'cara-etiqueta');
    const count = counterCount(spec.max, state.links.length);
    legend.append(make('span', undefined, words.links), count.span);
    const problem = note();
    marks.set('links', { note: problem, controls: [] });
    const draw = (): void => {
      count.set(state.links.length);
      const rows = state.links.map((link, at) => {
        const label = make('input');
        label.value = link.label;
        label.placeholder = words.linkLabel;
        label.setAttribute('aria-label', words.linkLabel);
        label.autocomplete = 'off';
        label.dataset['faceLinkLabel'] = '';
        label.addEventListener('input', () => {
          link.label = label.value;
          changed();
        });
        const href = make('input');
        href.type = 'url';
        href.value = link.href;
        href.placeholder = words.linkHref;
        href.setAttribute('aria-label', words.linkHref);
        href.autocomplete = 'off';
        href.dataset['faceLinkHref'] = '';
        href.addEventListener('input', () => {
          link.href = href.value;
          changed();
        });
        const away = formButton('', 'community-face-link-remove');
        away.classList.add('cara-quitar');
        away.setAttribute('aria-label', words.removeLink.replace('{label}', link.label));
        away.append(glyph(trash));
        away.addEventListener('click', () => {
          state.links.splice(at, 1);
          draw();
          changed();
        });
        const row = make('div', 'cara-enlace');
        row.dataset['faceLink'] = String(at);
        const fields = make('div', 'cara-enlace-campos');
        fields.append(
          counterInside(label, COMMUNITY_LIMITS.linkLabel),
          counterInside(href, COMMUNITY_LIMITS.linkHref),
        );
        row.append(fields, away);
        return row;
      });
      const parts: HTMLElement[] = [legend, ...rows, problem];
      if (state.links.length < spec.max) {
        const add = formButton(words.addLink, 'community-face-link-add');
        add.prepend(glyph(plus));
        add.addEventListener('click', () => {
          state.links.push({ label: '', href: LINK_START });
          draw();
          changed();
        });
        parts.push(add);
      }
      set.replaceChildren(...parts);
    };
    draw();
    return set;
  };

  /*
   * The texts that come in two languages are written one language at a time:
   * a switch over them says which, and each text shows its box in that one
   * (Pablo, 2026-12-09: «Qué hace · Español / Qué hace · English» side by side
   * read as two fields). It opens in the page's language; a language whose
   * texts have something wrong wears a dot on its button.
   */
  let shown: Lang = locale === 'es' ? 'es' : 'en';
  root.dataset['faceLang'] = shown;
  const switcher = make('div', 'cara-idiomas');
  switcher.setAttribute('role', 'group');
  switcher.setAttribute('aria-label', words.textsIn);
  switcher.append(make('span', 'cara-idiomas-que', words.textsIn));
  const langButtons = new Map<Lang, HTMLButtonElement>();
  for (const lang of FACE_LANGS) {
    const button = make('button', 'cara-idioma', langName[lang]);
    button.type = 'button';
    button.lang = lang;
    button.dataset['metric'] = 'community-face-lang';
    button.dataset['faceLangPick'] = lang;
    button.setAttribute('aria-pressed', String(lang === shown));
    const dot = make('span', 'cara-idioma-punto');
    dot.hidden = true;
    dot.title = words.langProblem;
    dot.setAttribute('role', 'img');
    dot.setAttribute('aria-label', words.langProblem);
    button.append(dot);
    button.addEventListener('click', () => {
      shown = lang;
      root.dataset['faceLang'] = lang;
      for (const [own, other] of langButtons)
        other.setAttribute('aria-pressed', String(own === lang));
    });
    langButtons.set(lang, button);
    switcher.append(button);
  }
  let switchPlaced = false;

  for (const spec of FACE_FIELDS) {
    if (spec.shape === 'one') {
      const wrap = make('div', 'cara-nombre');
      wrap.append(text(spec, null, 'name', title.name));
      root.append(wrap);
    } else if (spec.shape === 'cities') {
      root.append(cities(spec));
    } else if (spec.shape === 'pair') {
      if (!switchPlaced) {
        root.append(switcher);
        switchPlaced = true;
      }
      const pair = make('div', 'cara-par');
      for (const lang of FACE_LANGS) {
        const one = text(spec, lang, `${spec.id}-${lang}`, title[spec.id as Pairs]);
        one.dataset['faceLangBox'] = lang;
        pair.append(one);
      }
      root.append(pair);
    } else if (spec.shape === 'links') {
      root.append(links(spec));
    }
    // The logo is the sphere's: its two buttons sit under it (face-edit-client.ts).
  }

  const mark = (problems: FaceProblems): void => {
    for (const [key, { note: line, controls }] of marks) {
      const found =
        key === 'links'
          ? Object.keys(problems).find((own) => own.startsWith('link-'))
          : key in problems
            ? key
            : undefined;
      const problem = found === undefined ? undefined : problems[found];
      line.hidden = problem === undefined;
      line.textContent = problem === undefined ? '' : problemWords(words, problem);
      for (const control of controls) {
        if (problem === undefined) {
          control.removeAttribute('aria-invalid');
          control.removeAttribute('aria-describedby');
        } else {
          control.setAttribute('aria-invalid', 'true');
          control.setAttribute('aria-describedby', line.id);
        }
      }
    }
    // A language with something wrong wears its dot on the switch.
    for (const [lang, button] of langButtons) {
      const dot = button.querySelector<HTMLElement>('.cara-idioma-punto');
      if (dot !== null) dot.hidden = !Object.keys(problems).some((key) => key.endsWith(`-${lang}`));
    }
    // The link rows: each input of a row that is wrong.
    root.querySelectorAll<HTMLElement>('[data-face-link]').forEach((row) => {
      const wrong = problems[`link-${row.dataset['faceLink'] ?? ''}`] !== undefined;
      row.querySelectorAll('input').forEach((input) => {
        if (wrong) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
      });
    });
  };

  const draft = (): FaceDraft => ({
    name: state.name,
    places: state.places,
    does: state.pairs.does,
    kind: state.pairs.kind,
    summary: state.pairs.summary,
    links: state.links,
    logoKey: state.logoKey,
  });

  return {
    root,
    draft,
    setLogo: (key) => {
      state.logoKey = key;
    },
    mark,
    focus: () => root.querySelector<HTMLElement>('[data-face-control]')?.focus(),
  };
}
