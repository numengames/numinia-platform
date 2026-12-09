/**
 * One read of GET /api/saldo per page for the whole chrome. The strip of
 * communities and the place menu both need the accounts the wallet sees; they
 * are two scripts, but they import this one module (the bundler keeps a single
 * copy), so the till is asked once. Anything that is not an answer reads as
 * null.
 *
 * Imported by the chrome's scripts: no zod, no server code.
 */

type Fetcher = (input: string, init: { headers: Record<string, string> }) => Promise<Response>;

/** Where the one read is kept. */
export interface SaldoHolder {
  saldoRead?: Promise<unknown>;
}

const page: SaldoHolder = {};

/** The body of GET /api/saldo, read at most once per holder (the page's, by default). */
export function readSaldoOnce(fetcher: Fetcher, holder: SaldoHolder = page): Promise<unknown> {
  holder.saldoRead ??= fetcher('/api/saldo', { headers: { accept: 'application/json' } })
    // The body is always read to its end, answered or refused: an unread 401/404 body keeps
    // its request open, and the page never goes network-idle.
    .then(async (response) => {
      const text = await response.text();
      return response.ok ? (JSON.parse(text) as unknown) : null;
    })
    .catch(() => null);
  return holder.saldoRead;
}
