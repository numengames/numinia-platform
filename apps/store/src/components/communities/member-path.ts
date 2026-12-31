/** A local reference, never an access token. Recheck the roster on every request. */
export async function memberKey(community: string, short: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${community}:${short}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest.slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}
