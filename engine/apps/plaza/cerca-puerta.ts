// Façades of two things that are only used within reach: a code lock's keypad (cerradura.ts) and the picture holes (huecos.ts).
// Both land right after the first frame. A code lock is offered from the start and its first press is kept until the
// keypad is in (never the plain «abrir»); the holes offer nothing until then, and a failed download is asked for again.
import { alPrimerCuadro } from "./primer-cuadro.ts";
import { mountWhenLoaded } from "./bounded-load.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { crearPuerta } from "./puerta.ts";
import { ofertasCerradura } from "./cerradura-logica.ts";

export function montarCerraduraPuerta(o: import("./cerradura.ts").OpcionesCerradura) {
  let pedida: string | null = null; // the lock pressed while the keypad was downloading (pressing again opens it once)
  const puerta = crearPuerta(() => import("./cerradura.ts").then((m) => m.montarCerradura(o)), "cerradura");
  const abrir = (id: string) => {
    pedida = id;
    void puerta.cargarYa().then((r) => { if (pedida !== null) { r.abrirTeclado(pedida); pedida = null; } }, () => { pedida = null; });
    return { ok: true as const };
  };
  return {
    cerca: (x: number, z: number) => puerta.real()?.cerca(x, z) ?? ofertasCerradura(o.cerradura.cerraduras(), x, z, o.pedirClave, abrir),
    ofrece: (feature: string, key: string): boolean => feature !== "cerradura" || o.cerradura.cerraduras().find((l) => l.id === key)?.metodo === "llave",
  };
}

export function montarHuecosPuerta(o: import("./huecos.ts").OpcionesHuecos) {
  let real: ReturnType<typeof import("./huecos.ts").montarHuecos> | null = null;
  let ask: (() => boolean) | null = null; // null until the first frame: nothing is downloaded before it
  alPrimerCuadro(() => { ask = mountWhenLoaded("huecos", () => import("./huecos.ts"), (m) => { real = m.montarHuecos(o); }); });
  /** A press on a hole that is not in yet: ask at once, and say why it did not open. */
  const notYet = () => ({ ok: false as const, why: ask?.() === false
    ? tx("it could not be loaded; reload the page", "no se pudo cargar; recargue la página")
    : tx("still loading; try again", "todavía cargando; vuelva a probar") });
  return {
    cerca: (x: number, z: number, y = 0) => real?.cerca(x, z, y) ?? [],
    pinchar: (key: string): boolean => {
      if (real) return real.pinchar(key);
      if (o.constructor.huecos().some((h) => h.id === key)) ask?.();
      return false;
    },
    abrir: (id: string) => real?.abrir(id) ?? notYet(),
    llenable: (key: string): boolean => real?.llenable(key) ?? false,
    huecos: () => o.constructor.huecos(),
  };
}
