// The Graboso's façade. graboso.ts (the recorder, the pill, the clip) is not needed to draw the first frame, so main.ts
// mounts THIS: the «Grabar» button and its key from the first line, with the relic's rule, while the real piece lands after
// that frame and adopts the same button. A press before then brings it at once and starts recording when it is here.
import { crearPuerta } from "./puerta.ts";
import { escribiendo } from "./escribiendo.ts";
import { icono } from "./iconos.ts";
import { teclas } from "./teclas.ts";
import { teclado, MUNDO } from "./teclado.ts";
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";

type Opciones = Omit<Parameters<typeof import("./graboso.ts").montarGraboso>[0], "boton">;
type Real = ReturnType<typeof import("./graboso.ts").montarGraboso>;
/** The real piece's shape; `graboso` is undefined and `soporta` false until it lands (the headset's watch then shows no button). */
export type GrabosoPuerta = { readonly graboso: Real["graboso"] | undefined; readonly boton: HTMLButtonElement; readonly soporta: boolean; readonly tipo: string; readonly hud: HTMLElement | undefined; libre(): boolean; parar(): void };

export function montarGrabosoPuerta(o: Opciones, cargar = () => import("./graboso.ts")): GrabosoPuerta {
  const boton = document.createElement("button");
  boton.type = "button"; boton.id = "graboso"; boton.setAttribute("aria-pressed", "false"); boton.setAttribute("aria-keyshortcuts", "K");
  const rotular = (): void => { if (!puerta?.real()) boton.innerHTML = `${icono("record")}<span class="solo-lector">${tx("Record", "Grabar")}</span>`; }; // constants only
  ligar(boton, "title", "Record (K): the Graboso records what you see and say, 30 s to 1 min; save it and download the clip.", "Grabar (K): el Graboso graba lo que ves y dices, de 30 s a 1 min; guárdalo y descarga el clip.");
  if (o.barra) o.barra.appendChild(boton); else document.body.appendChild(boton);
  boton.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
  const libre = (): boolean => { try { return o.permiso ? o.permiso.libre() : true; } catch { return true; } };
  const verBoton = (): void => { boton.hidden = !libre(); };
  let quiere = false, puerta: ReturnType<typeof crearPuerta<Real>> | undefined; // pressed while the chunk was on its way
  rotular(); alCambiarIdioma(rotular);
  verBoton();
  const sinOirPermiso = o.permiso?.alCambiar(verBoton);
  puerta = crearPuerta<Real>(async () => {
    const m = await cargar();
    sinOirPermiso?.(); boton.removeEventListener("click", pedir); // the real piece listens from now on
    const real = m.montarGraboso({ ...o, boton });
    if (quiere) { quiere = false; if (libre()) void real.graboso.alternar(); }
    return real;
  }, "graboso");
  function pedir(): void {
    if (!libre()) return;
    quiere = true;
    void puerta!.cargarYa().catch(() => { quiere = false; o.decir(tx("The Graboso could not load; try again.", "El Graboso no se ha podido cargar; vuelve a probar.")); });
  }
  boton.addEventListener("click", pedir);
  // same id as the real piece's listener: registering that one replaces this one
  teclado.escuchar({ id: "grabar", capa: MUNDO, propio: true, enCampo: true, pulsar: (e) => { if (teclas.es(e, "grabar") && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !escribiendo(e) && libre()) { e.preventDefault(); pedir(); } } });
  return {
    get graboso() { return puerta!.real()?.graboso; },
    get soporta(): boolean { return puerta!.real()?.soporta ?? false; },
    get tipo(): string { return puerta!.real()?.tipo ?? ""; },
    get hud() { return puerta!.real()?.hud; },
    parar(): void { puerta!.real()?.parar(); },
    boton, libre,
  };
}
