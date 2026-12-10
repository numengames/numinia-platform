/**
 * Creating a community (2026-12-09): what the invitation's landing page
 * (/invitacion/?t=<token>) shows, decided on the server from the link, the
 * session and the till — never cached, never from anything the browser claims.
 * Signed out: the community's name and the door back to this very address;
 * signed in: the name and «Aceptar»; a link that was used, withdrawn or has
 * run out: one honest sentence. Server only.
 */

import type { AccountDesk, Asker, DeskInvitationPreview } from './accounts';
import { readInvitationToken } from './community-invitations';

export type LandingState =
  /** The address carries no invitation token. */
  | { readonly at: 'bad' }
  /** The till is not there, or an older one, or failed. */
  | { readonly at: 'unavailable' }
  /** A token the till does not know. */
  | { readonly at: 'unknown' }
  /** Used, withdrawn or past its seven days. */
  | {
      readonly at: 'closed';
      readonly why: 'accepted' | 'revoked' | 'expired';
      readonly communityName: string;
    }
  | { readonly at: 'out'; readonly invitation: DeskInvitationPreview }
  | { readonly at: 'ready'; readonly invitation: DeskInvitationPreview };

/** The page's state for this link, this session and this till. */
export async function landingState(
  desk: AccountDesk | null,
  asker: Asker | null,
  search: string,
): Promise<LandingState> {
  const token = readInvitationToken(new URLSearchParams(search).get('t'));
  if (token === undefined) return { at: 'bad' };
  if (desk === null) return { at: 'unavailable' };
  let asked;
  try {
    asked = await desk.readInvitation(token);
  } catch {
    // An older till does not know the door, a failing one cannot answer: either way the page cannot say.
    return { at: 'unavailable' };
  }
  if (!asked.ok) return { at: 'unknown' };
  const { invitation } = asked;
  if (invitation.state !== 'open') {
    return { at: 'closed', why: invitation.state, communityName: invitation.communityName };
  }
  return asker === null ? { at: 'out', invitation } : { at: 'ready', invitation };
}
