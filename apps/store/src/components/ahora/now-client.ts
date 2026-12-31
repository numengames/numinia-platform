/**
 * The browser side of «Ahora»: adds the public items and, with a session, your notices to the
 * shared list. Names of people and communities are only ever set as text.
 */
import { loadNotices, markSeen, readSeen } from '../../lib/notices-client';
import type { NoticeRow } from '../../lib/notices-source';
import { safeHref } from '../../lib/safe-href';
import { pageSession } from '../../lib/session-client';
import { addItems, refreshList, type LateItem } from '../piezas/lista-cliente';
import type { PieceIcon } from '../piezas/tipos';

type PublicItem = Omit<LateItem, 'kind' | 'icon'> & { readonly kind: string; readonly of: string };
interface Act {
  readonly id: string;
  readonly label: string;
  readonly href?: string;
  readonly outside?: boolean;
  readonly run?: () => void;
}

/** The kinds this page lists, each with its icon. */
const ICONS: Readonly<Record<string, PieceIcon>> = {
  encounter: 'calendar-blank',
  world: 'planet',
  community: 'users-three',
  request: 'user',
  news: 'scroll',
};

const root = document.querySelector<HTMLElement>('[data-now]');

function start(page: HTMLElement): void {
  const find = (selector: string): HTMLElement | null => page.querySelector<HTMLElement>(selector);
  const list = document.getElementById('now');
  if (!list) return;
  const t = JSON.parse(find('[data-now-words]')?.textContent ?? '{}') as Record<string, string>;
  const word = (key: string): string => t[key] ?? '';
  const locale = page.dataset['locale'] ?? 'es';
  const prefix = page.dataset['prefix'] ?? '';
  const inbox = new URLSearchParams(location.search).get('avisos') === '1';
  const forYou = (): HTMLInputElement | null => page.querySelector('input[value="for-you"]');
  const rowOf = (id: string): Element | null =>
    list.querySelector(`:scope > [data-id="${CSS.escape(id)}"]`);
  let mine = 0;
  let loaded = false;

  const done = (): void => {
    const only = loaded && mine === 0 && forYou()?.checked === true;
    const box = find('[data-now-done]');
    if (box) box.hidden = !only;
    const none = find('[data-list-state="now"][data-when="results"]');
    if (only && none) none.hidden = true;
  };
  list.addEventListener('list:render', () => {
    done();
    // Your notices name people: what you search among them stays out of the address.
    const url = new URL(location.href);
    if (mine === 0 || !url.searchParams.has('q')) return;
    url.searchParams.delete('q');
    history.replaceState(history.state, '', url);
  });

  function add(kind: string, item: LateItem, acts: readonly Act[]): void {
    const mould = page.querySelector<HTMLTemplateElement>('template[data-now-mould]');
    const icon = ICONS[kind];
    if (!mould || !icon) return;
    mould.dataset['pzMould'] = 'now';
    addItems('now', [{ ...item, kind: word(kind), icon }]);
    delete mould.dataset['pzMould'];
    const slot = rowOf(item.id)?.querySelector('.pz-acciones');
    for (const act of acts) {
      const href = safeHref(act.href, location.href);
      if (act.href && !href) continue;
      const made = document.createElement(href ? 'a' : 'button');
      made.className = 'btn btn-fantasma btn-sm';
      made.textContent = act.label;
      made.dataset['metric'] = `now-${act.id}`;
      if (made instanceof HTMLAnchorElement) {
        made.href = href ?? '';
        if (act.outside) {
          made.target = '_blank';
          made.rel = 'noopener noreferrer';
        }
      } else {
        made.type = 'button';
        made.addEventListener('click', () => act.run?.());
      }
      slot?.append(made);
    }
  }

  function dismiss(id: string): void {
    rowOf(id)?.remove();
    mine -= 1;
    refreshList('now');
  }

  const busy = new Set<string>();
  function accept(id: string, request: string, community: string): void {
    if (busy.has(id)) return;
    busy.add(id);
    const status = find('[data-now-status]');
    void import('../../lib/community-requests-client')
      .then(({ decide }) => decide((input, init) => fetch(input, init), request, true, community))
      .catch(() => ({ ok: false }))
      .then(({ ok }) => {
        busy.delete(id);
        if (ok) dismiss(id);
        if (status) status.textContent = word(ok ? 'accepted' : 'acceptFailed');
      });
  }

  function addNotice(notice: NoticeRow): void {
    const local = (href: string): string =>
      href.startsWith('/') && !href.endsWith('.ics') ? `${prefix}${href}` : href;
    const request = notice.id.startsWith('request:');
    const kind = request ? 'request' : notice.kind;
    const said =
      notice.kind === 'encounter'
        ? word('going')
        : notice.kind === 'world'
          ? word('there')
          : word(request ? 'decide' : 'answered');
    const name = `${notice.text.before}${notice.text.subject}${notice.text.after}`;
    const acts: Act[] = [];
    if (notice.href && (notice.kind === 'encounter' || !notice.actions?.length))
      acts.push({ id: 'view', label: word('view'), href: local(notice.href) });
    for (const action of notice.actions ?? []) {
      if (action.id === 'calendar' || action.id === 'enter')
        acts.push({
          id: action.id,
          label: word(action.id),
          href: local(action.href),
          outside: action.id === 'enter',
        });
      else if (action.id === 'later')
        acts.push({ id: 'later', label: word('later'), run: () => dismiss(notice.id) });
      else if ('request' in action)
        acts.push({
          id: 'accept',
          label: word('accept'),
          run: () => accept(notice.id, action.request, action.community),
        });
    }
    add(
      kind,
      {
        id: notice.id,
        name,
        href: notice.href ? local(notice.href) : undefined,
        text: said,
        mark: 'for-you',
        mine: true,
        filters: ['for-you', notice.kind],
        search: `${name} ${said}`,
        cells: { kind: word(kind), date: { text: notice.when, sort: Date.parse(notice.at) } },
      },
      acts,
    );
    // The row says why it is yours under its name.
    const line = document.createElement('small');
    line.className = 'now-said';
    line.textContent = said;
    rowOf(notice.id)?.querySelector('.pz-titulo')?.append(line);
    mine += 1;
  }

  const happening: Promise<{ items: PublicItem[]; complete: boolean } | null> = fetch(
    `/api/now?locale=${locale}`,
  )
    .then(async (response) =>
      response.ok ? ((await response.json()) as { items: PublicItem[]; complete: boolean }) : null,
    )
    .catch(() => null);

  const storage = ((): Storage | null => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();

  function showInbox(): void {
    const only = forYou();
    if (only && !only.checked) {
      only.disabled = false;
      only.checked = true;
      only.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const params = new URLSearchParams(location.search);
    if (!params.has('view')) page.querySelector<HTMLButtonElement>('[data-layout="list"]')?.click();
    if (!params.has('sort')) page.querySelector<HTMLButtonElement>('[data-order="-date"]')?.click();
    done();
  }

  async function fill(signedIn: boolean): Promise<void> {
    const notices = signedIn
      ? await loadNotices((input, init) => fetch(input, init), locale, readSeen(storage))
      : null;
    const told = new Set<string>();
    if (notices?.ok) {
      for (const notice of notices.answer.notices) {
        addNotice(notice);
        const [kind, of] = notice.id.split(':');
        told.add(`${kind}:${of}`);
      }
      // Seen is what the inbox showed you; on the front page the dot still says there is more.
      if (inbox) markSeen(storage, notices.answer.notices);
      document.dispatchEvent(
        new CustomEvent('numinia:notices-seen', { detail: !inbox && notices.answer.unseen > 0 }),
      );
    }

    const now = await happening;
    const failed = find('[data-now-failed]');
    if (failed) failed.hidden = !((notices && !notices.ok) || !now);
    for (const item of now?.items ?? []) {
      if (told.has(`${item.kind}:${item.of}`)) continue;
      const acts: Act[] = item.href
        ? [{ id: 'view', label: word(item.kind === 'world' ? 'enter' : 'view'), href: item.href }]
        : [];
      // Its mould is already of its kind.
      const { kind, of: _of, ...rest } = item;
      add(kind, { ...rest, filters: [kind] }, acts);
    }
    const quiet = find('[data-now-quiet]');
    if (quiet)
      quiet.hidden =
        inbox ||
        mine > 0 ||
        !now?.complete ||
        now.items.some((item) => item.kind === 'encounter' || item.kind === 'world');
    loaded = notices === null || notices.ok;
    refreshList('now');
    if (inbox && signedIn) showInbox();
  }

  // The column words: what you can do, and «notice» instead of «what is happening» in the inbox.
  const head = [...page.querySelectorAll<HTMLElement>('[data-list-head="#now"] > *')];
  const acting = head.at(-1);
  if (acting) acting.textContent = word('actions');
  if (inbox) {
    for (const cell of head) {
      const label = [cell, ...cell.querySelectorAll('*')].find(
        (node) => node.childElementCount === 0 && node.textContent?.trim() === word('item'),
      );
      if (label) label.textContent = word('notice');
    }
    const phrase = find('[data-cab-phrase]');
    if (phrase) phrase.textContent = word('yours');
    const settings = find('[data-now-settings]');
    if (settings) settings.hidden = false;
  }

  find('[data-now-retry]')?.addEventListener('click', () => location.reload());

  let started = false;
  pageSession().subscribe((session) => {
    if (started || (session.status !== 'in' && session.status !== 'out')) return;
    started = true;
    if (session.status === 'in') {
      rowOf('welcome')?.remove();
      void fill(true);
      return;
    }
    if (inbox) {
      const door = find('[data-now-door]');
      const body = find('[data-now-body]');
      const bar = find('[data-list-toolbar="now"]');
      if (door) door.hidden = false;
      if (body) body.hidden = true;
      if (bar) bar.style.display = 'none';
      return;
    }
    void fill(false);
  });
}

if (root) start(root);
