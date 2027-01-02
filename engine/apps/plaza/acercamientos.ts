// MIS2: a person who offers a quest is offered ONCE per approach. Live QA (2026-12-09, headset): standing among the quest givers
// «te intenta coger misiones todo el rato… y una vez que ya estás fuera, ya sí». Once a conversation with a giver has opened (the offer
// was shown), that giver is QUIET: the page stops volunteering it (no «E: hablar con…» prompt, no ring, and a trigger pulled at nothing in
// a headset does not pick it) until the player has been out of its reach for REARMA_MS in a row (so standing on the edge of its radius
// never re-arms it), or asks for it by hand: the key E, a click or tap on the person, the ray + trigger, `misiones.hablar(id)`.
// Pure (no DOM, no clock of its own): the page passes `ahora` in ms. Keys are `<feature>:<key>`.

/** How long the person must stay out of reach before the offer is armed again (ms). Walking out of a 3 m radius takes ~2 s at walking pace. */
export const REARMA_MS = 1500;

export type Acercamientos = {
  /** The offer of this person was just made: quiet until the player leaves and comes back. */
  callar(clave: string, ahora: number): void;
  /** Call on every look with the keys the player has in reach NOW: a quiet one that has been out of reach for REARMA_MS is armed again. */
  ver(enAlcance: Iterable<string>, ahora: number): void;
  /** Is this person quiet now (its offer was made in this approach)? */
  callada(clave: string): boolean;
  /** How many are quiet (for tests and the page's probe). */
  cuantas(): number;
};

export function crearAcercamientos(rearma = REARMA_MS): Acercamientos {
  // key → the last moment it was seen in reach (or the moment it was silenced)
  const vistas = new Map<string, number>();
  return {
    callar: (clave, ahora) => { vistas.set(clave, ahora); },
    ver(enAlcance, ahora) {
      if (!vistas.size) return;
      const dentro = new Set(enAlcance);
      for (const [clave, visto] of [...vistas]) {
        if (dentro.has(clave)) vistas.set(clave, ahora);
        else if (ahora - visto >= rearma) vistas.delete(clave);
      }
    },
    callada: (clave) => vistas.has(clave),
    cuantas: () => vistas.size,
  };
}

/** Which features this applies to: the people of the world (their conversations make the offers). A quest thing is only used when asked. */
export const CALLA_FEATURE = "pnj";
