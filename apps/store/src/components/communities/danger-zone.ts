/**
 * The «zona delicada» at the foot of a community's cover editor (2026-12-09,
 * Pablo: «como las que salen en rojo en GitHub»): one red frame with the acts
 * that change the community for everyone — its visibility (published or
 * prepared) and its closing (D-131): three phases, a trash of TRASH_DAYS days
 * that can be undone, then the erasing, then the books. Closing opens a stepper
 * (closure-stepper.ts) that walks the timeline before asking for the community's
 * id typed again; in the trash the zone says when it is erased and
 * offers «Recuperar»; once erased it offers «Retirar del registro».
 * Drawn only when /api/admin/community-file answers the card, that is, for an
 * Oracle on the local site that writes the register's files; everyone else,
 * and every built site, gets no zone at all. No framework; text goes in as
 * text, never as markup.
 */

import type { CommunityFaceWords } from '../../i18n/community-face';
import { dayWords, euroWords, withTerms, type ClosureCard } from '../../lib/community-closure';
import { openClosureStepper } from './closure-stepper';

const API = '/api/admin/community-file';

interface Card {
  readonly id: string;
  readonly name: string;
  readonly published: boolean;
  readonly founder: boolean;
  readonly encounters: number;
  /** Whether the till could say where the closure stands. */
  readonly till: boolean;
  /** Null while the community is open. */
  readonly closure: ClosureCard | null;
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

function danger(text: string, metric: string): HTMLButtonElement {
  const button = make('button', 'zona-peligro', text);
  button.type = 'button';
  button.dataset['metric'] = metric;
  return button;
}

/** Writes `{key}` of a sentence as text, the value inside a `<code>`. */
function sentence(line: string, key: string, value: string): HTMLElement {
  const p = make('p');
  const [before = '', after = ''] = line.split(`{${key}}`);
  p.append(before, make('code', undefined, value), after);
  return p;
}

async function card(id: string): Promise<Card | null> {
  const response = await fetch(`${API}?id=${encodeURIComponent(id)}`, {
    headers: { accept: 'application/json' },
  }).catch(() => null);
  if (!response?.ok) return null;
  const answer = (await response.json().catch(() => null)) as (Card & { ok?: boolean }) | null;
  return answer?.ok === true ? answer : null;
}

async function send(method: 'PATCH' | 'DELETE', body: unknown): Promise<boolean> {
  return (await sendWhy(method, body)) === 'ok';
}

/** The same ask, saying why it was refused when the house's gate said so: `owner` (D-133) or any other. */
async function sendWhy(
  method: 'PATCH' | 'DELETE',
  body: unknown,
): Promise<'ok' | 'owner' | 'failed'> {
  const response = await fetch(API, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null);
  const answer = (await response?.json().catch(() => null)) as {
    ok?: boolean;
    problem?: string;
  } | null;
  if (response?.ok === true && answer?.ok === true) return 'ok';
  return answer?.problem === 'owner' ? 'owner' : 'failed';
}

/**
 * Opens the dialog that asks for the id before removing an erased community from the register;
 * it removes itself once removed. `then` runs when the act is done. (Closing has its own, longer
 * dialog: the stepper of `closure-stepper.ts`.)
 */
function askToRemove(found: Card, words: CommunityFaceWords, then: () => void): void {
  const dialog = make('dialog', 'zona-dialogo');
  dialog.dataset['dangerDialog'] = '';
  const form = make('form');
  form.method = 'dialog';
  const title = make('h2', undefined, words.removeAsk.replace('{name}', found.name));
  title.id = 'zona-dialogo-titulo';
  dialog.setAttribute('aria-labelledby', title.id);
  const text = make('p', undefined, words.removeText.replace('{n}', String(found.encounters)));
  const label = make('label');
  const input = make('input');
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.dataset['dangerConfirmInput'] = '';
  label.append(sentence(words.closeType, 'id', found.id), input);
  const status = make('p', 'zona-estado');
  status.setAttribute('role', 'status');
  status.hidden = true;
  const go = danger(words.removeConfirm, 'community-danger-remove-confirm');
  go.type = 'submit';
  go.disabled = true;
  const cancel = make('button', 'btn btn-fantasma', words.cancel);
  cancel.type = 'button';
  cancel.dataset['metric'] = 'community-danger-remove-cancel';
  const buttons = make('div', 'zona-dialogo-botones');
  buttons.append(go, cancel);
  form.append(title, text, label, status, buttons);
  dialog.append(form);
  document.body.append(dialog);

  input.addEventListener('input', () => {
    go.disabled = input.value.trim() !== found.id;
  });
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (input.value.trim() !== found.id) return;
    go.disabled = true;
    cancel.disabled = true;
    status.hidden = false;
    status.textContent = words.removing;
    void send('DELETE', { id: found.id, confirm: found.id, remove: true }).then((done) => {
      if (done) {
        dialog.close();
        then();
        return;
      }
      status.textContent = words.removeFailed;
      cancel.disabled = false;
      go.disabled = false;
    });
  });
  dialog.showModal();
  input.focus();
}

