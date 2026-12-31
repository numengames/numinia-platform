/**
 * Ending the session, honestly (the sign-in door, LoginSpike.tsx): the
 * session cookie is the server's to drop, so only its successful answer
 * means you are out. A refusal or a lost request leaves you signed in.
 */
import { wakeOtherTabs } from './session-channel';

export async function confirmSignOut(send: typeof fetch = fetch): Promise<boolean> {
  try {
    const response = await send('/api/auth/logout', { method: 'POST' });
    await response.text();
    if (response.ok) wakeOtherTabs();
    return response.ok;
  } catch {
    return false;
  }
}
