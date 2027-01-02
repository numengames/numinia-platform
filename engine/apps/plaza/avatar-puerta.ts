// The avatar chooser's façade: what each person wears (avatar-nucleo.ts) from the first line; the chooser (avatar.ts: the
// panel, its cards, the upload) after the first frame. Asking for the panel before that brings it at once and opens it.
import { crearNucleoAvatar } from "./avatar-nucleo.ts";
import type { OpcionesAvatar } from "./avatar-nucleo.ts";
import { decirALectores } from "./paneles.ts";
import { crearPuerta } from "./puerta.ts";
import { teclaPuerta } from "./tecla-puerta.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

type Real = ReturnType<typeof import("./avatar.ts").montarAvatar>;

export function montarAvatarPuerta(o: OpcionesAvatar, cargar = () => import("./avatar.ts")) {
  const nucleo = crearNucleoAvatar(o);
  const puerta = crearPuerta<Real>(async () => (await cargar()).montarAvatar(o, nucleo), "avatar");
  let quiere = false; // asked to open while the chunk was on its way
  const abrir = (): void => {
    const r = puerta.real(); if (r) { r.abrir(); return; }
    if (quiere) return;
    quiere = true;
    void puerta.cargarYa().then((x) => { if (quiere) x.abrir(); }, () => decirALectores(tx("The avatar chooser could not load; try again.", "El selector de avatar no se ha podido cargar; vuelve a probar."))).finally(() => { quiere = false; });
  };
  const cerrar = (): void => { quiere = false; puerta.real()?.cerrarSelector(); };
  const abierto = (): boolean => puerta.real()?.selectorAbierto() ?? false;
  teclaPuerta("avatar-panel", "avatar", () => { if (quiere) cerrar(); else abrir(); });
  return {
    abrir, abrirSelector: abrir, cerrarSelector: cerrar, selectorAbierto: abierto,
    /** True when it is open now; before the chooser is here it opens as soon as it lands. */
    alternarSelector(): boolean { const r = puerta.real(); if (r) return r.alternarSelector(); if (quiere) cerrar(); else abrir(); return false; },
    /** The chooser itself, for whoever needs its cards (elegir-avatar.ts). */
    completo: (): Promise<Real> => puerta.cargarYa(),
    eleccion: nucleo.eleccion, cuerpoPropio: nucleo.cuerpoPropio, deQuien: nucleo.deQuien,
  };
}
