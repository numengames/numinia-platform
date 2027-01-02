// Preloaded on AR-capable devices. The entry click must request XR synchronously.
import type { Camera, Matrix4 } from "three/webgpu";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import { crearMesaAR } from "../../packages/render/src/piezas/mesa/ar-mesa.ts";
import { crearSesionMesa } from "../../packages/render/src/ar-sesion-mesa.ts";
import { envolverMesa } from "../../packages/render/src/piezas/mesa/ar-mesa-volver.ts";
import type { JuegoAR } from "../../packages/render/src/ar.ts";
import { crearPescaMesa } from "./pesca-ar.ts";
import { crearDardosMesa, hayDardosMesa } from "./dardos.ts";
import { crearCanastaMesa, hayCanastaMesa } from "./canasta.ts";

type Tipo = "estanque" | "diana" | "canasta" | "mundo";
type Opciones = {
  pesca: Parameters<typeof crearPescaMesa>[0]; yo: () => number;
  jugar: (j: JuegoAR) => Promise<boolean>; libre: () => boolean;
  miniatura: (hit: Matrix4, cam: Camera) => JuegoAR; salir: () => Promise<void>;
  avisar: (s: string) => void; voz: (s: string) => void;
};
function tipos(o: Opciones) {
  // The public Bag can be disabled or out of stock. Private AR games use their own permissions.
  const disponibles: Tipo[] = [];
  if (o.pesca.ar().disponible) disponibles.push("estanque");
  if (hayDardosMesa()) disponibles.push("diana");
  if (hayCanastaMesa()) disponibles.push("canasta");
  disponibles.push("mundo");
  return disponibles;
}
function boton(texto: string, accion: () => void) {
  const b = document.createElement("button");
  b.type = "button"; b.textContent = texto; b.onclick = accion;
  b.style.pointerEvents = "auto";
  Object.assign(b.style, { minHeight: "44px", padding: "8px 14px", margin: "4px", cursor: "pointer" });
  return b;
}
export async function entrar(o: Opciones): Promise<boolean> {
  if (!o.libre() || document.getElementById("mesa-ar-controles")) return false;
  const oferta = tipos(o), ingles = idiomaActivo() === "en";
  const panel = document.createElement("div"), aviso = document.createElement("span");
  panel.id = "mesa-ar-controles";
  Object.assign(panel.style, { position: "fixed", bottom: "12px", left: "12px", zIndex: "20", pointerEvents: "none" });
  panel.addEventListener("click", e => e.stopPropagation());
  panel.addEventListener("beforexrselect", ev => ev.preventDefault());
  aviso.setAttribute("role", "status");
  const anunciar = (s: string) => { aviso.textContent = s; if (s) o.voz(s); };
  const mesa = crearMesaAR({ tipos: oferta, ingles, anunciar,
    async abrir(tipo, hit, cam, radio) {
      // The table offers only the types this file implements.
      if (!tipos(o).includes(tipo as Tipo) || sesion.activa()) return false;
      const juego = tipo === "estanque" ? crearPescaMesa(o.pesca, o.yo, hit, cam, () => {
        if (sesion.activa() === "estanque") sesion.volver();
        anunciar(tx("Pond unavailable. Try again.", "Estanque no disponible. Vuelve a intentarlo."));
      }, radio) : tipo === "mundo" ? o.miniatura(hit, cam) : tipo === "canasta" ? crearCanastaMesa(hit, cam) : crearDardosMesa(hit, cam);
      return juego ? sesion.delegar(tipo, juego) : false;
    },
  });
  const pintar = (id: string | null) => {
    panel.replaceChildren(aviso, boton(tx("Leave AR", "Salir de AR"), () => { void o.salir(); }));
    aviso.textContent = id ? "" : tx("Hold the table's rim with both hands to move it", "Agarra el borde de la mesa con las dos manos para moverla");
    if (id) { panel.append(boton(tx("Pack up", "Recoger"), () => sesion.volver())); return; }
    for (const t of oferta) panel.append(boton(t === "estanque" ? tx("Fishing", "Pesca") : t === "diana" ? tx("Darts", "Dardos") : t === "canasta" ? tx("Hoops", "Canasta") : tx("World", "Mundo"), () => mesa.elegir(t)));
    panel.append(boton(tx("Place", "Colocar"), () => mesa.confirmar()), boton(tx("Cancel", "Cancelar"), () => mesa.cancelar()));
  };
  const sesion = crearSesionMesa(mesa, { alCambiar: pintar });
  const juego = envolverMesa(sesion, ingles, () => { panel.remove(); document.body.classList.remove("solo-mesa-ar"); });
  pintar(null); document.body.append(panel);
  let ok = false;
  try { ok = await o.jugar({ ...juego, controles: panel }); } finally { if (!ok) juego.fin(); }
  if (ok && panel.isConnected) document.body.classList.add("solo-mesa-ar");
  return ok;
}
