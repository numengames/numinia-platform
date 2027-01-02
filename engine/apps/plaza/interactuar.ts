// J4 on the page: «E: hablar con Alma» for the nearest thing in reach (any feature whose card declares `interact`).
// E, a plain click on the thing (play mode; a drag orbits the camera) or the prompt itself (a real button, which is
// what touch screens tap) sends the declared intent. Never while the build panel is open, in build mode, while typing
// or while a conversation is open. The server checks the reach again (api.within): the page only offers.
// Convention for features: draw an interactive thing with view.place(`<feature>:<key>`) so a click on it is understood.
// U12: a page module may offer things whose use runs on the page first (`locales`: a hole opens the file picker, which a
// browser allows only inside the key press or the click), and claim a click on a thing drawn by its plain key (`pinchar`).
// ux2-gente: a plain click on no thing goes to `persona` (the card of whoever is under it: things and NPCs always win).
// J4 «mantener pulsado»: a thing whose card sets `hold` (seconds) is not used at once — E / the mobile button / the VR
// trigger must be HELD that long (a line fills on the button, --progreso 0..1) before the intent is sent;
// letting go early, or the target changing, cancels with nothing sent. A thing without `hold` fires as before.
// P15: of the things in reach the prompt names the one the player LOOKS at (interactuar-mirada.ts: smallest angle to the camera's
// heading, nearest on a tie, nearest of all when none is ahead), the chosen thing wears a ring in the world (`view.marcar`), and the
// prompt uses the house key cap and a progress line while held. It lasts exactly as long as the thing is in reach.
import { teclas } from "./teclas.ts";
import { trackPress } from "../../packages/render/src/click.ts";
import type { Object3D } from "three/webgpu";
type Res = { ok: true } | { ok: false; why: string };
export type Cerca = { feature: string; key: string; intent: string; prompt: string; name: string; distance: number; hold?: number; local?: () => Res;
  /** P15: where the thing is and what it is (features.reachable gives both); page-side offers without a place are never marked. */
  at?: { x: number; z: number; y?: number }; role?: string };
type Sesion = { entity: number; selfPosition(alpha: number): { x: number; y: number; z: number }; /** Everyone else in metres: where the AI of the «Enter the bubble» pill stands. */ remotePositions?(): { id: number; x: number; y: number; z: number }[]; features: { stateVersion?: number; reachable(x: number, z: number, y?: number): Cerca[]; use(feature: string, key: string): Res; interactive?(feature: string): boolean; stateOf?(feature: string): ReadonlyMap<string, { decorado?: unknown }>; cards?(): readonly { feature: string; key: string; name: string; description?: string; en?: { description?: string } }[] } };
type Vista = { renderer: { domElement: HTMLElement }; pickThing?(x: number, y: number): string | null; cam?: { modo?(): string; yaw?(): number };
  /** Where a point of the world is on the screen (CSS px), null behind the camera: the prompt hangs over the head or the top of what it names. */ puntoEnPantalla?(x: number, y: number, z: number): { x: number; y: number } | null;
  /** P15: ring over the offered thing (centre in metres, radius; `suelo`: lying on the floor), or null. */ marcar?(p: { x: number; y: number; z: number; r: number; suelo?: boolean } | null): void;
  /** P15: the model of a placed thing by its `<feature>:<key>` place (undefined = not loaded yet): the ring is sized and centred on it. */ cosa?(key: string): Object3D | undefined; vr?: { active: boolean } };

/** True while the person types in a text box: global keys must not fire (J3's one rule, apps/plaza/escribiendo.ts). */
import { escribiendo } from "./escribiendo.ts";
import { MUNDO, teclado as tecladoDePagina } from "./teclado.ts";
import type { crearTeclado } from "./teclado.ts";
import { esTactil, perfil } from "./perfil-aparato.ts"; // U25: touch controls or not, one answer for the whole page
import { glifoDe, promptVisible } from "../../packages/client/src/movil.ts"; // U24: the glyph each device names (touch: none)
import { tx, idiomaActivo } from "../../packages/feature/src/idioma.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden
import { crearAcercamientos, CALLA_FEATURE } from "./acercamientos.ts"; // MIS2: a giver's offer once per approach
import { crearObservables } from "./interactuar-observar.ts";
export { escribiendo };
/** Building: the build panel is open or the camera is in build mode (there clicks select things and digits are tools). */
export const construyendo = (view: Vista): boolean => !(document.getElementById("panel-construir")?.hidden ?? true) || view.cam?.modo?.() === "construir";
/** Pure: 0..1, how much of `holdS` seconds has elapsed between `desde` and `ahora` (both ms); no hold (0/undefined) = done at once. */
export const fraccionMantenida = (desde: number, ahora: number, holdS?: number): number => (!holdS ? 1 : Math.min(1, Math.max(0, (ahora - desde) / (holdS * 1000))));