/** The closing's row: the three phases and the button; or, in the trash, the date and «Recuperar»; or, erased, «Retirar». */
function closingRow(
  found: Card,
  words: CommunityFaceWords,
  locale: string,
  room: string,
  redraw: () => void,
): { row: HTMLElement; buttons: HTMLButtonElement[] } {
  const row = make('div', 'zona-fila');
  const text = make('div');
  const buttons: HTMLButtonElement[] = [];
  const status = make('p', 'zona-estado');
  status.setAttribute('role', 'status');
  status.hidden = true;
  const closure = found.closure;

  if (closure === null) {
    const phases = make('ol', 'zona-fases');
    for (const line of [words.closePhase1, words.closePhase2, words.closePhase3]) {
      phases.append(make('li', undefined, withTerms(line)));
    }
    text.append(
      make('strong', undefined, words.closeTitle),
      make('p', undefined, words.closeText),
      phases,
      make('p', 'zona-por-confirmar', words.closeToConfirm),
    );
    if (!found.till) text.append(make('p', 'zona-estado', words.closeNoTill));
    const close = danger(words.closeButton, 'community-danger-close');
    close.disabled = !found.till;
    close.addEventListener('click', () => {
      // The steps come first: what happens as time goes on, and only then the id.
      void openClosureStepper({
        id: found.id,
        name: found.name,
        words,
        locale,
        close: () => send('DELETE', { id: found.id, confirm: found.id }),
        done: redraw,
      });
    });
    buttons.push(close);
    row.append(text, close);
  } else if (closure.state === 'trash') {
    text.append(
      make('strong', undefined, words.trashTitle),
      make(
        'p',
        undefined,
        words.trashText.replace('{date}', dayWords(closure.restoreUntil, locale)),
      ),
      status,
    );
    const restore = danger(words.restoreButton, 'community-danger-restore');
    restore.addEventListener('click', () => {
      restore.disabled = true;
      status.hidden = false;
      status.textContent = words.restoring;
      void send('PATCH', { id: found.id, action: 'restore' }).then((done) => {
        if (done) {
          redraw();
          return;
        }
        status.textContent = words.restoreFailed;
        restore.disabled = false;
      });
    });
    buttons.push(restore);
    row.append(text, restore);
  } else if (closure.state === 'due') {
    text.append(
      make('strong', undefined, words.trashTitle),
      make(
        'p',
        undefined,
        words.trashDue.replace('{date}', dayWords(closure.restoreUntil, locale)),
      ),
    );
    row.append(text);
  } else {
    text.append(
      make('strong', undefined, words.purgedTitle),
      make(
        'p',
        undefined,
        words.purgedText.replace(
          '{date}',
          closure.booksLockedUntil === null ? '—' : dayWords(closure.booksLockedUntil, locale),
        ),
      ),
    );
    if (closure.refundDueCents > 0) {
      text.append(
        make(
          'p',
          undefined,
          words.purgedRefund.replace('{amount}', euroWords(closure.refundDueCents, locale)),
        ),
      );
    }
    text.append(
      make('strong', 'zona-aparte', words.removeTitle),
      make('p', undefined, words.removeText.replace('{n}', String(found.encounters))),
    );
    const remove = danger(words.removeButton, 'community-danger-remove');
    // The card leaves the register: back to the house's room of communities.
    remove.addEventListener('click', () =>
      askToRemove(found, words, () => window.location.assign(room)),
    );
    buttons.push(remove);
    row.append(text, remove);
  }
  return { row, buttons };
}

