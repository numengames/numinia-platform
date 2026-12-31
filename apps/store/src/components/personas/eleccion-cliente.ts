/**
 * The browser's side of Eleccion.astro and of the one-press acts of a record page (take a person
 * out, switch an agent). The same calls the members screen and the census make: the till and the
 * census decide on every write, and an act that asks for a fresh signature gets one.
 */
import { ORGANIZATION_PERMISSION_LABELS, type SupportedLocale } from '@numinia/domain';
import { needsSentence, readProblem, readResult, type PostResult } from '../../lib/accounts';
import { changeBody, failureOf, refusalOf, type Change } from '../../lib/panel-agentes';
import type { ActTarget, ActWords, RecordAct } from './eleccion-palabras';

/** Why it did not happen, in words; null when it did. */
type Outcome = string | null;
interface Answered {
  readonly status: number;
  readonly json: unknown;
}

const HEADERS = { accept: 'application/json', 'content-type': 'application/json' };

async function send(
  method: 'POST' | 'PATCH',
  url: string,
  body: Readonly<Record<string, unknown>>,
): Promise<Answered | null> {
  try {
    const response = await fetch(url, { method, headers: HEADERS, body: JSON.stringify(body) });
    return { status: response.status, json: await response.json().catch(() => null) };
  } catch {
    return null;
  }
}

function inWords(problems: readonly string[], words: ActWords, locale: SupportedLocale): string {
  const { key, act, holders } = readProblem(problems);
  if (key === 'needs' && act !== undefined) {
    const label = ORGANIZATION_PERMISSION_LABELS[act][locale];
    return needsSentence(words.problems, label, holders ?? null);
  }
  return key === 'notConfigured' || key === 'needs' ? words.problems.other : words.problems[key];
}

/** What the till said of one act: `{ result: { ok, problems } }` under a 200; null is no answer. */
const resultOf = (answer: Answered | null): PostResult | null =>
  answer?.status === 200 ? readResult(answer.json) : null;

async function changeMember(
  act: Readonly<Record<string, unknown>>,
  you: string,
  words: ActWords,
  locale: SupportedLocale,
  say: (text: string) => void,
): Promise<Outcome> {
  let result = resultOf(await send('POST', '/api/saldo', act));
  if (result?.ok === false && readProblem(result.problems).key === 'freshSignature') {
    say(words.sign);
    const { signAct } = await import('../saldo/wallet-signature');
    const signed = await signAct(act, locale, you);
    if (!signed.ok) {
      if (signed.problem === 'no-wallet') return words.noWallet;
      if (signed.problem === 'other-wallet') return words.otherWallet;
      if (signed.problem === 'declined') return words.declined;
      return signed.problems ? inWords(signed.problems, words, locale) : words.tillFailed;
    }
    result = resultOf(await send('POST', '/api/saldo', { ...act, fresh: signed.proof }));
  }
  if (result === null) return words.tillFailed;
  return result.ok ? null : inWords(result.problems, words, locale);
}

async function changeAgent(
  target: Extract<ActTarget, { kind: 'agent' }>,
  change: Change,
  words: ActWords,
  locale: SupportedLocale,
): Promise<Outcome> {
  const body = changeBody(target.org, target.agent, change);
  const answer = await send('PATCH', '/api/saldo/agents', body);
  if (answer === null) return words.agents.failed;
  if (answer.status === 200) return null;
  const failure = failureOf(answer.status, answer.json);
  if (failure.kind !== 'refused') return words.agents[failure.kind];
  const refusal = refusalOf(failure.problems);
  return refusal.kind === 'agent'
    ? words.agents[refusal.problem]
    : inWords(failure.problems, words, locale);
}

/** The census's own flow: an Oracle act comes back with the lines the owner's wallet signs. */
async function changeRank(
  wallet: string,
  rank: string,
  words: ActWords,
  say: (text: string) => void,
): Promise<Outcome> {
  let answer = await send('POST', '/api/admin/census', { wallet, rank });
  if (answer?.status === 428) {
    const { sign } = (answer.json ?? {}) as { sign?: { message: string; token: string } };
    if (!sign) return words.failed;
    say(words.sign);
    const { signLines } = await import('../saldo/wallet-signature');
    const signed = await signLines(sign);
    if (!signed.ok) return words.failed;
    answer = await send('POST', '/api/admin/census', { wallet, rank, fresh: signed.proof });
  }
  return answer?.status === 200 ? null : words.failed;
}

/** Back to the record, read again. */
function again(): void {
  history.replaceState(history.state, '', location.pathname + location.search);
  location.reload();
}

