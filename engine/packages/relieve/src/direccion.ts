// The one answer to «may this page open or frame an address somebody else wrote?» (links, screens, players, cables).
// It lives in this leaf package because the drawing layer, the features and the page may all import it. Pure: no DOM.

/** Only https, or http to this very machine (development), and never with a user or password. */
export function enlaceAbrible(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.username || u.password) return false;
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]";
    return u.protocol === "https:" || (u.protocol === "http:" && local);
  } catch { return false; }
}
