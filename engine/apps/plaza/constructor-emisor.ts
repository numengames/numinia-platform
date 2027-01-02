// The inspector's «Comes out of» for a sound (features/objetos `emisor`): its own sphere, an invisible point, another object of the world, or
// a new house speaker. The speaker is last in the list so that going through it with the arrow keys never plants one on the way. It only asks:
// the server wants permission over the sound and over the object. Tested in test/media-emisor.test.ts.
import { alCambiarIdioma, ligar, tx } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";
import type { Emisor, Obj } from "./constructor-tipos.ts";

/** How far from the sound an object may stand to be offered (m), and how many are listed. */
export const COSAS_CERCA_M = 30;
export const COSAS_MAX = 60;

type Cliente = { objeto(id: string): Obj | null; lista(): Obj[]; biblioteca: { id: string; modelo: string }[] };

/** What a sound comes out of, as the server's state says it. */
export function emisorDe(o: Obj, c: Pick<Cliente, "objeto" | "biblioteca">): Emisor {
  const cosa = o.emisorObjeto ? c.objeto(String(o.emisorObjeto)) : null;
  if (cosa) return cosa.modelo === c.biblioteca.find((m) => m.id === "altavoz")?.modelo ? "altavoz" : "objeto";
  return o.oculto === true ? "invisible" : "esfera";
}
/** The objects a sound may come out of, nearest first; the one it uses now is always there. */
export function cosasPara(o: Obj, lista: readonly Obj[]): Obj[] {
  const d = (c: Obj) => Math.hypot(Number(c.x) - Number(o.x), Number(c.y) - Number(o.y), Number(c.z) - Number(o.z));
  return lista.filter((c) => c.tipo !== "sonido").map((c) => ({ c, d: c.id === o.emisorObjeto ? -1 : d(c) })).filter((e) => e.d <= COSAS_CERCA_M)
    .sort((a, b) => a.d - b.d).slice(0, COSAS_MAX).map((e) => e.c);
}

export function crearControlesEmisor(c: Cliente, enviar: (emisor: Emisor, objeto: string, hecho: string) => void) {
  const T = (en: string, es: string) => ligar(document.createElement("span"), "textContent", en, es);
  const opcion = (v: string, en: string, es: string) => ligar(el("option", { value: v }), "textContent", en, es);
  const emisor = el("select"), objeto = el("select");
  emisor.append(opcion("esfera", "its own sphere", "su propia esfera"), opcion("invisible", "an invisible point", "un punto invisible"), opcion("objeto", "an object of the world", "un objeto del mundo"), opcion("altavoz", "a speaker (puts one here)", "un altavoz (pone uno aquí)")); // i18n-ok: opcion binds each English and Spanish label with ligar
  const lEmisor = el("label", {}, T("Comes out of ", "Sale de "), emisor), lObjeto = el("label", {}, T("Which object ", "Qué objeto "), objeto);
  const nota = el("p");
  alCambiarIdioma(() => { nota.textContent = tx("The sound follows the object only if the person moving it can also move the sound. If the object is deleted, the sound stays in place.", "El sonido sigue al objeto solo si quien lo mueve también puede mover el sonido. Si se borra el objeto, el sonido se queda en su sitio."); });
  const caja = el("fieldset", { hidden: true }, ligar(el("legend"), "textContent", "Source of the sound", "De dónde sale el sonido"), lEmisor, lObjeto, nota);

  let actual: Obj | null = null, eligiendo = "", firma = ""; // `eligiendo` = the sound whose object is still to be chosen
  function pintar(o: Obj | null): void {
    caja.hidden = o?.tipo !== "sonido";
    actual = caja.hidden ? null : o;
    if (!actual) { eligiendo = ""; return; }
    if (eligiendo !== actual.id) eligiendo = "";
    const es = emisorDe(actual, c), con = String(actual.emisorObjeto ?? "");
    if (document.activeElement !== emisor || !eligiendo) emisor.value = eligiendo ? "objeto" : es;
    lObjeto.hidden = !eligiendo && es !== "objeto";
    nota.hidden = !eligiendo && es !== "objeto" && es !== "altavoz";
    if (lObjeto.hidden || document.activeElement === objeto) return; // never under your cursor
    const filas = cosasPara(actual, c.lista()).map((x) => [x.id, `${String(x.nombre || tx("unnamed", "sin nombre"))} (${x.id})`]);
    const vacio = filas.length ? tx("choose one…", "elija uno…") : tx("there is no object nearby", "no hay ningún objeto cerca");
    const f = JSON.stringify([vacio, filas]);
    if (f !== firma) { firma = f; objeto.replaceChildren(...[["", vacio], ...filas].map(([value, textContent]) => el("option", { value, textContent }))); }
    objeto.value = es === "objeto" ? con : "";
  }
  emisor.addEventListener("change", () => {
    if (!actual) return;
    const v = emisor.value as Emisor;
    eligiendo = v === "objeto" && emisorDe(actual, c) !== "objeto" ? actual.id : "";
    if (v === "objeto") return pintar(actual); // sent when the object is chosen
    enviar(v, "", v === "altavoz" ? tx("Speaker placed: the sound comes out of it.", "Altavoz puesto: el sonido sale de él.") : v === "invisible" ? tx("The sound comes out of an invisible point (you see it while building).", "El sonido sale de un punto invisible (usted lo ve mientras construye).") : tx("The sound comes out of its own sphere.", "El sonido sale de su propia esfera."));
  });
  objeto.addEventListener("change", () => {
    if (!actual || !objeto.value) return;
    eligiendo = "";
    enviar("objeto", objeto.value, tx("The sound comes out of that object.", "El sonido sale de ese objeto."));
  });
  return { el: caja, pintar };
}
