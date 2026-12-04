/**
 * «Editar» on a community's cover (2026-12-04): whoever runs the community
 * turns its name, the sentence on what it does, its kind and its summary into
 * fields right where they are, its links into a list to edit, and the sphere
 * into a logo picker, each text with its counter, then saves — and
 * it shows at once, for everyone, without a build (the cards' overlay reads
 * the same card). The button is drawn only when the server says the session
 * may (GET /api/community-face); a visitor who may not never sees it, and the
 * till judges every save again. Texts go in as text, never as markup.
 *
 * The page's language decides which language is edited (Spanish on /es/,
 * English elsewhere); the other language of each text is kept as it was. A
 * text the page shows in its own language (ja, ko, pt-br of the register) is
 * left alone: Ajustes edits both languages, and the cities. The name is one
 * for every language. No framework.
 */

import type { CommunityFaceWords } from '../../i18n/community-face';
import {
  faceSave,
  loadFace,
  refreshCards,
  saveFace,
  uploadLogo,
  type FaceView,
} from '../../lib/community-face-client';
import { COMMUNITY_LIMITS } from '../../lib/community-limits';
import { counterInside, counterLabel } from '../counter-dom';
import { renameMenu } from './menu-name';
import { drawn, paintLogo, paintMonogram, restore } from './sphere-logo';

type Lang = 'es' | 'en';
type Field = 'name' | 'does' | 'kind' | 'summary';
type Link = { label: string; href: string };

