/**
 * «Editar» on a community's cover (2026-12-04): whoever runs the community
 * turns the head of its page into the same form Ajustes › General has — the
 * same fields in the same order (face-form-dom.ts, from the one list in
 * lib/community-face-fields.ts): name, cities, what it does, kind, summary
 * (each in Spanish and in English), links — and the sphere into a logo
 * picker. Each text has its counter; Guardar waits for a change and for a
 * form with nothing wrong; then it shows at once, for everyone, without a
 * build (the cards' overlay reads the same card). The button is drawn only
 * when the server says the session may (GET /api/community-face); a visitor
 * who may not never sees it, and the till judges every save again. Texts go in
 * as text, never as markup. No framework.
 */

import type { CommunityFaceWords } from '../../i18n/community-face';
import { placesLine, type PlaceId } from '../../lib/communities';
import { changed, problemsOf, saveOf, type FaceProblems } from '../../lib/community-face-fields';
import {
  loadFace,
  refreshCards,
  saveFace,
  uploadLogo,
  type FaceView,
} from '../../lib/community-face-client';
import { renameMenu } from './menu-name';
import { buildForm, formButton, type FaceForm } from './face-form-dom';
import { drawDangerZone, writeToRegister } from './danger-zone';
import { drawn, paintLogo, paintMonogram, restore } from './sphere-logo';

type Link = { label: string; href: string };

interface Editing {
  readonly face: FaceView;
  readonly words: CommunityFaceWords;
  readonly form: FaceForm;
  /** The head's own pieces the form takes the place of, and the form's bar. */
  readonly hidden: readonly HTMLElement[];
  readonly bar: HTMLElement;
  readonly status: HTMLElement;
  readonly save: HTMLButtonElement;
  readonly sphere: HTMLElement | null;
  /** What the sphere drew before the editing, to put back on Cancelar. */
  readonly sphereDrawn: readonly Element[];
  readonly sphereClass: string;
  readonly logoBar: HTMLElement | null;
  /** The key of the logo the cover will wear, as the editor holds it. */
  logoKey: string | null;
}

/** What the page's head draws that the form says again: the kind, the name, the sentences, the cities, the links. */
const HEAD =
  '[data-card="kind"], [data-community-field="name"], [data-community-field="does"], ' +
  '[data-community-field="summary"], .lugar-linea, .acciones-com';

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

/** The status line beside the button, said once and gone after a few seconds. */
function say(opener: HTMLElement, text: string): void {
  opener.parentElement?.querySelector('[data-face-saved]')?.remove();
  const line = make('span', 'cara-estado', text);
  line.setAttribute('role', 'status');
  line.dataset['faceSaved'] = '';
  line.dataset['faceStatus'] = 'saved';
  opener.after(line);
  window.setTimeout(() => line.remove(), 6000);
}

