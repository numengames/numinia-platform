/**
 * The «zona delicada» at the foot of a community's cover editor (2026-12-09,
 * Pablo: «como las que salen en rojo en GitHub»): one red frame with the acts
 * that change the community for everyone — its visibility (published or
 * prepared) and its deletion, which asks for the community's id typed again.
 * Drawn only when /api/admin/community-file answers the card, that is, for an
 * Oracle on the local site that writes the register's files; everyone else,
 * and every built site, gets no zone at all. No framework; text goes in as
 * text, never as markup.
 */

import type { CommunityFaceWords } from '../../i18n/community-face';

const API = '/api/admin/community-file';

interface Card {
  readonly id: string;
  readonly name: string;
  readonly published: boolean;
  readonly founder: boolean;
  readonly encounters: number;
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
  const response = await fetch(API, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null);
  const answer = (await response?.json().catch(() => null)) as { ok?: boolean } | null;
  return response?.ok === true && answer?.ok === true;
}

/** Opens the dialog that asks for the id before deleting; it removes itself once closed. */
function askToDelete(found: Card, words: CommunityFaceWords, room: string): void {
  const dialog = make('dialog', 'zona-dialogo');
  dialog.dataset['dangerDialog'] = '';
  const form = make('form');
  form.method = 'dialog';
  const title = make('h2', undefined, words.deleteAsk.replace('{name}', found.name));
  title.id = 'zona-dialogo-titulo';
  dialog.setAttribute('aria-labelledby', title.id);
  const text = make('p', undefined, words.deleteText.replace('{n}', String(found.encounters)));
  const label = make('label');
  const input = make('input');
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.dataset['dangerConfirmInput'] = '';
  label.append(sentence(words.deleteType, 'id', found.id), input);
  const status = make('p', 'zona-estado');
  status.setAttribute('role', 'status');
  status.hidden = true;
  const go = danger(words.deleteConfirm, 'community-danger-delete-confirm');
  go.type = 'submit';
  go.disabled = true;
  const cancel = make('button', 'btn btn-fantasma', words.cancel);
  cancel.type = 'button';
  cancel.dataset['metric'] = 'community-danger-delete-cancel';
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
    status.textContent = words.deleting;
    void send('DELETE', { id: found.id, confirm: found.id }).then((done) => {
      if (done) {
        // The community is gone: back to the house's room of communities.
        window.location.assign(room);
        return;
      }
      status.textContent = words.deleteFailed;
      cancel.disabled = false;
      go.disabled = false;
    });
  });
  dialog.showModal();
  input.focus();
}

/**
 * Appends the zone to `host` when the session may write the register;
 * `room` is where a deletion leaves the Oracle (the house's communities).
 */
export async function drawDangerZone(
  host: HTMLElement,
  community: string,
  words: CommunityFaceWords,
  room: string,
): Promise<void> {
  const found = await card(community);
  if (found === null || !host.isConnected) return;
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
    void send('PATCH', { id: found.id, published: !published }).then((done) => {
      flip.disabled = false;
      if (!done) {
        status.textContent = words.failed;
        status.hidden = false;
        return;
      }
      published = !published;
      paint();
    });
  });
  visibility.append(visibilityWords, flip);

  // Deletion: the card and its encounters leave the register.
  const removal = make('div', 'zona-fila');
  const removalWords = make('div');
  removalWords.append(
    make('strong', undefined, words.deleteTitle),
    make('p', undefined, words.deleteText.replace('{n}', String(found.encounters))),
  );
  const remove = danger(words.deleteButton, 'community-danger-delete');
  remove.addEventListener('click', () => askToDelete(found, words, room));
  removal.append(removalWords, remove);

  if (found.founder) {
    // The founder of the city is never hidden nor deleted: the zone says so and offers nothing.
    flip.disabled = true;
    remove.disabled = true;
    const locked = make('p', undefined, words.founderLocked);
    zone.insertBefore(locked, frame);
  }
  frame.append(visibility, removal);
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
