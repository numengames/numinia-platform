/**
 * What the sign-in island needs from the page, without importing the
 * chrome's session module (which must stay the chrome's alone, so the
 * bundler inlines it — see lib/session-client.ts):
 *
 * - the page's session client, published by the chrome on
 *   `window.numiniaSession` (waited for if the island wakes first);
 * - what the sign-in page was asked to do: `?vuelta=` (where the door was
 *   opened from, only ever a path on this site) and `?salir=1`;
 * - where a fresh sign-in lands: your profile, or the room, encounter or
 *   lab you opened the door from (`landingAfterSignIn`).
 */

import type { SessionClient } from './session-client';

/** Same string as session-client's SESSION_READY (a test pins them equal). */
export const PAGE_SESSION_READY = 'numinia:session-ready';

interface SessionWindow extends EventTarget {
  numiniaSession?: SessionClient;
}

/** The page's client, now or as soon as the chrome publishes it. */
export function pageSessionClient(win: SessionWindow): Promise<SessionClient> {
  const ready = win.numiniaSession;
  if (ready) return Promise.resolve(ready);
  return new Promise((resolve) => {
    win.addEventListener(
      PAGE_SESSION_READY,
      () => {
        if (win.numiniaSession) resolve(win.numiniaSession);
      },
      { once: true },
    );
  });
}

/**
 * A path as the server reads it (`%73ession` is `session`), or null when it
 * cannot be read or hides a control character, a backslash or a `//` start.
 */
function decoded(path: string): string | null {
  try {
    const read = decodeURIComponent(path);
    return read.startsWith('//') || /[\\\p{Cc}]/u.test(read) ? null : read;
  } catch {
    return null;
  }
}

/** A return path with its route decoded, for asking which page it is. Query and anchor stay. */
function routeRead(value: string): string {
  const cut = value.search(/[?#]|$/);
  return `${decoded(value.slice(0, cut)) ?? ''}${value.slice(cut)}`;
}

/**
 * Where to go after signing in: only a path on this site, never another
 * origin (`//evil.example`, `/\evil`, `javascript:` all refuse). Control
 * characters, backslashes and encoded slashes in the path refuse too, and so
 * does a path that only turns into `//host` once resolved (`/a/..//host`).
 * Returns null when the value is not one.
 */
export function safeReturnPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\p{Cc}]/u.test(value)) {
    return null;
  }
  // Resolved against a placeholder origin: a path that is truly a path
  // stays on it (a relative reference against a valid base never throws).
  const url = new URL(value, 'https://numinia.invalid');
  if (
    url.origin !== 'https://numinia.invalid' ||
    url.pathname.startsWith('//') ||
    /%2f|%5c/i.test(url.pathname) ||
    decoded(url.pathname) === null
  ) {
    return null;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

/** What the sign-in page was asked to do, read from its query string. */
export interface DoorParams {
  /** `?vuelta=`: where the door was opened from (a path on this site, or null). */
  readonly returnTo: string | null;
  /** `?salir=1`: sign out and go home. */
  readonly signOutAsked: boolean;
}

export const NO_DOOR_PARAMS: DoorParams = { returnTo: null, signOutAsked: false };

export function doorParams(search: string): DoorParams {
  const query = new URLSearchParams(search);
  return {
    returnTo: safeReturnPath(query.get('vuelta')),
    signOutAsked: query.get('salir') === '1',
  };
}

/**
 * A room of the player area — `/lap/…` in any of the site's locales — but
 * never the sign-in page itself: landing there again would only show who
 * you are, or, with `?salir=1`, sign you straight out.
 */
const LAP_ROOM = /^\/(?:(?:es|ja|ko|pt-br)\/)?lap\/(?!session(?:[/?#]|$))/;

/**
 * The «Conecta tu IA» consent (lib/conectar-ia-page.ts), in any locale: an
 * app is waiting on the other side, so a sign-in opened from it goes back.
 */
const CONSENT = /^\/(?:(?:es|ja|ko|pt-br)\/)?conectar-ia\/(?:[?#]|$)/;

/** An encounter published from the site: its page is served on demand, so no list holds it. */
const LIVE_ENCOUNTER = /^\/(?:(?:es|ja|ko|pt-br)\/)?rituals\/rit_[0-9a-f]{16}\/$/;

/** An invitation to run a community, with what says which: the sign-in it asked for goes back. */
const INVITATION = /^\/(?:(?:es|ja|ko|pt-br)\/)?invitacion\/\?/;

/**
 * Where a fresh sign-in lands. Pablo (video walkthrough, 2026-10-14): «me
 * saca de aquí, que no debería; me debería de mantener en el perfil». So it
 * is your profile — Resumen, in the page's language (`profileHref`) —
 * unless the door was opened from inside the player area (the sheet, an
 * Oracle's room): then that room, which is where you were working; or from
 * the consent of «Conecta tu IA», where an app waits for the answer; or
 * from an encounter or a community's lab. `returnPaths` is the exact list of
 * those the build knows: no query, no anchor, no lookalike.
 */
export function landingAfterSignIn(
  returnTo: string | null,
  profileHref: string,
  returnPaths: readonly string[] = [],
): string {
  if (returnTo === null) return profileHref;
  const route = routeRead(returnTo);
  return LAP_ROOM.test(route) ||
    CONSENT.test(route) ||
    LIVE_ENCOUNTER.test(route) ||
    INVITATION.test(route) ||
    returnPaths.includes(returnTo)
    ? returnTo
    : profileHref;
}

/** The sign-in page itself, in any of the site's locales. */
const SIGN_IN_PAGE = /^\/(?:(?:es|ja|ko|pt-br)\/)?lap\/session(?:[/?#]|$)/;

/**
 * Where the door's × (and Escape) leads: back to the page it was opened
 * from (`?vuelta=`, already a path on this site), or home — never to the
 * sign-in page again, which with `?salir=1` would sign you out.
 */
export function closeTarget(returnTo: string | null, homeHref: string): string {
  return returnTo !== null && !SIGN_IN_PAGE.test(routeRead(returnTo)) ? returnTo : homeHref;
}
