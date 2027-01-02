// The one way the page reads gamepads: it never throws. A frame the host does not allow to use pads (`allow="gamepad 'none'"`)
// makes getGamepads() throw, and a browser may not have it at all: both read as «no pads». A refusal is remembered, so nothing
// asks again (no exception per frame).
type Navegador = { getGamepads?: () => ArrayLike<unknown> };
const vetados = new WeakSet<object>();

export function leerPads(nav: Navegador | undefined = globalThis.navigator): (Gamepad | null)[] {
  if (!nav || vetados.has(nav) || typeof nav.getGamepads !== "function") return [];
  try { return Array.from(nav.getGamepads()) as (Gamepad | null)[]; } catch { vetados.add(nav); return []; }
}
