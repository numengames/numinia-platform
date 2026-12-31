/**
 * The browser's side of the balance screen: what became of a payment (asked to
 * the till, never read off the address), opening Stripe in a new tab, the file
 * of what is on screen and the charts of another period.
 */
import { ORGANIZATION_PERMISSION_LABELS, type SupportedLocale } from '@numinia/domain';
import {
  checkoutTarget,
  confirmedBalance,
  needsSentence,
  readProblem,
  readResult,
  readStatement,
  vueltaParams,
  type PostResult,
} from '../../lib/accounts';
import {
  isAsk,
  noteMessage,
  readNote,
  returnWithoutPayment,
  VOLVER_ASK,
  VOLVER_CHANNEL,
  volverParam,
  type VolverNote,
} from '../../lib/saldo-return';
import { csvFileName, csvText, type CsvHeader, type CsvRow } from '../../lib/saldo-view';
import type { ListToolbarElement } from '../../scripts/list-toolbar';
import type { SaldoMessages } from '../../i18n/saldo';

type Words = Readonly<
  Record<
    | 'doneText'
    | 'checking'
    | 'done'
    | 'waiting'
    | 'waitingText'
    | 'waitingLong'
    | 'cancelled'
    | 'cancelledText'
    | 'missing'
    | 'missingText'
    | 'unsure'
    | 'unsureText'
    | 'failed'
    | 'opened'
    | 'thenThere'
    | 'blocked'
    | 'notConfigured',
    string
  >
> & { readonly problems: SaldoMessages['problems'] };

/** How many times the page asks again while Stripe has not confirmed, and how far apart. */
const RETRIES = 6;
const RETRY_MS = 5_000;

function readJson<T>(root: ParentNode, selector: string): T | null {
  const text = root.querySelector(selector)?.textContent;
  return text ? (JSON.parse(text) as T) : null;
}

/** One action of /api/saldo; null when it did not answer. */
async function post(body: Readonly<Record<string, unknown>>): Promise<PostResult | null> {
  try {
    const response = await fetch('/api/saldo', {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json: unknown = await response.json().catch(() => null);
    return response.ok ? readResult(json) : null;
  } catch {
    return null;
  }
}

function refusal(words: Words, problems: readonly string[], locale: SupportedLocale): string {
  const { key, act, holders } = readProblem(problems);
  if (key === 'notConfigured') return words.notConfigured;
  if (key === 'needs' && act !== undefined) {
    return needsSentence(
      words.problems,
      ORGANIZATION_PERMISSION_LABELS[act][locale],
      holders ?? null,
    );
  }
  return words.problems[key === 'needs' ? 'other' : key];
}

/** Back from Stripe: the notice says only what the till answered about that payment. */
function mountReturn(sheet: HTMLElement, words: Words): void {
  const box = sheet.querySelector<HTMLElement>('[data-balance-return]');
  if (!box) return;
  let note: VolverNote | null = null;
  let paidFor: string | null = null;
  const resume = box.querySelector<HTMLAnchorElement>('[data-return-resume]');
  const offerResume = (): void => {
    if (!resume || paidFor === null || note?.org !== paidFor || note.back === null) return;
    resume.href = note.back;
    resume.hidden = false;
  };
  if (typeof BroadcastChannel !== 'undefined') {
    // The tab the payment started from knows which page was left half done.
    const channel = new BroadcastChannel(VOLVER_CHANNEL);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      note ??= readNote(event.data);
      offerResume();
    };
    channel.postMessage(VOLVER_ASK);
  }
  const tell = (state: string, title: string, text: string): void => {
    box.dataset.balanceReturn = state;
    const head = box.querySelector('[data-return-title]');
    const line = box.querySelector('[data-return-text]');
    if (head) head.textContent = title;
    if (line) line.textContent = text;
    const write = box.querySelector<HTMLElement>('[data-return-write]');
    if (write) write.hidden = state !== 'missing';
  };
  const { sessionId, cancelled } = vueltaParams(location.search);
  // Without a payment to ask about, only the till's own cancel address says
  // something; with one, what the till answers wins over the address.
  if (sessionId === null) {
    return returnWithoutPayment(cancelled) === 'cancelled'
      ? tell('cancelled', words.cancelled, words.cancelledText)
      : tell('unsure', words.unsure, words.unsureText);
  }

  const ask = async (left: number): Promise<void> => {
    const result = await post({ action: 'confirm', sessionId });
    if (result === null) return tell('unsure', words.unsure, words.unsureText);
    if (!result.ok) return tell('missing', words.missing, words.missingText);
    const account = result['accountId'];
    if (typeof account === 'string' && account !== sheet.dataset.account) {
      // It was for another of your accounts: that one's own balance tells it.
      const url = new URL(sheet.dataset.base ?? '/saldo/', location.origin);
      if (account !== sheet.dataset.personal) url.searchParams.set('org', account);
      url.searchParams.set('session_id', sessionId);
      return location.replace(url);
    }
    if (result['state'] === 'paid') {
      const balance = confirmedBalance(result);
      const [arrived] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
      // The page was drawn before the money was written: draw it again, once.
      if (
        balance !== null &&
        String(balance) !== sheet.dataset.cents &&
        arrived?.type !== 'reload'
      ) {
        return location.reload();
      }
      tell('done', words.done, words.doneText);
      paidFor = sheet.dataset.account ?? null;
      return offerResume();
    }
    if (result['state'] === 'expired')
      return tell('cancelled', words.cancelled, words.cancelledText);
    tell('waiting', words.waiting, left > 0 ? words.waitingText : words.waitingLong);
    if (left > 0) setTimeout(() => void ask(left - 1), RETRY_MS);
  };
  void ask(RETRIES);
}

/** Adding balance: Stripe opens in a tab of its own, as it always did. */
function mountAdd(sheet: HTMLElement, words: Words): void {
  const box = sheet.querySelector<HTMLElement>('[data-balance-add]');
  const button = box?.querySelector<HTMLButtonElement>('[data-balance-pay]');
  if (!box || !button) return;
  const account = sheet.dataset.account ?? '';
  const locale = (sheet.dataset.locale ?? 'en') as SupportedLocale;
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(VOLVER_CHANNEL);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (isAsk(event.data))
        channel.postMessage(noteMessage(account, volverParam(location.search)));
    };
  }
  const status = box.querySelector<HTMLElement>('[data-balance-status]');
  const link = box.querySelector<HTMLAnchorElement>('[data-balance-open]');
  const say = (text: string): void => {
    if (status) status.textContent = text;
  };
  button.addEventListener('click', () => {
    const amount = box.querySelector<HTMLInputElement>('input[name="amount"]:checked')?.value;
    if (!amount) return;
    // Opened on the click itself, so the browser allows it; sent to Stripe below.
    const tab = window.open('about:blank', '_blank');
    if (tab) tab.opener = null;
    button.disabled = true;
    if (link) link.hidden = true;
    say('');
    void post({ action: 'topup', accountId: account, amount, locale }).then((result) => {
      button.disabled = false;
      const url = result?.ok ? checkoutTarget(result['url'], location.origin) : null;
      if (url === null) {
        tab?.close();
        return say(
          result !== null && !result.ok ? refusal(words, result.problems, locale) : words.failed,
        );
      }
      if (tab === null || tab.closed) {
        if (link) {
          link.href = url;
          link.hidden = false;
        }
        return say(words.blocked);
      }
      tab.location.href = url;
      say(`${words.opened}. ${words.thenThere}`);
    });
  });
}

