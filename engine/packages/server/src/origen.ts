// origen (A05-M4): what the server remembers about an ORIGIN (a network address), so that dropping the guest token does not
// drop a ban, a silence or an upload quota. An identity is free here: only the origin makes a new one cost something.
//   · The address itself is never kept: the key is an HMAC with a secret made at start (`crearClaveOrigen`). Memory only,
//     never written to disk, to the log or to /metrics; a restart forgets everything.
//   · null = a local socket with no forwarded address (tope-ip.ts): never counted, never sanctioned.
//   · Only identities BORN at a sanctioned origin, after the sanction, inherit it. A token that was already valid does not:
//     a class or a home behind the same address keeps coming in.
//   · Every map has a cap and forgets by time. Pure: the clock is passed in.
import { createHmac, randomBytes } from "node:crypto";

/** Minutes after a ban during which a new identity from the same address is kept out too (limits.json `sanction_inherited_min`). */
export const HERENCIA_MIN = 60;
/** New guest identities one address may be given per minute (limits.json `new_identities_per_ip_min`): several classrooms at once. */
export const IDENTIDADES_IP_MIN = 60;
/** MB that guests without a role may upload from one address in SUBIDAS_IP_HORAS (limits.json `upload_per_ip_max`). */
export const SUBIDAS_IP_MB = 256;
export const SUBIDAS_IP_HORAS = 24;
/** Origins, and identities born at a sanctioned one, remembered at most. */
export const ORIGENES_MAX = 4096;
const SANCIONES_POR_ORIGEN = 32;

/** Turns an address into the key the server remembers; a new secret at each start. */
export function crearClaveOrigen(secreto: Uint8Array = randomBytes(32)): (ip: string | null) => string | null {
  return (ip) => (ip === null ? null : createHmac("sha256", secreto).update(ip).digest("base64url").slice(0, 22));
}

/** The close reason (123 bytes at most) when an address asks for too many new identities. The page looks for «new visitors». */
export const motivoIdentidades = (max: number): string => `too many new visitors from your address (max ${max} per minute): wait a minute and reload`;

export type Cuenta = {
  /** Add `n` for this origin: false = it would go over the cap, and nothing is added. */
  sumar: (origen: string | null, n: number, ahora: number) => boolean;
  /** Take back what was added and did not happen. */
  devolver: (origen: string | null, n: number) => void;
  origenes: () => number;
};

/** A sum per origin that starts again `ventanaMs` after its first unit. `max` 0 = no cap. */
export function crearCuenta(max: number, ventanaMs: number, cupo = ORIGENES_MAX): Cuenta {
  const por = new Map<string, { desde: number; n: number }>(); // oldest window first
  const caducar = (ahora: number): void => { for (const [k, v] of por) { if (ahora - v.desde < ventanaMs) return; por.delete(k); } };
  return {
    sumar: (origen, n, ahora) => {
      if (origen === null || max <= 0) return true;
      caducar(ahora);
      const v = por.get(origen);
      if ((v?.n ?? 0) + n > max) return false;
      if (v) { v.n += n; return true; }
      if (por.size >= cupo) por.delete(por.keys().next().value!); // full: the oldest window goes
      por.set(origen, { desde: ahora, n });
      return true;
    },
    devolver: (origen, n) => { const v = origen === null ? undefined : por.get(origen); if (v) v.n = Math.max(0, v.n - n); },
    origenes: () => por.size,
  };
}

export type TipoSancion = "fuera" | "silencio";
type Sancion = { tipo: TipoSancion; de: string; desde: number; hasta: number };

export type Herencia = {
  /** `de` (an identity) is sanctioned while connected from this origin; `hasta` is cut to the published window. */
  sancionar: (origen: string | null, tipo: TipoSancion, de: string, hasta: number, ahora: number) => void;
  /** The sanction on `de` is over: whoever inherited it is free too. */
  levantar: (tipo: TipoSancion, de: string) => void;
  /** This heir alone is free of it (a moderator named them). */
  perdonar: (id: string, tipo: TipoSancion) => void;
  /** This identity has just been made for a connection from this origin. */
  nacer: (id: string, origen: string | null, ahora: number) => void;
  /** Until when (ms) this identity carries an inherited sanction; 0 = it does not. */
  hasta: (id: string, tipo: TipoSancion, ahora: number) => number;
  recuerda: () => { origenes: number; identidades: number };
};

export function crearHerencia(ventanaMs = HERENCIA_MIN * 60_000, cupo = ORIGENES_MAX): Herencia {
  const sanciones = new Map<string, Sancion[]>();
  const nacidas = new Map<string, { origen: string; cuando: number; libre?: TipoSancion }>(); // only those born where a sanction was alive
  const vivas = (origen: string, ahora: number): Sancion[] => {
    const antes = sanciones.get(origen);
    if (!antes) return [];
    const v = antes.filter((s) => ahora < s.hasta);
    if (!v.length) sanciones.delete(origen); else if (v.length < antes.length) sanciones.set(origen, v);
    return v;
  };
  const barrer = (ahora: number): void => {
    for (const k of [...sanciones.keys()]) vivas(k, ahora);
    for (const [id, x] of nacidas) if (!sanciones.has(x.origen)) nacidas.delete(id);
  };
  return {
    sancionar: (origen, tipo, de, hasta, ahora) => {
      if (origen === null) return;
      barrer(ahora);
      const otras = vivas(origen, ahora).filter((s) => s.tipo !== tipo || s.de !== de);
      if (!sanciones.has(origen) && sanciones.size >= cupo) sanciones.delete(sanciones.keys().next().value!);
      sanciones.set(origen, [...otras, { tipo, de, desde: ahora, hasta: Math.min(hasta, ahora + ventanaMs) }].slice(-SANCIONES_POR_ORIGEN));
    },
    levantar: (tipo, de) => {
      for (const [k, v] of [...sanciones]) {
        const quedan = v.filter((s) => s.tipo !== tipo || s.de !== de);
        if (quedan.length) sanciones.set(k, quedan); else sanciones.delete(k);
      }
    },
    perdonar: (id, tipo) => { const x = nacidas.get(id); if (x) x.libre = tipo; },
    nacer: (id, origen, ahora) => {
      if (origen === null || !vivas(origen, ahora).length) return;
      if (nacidas.size >= cupo) { barrer(ahora); if (nacidas.size >= cupo) nacidas.delete(nacidas.keys().next().value!); }
      nacidas.set(id, { origen, cuando: ahora });
    },
    hasta: (id, tipo, ahora) => {
      const x = nacidas.get(id);
      if (!x || x.libre === tipo) return 0;
      let max = 0;
      for (const s of vivas(x.origen, ahora)) if (s.tipo === tipo && s.desde <= x.cuando && s.hasta > max) max = s.hasta;
      return max;
    },
    recuerda: () => ({ origenes: sanciones.size, identidades: nacidas.size }),
  };
}
