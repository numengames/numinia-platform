interface PersonalDesk {
  personalData(
    wallet: string,
  ): Promise<{ ok: boolean; wallet?: string; tables?: Record<string, unknown[]> }>;
  erasureOpen(): Promise<boolean>;
  requestErasure(wallet: string): Promise<{ ok: boolean; status?: string }>;
}
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const refusal = (status: number) => Response.json({ ok: false }, { status, headers });

/**
 * Whether the till can erase an account: only when it keeps its closure log.
 * No till, an older one without the question, or a failure: closed.
 */
async function erasureOpen(binding: unknown): Promise<boolean> {
  if (!binding) return false;
  try {
    return (await (binding as PersonalDesk).erasureOpen()) === true;
  } catch {
    return false;
  }
}

/** What Settings asks before it offers the deletion. Says nothing about anybody. */
export async function erasureDoor(binding: unknown): Promise<Response> {
  return Response.json({ open: await erasureOpen(binding) }, { headers });
}

/** Identity is derived by the route from the signed session only. */
export async function personalResponse(
  request: Request,
  wallet: string | null,
  binding: unknown,
): Promise<Response> {
  if (!wallet) return refusal(401);
  const url = new URL(request.url);
  if (url.search) return refusal(400);
  if (!binding) return refusal(503);
  const desk = binding as PersonalDesk;
  try {
    if (request.method === 'GET') {
      const answer = await desk.personalData(wallet);
      if (!answer.ok || answer.wallet !== wallet || !answer.tables) return refusal(502);
      return Response.json(
        { ok: true, wallet, tables: answer.tables },
        {
          headers: {
            ...headers,
            'Content-Disposition': 'attachment; filename="personal-data.json"',
          },
        },
      );
    }
    if (
      request.method !== 'POST' ||
      request.headers.get('origin') !== url.origin ||
      request.headers.get('content-type') !== 'application/json'
    )
      return refusal(403);
    const body: unknown = await request.json().catch(() => null);
    if (
      !body ||
      typeof body !== 'object' ||
      Object.keys(body).length !== 1 ||
      !('confirm' in body) ||
      body.confirm !== 'DELETE'
    )
      return refusal(400);
    if (!(await erasureOpen(binding))) return refusal(503);
    const result = await desk.requestErasure(wallet);
    if (!result.ok || result.status !== 'pending') return refusal(502);
    return Response.json({ ok: true, status: 'pending' }, { status: 202, headers });
  } catch {
    return refusal(502);
  }
}
