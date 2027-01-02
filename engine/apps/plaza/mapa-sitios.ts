// Only the world's declared places. Players, notices and live objects belong to the map's layer controls.
import type { Marcador } from "../../packages/client/src/mapa.ts";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import { icono } from "./iconos.ts";
import { crearListaMundo, type VistaLista } from "./lista-mundo.ts";

type Sitio = Marcador & { metros: number; zona: string };
type Posicion = { x: number; z: number };
function tarjeta(s: Sitio, vista: VistaLista) {
  const b = document.createElement("button"), nombre = document.createElement("strong");
  nombre.textContent = s.nombre; b.append(nombre);
  const distancia = `${s.metros} m`, accion = tx("Show on map", "Ver en el mapa");
  b.setAttribute("aria-label", `${accion}: ${s.nombre}, ${distancia}, ${s.zona}`);
  if (vista === "lista") {
    const m = document.createElement("span"), z = document.createElement("span");
    m.textContent = distancia; z.textContent = `${s.zona}  ›`; b.append(m, z);
  } else {
    const imagen = document.createElement("span"), pie = document.createElement("span");
    imagen.className = "lm-imagen"; imagen.innerHTML = icono("map-pin", 38); // built-in icon only
    pie.className = "lm-pie"; pie.textContent = accion;
    b.append(imagen, `${distancia} · ${s.zona}`, pie);
  }
  return b;
}

export function listaSitios(puntos: () => readonly Marcador[], posicion: () => Posicion | null, mostrar: (p: Marcador) => void) {
  let avisar: (() => void) | undefined, anterior = "", x = NaN, z = NaN;
  const distancia = (p: Marcador, yo: Posicion) => Math.round(Math.hypot(p.x - yo.x, p.z - yo.z));
  const lista = crearListaMundo<Sitio>({
    id: "sitios", titulo: () => tx("Map places", "Sitios del mapa"), vistaInicial: "lista",
    elementos() {
      const yo = posicion(); if (!yo) return [];
      const aqui = puntos().map(p => ({ ...p, metros: distancia(p, yo), zona: p.z > 0 ? tx("South", "Sur") : tx("North", "Norte") }));
      anterior = aqui.map(s => s.metros).join();
      return aqui;
    },
    clave: s => s.id, texto: s => `${s.nombre} ${s.zona} ${s.detalle ?? ""}`,
    get grupos() { return [
      { nombre: tx("Zone", "Zona"), valores: (s: Sitio) => s.zona },
      { nombre: tx("Distance", "Distancia"), valores: (s: Sitio) => s.metros <= 40 ? tx("Up to 40 m", "Hasta 40 m") : tx("Over 40 m", "Más de 40 m") },
    ]; },
    get ordenes() { return [
      { nombre: tx("Nearest", "Más cerca"), inverso: tx("Farthest", "Más lejos"), columna: tx("Distance", "Distancia"), comparar: (a: Sitio, b: Sitio) => a.metros - b.metros },
      { nombre: "A–Z", inverso: "Z–A", columna: tx("Name", "Nombre"), comparar: (a: Sitio, b: Sitio) => a.nombre.localeCompare(b.nombre, idiomaActivo(), { sensitivity: "base" }) },
      { nombre: tx("Zone", "Zona"), comparar: (a: Sitio, b: Sitio) => a.zona.localeCompare(b.zona, idiomaActivo()) },
    ] as const; },
    columnas: [1, 0, 2], tarjeta,
    elegir(s) { lista.cerrar(); mostrar(s); },
    suscribir(fn) { avisar = fn; return () => { avisar = undefined; }; },
  });
  return {
    abrir: lista.abrir,
    // Piggyback on the map clock. A sub-metre move rarely changes a label; an idle player costs no query.
    get mover() { return avisar ? alMover : undefined; },
  };
  function alMover(yo: Posicion) {
    if (yo.x === x && yo.z === z) return;
    x = yo.x; z = yo.z;
    if (puntos().map(p => distancia(p, yo)).join() !== anterior) avisar?.();
  };
}