export function montarInteraccion(o: {
  session: Sesion; view: Vista; boton: HTMLButtonElement; ofrece: (feature: string, key: string) => boolean; ocupado: () => boolean;
  locales?: (x: number, z: number, y?: number) => Cerca[]; pinchar?: (key: string) => boolean;
  /** ux2-gente: a plain click that hit no thing may land on a person (their small card); true = claimed. */
  persona?: (clientX: number, clientY: number) => boolean;
  /** MIS2: the page's clock in ms (tests pass their own). */
  reloj?: () => number;
  control?: () => boolean;
  /** Something else owns the use key or the trigger right now (a line in the water, a throw): nothing is looked at. */
  ajeno?: () => boolean;
  /** Where a refusal, or the words of a thing that is only looked at, are shown to the person. */
  decir?: (texto: string) => void;
  /** The keyboard to register on: the page's (tests pass their own). */
  teclado?: ReturnType<typeof crearTeclado>;
}) {
  const reloj = o.reloj ?? (() => performance.now());
  // MIS2: a person whose conversation (the quest offer) has opened is quiet until you leave her reach and come back (acercamientos.ts):
  // no prompt, no ring, and a trigger pulled at nothing does not pick her. Asking by hand (E, a click on her, the ray + trigger,
  // `pedir()`, the `hablar` verb) always works.
  const quietas = crearAcercamientos();
  const tactil = esTactil();
  let actual: Cerca | null = null, ultimo: Res | null = null; let idiomaPintado = idiomaActivo();
  let manteniendo: { c: Cerca; desde: number } | null = null;
  // What is only looked at: offered when there is nothing to use. It never counts as `actual()` (that one is for using).
  const observables = crearObservables(o.session.features);
  let observada: Cerca | null = null, dicho = { texto: "", cuando: 0 };
  const usar = (c: Cerca | null): Res => {
    ultimo = !c ? { ok: false, why: tx("nothing within reach", "no hay nada al alcance") } : c.local ? c.local() : o.session.features.use(c.feature, c.key);
    if (c && !c.local && !ultimo.ok) o.decir?.(ultimo.why); // `ok` only means sent: the server's answer is its own announcement
    return ultimo;
  };
  /** A thing with nothing to do: its card's words, and why when something was expected. No named card, or flagged `decorado` = decoration: silence. */
  const observar = (feature: string, key: string, porque = ""): void => {
    const c = o.session.features.cards?.().find((x) => x.feature === feature && x.key === key);
    if (!c || o.session.features.stateOf?.(feature)?.get(key)?.decorado === true) return;
    const d = (idiomaActivo() === "en" ? c.en?.description : undefined) ?? c.description;
    const texto = [c.name, d, porque].filter(Boolean).map((t) => t!.replace(/\.$/, "")).join(". ") + ".", ahora = reloj();
    if (texto === dicho.texto && ahora - dicho.cuando < 1500) return; // a double press or a press and a click: said once
    dicho = { texto, cuando: ahora };
    o.decir?.(texto);
  };
  /** A thing under the pointer or close by that will not be used: its words, with the reason only when it has a use it cannot give now. */
  const verCosa = (feature: string, key: string): void => {
    const sinUso = o.session.features.interactive?.(feature) === false || o.ofrece(feature, key);
    observar(feature, key, sinUso ? "" : tx("There is nothing to do with it right now", "Ahora mismo no hay nada que hacer con ello"));
  };
  /** The device's own key for «use»: the one bound now, not the default glyph. */
  const glifo = (): string | null => { const g = glifoDe(perfil().clase, "interactuar"); return g === "E" ? teclas.etiqueta("usar") : g; };
  let glifoPintado: string | null = null;
  const libre = () => o.session.entity >= 0 && o.control?.() !== false && !construyendo(o.view) && !o.ocupado();
  const cancelarMantener = () => { if (!manteniendo) return; manteniendo = null; o.boton.classList.remove("manteniendo"); o.boton.style.removeProperty("--progreso"); };
  const empezarMantener = (c: Cerca) => { if (manteniendo?.c === c) return; manteniendo = { c, desde: reloj() }; o.boton.classList.add("manteniendo"); o.boton.style.setProperty("--progreso", "0"); };
  // ticks the held progress and fires once it reaches 1 (also cancels if the target moved out of reach)
  setInterval(() => { // runs hidden: an action on a clock, a paused hold would fire late, on return
    if (!manteniendo) return;
    if (!libre() || !actual || actual.feature !== manteniendo.c.feature || actual.key !== manteniendo.c.key) { cancelarMantener(); return; }
    const frac = fraccionMantenida(manteniendo.desde, reloj(), manteniendo.c.hold);
    o.boton.style.setProperty("--progreso", String(frac));
    if (frac >= 1) { const c = manteniendo.c; cancelarMantener(); usar(c); }
  }, 40);
  // P15: the choice by gaze, the ring in the world and the look and words of the prompt (interactuar-mirada.ts, interactuar.css) are fetched
  // when the first thing comes within reach, not with the first frame (the start bundle has a cap): the prompt shows once they are in.
  let pieza: ReturnType<typeof import("./interactuar-pieza.ts").crearPieza> | undefined, pidiendo = false;
  const precargar = (): void => { pidiendo = true; void import("./interactuar-pieza.ts").then((m) => { pieza = m.crearPieza(o.view, o.boton, tactil, (ia) => o.session.remotePositions?.().find((r) => r.id === ia) ?? null); }).catch(() => { pidiendo = false; }); };
  // The pill of an AI in reach is placed by the same piece: fetched for it too, not only for a thing to use.
  const hayPildora = (): boolean => typeof document !== "undefined" && document.getElementById?.("consola-ia-entrar")?.hidden === false;
  let pies = 0;
  const clave = (x: { feature: string; key: string }) => `${x.feature}:${x.key}`;
  /** MIS2: the quiet people in reach (a conversation that already offered), nearest first: what E, `pedir()` and a tap ask for by hand. */
  const calladasAlAlcance = (p: { x: number; y: number; z: number }): Cerca[] =>
    o.session.features.reachable(p.x, p.z, p.y).filter((x) => x.feature === CALLA_FEATURE && quietas.callada(clave(x)) && o.ofrece(x.feature, x.key)).sort((a, b) => a.distance - b.distance);
  const mirar = () => {
    let c: Cerca | null = null, ver: Cerca | null = null;
    const ahora = reloj();
    // the people in reach, also while a conversation is open: leaving her reach (even in the middle of it) is what arms her again
    const alcance = o.session.entity >= 0 && (quietas.cuantas() > 0 || libre()) ? (() => { const p = o.session.selfPosition(1); return o.session.features.reachable(p.x, p.z, p.y); })() : [];
    if (quietas.cuantas() > 0) quietas.ver(alcance.filter((x) => x.feature === CALLA_FEATURE).map(clave), ahora);
    if (libre()) {
      const p = o.session.selfPosition(1); // y: a person one floor up gets no prompt
      const de = alcance.filter((x) => o.ofrece(x.feature, x.key) && !quietas.callada(clave(x)));
      const lista = [...de, ...(o.locales?.(p.x, p.z, p.y) ?? [])];
      if (lista.length && !pidiendo) precargar();
      c = pieza?.elegir(lista, p, actual) ?? null;
      pies = p.y;
      if (!lista.length && !o.ajeno?.()) {
        const cosas = observables(p).filter((x) => !quietas.callada(clave(x)));
        if (cosas.length && !pidiendo) precargar();
        ver = (pieza ? pieza.elegir(cosas, p, observada) : cosas[0]) ?? null;
      }
    }
    const antes = actual ?? observada;
    actual = c;
    observada = ver;
    const v = c ?? ver;
    pieza?.marcar(c, pies);
    if (!pidiendo && !tactil && hayPildora()) precargar();
    pieza?.anclar(v, pies);
    const idiomaAhora = idiomaActivo(), mismoIdioma = idiomaAhora === idiomaPintado; idiomaPintado = idiomaAhora; // the prompt is written again when the language changes
    const sameTarget = v?.feature === antes?.feature && v?.key === antes?.key && v?.hold === antes?.hold;
    const tecla = glifo(), mismaTecla = tecla === glifoPintado; glifoPintado = tecla;
    const visible = !!(c || (ver && pieza)); // a look offer waits for the piece that writes it
    if (mismoIdioma && mismaTecla && sameTarget && v?.prompt === antes?.prompt && o.boton.hidden === !visible) return;
    if (!sameTarget || !c) cancelarMantener();
    o.boton.hidden = !visible;
    if (v) pieza?.pintar(promptVisible(v.prompt), tecla, v.hold);
  };
  /** Look at what is close by (same words as a click on it). With `avisa`, an empty place is said too: for a button that was asked. */
  const observarAlAlcance = (avisa = false): boolean => {
    mirar();
    const x = observada;
    if (x && libre()) { verCosa(x.feature, x.key); return true; }
    if (avisa) o.decir?.(tx("Nothing to look at close by", "No hay nada que observar cerca"));
    return false;
  };
  cadaVisible(mirar, 200);
  const teclado = o.teclado ?? tecladoDePagina;
  teclado.escuchar({ id: "interactuar", capa: MUNDO, pulsar: (e) => {
    if (!teclas.es(e, "usar") || e.repeat || e.ctrlKey || e.metaKey || e.altKey || escribiendo(e) || !libre()) return;
    mirar();
    if (!actual) { // MIS2: nothing is volunteered, but the key is an ask: the nearest quiet person in reach (she already made her offer)
      const q = o.session.entity >= 0 ? calladasAlAlcance(o.session.selfPosition(1))[0] : undefined;
      if (q) { e.preventDefault(); usar(q); }
      else if (!e.defaultPrevented && observarAlAlcance()) e.preventDefault();
      return;
    }
    e.preventDefault();
    if (actual.hold) empezarMantener(actual); else usar(actual);
  }, soltar: (e) => { if (teclas.es(e, "usar")) cancelarMantener(); } });
  o.boton.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); if (libre() && actual?.hold) empezarMantener(actual); }); // a tap here is not a joystick touch
  o.boton.addEventListener("pointerup", () => { if (manteniendo) cancelarMantener(); });
  o.boton.addEventListener("pointerleave", () => cancelarMantener());
  o.boton.addEventListener("blur", cancelarMantener);
  addEventListener("blur", cancelarMantener);
  o.boton.addEventListener("click", (event) => {
    if (!libre()) return;
    if (!actual) { if (observada) observarAlAlcance(); if (event.detail > 0) o.boton.blur(); return; }
    if (actual.hold) {
      // Keyboard and assistive activation have no pointer down/up pair. A second activation cancels the timer.
      if (event.detail === 0) {
        if (manteniendo) cancelarMantener(); else empezarMantener(actual);
      }
      return;
    }
    usar(actual);
    if (event.detail > 0) o.boton.blur();
  });
  // a plain click on a thing in play mode: what is under the pointer, if its feature says it is used from close by
  const lienzo = o.view.renderer.domElement;
  let abajo: ReturnType<typeof trackPress> | null = null;
  lienzo.addEventListener("pointerdown", (e) => { abajo = e.button === 0 && libre() ? trackPress(e) : null; });
  lienzo.addEventListener("pointermove", (e) => abajo?.move(e));
  const soltar = () => { abajo = null; cancelarMantener(); };
  lienzo.addEventListener("pointercancel", soltar);
  o.boton.addEventListener("pointercancel", soltar);
  lienzo.addEventListener("pointerup", (e) => {
    const a = abajo;
    abajo = null;
    if (!a || e.button !== 0 || !a.isClick(e, 6) || !libre()) return;
    const k = o.view.pickThing?.(e.clientX, e.clientY), i = k ? k.indexOf(":") : -1;
    if (!k) { o.persona?.(e.clientX, e.clientY); return; }
    if (i < 1) { if (!o.pinchar?.(k)) observar("objetos", k); return; } // a thing drawn by its plain key (objetos): a page module may claim it (U12)
    const feature = k.slice(0, i), key = k.slice(i + 1);
    if (o.session.features.interactive?.(feature) !== false && o.ofrece(feature, key)) usar({ feature, key, intent: "", prompt: "", name: "", distance: 0 });
    else verCosa(feature, key);
  });
  return {
    actual: () => actual, observable: () => observada, observarAlAlcance, ultimo: () => ultimo, usar: () => usar(libre() ? actual : null), mirar,
    /** MIS2: the offer of this person was made (her conversation opened): she is quiet until you leave her reach and come back. Only people who give quests. */
    callar: (feature: string, key: string): void => { if (feature === CALLA_FEATURE) quietas.callar(`${feature}:${key}`, reloj()); },
    /** MIS2: ask by hand — what the prompt offers, or else the nearest quiet person in reach (the verb behind E for whoever has no key). */
    pedir: (): Res => { mirar(); return usar(actual ?? (o.session.entity >= 0 ? calladasAlAlcance(o.session.selfPosition(1))[0] ?? null : null)); },
    // J4 VR: the trigger is a press-and-hold like E and the mobile button (xr.ts starts/cancels it on selectstart/selectend)
    mantener: { empezar: () => { if (!libre()) return; if (actual?.hold) empezarMantener(actual); else if (actual) usar(actual); }, soltar },
  };
}