function wire(root: HTMLElement): void {
  const target = JSON.parse(root.dataset.target ?? '{}') as ActTarget;
  const words = JSON.parse(root.dataset.words ?? '{}') as ActWords;
  const locale = root.dataset.locale as SupportedLocale;
  const several = root.dataset.eleccion === 'several';
  const cards = [...root.querySelectorAll<HTMLElement>('[data-choice]')];
  const none = cards.find((card) => card.dataset.choice === '');
  const save = root.querySelector<HTMLButtonElement>('[data-choice-save]');
  const problem = root.querySelector<HTMLElement>('[data-choice-problem]');
  const pressOf = (card: HTMLElement): HTMLButtonElement | null =>
    card.querySelector<HTMLButtonElement>('[data-choice-press]');
  const isChosen = (card: HTMLElement): boolean =>
    pressOf(card)?.getAttribute('aria-pressed') === 'true';
  const isHeld = (card: HTMLElement): boolean => card.dataset.held !== undefined;

  const set = (card: HTMLElement, on: boolean): void => {
    const button = pressOf(card);
    if (!button) return;
    const text = on ? words.holds : words.give;
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', `${card.dataset.name ?? ''}: ${text}`);
    button.textContent = text;
  };
  const say = (text: string | null): void => {
    if (!problem) return;
    problem.textContent = text ?? '';
    problem.hidden = text === null;
  };
  const changes = (): { gives: HTMLElement[]; takes: HTMLElement[] } => {
    const real = cards.filter((card) => card !== none);
    return {
      gives: real.filter((card) => isChosen(card) && !isHeld(card)),
      // A rank is replaced, not taken: only roles are.
      takes: several ? real.filter((card) => !isChosen(card) && isHeld(card)) : [],
    };
  };
  const namesOf = (list: readonly HTMLElement[]): string =>
    list.map((card) => card.dataset.name ?? '').join(', ');

  root.addEventListener('click', (event) => {
    const pressed = event.target instanceof Element ? event.target : null;
    const card = pressed?.closest('[data-choice-press]')?.closest<HTMLElement>('[data-choice]');
    if (!card) return;
    if (!several || card === none) {
      // What this person may not change stays as it is.
      for (const entry of cards) if (!pressOf(entry)?.disabled) set(entry, entry === card);
    } else set(card, !isChosen(card));
    if (several && none) set(none, !cards.some((entry) => entry !== none && isChosen(entry)));
    const { gives, takes } = changes();
    if (save) save.disabled = gives.length + takes.length === 0;
    const text = root.querySelector('[data-confirm] > p');
    if (text) {
      const lines = [];
      if (gives.length > 0) lines.push(words.gives.replace('{names}', () => namesOf(gives)));
      if (takes.length > 0) lines.push(words.takes.replace('{names}', () => namesOf(takes)));
      text.textContent = lines.join(' ');
    }
    say(null);
  });

  const write = (card: HTMLElement, on: boolean): Promise<Outcome> => {
    const roleId = card.dataset.choice ?? '';
    if (target.kind === 'rank') return changeRank(target.wallet, roleId, words, say);
    if (target.kind === 'agent') {
      return changeAgent(target, on ? { giveRole: roleId } : { takeRole: roleId }, words, locale);
    }
    const { wallet, org: accountId, you } = target;
    const action = on ? 'give-role' : 'take-role';
    return changeMember({ action, wallet, roleId, accountId }, you, words, locale, say);
  };
  const run = async (): Promise<void> => {
    const { gives, takes } = changes();
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    for (const button of buttons) button.disabled = true;
    for (const card of [...takes, ...gives]) {
      const on = gives.includes(card);
      const why = await write(card, on);
      if (why !== null) {
        for (const button of buttons) button.disabled = false;
        say(why);
        return;
      }
      // Done: if a later one fails, trying again does not send this one twice.
      if (on) card.dataset.held = '';
      else delete card.dataset.held;
    }
    again();
  };
  root.addEventListener('confirm:yes', () => void run());
}

for (const root of document.querySelectorAll<HTMLElement>('[data-eleccion]')) wire(root);

async function runAct(holder: HTMLElement): Promise<void> {
  if (holder.dataset.busy !== undefined) return;
  const act = JSON.parse(holder.dataset.recordAct ?? '{}') as RecordAct;
  const { target, words, locale, enabled, next } = act;
  const said = document.querySelector<HTMLElement>('[data-record-said]');
  const say = (text: string): void => {
    if (!said) return;
    said.textContent = text;
    said.hidden = false;
  };
  holder.dataset.busy = '';
  let why: Outcome = words.failed;
  if (target.kind === 'agent' && enabled !== undefined) {
    why = await changeAgent(target, { enabled }, words, locale);
  } else if (target.kind === 'member') {
    const { wallet, org: accountId, you } = target;
    const body = { action: 'remove-member', wallet, accountId };
    why = await changeMember(body, you, words, locale, say);
  }
  delete holder.dataset.busy;
  if (why !== null) say(why);
  else if (next === undefined) again();
  else location.assign(next);
}

document.addEventListener('confirm:yes', (event) => {
  const id = (event as CustomEvent<string>).detail;
  const holder = document.querySelector<HTMLElement>(`[data-act-on="${CSS.escape(id)}"]`);
  if (holder) void runAct(holder);
});
document.addEventListener('click', (event) => {
  const pressed = event.target instanceof Element ? event.target : null;
  const holder = pressed?.closest<HTMLElement>('[data-act-now]');
  if (holder) void runAct(holder);
});
// A question asked from another face stands on the record: go to it once the record is back.
addEventListener('hashchange', () => {
  const open = document.querySelector<HTMLElement>('.ficha-frente [data-confirm]:not([hidden])');
  if (location.hash !== '#ficha' || !open) return;
  open.scrollIntoView({ block: 'center' });
  open.focus();
});
