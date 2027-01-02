// Which adventures the tracker under the map lists (seguimiento-panel.ts). Several at once: every active adventure of your book
// is on it until you take it off. This is this browser's view only; the one adventure the server «follows» (compass, column of
// light) is untouched. Also carries the one request the tracker makes of the book: «open on this adventure».
// No DOM at import time (tests import it under node).
const CLAVE = "numinia-motor:seguimiento";
const TOPE = 64;
export type Estado = { fuera: string[]; plegado: boolean };

export function leerGuardado(texto: string | null): Estado {
  try {
    const x = JSON.parse(texto ?? "") as Partial<Estado>;
    return { fuera: Array.isArray(x.fuera) ? x.fuera.filter((i): i is string => typeof i === "string").slice(-TOPE) : [], plegado: x.plegado === true };
  } catch { return { fuera: [], plegado: false }; }
}

let estado: Estado | undefined;
const actual = (): Estado => {
  if (estado) return estado;
  let texto: string | null = null;
  try { texto = localStorage.getItem(CLAVE); } catch { /* no storage: it lasts this visit */ }
  return (estado = leerGuardado(texto));
};
const guardar = (e: Estado): void => {
  estado = e;
  try { localStorage.setItem(CLAVE, JSON.stringify(e)); } catch { /* no storage */ }
};

export const enSeguimiento = (id: string): boolean => !actual().fuera.includes(id);
export function ponerEnSeguimiento(id: string, si: boolean): void {
  if (enSeguimiento(id) === si) return;
  const e = actual(), resto = e.fuera.filter((x) => x !== id);
  guardar({ ...e, fuera: si ? resto : [...resto, id].slice(-TOPE) });
}
export const plegado = (): boolean => actual().plegado;
export const plegar = (si: boolean): void => guardar({ ...actual(), plegado: si });

/** The listed ones: active and not taken off, the server's followed one first. */
export function seguidas<M extends { id: string; estado: string; seguida: boolean }>(libro: readonly M[]): M[] {
  const xs = libro.filter((m) => m.estado === "activa" && enSeguimiento(m.id));
  return [...xs.filter((m) => m.seguida), ...xs.filter((m) => !m.seguida)];
}

let pedida = "";
export const pedirAventura = (id: string): void => { pedida = id; };
/** The requested adventure, once. */
export function tomarPedida(): string { const id = pedida; pedida = ""; return id; }