function begin(
  face: FaceView,
  words: CommunityFaceWords,
  locale: string,
  opener: HTMLElement,
): void {
  opener.parentElement?.querySelector('[data-face-saved]')?.remove();
  const sphere = document.querySelector<HTMLElement>('[data-face-sphere]');
  const bar = make('div', 'cara-acciones');
  const save = formButton(words.save, 'community-face-save', true);
  const cancel = formButton(words.cancel, 'community-face-cancel');
  const status = make('span', 'cara-estado');
  status.setAttribute('role', 'status');
  status.dataset['faceStatus'] = 'idle';
  bar.append(save, cancel, status);

  let editing: Editing | null = null;
  let busy = false;
  /** Judges the form: what is wrong, whether Guardar can go; an edit clears the last message. */
  const refresh = (keepStatus = false): void => {
    if (editing === null) return;
    const draft = form.draft();
    const dirty = changed(face, draft);
    const problems: FaceProblems = problemsOf(draft);
    // What is wrong shows once something was touched; Guardar waits for a change and for a clean form.
    form.mark(dirty ? problems : {});
    save.disabled = busy || !dirty || Object.keys(problems).length > 0;
    if (!busy && !keepStatus) {
      status.textContent = '';
      status.dataset['faceStatus'] = 'idle';
    }
  };
  const form = buildForm(face, words, locale, () => refresh());
  // The editing is its own screen in place: a heading says so (not «Portada»), the address says #editar.
  const heading = make('h2', 'cara-titulo', words.editTitle);
  heading.dataset['faceTitle'] = '';
  form.root.prepend(heading);
  form.root.append(bar);
  // At the foot, for an Oracle only, the acts that change the community for everyone.
  void drawDangerZone(form.root, face.communityId, words, opener.dataset['room'] ?? '/', locale);
  document.querySelector<HTMLElement>('.cabeza-com')?.setAttribute('data-face-editing', '');
  if (location.hash !== '#editar') history.replaceState(null, '', '#editar');

  const hidden = [...document.querySelectorAll<HTMLElement>(HEAD)];
  const title = document.querySelector<HTMLElement>('[data-community-field="name"]');
  (title ?? opener).before(form.root);
  for (const el of hidden) el.hidden = true;

  let logoBar: HTMLElement | null = null;
  if (sphere !== null) {
    logoBar = make('div', 'cara-logo-barra');
    sphere.closest('aside')?.append(logoBar);
  }
  editing = {
    face,
    words,
    form,
    hidden,
    bar,
    status,
    save,
    sphere,
    sphereDrawn: sphere === null ? [] : drawn(sphere),
    sphereClass: sphere?.className ?? '',
    logoBar,
    logoKey: face.logoKey,
  };
  const live = editing;
  drawLogoBar(live, () => refresh());
  refresh();
  cancel.addEventListener('click', () => end(live, opener, false));
  save.addEventListener('click', () => {
    busy = true;
    void commit(live, opener, locale).then((done) => {
      busy = false;
      if (!done) refresh(true);
    });
  });
  form.focus();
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
function drawLogoBar(editing: Editing, refresh: () => void): void {
  const { logoBar, words, face, form } = editing;
  if (logoBar === null) return;
  const pickBtn = formButton(
    editing.sphere?.classList.contains('con-logo') === true ? words.changeLogo : words.uploadLogo,
    'community-face-logo-upload',
  );
  const file = make('input');
  file.type = 'file';
  file.accept = 'image/png,image/jpeg,image/webp';
  file.hidden = true;
  file.setAttribute('aria-label', words.logo);
  file.dataset['faceFile'] = '';
  pickBtn.addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const picked = file.files?.[0];
    file.value = '';
    if (picked === undefined) return;
    editing.status.textContent = words.saving;
    editing.status.dataset['faceStatus'] = 'saving';
    void uploadLogo(fetch, face.communityId, picked).then((up) => {
      if (!up.ok) {
        editing.status.textContent =
          up.why === 'type'
            ? words.logoType
            : up.why === 'size'
              ? words.logoSize
              : words.logoFailed;
        editing.status.dataset['faceStatus'] = up.why;
        return;
      }
      editing.logoKey = up.key;
      form.setLogo(up.key);
      if (editing.sphere !== null) paintLogo(editing.sphere, up.src, face.name);
      drawLogoBar(editing, refresh);
      refresh();
    });
  });
  const parts: HTMLElement[] = [pickBtn, file];
  if (editing.logoKey !== null) {
    const away = formButton(words.removeLogo, 'community-face-logo-remove');
    away.addEventListener('click', () => {
      editing.logoKey = null;
      form.setLogo(null);
      if (editing.sphere !== null) paintMonogram(editing.sphere, face.name);
      drawLogoBar(editing, refresh);
      refresh();
    });
    parts.push(away);
  }
  logoBar.replaceChildren(...parts);
}

