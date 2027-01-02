// The one reader of the keyboard on the window, as dueno-mando.ts is for the pad: a piece registers here with its layer
// (capas.ts) and priority instead of adding a window listener. A listener on one field or button stays on that element.
import { escribiendo } from "./escribiendo.ts";
import { teclas } from "./teclas.ts";
import type { Teclas } from "./teclas.ts";

/** The layer of a key that no panel or mode owns: the world's. */
export const MUNDO = 0;

export type Oyente = {
  /** One per piece; registering the same id again replaces it. */
  id: string;
  /** A rank of capas.ts (RANGO, with the offset of the piece's own layer) or MUNDO. Higher is asked first. */
  capa: number;
  /** Order inside one layer, higher first; equals go by registration. */
  prioridad?: number;
  /** Capture phase: before the focused element hears the key. */
  captura?: boolean;
  /** A piece that loads after the page has started: its keys come after the page's own window listeners. */
  tarde?: boolean;
  /** Its own window listener, added now and removed by the returned function: it keeps the place in the window that the
   *  moment of registration gives it, so `capa` and `prioridad` do not order it against the others. For a piece whose
   *  order against listeners outside this table matters (gates that load and unload, capture guards, open windows). */
  propio?: boolean;
  /** Only the keys of this action of teclas.ts. */
  accion?: string;
  /** Hear presses made in a field too. Without it a field keeps its keys. Releases are always heard. */
  enCampo?: boolean;
  /** Return true to take the key: nobody asked later on the window hears it. */
  pulsar?(e: KeyboardEvent): boolean | void;
  soltar?(e: KeyboardEvent): boolean | void;
  /** The window lost the focus: let go of what a held key does, its release will not arrive. */
  alPerderFoco?(): void;
};

type Puesta = (tipo: string, f: (e: KeyboardEvent) => void, captura?: boolean) => void;
type Destino = { addEventListener: Puesta; removeEventListener?: Puesta };
const VENTANA: Destino = {
  addEventListener: (tipo, f, captura) => addEventListener(tipo, f as EventListener, captura),
  removeEventListener: (tipo, f, captura) => removeEventListener(tipo, f as EventListener, captura),
};

/** One broken piece does not take the key from the others: its error is reported as a listener's would be. */
const avisar = (error: unknown): void => { if (typeof reportError === "function") reportError(error); else console.error(error); };

export function crearTeclado(destino: Destino = VENTANA, mapa: Pick<Teclas, "es"> = teclas) {
  let lista: Oyente[] = [];
  const puestas = new Set<string>();

  /** How to take each `propio` piece off the window, by id. */
  const propios = new Map<string, () => void>();

  /** True when the piece takes the key. */
  function atender(o: Oyente, que: "pulsar" | "soltar", e: KeyboardEvent): boolean {
    try {
      if (o.accion && !mapa.es(e, o.accion)) return false;
      if (que === "pulsar" && !o.enCampo && escribiendo(e)) return false;
      if (o[que]!(e)) { e.stopImmediatePropagation(); return true; }
    } catch (error) { avisar(error); }
    return false;
  }
  function repartir(que: "pulsar" | "soltar", captura: boolean, tarde: boolean, e: KeyboardEvent): void {
    for (const o of lista.filter((x) => x[que] && !x.propio && !!x.captura === captura && !!x.tarde === tarde)) if (atender(o, que, e)) return;
  }
  /** The window listeners of one `propio` piece; returns how to remove them. */
  function ponerPropio(o: Oyente): () => void {
    const captura = !!o.captura;
    const pulsar = (e: KeyboardEvent): void => { atender(o, "pulsar", e); }, soltar = (e: KeyboardEvent): void => { atender(o, "soltar", e); };
    if (o.pulsar) destino.addEventListener("keydown", pulsar, captura);
    if (o.soltar) destino.addEventListener("keyup", soltar, captura);
    return () => {
      if (o.pulsar) destino.removeEventListener?.("keydown", pulsar, captura);
      if (o.soltar) destino.removeEventListener?.("keyup", soltar, captura);
    };
  }
  function perderFoco(): void {
    for (const o of [...lista]) { try { o.alPerderFoco?.(); } catch (error) { avisar(error); } }
  }
  /** One window listener per kind, added when the first piece needs it: so it takes that piece's place in the window's order. */
  function poner(nombre: string, tipo: string, f: (e: KeyboardEvent) => void, captura: boolean): void {
    if (puestas.has(nombre)) return;
    puestas.add(nombre);
    destino.addEventListener(tipo, f, captura);
  }

  return {
    /** Returns how to stop listening. */
    escuchar(o: Oyente): () => void {
      lista = [...lista.filter((x) => x.id !== o.id), o].sort((a, b) => b.capa - a.capa || (b.prioridad ?? 0) - (a.prioridad ?? 0));
      const captura = !!o.captura, tarde = !!o.tarde;
      propios.get(o.id)?.();
      propios.delete(o.id);
      if (o.propio) propios.set(o.id, ponerPropio(o));
      else {
        if (o.pulsar) poner(`keydown ${captura} ${tarde}`, "keydown", (e) => repartir("pulsar", captura, tarde, e), captura);
        if (o.soltar) poner(`keyup ${captura} ${tarde}`, "keyup", (e) => repartir("soltar", captura, tarde, e), captura);
      }
      if (o.alPerderFoco) poner("blur", "blur", perderFoco, false);
      return () => {
        if (!lista.includes(o)) return;
        lista = lista.filter((x) => x !== o);
        propios.get(o.id)?.();
        propios.delete(o.id);
      };
    },
  };
}

/** The page's keyboard. */
export const teclado = crearTeclado();