/**
 * Appends the zone to `host` when the session may write the register; `room` is where
 * «Retirar del registro» leaves the Oracle (the house's communities), `locale` the language of
 * the dates. Closing, recovering and the visibility redraw the zone in place.
 * `closed` is the communities list's form, for a community with no page of its own: the zone is
 * drawn only while it is closed, and `closed` runs after the act instead of redrawing.
 */
export async function drawDangerZone(
  host: HTMLElement,
  community: string,
  words: CommunityFaceWords,
  room: string,
  locale = 'es',
  closed?: () => void,
): Promise<void> {
  const found = await card(community);
  if (found === null || !host.isConnected) return;
  if (closed !== undefined && found.closure === null) return;
  const zone = make('section', 'zona-delicada');
  zone.dataset['dangerZone'] = '';
  zone.setAttribute('aria-labelledby', 'zona-delicada-titulo');
  const heading = make('h3', undefined, words.dangerTitle);
  heading.id = 'zona-delicada-titulo';
  const frame = make('div', 'zona-marco');
  zone.append(heading, make('p', undefined, words.dangerIntro), frame);

  // Visibility: published ⇄ prepared, one line of the card.
  let published = found.published;
  const visibility = make('div', 'zona-fila');
  const visibilityWords = make('div');
  const visibilityState = make('p');
  visibilityWords.append(make('strong', undefined, words.visibilityTitle), visibilityState);
  const flip = danger('', 'community-danger-visibility');
  const status = make('p', 'zona-estado');
  status.setAttribute('role', 'status');
  status.hidden = true;
  visibilityWords.append(status);
  const paint = (): void => {
    visibilityState.textContent = published ? words.visibilityPublished : words.visibilityPrepared;
    flip.textContent = published ? words.unpublish : words.publish;
  };
  paint();
  flip.addEventListener('click', () => {
    flip.disabled = true;
    status.hidden = true;
    void sendWhy('PATCH', { id: found.id, published: !published }).then((done) => {
      flip.disabled = false;
      if (done !== 'ok') {
        status.textContent = done === 'owner' ? words.needsOwner : words.failed;
        status.hidden = false;
        return;
      }
      published = !published;
      paint();
    });
  });
  visibility.append(visibilityWords, flip);

  // Closing: the trash, the erasing and the books; or its state.
  const redraw = (): void => {
    if (closed !== undefined) return closed();
    zone.remove();
    void drawDangerZone(host, community, words, room, locale);
  };
  const closing = closingRow(found, words, locale, room, redraw);

  // A closed community's page stays off: its visibility is not the Oracle's to flip.
  if (found.closure !== null) flip.disabled = true;
  if (found.founder) {
    // The founder of the city is never hidden nor closed: the zone says so and offers nothing.
    flip.disabled = true;
    for (const button of closing.buttons) button.disabled = true;
    const locked = make('p', undefined, words.founderLocked);
    zone.insertBefore(locked, frame);
  }
  frame.append(visibility, closing.row);
  host.append(zone);
}

/**
 * On the local site an Oracle's register is its files: a saved cover writes
 * its card's fields into `<id>.md` too, as the house's room did before its
 * «Editar» led here, so the edit outlives a restart and ships in the next PR.
 * Does nothing (false) where the register cannot be written.
 */
export async function writeToRegister(face: {
  readonly communityId: string;
  readonly name: string;
  readonly places: readonly string[];
  readonly kind: { readonly es: string; readonly en: string };
  readonly summary: { readonly es: string; readonly en: string };
  readonly links: readonly { readonly label: string; readonly href: string }[];
}): Promise<boolean> {
  const found = await card(face.communityId);
  if (found === null) return false;
  const response = await fetch(API, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      id: face.communityId,
      create: false,
      name: face.name,
      kind: face.kind,
      places: face.places,
      summary: face.summary,
      links: face.links,
      published: found.published,
    }),
  }).catch(() => null);
  return response?.ok === true;
}
