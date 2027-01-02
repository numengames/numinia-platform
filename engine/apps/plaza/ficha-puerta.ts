// The sheet «Tú»'s façade (same pattern as mapa-puerta.ts): ficha.ts, its hologram and its name field are not needed to draw
// the first frame. The HUD card's button and the C key work from the first line; a press loads the sheet right away. Sections
// registered before it lands (bienes, a feature, an adventure) are queued and replayed in order.
import type { HostFicha, Seccion } from "./ficha.ts";
import { crearPuerta } from "./puerta.ts";
import { conSusHojas, conSuAspecto } from "./hojas.ts";
import { teclas, teclaLibre } from "./teclas.ts";
import { escribiendo } from "./escribiendo.ts";
import { teclado, MUNDO } from "./teclado.ts";

type Real = ReturnType<typeof import("./ficha.ts").montarFicha>;

export function montarFichaPuerta(h: HostFicha, boton: HTMLButtonElement): Real {
  let pedida = false; // the person asked for the sheet and it has not landed yet (a second press takes it back)
  let pestana: string | undefined;
  // its look comes with it: neither a slow link nor a failed download may show an unstyled sheet
  const traerTrozo = conSusHojas(() => conSuAspecto(import("./ficha.ts"), import("./ficha-estilo.ts")));
  const puerta = crearPuerta<Real>(async () => {
    const m = await traerTrozo();
    soltar(); // the real sheet listens to the button and the key from now on
    const real = m.montarFicha(h, boton);
    puerta.despues(() => { if (pedida) real.abrir(pestana); }); // queued last: after the sections
    return real;
  }, "ficha");
  const traer = (): void => { void puerta.cargarYa().catch(() => { pedida = false; }); };
  const alternar = (): void => { pedida = !pedida; if (pedida) traer(); };
  const alClic = (e: MouseEvent): void => { if (e.detail !== 0) boton.blur(); alternar(); }; // a mouse-clicked button keeps no focus (Space jumps)
  const rotular = (): void => boton.setAttribute("aria-keyshortcuts", teclas.etiqueta("ficha"));
  boton.addEventListener("click", alClic);
  boton.setAttribute("aria-haspopup", "dialog"); boton.setAttribute("aria-expanded", "false"); rotular();
  teclas.alCambiar(rotular);
  const dejarTecla = teclado.escuchar({ id: "ficha-puerta", capa: MUNDO, propio: true, enCampo: true, pulsar: (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || escribiendo(e) || !teclas.es(e, "ficha") || !teclaLibre(e)) return;
    e.preventDefault();
    alternar();
  } });
  const soltar = (): void => { boton.removeEventListener("click", alClic); dejarTecla(); };

  return {
    abrir: (p) => { const r = puerta.real(); if (r) return r.abrir(p); pedida = true; pestana = p; traer(); },
    cerrar: () => { pedida = false; puerta.real()?.cerrar(); },
    abierto: () => puerta.real()?.abierto() ?? false,
    pestana: () => puerta.real()?.pestana() ?? "personaje",
    seccion: (id: string, s: Seccion) => puerta.despues((r) => r.seccion(id, s)),
    quitarSeccion: (id) => puerta.despues((r) => r.quitarSeccion(id)),
    texto: () => puerta.real()?.texto() ?? "",
  };
}