function mountList(sheet: HTMLElement): void {
  const list = document.getElementById('movimientos');
  const bar = document.querySelector<ListToolbarElement>('[data-list-toolbar="movimientos"]');
  const panel = sheet.querySelector<HTMLElement>('[data-list-panel="movimientos"]');
  if (!list || !bar) return;

  const follow = (): void => {
    const filters = new URLSearchParams(location.search).getAll('filter');
    const kinds = filters.filter((id) => !/^(?:d7|d30|m12|w-.*)$/.test(id));
    // Only top-ups on screen: their invoice and VAT stand where the detail and the balance were.
    list
      .closest('.pz-marco')
      ?.toggleAttribute('data-topups', kinds.length === 1 && kinds[0] === 'topup');
    const range = filters.includes('m12')
      ? '12m'
      : filters.includes('d7') && !filters.includes('d30')
        ? '7d'
        : '30d';
    if (!panel || panel.hidden || panel.dataset.range === range) return;
    panel.dataset.range = range;
    panel.setAttribute('aria-busy', 'true');
    void fetch(location.href, { headers: { accept: 'text/html' } })
      .then((response) => (response.ok ? response.text() : null))
      .then((html) => {
        if (panel.dataset.range !== range) return;
        const fresh =
          html === null
            ? null
            : new DOMParser().parseFromString(html, 'text/html').querySelector('[data-charts]');
        if (fresh) panel.replaceChildren(document.adoptNode(fresh));
        else delete panel.dataset.range;
      })
      .catch(() => delete panel.dataset.range)
      .finally(() => panel.removeAttribute('aria-busy'));
  };
  list.addEventListener('list:render', follow);
  follow();

  sheet.querySelector('[data-balance-download]')?.addEventListener('click', () => {
    const data = readJson<{ header: CsvHeader; rows: Record<string, CsvRow> }>(
      sheet,
      '[data-balance-sheet]',
    );
    if (!data) return;
    const rows = [...list.children].flatMap((row) => {
      const found =
        row instanceof HTMLElement && !row.hidden ? data.rows[row.dataset.id ?? ''] : undefined;
      return found ? [found] : [];
    });
    const url = URL.createObjectURL(
      new Blob([csvText(data.header, rows)], { type: 'text/csv;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = csvFileName(new Date());
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  });

  // A payment made in another tab: coming back draws the balance again if it moved.
  window.addEventListener('focus', () => {
    const query = new URLSearchParams({ cuenta: sheet.dataset.account ?? '', rango: '30d' });
    void fetch(`/api/saldo/statement?${query.toString()}`, {
      headers: { accept: 'application/json' },
    })
      .then(async (response) => (response.ok ? readStatement(await response.json()) : null))
      .then((statement) => {
        if (statement !== null && String(statement.balanceCents) !== sheet.dataset.cents)
          location.reload();
      })
      .catch(() => undefined);
  });
}

export function mountBalance(): void {
  const sheet = document.querySelector<HTMLElement>('[data-balance]');
  const words = sheet ? readJson<Words>(sheet, '[data-balance-words]') : null;
  if (!sheet || !words) return;
  mountReturn(sheet, words);
  mountAdd(sheet, words);
  mountList(sheet);
}
