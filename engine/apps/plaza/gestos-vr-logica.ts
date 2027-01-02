// gestos-vr-logica (VRA1): the «Gestos» view of the VR menu as pure rows (tested in node: test/vr-gestos.test.ts). In a headset the movement
// wheel (apps/plaza/rueda.ts: a key, a button, a pad) cannot be opened, so the wrist menu carries the SAME eight favourites: it reads the
// wheel's own list (`__numinia.rueda.estado().favoritos`, chosen on the computer or the phone), asks the same request as the wheel
// (`gestosDePagina.hacer(id)`: the page's pace of one a second and three in a burst, then the server's) and says what came back in the
// headset's note. The view opens from the last row of «Gente»; it is a loose view (menu-vr.ts VISTAS_SUELTAS) because the list of sections
// has no room for a tenth row. Nothing here sends or decides anything: the page's gestures feature does, and the server has the last word.
import { tx } from "../../packages/feature/src/idioma.ts";
import { hayPieza } from "../../packages/render/src/vr-mandos.ts";

/** The part of a move (features/gestos/movimientos.ts `Movimiento`) a row reads. */
export type MovVR = { id: string; nombre: string; grupo: string };
/** What `gestosDePagina.hacer` / `.parar` answer. */
export type ResGestoVR = { ok: true } | { ok: false; why: string };
/** A row of the view: the move, its group (or «you are doing it now») and its one button («Do», or «Stop» on the move being made). */
export type FilaGestoVR = { id: string; texto: string; detalle: string; boton: string; ancho: number; parar: boolean };
export type VistaGestosVR = { titulo: string; vacio: string; filas: FilaGestoVR[] };

/** The wheel holds this many favourites (`PORCIONES` of packages/client/src/rueda.ts): the headset shows no more. A literal on purpose: importing
 * the wheel's module here would pull it into the first load's shared chunks; test/vr-gestos.test.ts keeps the two equal. */
export const GESTOS_VR_MAX = 8;

/** Does this headset get gestures here? The world's server carries the piece (its catalog lists «gestos») and the world does not hide it from
 * the interface (`interfaz.ocultar`, the same switch that hides the touch «Movimientos» button). Pure. */
export const hayGestosVR = (catalogo: Parameters<typeof hayPieza>[0], ocultos: boolean): boolean => !ocultos && hayPieza(catalogo, "gestos");

/** The wheel's slots (an id or null each) as the moves the page knows, in the wheel's order, at most the wheel's eight; an empty slot, an id the
 * page does not know and a repeated id are skipped. */
export function favoritosVR(favoritos: readonly (string | null)[], lista: readonly MovVR[], max: number = GESTOS_VR_MAX): MovVR[] {
  const out: MovVR[] = [], vistos = new Set<string>();
  for (const id of favoritos.slice(0, max)) {
    const m = id === null ? undefined : lista.find((x) => x.id === id);
    if (m && !vistos.has(m.id)) { vistos.add(m.id); out.push(m); }
  }
  return out;
}

/** The view: one row per favourite, «Do» on each; the one being made (`haciendo`, the avatar's current move) offers «Stop» instead, and when it is
 * not a favourite it gets a row of its own on top, so a person can always end what they are doing. Pure. */
export function vistaGestosVR(o: { favoritos: readonly (string | null)[]; lista: readonly MovVR[]; grupos: readonly { id: string; nombre: string }[]; haciendo: string | null }): VistaGestosVR {
  const grupo = (id: string): string => o.grupos.find((g) => g.id === id)?.nombre ?? "";
  const favs = favoritosVR(o.favoritos, o.lista);
  const fila = (m: MovVR): FilaGestoVR => {
    const ahora = o.haciendo === m.id;
    return { id: m.id, texto: m.nombre, detalle: ahora ? tx("You are doing it now", "Lo haces ahora") : grupo(m.grupo), boton: ahora ? tx("Stop", "Parar") : tx("Do", "Hacer"), ancho: 200, parar: ahora };
  };
  const filas = favs.map(fila);
  const fuera = o.haciendo !== null && !favs.some((m) => m.id === o.haciendo) ? o.lista.find((m) => m.id === o.haciendo) : undefined;
  if (fuera) filas.unshift(fila(fuera));
  return {
    titulo: tx("Gestures", "Gestos"),
    vacio: tx("You have no favourite gestures yet: choose them on the computer or the phone (the wheel: hold G, then F on a move).", "Aún no tienes gestos favoritos: elígelos en el ordenador o el móvil (la rueda: mantén G y F sobre un movimiento)."),
    filas,
  };
}

/** The last row of «Gente», the one that opens the view: its name, your first favourites as the detail, and one button. Pure. */
export function filaEntradaGestosVR(favoritos: readonly MovVR[]): { texto: string; detalle: string; boton: string; ancho: number } {
  const nombres = favoritos.slice(0, 3).map((m) => m.nombre).join(" · ") + (favoritos.length > 3 ? " …" : "");
  return { texto: tx("Gestures", "Gestos"), detalle: favoritos.length ? nombres : tx("Choose your favourites on the computer or the phone", "Elige tus favoritos en el ordenador o el móvil"), boton: tx("Open", "Abrir"), ancho: 160 };
}

/** What a press says and does with what the page answered: the headset's note (the wheel's own words), and whether the menu closes (it does when
 * the gesture went; a refusal stays open with its reason, as on the wheel). Pure. */
export function respuestaGestoVR(r: ResGestoVR, que: { nombre: string } | "parar"): { nota: string; cerrar: boolean } {
  if (!r.ok) return { nota: r.why, cerrar: false };
  return { nota: que === "parar" ? tx("You stop", "Paras") : tx(`Doing: ${que.nombre}`, `Haces: ${que.nombre}`), cerrar: true };
}
