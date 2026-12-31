/**
 * The JSON of a good answer; null for a refusal or a body that is not JSON.
 * The body is always read to its end: an unread refusal keeps its request
 * open in the browser, and the page never goes idle.
 *
 * Imported by client code: no zod, no server code.
 */
export async function jsonOf(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!response.ok) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}