interface Editing {
  readonly face: FaceView;
  readonly lang: Lang;
  readonly words: CommunityFaceWords;
  readonly sphere: HTMLElement | null;
  /** What the sphere drew before the editing, to put back on Cancelar. */
  readonly sphereDrawn: readonly Element[];
  readonly sphereClass: string;
  readonly controls: Map<Field, HTMLInputElement | HTMLTextAreaElement>;
  readonly shown: Map<Field, HTMLElement>;
  /** The labels (with their counters) drawn before the fields. */
  readonly labels: readonly HTMLElement[];
  /** The links as the editor holds them, and the box they are drawn in. */
  readonly links: Link[];
  readonly linksBox: HTMLElement;
  readonly bar: HTMLElement;
  readonly status: HTMLElement;
  readonly save: HTMLButtonElement;
  readonly logoBar: HTMLElement | null;
  /** The key of the logo the cover will wear, as the editor holds it. */
  logoKey: string | null;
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

function button(text: string, metric: string, primary: boolean): HTMLButtonElement {
  const el = make('button', primary ? 'btn btn-primario' : 'btn btn-fantasma', text);
  el.type = 'button';
  el.dataset['metric'] = metric;
  return el;
}

/** The elements of the head an owner edits, by field; a text the page keeps in its own language is left out. */
function fieldsOf(lang: Lang): Map<Field, HTMLElement> {
  const found = new Map<Field, HTMLElement>();
  const pick = (field: Field, selector: string): void => {
    const el = document.querySelector<HTMLElement>(selector);
    if (el !== null && el.dataset['cardLang'] === lang) found.set(field, el);
  };
  // The name is one for every language: the heading, whatever the page's.
  const heading = document.querySelector<HTMLElement>('[data-community-field="name"]');
  if (heading !== null) found.set('name', heading);
  pick('does', '[data-community-field="does"]');
  pick('kind', '[data-card="kind"]');
  pick('summary', '[data-community-field="summary"]');
  return found;
}

function begin(face: FaceView, lang: Lang, words: CommunityFaceWords, opener: HTMLElement): void {
  const shown = fieldsOf(lang);
  const controls = new Map<Field, HTMLInputElement | HTMLTextAreaElement>();
  const limit: Record<Field, number> = {
    name: COMMUNITY_LIMITS.name,
    does: COMMUNITY_LIMITS.does,
    kind: COMMUNITY_LIMITS.kind,
    summary: COMMUNITY_LIMITS.summary,
  };
  const label: Record<Field, string> = {
    name: words.name,
    does: words.does,
    kind: words.kind,
    summary: words.summary,
  };
  const labels: HTMLElement[] = [];
  for (const [field, el] of shown) {
    const control =
      field === 'summary' ? make('textarea', 'cara-edita') : make('input', 'cara-edita');
    if (control instanceof HTMLTextAreaElement) control.rows = 4;
    control.value = field === 'name' ? face.name : face[field][lang];
    control.lang = field === 'name' ? '' : lang;
    control.placeholder = label[field];
    control.dataset['faceControl'] = field;
    control.classList.add(`cara-edita-${field}`);
    // The visible label carries the counter, and sets the field's own limit.
    const named = counterLabel(control, label[field], limit[field]);
    el.hidden = true;
    el.after(named, control);
    labels.push(named);
    controls.set(field, control);
  }

  const sphere = document.querySelector<HTMLElement>('[data-face-sphere]');
  const links: Link[] = face.links.map(({ label, href }) => ({ label, href }));
  const linksBox = make('fieldset', 'cara-enlaces-edita');
  const bar = make('div', 'cara-barra');
  const save = button(words.save, 'community-face-save', true);
  const cancel = button(words.cancel, 'community-face-cancel', false);
  const status = make('span', 'small texto-2');
  status.setAttribute('role', 'status');
  bar.append(save, cancel, status);
  const anchor =
    shown.get('summary') !== undefined ? controls.get('summary') : [...controls.values()].pop();
  (anchor ?? opener).after(linksBox);
  linksBox.after(bar);
  // The links the page shows give way to the list being edited.
  const enlaces = document.querySelector<HTMLElement>('[data-card="links"]');
  if (enlaces !== null) enlaces.hidden = true;

  let logoBar: HTMLElement | null = null;
  if (sphere !== null) {
    logoBar = make('div', 'cara-logo-barra');
    sphere.closest('aside')?.append(logoBar);
  }
  const editing: Editing = {
    face,
    lang,
    words,
    sphere,
    sphereDrawn: sphere === null ? [] : drawn(sphere),
    sphereClass: sphere?.className ?? '',
    controls,
    shown,
    labels,
    links,
    linksBox,
    bar,
    status,
    save,
    logoBar,
    logoKey: face.logoKey,
  };
  opener.hidden = true;
  drawLogoBar(editing);
  drawLinks(editing);
  const check = (): void => {
    const ready = (['name', 'kind', 'summary'] as const).every((field) => {
      const control = controls.get(field);
      return control === undefined || control.value.trim() !== '';
    });
    save.disabled = !ready;
  };
  for (const control of controls.values()) control.addEventListener('input', check);
  cancel.addEventListener('click', () => end(editing, opener, false));
  save.addEventListener('click', () => void commit(editing, opener));
  controls.values().next().value?.focus();
}

/** The links' list, drawn again whenever a row goes or comes: each row two fields with counters and a way to remove it. */
function drawLinks(editing: Editing): void {
  const { links, linksBox, words } = editing;
  const legend = make('legend', 'cara-etiqueta', words.links);
  const rows = links.map((link, at) => {
    const label = make('input');
    label.value = link.label;
    label.placeholder = words.linkLabel;
    label.setAttribute('aria-label', words.linkLabel);
    label.autocomplete = 'off';
    label.dataset['faceLinkLabel'] = '';
    label.addEventListener('input', () => {
      link.label = label.value;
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
    });
    const away = button('×', 'community-face-link-remove', false);
    away.setAttribute('aria-label', words.removeLink.replace('{label}', link.label));
    away.classList.add('cara-quitar-edita');
    away.addEventListener('click', () => {
      links.splice(at, 1);
      drawLinks(editing);
    });
    const row = make('div', 'cara-enlace-edita');
    row.append(
      counterInside(label, COMMUNITY_LIMITS.linkLabel),
      counterInside(href, COMMUNITY_LIMITS.linkHref),
      away,
    );
    return row;
  });
  const parts: HTMLElement[] = [legend, ...rows];
  if (links.length < COMMUNITY_LIMITS.links) {
    const add = button(words.addLink, 'community-face-link-add', false);
    add.addEventListener('click', () => {
      links.push({ label: '', href: 'https://' });
      drawLinks(editing);
    });
    parts.push(add);
  }
  linksBox.replaceChildren(...parts);
}

/** The links of the editor as a save sends them: half-empty rows go. */
function cleanLinks(links: readonly Link[]): Link[] {
  return links
    .map(({ label, href }) => ({ label: label.trim(), href: href.trim() }))
    .filter(({ label, href }) => label !== '' || href !== '');
}

/** Puts the saved links where the page draws them: text and https addresses only, never markup. */
function paintLinks(links: readonly Link[]): void {
  const box = document.querySelector<HTMLElement>('[data-card="links"]');
  if (box === null) return;
  box.replaceChildren(
    ...links.map(({ label, href }) => {
      const a = make('a', undefined, label);
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.dataset['metric'] = 'community-link';
      return a;
    }),
  );
  box.hidden = links.length === 0;
}

/** The logo's two buttons under the sphere: pick one; take the uploaded one away (only when there is one). */
function drawLogoBar(editing: Editing): void {
  const { logoBar, words, face } = editing;
  if (logoBar === null) return;
  const pickBtn = button(
    editing.sphere?.classList.contains('con-logo') === true ? words.changeLogo : words.uploadLogo,
    'community-face-logo-upload',
    false,
  );
  const file = make('input');
  file.type = 'file';
  file.accept = 'image/png,image/jpeg,image/webp';
  file.hidden = true;
  file.dataset['faceFile'] = '';
  pickBtn.addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const picked = file.files?.[0];
    file.value = '';
    if (picked === undefined) return;
    editing.status.textContent = words.saving;
    void uploadLogo(fetch, face.communityId, picked).then((up) => {
      if (!up.ok) {
        editing.status.textContent =
          up.why === 'type'
            ? words.logoType
            : up.why === 'size'
              ? words.logoSize
              : words.logoFailed;
        return;
      }
      editing.logoKey = up.key;
      editing.status.textContent = '';
      if (editing.sphere !== null) paintLogo(editing.sphere, up.src, face.name);
      drawLogoBar(editing);
    });
  });
  const parts: HTMLElement[] = [pickBtn, file];
  if (editing.logoKey !== null) {
    const away = button(words.removeLogo, 'community-face-logo-remove', false);
    away.addEventListener('click', () => {
      editing.logoKey = null;
      if (editing.sphere !== null) paintMonogram(editing.sphere, face.name);
      drawLogoBar(editing);
    });
    parts.push(away);
  }
  logoBar.replaceChildren(...parts);
}

