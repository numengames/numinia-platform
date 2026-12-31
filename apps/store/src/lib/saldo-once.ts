/**
 * One read of GET /api/saldo per page for the chrome and the panel's frame: the
 * strip, the community menu, your communities and the frame all need the
 * accounts the wallet sees. The read is kept on the window, so scripts and
 * islands share it, and dropped on every announced sign-in or sign-out. Only a
 * readable 200 is kept: a refusal or a failure is asked again by the next one.
 *
 * Imported by client code: no zod, no server code.
 */
import { onSessionChange } from './session-signal';

type Fetcher = (input: string, init: { headers: Record<string, string> }) => Promise<Response>;

/** `status` is 0 when no answer arrived; `body` is null when it is not JSON. */
export interface SaldoAnswer {
  readonly status: number;
  readonly body: unknown;
}

/** Where the one read is kept: the page's event target. */
export type SaldoHolder = EventTarget & { saldoRead?: Promise<SaldoAnswer> | undefined };

const listening = new WeakSet<SaldoHolder>();

export function forgetSaldoRead(holder: SaldoHolder = window): void {
  delete holder.saldoRead;
}

async function ask(fetcher: Fetcher): Promise<SaldoAnswer> {
  let status = 0;
  try {
    const response = await fetcher('/api/saldo', { headers: { accept: 'application/json' } });
    status = response.status;
    // Always read to its end: an unread refusal keeps its request open.
    return { status, body: JSON.parse(await response.text()) as unknown };
  } catch {
    return { status, body: null };
  }
}

export function readSaldoOnce(
  fetcher: Fetcher,
  holder: SaldoHolder = window,
): Promise<SaldoAnswer> {
  if (!listening.has(holder)) {
    listening.add(holder);
    onSessionChange(holder, () => forgetSaldoRead(holder));
  }
  if (holder.saldoRead) return holder.saldoRead;
  const read: Promise<SaldoAnswer> = ask(fetcher).then((answer) => {
    if ((answer.status !== 200 || answer.body === null) && holder.saldoRead === read) {
      forgetSaldoRead(holder);
    }
    return answer;
  });
  holder.saldoRead = read;
  return read;
}

/** The body of a good answer; anything else reads as null. */
export function saldoBody(answer: SaldoAnswer): unknown {
  return answer.status === 200 ? answer.body : null;
}
