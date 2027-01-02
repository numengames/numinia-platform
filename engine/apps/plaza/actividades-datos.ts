// Read through the three controllers. No cached match, simulated turn, or local score.
import type { pesca } from "../../features/pesca/client.ts";
import type { canasta } from "../../features/canasta/client.ts";
import type { dardos } from "../../features/dardos/client.ts";
import { tx, ligar } from "../../packages/feature/src/idioma.ts";
import { enPalabras } from "../../packages/client/src/mapa.ts";
import { panelDe, TEXTO_BOTON } from "../../packages/render/src/piezas/dardos/dardos-duelo.ts";
import { boton } from "./piezas.ts";

export type Juegos = { pesca: typeof pesca; dardos: typeof dardos; canasta: typeof canasta };
export type Juego = keyof Juegos;
export type Res = { ok: true } | { ok: false; why: string };
export type Tiro = {
  puede(): boolean; cargar(e: Event, via: "teclado" | "raton" | "tactil"): void; soltar(e: Event): Res | undefined;
  cancelar(): void; potencia(): number; ideal: number; salir(): Res; duelo?(): string; tiempo?: HTMLElement;
};
// Only handles into the mounted HUDs. The same charge, aim and cancellation as the keyboard.
export const tiros: Partial<Record<"dardos" | "canasta", Tiro>> = {};
export const tituloActividades = () => tx("Activities", "Actividades");
export const enActividades = () => !!document.getElementById("actividades")?.hasAttribute("open");
export function accesoActividad(id: Juego, tiro?: Tiro) {
  if (id !== "pesca" && tiro) tiros[id] = tiro;
  const b = boton("", { icono: "game-controller", alPulsar: () => {
    const puerta = document.getElementById("actividades-abrir");
    if (puerta) { puerta.dataset.juego = id; puerta.click(); }
  } });
  b.classList.add("actividad-abrir"); ligar(b, "aria-label", "Activities", "Actividades"); ligar(b, "title", "Activities", "Actividades");
  return b;
}

type Lugar = { id: string; nombre: string; x: number; z: number; ocupado: boolean };
type Opcion = {
  id: Juego; nombre: string; icono: string; jugando: boolean; sitios: (Lugar & { pista: string })[];
  texto: string; cifras: string; aviso: string; acciones: { nombre: string; hacer(): Res }[]; terminar(): Res;
};
export function consultar({ pesca, dardos, canasta }: Juegos, yo: { x: number; z: number } | null): Opcion[] {
  const opciones: Opcion[] = [];
  const lugares = (sitios: Lugar[]) => sitios.map(({ id, nombre, x, z, ocupado }) => ({ id, nombre, x, z, ocupado,
    pista: [tx("Set course", "Marcar rumbo"), yo && enPalabras(x - yo.x, z - yo.z), ocupado && tx("Busy", "Ocupado")].filter(Boolean).join(" · "),
  }));
  const p = pesca.estado(), lagos = pesca.sitios(), pescando = p.fase !== "nada";
  if (lagos.length || pescando) opciones.push({
    id: "pesca", nombre: tx("Fishing", "Pesca"), icono: "fish", jugando: pescando, sitios: pescando ? [] : lugares(lagos),
    texto: pescando ? pesca.consejo() : tx("Cast your line and reel in when a fish bites.", "Lanza la caña y recoge el sedal cuando pique un pez."),
    cifras: p.fase === "pelea" ? tx(`Tension: ${p.tension}% · Progress: ${p.progreso}%`, `Tensión: ${p.tension}% · Progreso: ${p.progreso}%`) : "",
    aviso: p.aviso, terminar: pesca.soltar,
    acciones: p.fase === "picada" || p.fase === "pelea" ? [
      { nombre: tx("Reel in", "Recoger el sedal"), hacer: pesca.pulsar }, { nombre: tx("Let go", "Dejar ir"), hacer: pesca.soltar },
    ] : [],
  });
  const d = dardos.estado(), dianas = dardos.sitios(), duelo = dardos.duelo();
  const partida = duelo?.yo && !duelo.fin ? duelo : null, jugando = dardos.tirando() || !!partida;
  if (dianas.length || jugando) {
    const rondas = dianas.find(s => s.id === partida?.sitio)?.rondas ?? 0;
    const panel = panelDe(partida, rondas);
    const puntos = tx(`Round: ${d.tirada} pts`, `Tirada: ${d.tirada} pts`);
    opciones.push({
      id: "dardos", nombre: tx("Darts", "Dardos"), icono: "target", jugando, sitios: jugando ? [] : lugares(dianas),
      texto: !jugando ? tx("Aim at the board and release the dart at the mark.", "Apunta a la diana y suelta el dardo en la marca.")
        : partida ? tiros.dardos?.duelo?.() || panel.filas.map(f => `${f.nombre} ${f.puntos}`).join(" – ") : puntos,
      cifras: jugando && tiros.dardos?.puede() ? pistaTiro() : "", aviso: d.aviso, terminar: tiros.dardos?.salir ?? dardos.salir,
      acciones: panel.boton === "empezar" ? [{ nombre: tx("Start", TEXTO_BOTON.empezar), hacer: dardos.empezar }]
        : panel.boton === "cambiar" ? [{ nombre: tx("Switch turns", TEXTO_BOTON.cambiar), hacer: dardos.cambiar }] : [],
    });
  }
  const c = canasta.estado(), aros = canasta.sitios(), tirando = canasta.tirando();
  if (aros.length || tirando) opciones.push({
    id: "canasta", nombre: tx("Hoops", "Canasta"), icono: "actividad-balon", jugando: tirando, sitios: tirando ? [] : lugares(aros),
    texto: tirando ? tx(`Points: ${c.puntos} · Shots: ${c.tiros}`, `Puntos: ${c.puntos} · Tiros: ${c.tiros}`)
      : tx("Score as many baskets as you can before time runs out.", "Encesta tantas veces como puedas antes de que se acabe el tiempo."),
    cifras: tirando ? pistaTiro() : "", aviso: c.aviso, terminar: tiros.canasta?.salir ?? canasta.salir, acciones: [],
  });
  return opciones;
}
const pistaTiro = () => tx("Hold Throw and release at the mark. Return to the game to aim.", "Mantén pulsado Tirar y suelta en la marca. Para apuntar, vuelve al juego.");