/** Leaves the editing: the fields go, the texts show again; unsaved, the sphere is put back as it was. */
function end(editing: Editing, opener: HTMLElement, saved: boolean): void {
  for (const control of editing.controls.values()) control.remove();
  for (const label of editing.labels) label.remove();
  for (const el of editing.shown.values()) el.hidden = el.textContent?.trim() === '';
  editing.linksBox.remove();
  // Unsaved, the page's own links come back; saved, `paintLinks` has set them.
  const enlaces = document.querySelector<HTMLElement>('[data-card="links"]');
  if (enlaces !== null) enlaces.hidden = enlaces.childElementCount === 0;
  editing.bar.remove();
  editing.logoBar?.remove();
  if (!saved && editing.sphere !== null) {
    restore(editing.sphere, editing.sphereDrawn, editing.sphereClass);
  }
  opener.hidden = false;
}

async function commit(editing: Editing, opener: HTMLElement): Promise<void> {
  const { face, lang, words, controls } = editing;
  const text = (field: 'does' | 'kind' | 'summary'): string =>
    controls.get(field)?.value.trim() ?? face[field][lang];
  const other: Lang = lang === 'es' ? 'en' : 'es';
  const pair = (field: 'kind' | 'summary') =>
    ({ [lang]: text(field), [other]: face[field][other] }) as {
      es: string;
      en: string;
    };
  const doesNow = controls.has('does') ? text('does') : face.does[lang];
  editing.save.disabled = true;
  editing.status.textContent = words.saving;
  const saved = await saveFace(
    fetch,
    faceSave(face, {
      name: controls.get('name')?.value.trim() ?? face.name,
      links: cleanLinks(editing.links),
      does: { [lang]: doesNow || null, [other]: face.does[other] || null } as {
        es: string | null;
        en: string | null;
      },
      kind: pair('kind'),
      summary: pair('summary'),
      logo: editing.logoKey,
    }),
  );
  if (!saved.ok) {
    editing.status.textContent = saved.problem === 'failed' ? words.failed : words.refused;
    editing.save.disabled = false;
    return;
  }
  // The next load of any page reads the new card, not the minute-old list.
  await refreshCards(fetch);
  const now = saved.face;
  for (const [field, el] of editing.shown) {
    el.textContent = field === 'name' ? now.name : now[field][lang];
  }
  // The name shows wherever the page says it (the path, the heading), and the links as saved.
  for (const el of document.querySelectorAll<HTMLElement>('[data-card="name"]')) {
    el.textContent = now.name;
  }
  renameMenu(now.communityId, now.name);
  paintLinks(now.links);
  if (editing.sphere !== null) {
    if (now.uploaded && now.logo !== null) paintLogo(editing.sphere, now.logo, now.name);
    else if (editing.logoKey !== face.logoKey) {
      // The uploaded logo is gone: the page as it was built shows what the register has.
      window.location.reload();
      return;
    } else if (!drawn(editing.sphere).some((el) => el.tagName !== 'B')) {
      // The sphere wears the initials: they follow the name.
      paintMonogram(editing.sphere, now.name);
    }
  }
  end(editing, opener, true);
  opener.dataset['face'] = JSON.stringify(now);
}

/** Draws the button once the session may; the page's script runs it. */
async function run(): Promise<void> {
  const opener = document.querySelector<HTMLElement>('[data-face-edit]');
  if (opener === null) return;
  const root = document.querySelector<HTMLElement>('[data-community-overlay]');
  const community = opener.dataset['community'];
  if (community === undefined) return;
  const lang: Lang = root?.dataset['locale'] === 'es' ? 'es' : 'en';
  let words: CommunityFaceWords;
  try {
    words = JSON.parse(opener.dataset['words'] ?? '{}') as CommunityFaceWords;
  } catch {
    return;
  }
  let checked = false;
  const check = async (): Promise<void> => {
    if (checked || document.documentElement.getAttribute('data-session') !== 'in') return;
    checked = true;
    const face = await loadFace(fetch, community);
    if (face === null) return;
    opener.hidden = false;
    opener.addEventListener('click', () => {
      // What the page shows may be newer than what was loaded: ask again for the editing.
      void loadFace(fetch, community).then((fresh) => {
        if (fresh !== null) begin(fresh, lang, words, opener);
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
