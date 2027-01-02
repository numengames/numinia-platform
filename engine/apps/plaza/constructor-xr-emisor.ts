// Where a sound comes from, in the headset: the inspector's choices (constructor-emisor.ts) as one flat list on the sound panel
// (constructor-xr-area.ts). Browsing sends nothing: «use this» sends the builder's `emisor` order, so no speaker is planted on the way.
// An object is chosen from the list or by pointing at it. Tested in test/media-emisor-xr.test.ts.
import { tx } from "../../packages/feature/src/idioma.ts";
import { cosasPara, emisorDe } from "./constructor-emisor.ts";
import type { Emisor, Obj, Res } from "./constructor-tipos.ts";

export type ClienteEmisor = {
  objeto(id: string): Obj | null;
  lista?(): Obj[];
  biblioteca?: { id: string; modelo: string }[];
  emisor?(emisor: Emisor, objeto?: string, id?: string): Res;
};
type Completo = Required<ClienteEmisor>;
const COSA = "o:";

export const hayEmisor = (c: ClienteEmisor): c is Completo => !!c.emisor && !!c.lista && !!c.biblioteca;

/** What the sound comes out of now, as one entry of the list. */
function actual(o: Obj, c: Completo): string {
  const es = emisorDe(o, c);
  return es === "esfera" || es === "invisible" ? es : COSA + String(o.emisorObjeto);
}
/** No new speaker while it already comes out of one (the server would keep that one). */
const fuentes = (o: Obj, c: Completo): string[] =>
  ["esfera", "invisible", ...(emisorDe(o, c) === "altavoz" ? [] : ["altavoz"]), ...cosasPara(o, c.lista()).map((x) => COSA + x.id)];

function rotulo(v: string, o: Obj, c: Completo): string {
  if (v === "esfera") return tx("its own sphere", "su propia esfera");
  if (v === "invisible") return tx("an invisible point", "un punto invisible");
  if (v === "altavoz") return tx("a new speaker (puts one here)", "un altavoz nuevo (pone uno aquí)");
  const x = c.objeto(v.slice(COSA.length));
  if (!x) return v.slice(COSA.length);
  const m = Math.hypot(Number(x.x) - Number(o.x), Number(x.y) - Number(o.y), Number(x.z) - Number(o.z)).toFixed(1);
  return `${String(x.nombre || tx("unnamed", "sin nombre")).slice(0, 40)} (${x.id}), ${tx(`${m} m away`, `a ${m.replace(".", ",")} m`)}`;
}

export function crearFuenteVR(c: ClienteEmisor) {
  let elegido = ""; // "" = browsing has not left what the sound uses now
  const pendiente = (o: Obj): string => {
    if (!hayEmisor(c)) return "";
    if (elegido && (elegido === actual(o, c) || !fuentes(o, c).includes(elegido))) elegido = "";
    return elegido;
  };
  return {
    olvidar(): void { elegido = ""; },
    /** Whether something is browsed and not yet used. */
    pendiente: (o: Obj): boolean => !!pendiente(o),
    valor(o: Obj): string {
      if (!hayEmisor(c)) return "";
      const v = pendiente(o), ahora = rotulo(actual(o, c), o, c);
      const ayuda = tx("Point at an object and pull the trigger, or use Previous and Next.", "Señale un objeto y pulse el gatillo, o use Anterior y Siguiente.");
      return v ? `${rotulo(v, o, c)}. ${tx(`Now: ${ahora}. Nothing changes until «Use this source».`, `Ahora: ${ahora}. No cambia nada hasta «Usar esta fuente».`)}` : `${ahora}. ${ayuda}`;
    },
    paso(o: Obj, dir: -1 | 1): string {
      if (!hayEmisor(c)) return "";
      const l = fuentes(o, c), i = l.indexOf(pendiente(o) || actual(o, c));
      elegido = l[(i + dir + l.length) % l.length]!;
      const dicho = rotulo(elegido, o, c);
      pendiente(o);
      return dicho;
    },
    /** A thing pointed at in the world. False = not something a sound can come out of. */
    apuntar(o: Obj, cosa: string): string {
      const x = c.objeto(cosa);
      if (!hayEmisor(c) || !x || x.tipo === "sonido" || !fuentes(o, c).includes(COSA + cosa)) return "";
      elegido = COSA + cosa;
      const dicho = rotulo(elegido, o, c);
      pendiente(o);
      return dicho;
    },
    usar(o: Obj): Res | null {
      const v = pendiente(o);
      if (!v || !hayEmisor(c)) return null;
      return v.startsWith(COSA) ? c.emisor("objeto", v.slice(COSA.length), o.id) : c.emisor(v as Emisor, "", o.id);
    },
  };
}
