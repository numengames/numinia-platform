// encendida — how any piece reads the world's switch of a piece (the `funciones` state). Shared so no piece imports another one. Pure.

/** funciones/f2: is this piece on, given its entry in the `funciones` state ({ activa, fija })? No entry — a server without the switches, or a world
 * that lacks the piece — means on, exactly as before f1. Pure: the servers of dardos and pesca and the pages ask it with whatever they read. */
export const encendida = (v: { activa?: unknown } | undefined): boolean => v?.activa !== false;
/** funciones/f2: what a page may draw of a piece's things (boards, ponds, floats): all of them while the piece is on, none while it is off. Pure. */
export const verSi = <T>(cosas: readonly T[], v: { activa?: unknown } | undefined): T[] => (encendida(v) ? [...cosas] : []);
