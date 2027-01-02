import { tx } from "../../packages/feature/src/idioma.ts";
import { CAMARAS, leerCamaras } from "../../features/objetos/camaras.ts";
import { CONJUNTOS, copiarConjunto, prepararConjunto, type Automatizaciones, type Conjunto } from "../../features/objetos/conjuntos.ts";
import type { Regla } from "../../features/objetos/mandos-video.ts";
import type { Obj } from "./constructor-tipos.ts";
import { borrador, boton, campo, numero } from "./constructor-borrador.ts";
import { el } from "./dom.ts";

type Pantalla = { en: number[]; ancho: number; giro: number };
type Camara = { nombre: string; desde: number[]; hacia: number[]; fov: number; pantallas: Pantalla[] };
function punto(panel: HTMLElement, leyenda: string, xyz: number[]) {
  const grupo = el("fieldset", {}, el("legend", { textContent: leyenda + " (m)" }));
  const ejes = ["X", "Y", "Z"].map((e,i) => numero(grupo, e, xyz[i], -2000, 2000, "any"));
  panel.append(grupo);
  return () => ejes.map(e => e.valueAsNumber);
}
export function vistasPortables(raw: unknown): Camara[] | undefined {
  const vistas: Camara[] = leerCamaras(raw, () => {}).map(s => JSON.parse(s));
  if (!Array.isArray(raw) || vistas.length !== raw.length || vistas.some(c => !/^[\p{L}\p{M}\p{N} _.()-]+$/u.test(c.nombre))) return;
  return vistas;
}
export function camaras() {
  return borrador<Camara>(tx("World cameras", "Cámaras del mundo"), CAMARAS,
    tx("Fixed 3D views only. One view can feed up to eight 16:9 screens. No personal camera or sound.",
      "Solo vistas 3D fijas. Cada vista admite hasta ocho pantallas 16:9. Sin cámara personal ni sonido."),
    tx("Check the simple name, distinct positions, angles and widths. Maximum four views, 1024 bytes each.",
      "Revise el nombre sencillo, las posiciones distintas, los ángulos y los anchos. Máximo cuatro vistas de 1024 bytes cada una."),
    vistasPortables, c => `${c.nombre} · ${c.fov}° · ${c.pantallas.length} ${tx("screens", "pantallas")}`,
    (panel, c, copia) => {
      const nombre = campo(panel, tx("View name", "Nombre de vista"), el("input", { maxLength:40, value:copia ? "" : c?.nombre ?? "" }));
      const desde = punto(panel, tx("Camera", "Cámara"), c?.desde ?? [0,2,0]);
      const hacia = punto(panel, tx("Look at", "Objetivo"), c?.hacia ?? [0,2,-1]);
      const fov = numero(panel, tx("Field of view (°)", "Campo de visión (°)"), c?.fov ?? 60, 20, 100, "any");
      const lista = el("ol"), filas = new Map<HTMLLIElement, () => Pantalla>();
      const agregar = boton(tx("Add screen", "Añadir pantalla"), () => insertar());
      function insertar(p?: Pantalla) {
        const nodo = el("li");
        const en = punto(nodo, tx("Screen", "Pantalla"), p?.en ?? [0,2,-3]);
        const ancho = numero(nodo, tx("Width (m)", "Ancho (m)"), p?.ancho ?? 2, 0.1, 50, "any");
        const giro = numero(nodo, tx("Yaw (°)", "Giro (°)"), p?.giro ?? 0, -360, 360, "any");
        filas.set(nodo, () => ({ en:en(), ancho:ancho.valueAsNumber, giro:giro.valueAsNumber }));
        nodo.append(boton(tx("Remove screen", "Quitar pantalla"), () => {
          filas.delete(nodo); nodo.remove(); agregar.disabled = false;
        }));
        lista.append(nodo); agregar.disabled = filas.size >= 8;
      }
      panel.append(lista, agregar);
      if (c) for (const p of c.pantallas) insertar(p); else insertar();
      return () => ({ nombre:nombre.value.trim(), desde:desde(), hacia:hacia(), fov:fov.valueAsNumber,
        pantallas:[...filas.values()].map(leer => leer()) });
    });
}
export function bibliotecaPortable(raw: unknown, report?: (message: string) => void) {
  if (!Array.isArray(raw) || raw.length > 32) return;
  const resultado = new Map<string,Conjunto>();
  for (const [i, entrada] of raw.entries()) {
    const c = prepararConjunto(entrada, false, ruta => report?.(`entorno/${CONJUNTOS}[${i}]${ruta}: ` +
      tx("Check the signal, command, UTC start and tracks. The ID must be a video piece of this set with a mirror.",
        "Revise la señal, la orden, el inicio UTC y las pistas. El ID debe ser una pieza de vídeo de este conjunto con réplica.")));
    if (!c || resultado.has(c.id)) return;
    resultado.set(c.id,c);
  }
  return [...resultado.values()];
}
export function grupoVideo(origen: Obj, objetos: Obj[], auto?: Automatizaciones) {
  const pantallas = [origen, ...objetos.filter(o => o.fuenteVideo === origen.id)];
  const modelos = new Set(pantallas.filter(o => o.superficie === "malla").map(o => o.superficieDestino));
  const hosts = [...pantallas, ...objetos.filter(o => modelos.has(o.id))];
  const ids = new Set(hosts.map(o => o.id));
  const sounds = objetos.filter(o => o.tipo === "sonido" && typeof o.emisorObjeto === "string" && ids.has(o.emisorObjeto));
  return copiarConjunto("grupo", [...hosts, ...sounds], auto);
}
/** `automatizaciones`: the rule and playlist drafts of this tab, or undefined while one of them is being edited. */
export function conjuntos(origen: () => Obj | undefined, objetos: () => Obj[], automatizaciones: () => Automatizaciones | undefined) {
  return borrador<Conjunto>(tx("Reusable sets", "Conjuntos reutilizables"), CONJUNTOS,
    tx("New includes the source, mirrors, mesh models, attached sounds and this source's rules and playlists from the drafts above. Use a new ID for each copy. Local references only, no files or live streams. Check mesh labels before sharing.",
      "Crear incluye el origen, sus réplicas, los modelos de sus mallas, los sonidos vinculados y las reglas y listas de ese origen que haya en los borradores de arriba. Use otro ID para cada copia. Solo referencias locales, sin archivos ni directos. Revise las etiquetas de malla antes de compartir."),
    tx("Use a unique ID (1–16 lowercase letters, digits, _ or -). Check offsets, links and local assets. Maximum 32 sets of 64 pieces.",
      "Use un ID único (1–16 minúsculas, cifras, _ o -). Revise desplazamientos, conexiones y recursos locales. Máximo 32 conjuntos de 64 piezas."),
    bibliotecaPortable, c => `${c.id} · ${c.piezas.length} ${tx("pieces", "piezas")} · ${c.reglas?.length ?? 0} ${tx("rules", "reglas")} · ${c.listas?.length ?? 0} ${tx("playlists", "listas")} · [${c.desplazar.join(", ")}] m`,
    (panel, c, copia) => {
      const fuente = origen();
      const auto = c ? undefined : automatizaciones();
      const base = c ?? (fuente && auto && grupoVideo(fuente, objetos(), auto));
      if (!c && !auto) panel.append(el("p", { textContent: tx("Save or cancel the open rule or playlist, then cancel here and create the set again.",
        "Guarde o cancele la regla o lista abierta, cancele aquí y vuelva a crear el conjunto.") }));
      const id = campo(panel, tx("Installation ID", "ID de instalación"), el("input", { maxLength:16, value:copia ? "" : c?.id ?? "" }));
      const desplazamiento = punto(panel, tx("Offset", "Desplazamiento"), base?.desplazar ?? [0,0,0]);
      for (const p of base?.piezas ?? []) {
        const v = p.valor;
        const enlaces = [v.fuenteVideo,v.emisorObjeto,v.superficieDestino].filter(Boolean);
        panel.append(el("p", { textContent: `${p.id} · ${String(v.modelo).slice(0,8)}….${v.ext} ${v.superficieMalla || ""} ${enlaces.length ? "→ " + enlaces.join(", ") : ""}` }));
      }
      // A signal belongs to the destination world, so every copy can answer to its own.
      const clave = (r: Regla) => `${r.tipo}:${r.evento}`;
      const senales = new Map<string, HTMLInputElement>();
      for (const r of base?.reglas ?? []) {
        if (!senales.has(clave(r))) senales.set(clave(r), campo(panel,
          (r.tipo === "cable" ? tx("Trigger at destination", "Disparador en destino") : tx("Adventure event at destination", "Evento de aventura en destino")) + ` (${r.evento})`,
          el("input", { maxLength:32, value:r.evento })));
        panel.append(el("p", { textContent: `${r.evento} → ${r.id} · ${r.accion} ${r.ms ?? ""} (+${r.espera ?? 0}s)` }));
      }
      for (const l of base?.listas ?? []) panel.append(el("p", { textContent: `${l.id} · ${l.pistas.length} ${tx("tracks", "pistas")} ${l.inicio ?? ""}` }));
      return () => base && { ...base, id:id.value.trim(), desplazar:desplazamiento(),
        ...(base.reglas ? { reglas: base.reglas.map(r => ({ ...r, evento:senales.get(clave(r))!.value.trim() })) } : {}) };
    }, set => `set-${set.id}.json`);
}
