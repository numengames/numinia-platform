// funcionalidades-logica — the «Features» drawer of the builder as data. PURE: no DOM, no clock, no I/O; the same input and language always
// give the same model, and it never throws. The Environment drawer keeps the world's nature and settings (sky, light, fog, ground, wind);
// everything that is a piece switched on or off for the whole world lives here: the world's functions (features/funciones) and the
// pieces with their own switch (staff, seats, dice…). The page (apps/plaza/funcionalidades.ts) only draws the model and asks the server.
// Two rules the model carries:
//  1) the state of a row is ALWAYS what the server said (`activa`); a click only raises `esperando` until the server answers;
//  2) ENABLING is not USING: every row says what enabling makes available (`uso`) and the group says once that the switch performs no
//     verb (it does not cast, throw or open anything); each person does the verb on their own.
import { avisoUso, filasFunciones, idiomaDe, textoVacio, tituloGrupo, tituloUso, FRASES } from "../../features/funciones/panel.ts";
import type { Idioma } from "../../features/funciones/panel.ts";
import type { Funcion } from "../../features/funciones/feature.ts";
import { visualDe } from "./interruptor-ui.ts";
import type { EstadoInterruptor, VisualInterruptor } from "./interruptor-ui.ts";

/** A piece with its own switch (features/<piece>/client.ts `interruptor`), as the page reads it now. Texts come already in the page's language. */
export type PiezaEntrada = { id: string; etiqueta: string; titulo: string; activa: boolean; puede: boolean };

export type EntradaFuncionalidades = {
  /** The world's functions as the server said: `actual()` has only the ones the world has; `fija` those the server decides from outside. */
  funciones: { actual: Partial<Record<Funcion, boolean>>; fija: Partial<Record<Funcion, boolean>> };
  /** The server's «construir» for you. */
  puedeConstruir: boolean;
  piezas: readonly PiezaEntrada[];
  /** Ids of the rows asked and not yet answered. */
  esperando?: ReadonlySet<string>;
  idioma?: unknown;
};

export type FilaModelo = {
  /** `funcion-<name>` for a function, the piece's own id for a piece: the button is `<id>-interruptor`, its label `<id>-etiqueta`. */
  id: string;
  tipo: "funcion" | "pieza";
  funcion?: Funcion;
  etiqueta: string;
  titulo: string;
  estado: EstadoInterruptor;
  visual: VisualInterruptor;
  fija: boolean;
  notas: string[];
  /** What enabling makes available (never what the switch does). */
  uso: string;
  /** For a screen reader, under the name: the notes and the use, in one string. */
  ayuda: string;
};

export type GrupoModelo = { id: "funciones" | "piezas"; titulo: string; filas: FilaModelo[] };
export type ModeloFuncionalidades = { hayFilas: boolean; grupos: GrupoModelo[]; aviso: string; tituloAviso: string; vacio: string };

export const ID_FILA_FUNCION = (f: Funcion): string => `funcion-${f}`;

/** The model of the drawer. Whoever cannot build sees no function; each piece shows only to who the server lets switch it (`puede`). */
export function modeloFuncionalidades(e: EntradaFuncionalidades): ModeloFuncionalidades {
  const idioma: Idioma = idiomaDe(e?.idioma), t = FRASES[idioma], espera = e?.esperando ?? new Set<string>();
  const funciones: FilaModelo[] = filasFunciones({ actual: e?.funciones?.actual ?? {}, fija: e?.funciones?.fija ?? {}, puede: e?.puedeConstruir === true }, idioma).map((r) => {
    const id = ID_FILA_FUNCION(r.funcion);
    const estado: EstadoInterruptor = { activa: r.activa, esperando: espera.has(id), pulsable: r.pulsable };
    return { id, tipo: "funcion" as const, funcion: r.funcion, etiqueta: r.etiqueta, titulo: r.titulo, estado, visual: visualDe(estado), fija: r.fija, notas: r.notas, uso: r.uso, ayuda: [...r.notas, r.uso].join(" ") };
  });
  const piezas: FilaModelo[] = (e?.piezas ?? []).filter((p) => p.puede === true).map((p) => {
    const estado: EstadoInterruptor = { activa: p.activa === true, esperando: espera.has(p.id), pulsable: true };
    return { id: p.id, tipo: "pieza" as const, etiqueta: p.etiqueta, titulo: p.titulo, estado, visual: visualDe(estado), fija: false, notas: [], uso: t["uso.pieza"], ayuda: t["uso.pieza"] };
  });
  const grupos: GrupoModelo[] = [];
  if (funciones.length) grupos.push({ id: "funciones", titulo: tituloGrupo(idioma), filas: funciones });
  if (piezas.length) grupos.push({ id: "piezas", titulo: t["grupo.piezas"], filas: piezas });
  return { hayFilas: grupos.length > 0, grupos, aviso: avisoUso(idioma), tituloAviso: tituloUso(idioma), vacio: textoVacio(idioma) };
}