/** Leaves the editing: the form goes, the head shows again; unsaved, the sphere is put back as it was. */
function end(editing: Editing, opener: HTMLElement, saved: boolean): void {
  editing.form.root.remove();
  document.querySelector<HTMLElement>('.cabeza-com')?.removeAttribute('data-face-editing');
  if (location.hash === '#editar')
    history.replaceState(null, '', location.pathname + location.search);
  for (const el of editing.hidden) el.hidden = el.textContent?.trim() === '';
  // Unsaved, the page's own links come back; saved, `paintLinks` has set them.
  const enlaces = document.querySelector<HTMLElement>('[data-card="links"]');
  if (enlaces !== null) enlaces.hidden = enlaces.childElementCount === 0;
  editing.logoBar?.remove();
  if (!saved && editing.sphere !== null) {
    restore(editing.sphere, editing.sphereDrawn, editing.sphereClass);
  }
  opener.hidden = false;
  opener.focus();
}

/** Writes a text into every element the page marks for it, in the language that element speaks. */
function paintTexts(now: FaceView): void {
  for (const field of ['kind', 'does', 'summary'] as const) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-card="${field}"]`)) {
      const lang = el.dataset['cardLang'];
      if (lang === 'es' || lang === 'en') el.textContent = now[field][lang];
    }
  }
}

/** True when the editing is over (saved); false when it stays open. */
async function commit(editing: Editing, opener: HTMLElement, locale: string): Promise<boolean> {
  const { face, words, form } = editing;
  editing.save.disabled = true;
  editing.status.textContent = words.saving;
  editing.status.dataset['faceStatus'] = 'saving';
  const saved = await saveFace(fetch, saveOf(face, form.draft()));
  if (!saved.ok) {
    editing.status.textContent = saved.problem === 'failed' ? words.failed : words.refused;
    editing.status.dataset['faceStatus'] = saved.problem === 'failed' ? 'failed' : 'refused';
    return false;
  }
  // The next load of any page reads the new card, not the minute-old list.
  await refreshCards(fetch);
  const now = saved.face;
  // An Oracle on the local site: the register's file takes the same fields.
  if (editing.form.root.querySelector('[data-danger-zone]') !== null) await writeToRegister(now);
  paintTexts(now);
  // The name shows wherever the page says it (the path, the heading, the menu and the tab's title).
  const before =
    document.querySelector<HTMLElement>('[data-community-field="name"]')?.textContent ?? '';
  for (const el of document.querySelectorAll<HTMLElement>('[data-card="name"]')) {
    el.textContent = now.name;
  }
  renameMenu(now.communityId, now.name);
  if (before !== '') document.title = document.title.replace(before, () => now.name);
  for (const el of document.querySelectorAll<HTMLElement>('[data-card="places"]')) {
    el.textContent = placesLine(now.places as readonly PlaceId[], locale);
  }
  paintLinks(now.links);
  if (editing.sphere !== null) {
    if (now.uploaded && now.logo !== null) paintLogo(editing.sphere, now.logo, now.name);
    else if (editing.logoKey !== face.logoKey) {
      // The uploaded logo is gone: the page as it was built shows what the register has.
      window.location.reload();
      return true;
    } else if (!drawn(editing.sphere).some((el) => el.tagName !== 'B')) {
      // The sphere wears the initials: they follow the name.
      paintMonogram(editing.sphere, now.name);
    }
  }
  end(editing, opener, true);
  say(opener, words.saved);
  opener.dataset['face'] = JSON.stringify(now);
  return true;
}

/** Draws the button once the session may; the page's script runs it. */
async function run(): Promise<void> {
  const opener = document.querySelector<HTMLElement>('[data-face-edit]');
  if (opener === null) return;
  const root = document.querySelector<HTMLElement>('[data-community-overlay]');
  const community = opener.dataset['community'];
  if (community === undefined) return;
  const locale = root?.dataset['locale'] ?? 'en';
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
    const open = (): void => {
      if (document.querySelector('[data-face-form]') !== null) return;
      // What the page shows may be newer than what was loaded: ask again for the editing.
      void loadFace(fetch, community).then((fresh) => {
        if (fresh !== null) begin(fresh, words, locale, opener);
      });
    };
    opener.addEventListener('click', open);
    // «Editar» elsewhere (the house's room of communities) lands here with #editar: the editing opens at once.
    if (location.hash === '#editar') open();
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
