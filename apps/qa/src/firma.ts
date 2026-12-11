/**
 * The push's signature: HMAC-SHA-256 over `${timestamp}.${body}`, hex, in the
 * header `x-qa-signature`, with `x-qa-timestamp` (Unix seconds). A push older
 * than five minutes is refused, so a captured request cannot be replayed later.
 */

const MAX_AGE_SECONDS = 300;

const encoder = new TextEncoder();

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

function hex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The signature the sender puts in the header. */
export async function sign(secret: string, timestamp: number, body: string): Promise<string> {
  const mac = await crypto.subtle.sign(
    'HMAC',
    await key(secret),
    encoder.encode(`${timestamp}.${body}`),
  );
  return hex(mac);
}

/** Constant-time comparison of two equal-purpose hex strings. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export type Verdict = 'ok' | 'no-secret' | 'bad-timestamp' | 'stale' | 'bad-signature';

/** Checks a push. `now` is Unix seconds. */
export async function verify(
  secret: string | undefined,
  timestampHeader: string | null,
  signatureHeader: string | null,
  body: string,
  now: number,
): Promise<Verdict> {
  if (!secret) return 'no-secret';
  const timestamp = Number(timestampHeader);
  if (!timestampHeader || !Number.isInteger(timestamp)) return 'bad-timestamp';
  if (Math.abs(now - timestamp) > MAX_AGE_SECONDS) return 'stale';
  const expected = await sign(secret, timestamp, body);
  return same(expected, signatureHeader ?? '') ? 'ok' : 'bad-signature';
}
