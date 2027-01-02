// vr-mandos (VRA1): the few pure decisions behind the headset controls that are not a plain button read: the right stick's UP/DOWN
// (flight), whether the dash may be asked at all, and what counts as moving for the comfort vignette. No three.js, no WebXR: tested in
// node (test/vr-mandos.test.ts). vr.ts update() reads the sticks and asks these what they mean. Kept tiny on purpose: vr.ts is in the
// first load. The whole scheme as a table (for docs, agents and QA) is vr-mandos-tabla.ts, which only the tests and the lazy menu read.
// Nothing here touches the simulation: the page only turns controls into the inputs the keyboard already sends.

/** How far the right stick must be pushed (0..1 of its travel, after the dead zone) before up/down means climb/descend. */
export const UMBRAL_VUELO = 0.5;

/** The right stick's vertical push while flying: pushed away from you (its y is NEGATIVE) = +1 climb, towards you = −1 descend; inside the
 * threshold, not a number, or `bloqueado` (a dialogue or the entry bubble is using the stick) = 0. The page only sends it while the server
 * has you flying (`session.volando()`); this never makes the avatar fly and never moves the view. Pure. */
export const direccionVuelo = (ry: number, bloqueado: boolean): -1 | 0 | 1 => (bloqueado || !(Math.abs(ry) > UMBRAL_VUELO) ? 0 : ry < 0 ? 1 : -1);

/** Does this world's server carry the piece called `id`? Its catalog (what the server sent on joining: `session.features.catalog`) lists the
 * features it runs; before the catalog arrives, or on a server without the piece, the answer is no. The page's own action list cannot tell
 * (it holds every piece the page was built with, in every world). Pure. */
export const hayPieza = (catalogo: { features?: readonly { id: string }[] } | null | undefined, id: string): boolean => !!catalogo?.features?.some((f) => f.id === id);

/** Is the dash piece on in this world? A stick click asks for the dash only where it is: never a request the world cannot answer. The
 * request itself is the T key's (`impulsoDePagina.pedir()`: the cooldown, the heading and the refusals are the piece's own). Pure. */
export const hayImpulso = (catalogo: Parameters<typeof hayPieza>[0]): boolean => hayPieza(catalogo, "impulso");

/** How long after the page last asked for the flight height (it does that on every tick, only while flying) the headset still counts as flying. */
export const VUELO_CADUCA_MS = 250;

/** Does the comfort vignette close in? Walking or running (`m` > 0), a snap turn, or a vertical push while flying: all of them move the
 * view, so the same comfort level covers them. A vertical push on the ground moves nothing, so it darkens nothing. Pure. */
export const hayMovimientoVR = (m: number, girando: boolean, vueloY: number, volando: boolean): boolean => m > 0 || girando || (volando && vueloY !== 0);
