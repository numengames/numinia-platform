import { tx } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";
import { ARCHIVO, leerMandos, type Regla } from "../../features/objetos/mandos-video.ts";
import { LISTAS, leerListas, type Programa } from "../../features/objetos/listas-video.ts";
import { archivoVideo } from "../../features/objetos/fuentes-video.ts";
import { MS_MAX } from "../../features/reloj-pista.ts";
import type { Obj } from "./constructor-tipos.ts";
import { borrador, boton, campo, numero, type DraftConfig } from "./constructor-borrador.ts";
import { camaras, conjuntos } from "./constructor-biblioteca.ts";

const opciones = (a: [string,string][]) => el("select", {}, ...a.map(([value,textContent]) => el("option", { value,textContent })));
type Origen = () => Obj | undefined;
function destino(panel: HTMLElement, origen: Origen, anterior?: string) {
  const id = campo(panel, tx("Source ID", "ID de origen"), el("input", { maxLength: 16, value: anterior ?? origen()?.id ?? "" }));
  panel.append(boton(tx("Use current source", "Usar origen actual"), () => { id.value = origen()?.id ?? ""; }));
  return id;
}
function reglas(origen: Origen, config: DraftConfig<Regla>) {
  const ordenes: [string,string][] = [["play",tx("Play", "Reproducir")],["pausa",tx("Pause", "Pausar")],["posicion",tx("Seek", "Ir a posición")],["alternar",tx("Toggle", "Alternar")],["parar",tx("Stop", "Parar")]];
  return borrador<Regla>(tx("Video rules", "Reglas de vídeo"), ARCHIVO,
    tx("Use a trigger or adventure event ID.", "Use el ID de un disparador o evento de aventura."),
    tx("Check IDs, whole numbers and the 64-rule limit.", "Revise los ID, los números enteros y el máximo de 64 reglas."),
    (raw, report) => {
      const rows = leerMandos(raw, (_, path) => report(`entorno/${ARCHIVO}${path}: ` +
        tx("Check the signal, IDs, command and integer bounds (64 rules max).", "Revise la señal, los ID, la orden y los límites enteros (máximo 64 reglas).")));
      // The server can only run one command per source at a given instant.
      const slots = new Map<string, number>();
      for (const [i, r] of rows.entries()) {
        const key = `${r.tipo}:${r.evento}:${r.id}:${r.espera ?? 0}`;
        const previous = slots.get(key);
        if (previous !== undefined) {
          report(`entorno/${ARCHIVO}[${i}].espera: ` + tx(`Same signal, source and delay as [${previous}]. Change the delay or remove the copy.`,
            `Misma señal, origen y espera que [${previous}]. Cambie la espera o quite la copia.`));
          return;
        }
        slots.set(key, i);
      }
      return rows;
    },
    r => `${r.tipo === "cable" ? tx("Trigger", "Disparador") : tx("Adventure", "Aventura")}: ${r.evento} → ${r.id} · ${ordenes.find(o => o[0] === r.accion)?.[1]} ${r.ms ?? ""} (+${r.espera ?? 0}s)`,
    (panel, r) => {
      const id = destino(panel, origen, r?.id);
      const tipo = campo(panel, tx("Signal", "Señal"), opciones([["cable",tx("Trigger", "Disparador")],["mision",tx("Adventure", "Aventura")]]));
      tipo.value = r?.tipo ?? "cable";
      const evento = campo(panel, tx("Event ID", "ID del evento"), el("input", { maxLength: 32, value: r?.evento ?? "" }));
      const accion = campo(panel, tx("Command", "Orden"), opciones(ordenes)); accion.value = r?.accion ?? "play";
      const espera = numero(panel, tx("Delay (s)", "Espera (s)"), r?.espera ?? 0, 0, 86400);
      const ms = numero(panel, tx("Position (ms)", "Posición (ms)"), r?.ms ?? 0, 0, MS_MAX);
      const actualizar = () => { ms.disabled = accion.value !== "posicion"; };
      accion.onchange = actualizar; actualizar();
      return () => ({ id:id.value.trim(), tipo:tipo.value, evento:evento.value.trim(), accion:accion.value,
        espera:espera.valueAsNumber, ...(ms.disabled ? {} : { ms:ms.valueAsNumber }) });
    }, config);
}
export function programasPortables(raw: unknown, report?: (message: string) => void) {
  return leerListas(raw, (_, path) => report?.(`entorno/${LISTAS}${path}: ` +
    tx("Use a unique source, valid UTC ending in Z and local tracks of 1000–86400000 ms (16 lists, 32 tracks each).",
      "Use un origen único, fecha UTC válida terminada en Z y pistas locales de 1000–86400000 ms (16 listas de 32 pistas).")));
}
function listas(origen: Origen, objetos: () => Obj[], config: DraftConfig<Programa>) {
  return borrador<Programa>(tx("Playlists and UTC", "Listas y horario UTC"), LISTAS,
    tx("Use local videos. Playback may require a gesture.", "Use vídeos locales. El navegador puede exigir una interacción."),
    tx("Check unique source, UTC ending in Z and durations (1–86400 s). Up to 16 lists of 32 tracks.",
      "Revise el origen único, la hora UTC terminada en Z y las duraciones (1–86400 s). Hasta 16 listas de 32 pistas."),
    programasPortables,
    p => `${p.id} · ${p.pistas.length} ${tx("tracks", "pistas")} · ${p.pistas.reduce((n,t) => n+t.duracion,0)/1000} s ${p.bucle ? tx("· loop", "· bucle") : ""} ${p.inicio ?? ""}`,
    (panel, p, copia) => {
      const id = destino(panel, origen, copia ? undefined : p?.id);
      const inicio = campo(panel, tx("Optional start (UTC)", "Inicio opcional (UTC)"), el("input", { value:p?.inicio ?? "", placeholder:"YYYY-MM-DDThh:mm:ssZ" }));
      const bucle = campo(panel, tx("Loop", "Bucle"), el("input", { type:"checkbox", checked:p?.bucle ?? false }));
      const archivos = new Map<string,string>();
      for (const o of objetos()) if (archivoVideo(o)) archivos.set(`${o.modelo}.${o.ext}`, o.id);
      const fuente = origen();
      const pista = archivoVideo(fuente) ? `${fuente.modelo}.${fuente.ext}` : "";
      const lista = el("ol");
      const filas: { nodo: HTMLLIElement; leer: () => Programa["pistas"][number] }[] = [];
      const agregar = boton(tx("Add track", "Añadir pista"), () => insertar(pista, 0));
      function pintar() { lista.replaceChildren(...filas.map(f => f.nodo)); agregar.disabled = filas.length >= 32; }
      function insertar(archivo: string, duracion: number) {
        const nodo = el("li");
        const menu = new Map(archivos); if (!menu.has(archivo)) menu.set(archivo, tx("Imported", "Importado"));
        const sel = campo(nodo, tx("Local file", "Archivo local"), opciones([...menu].map(([a,k]) => [a,`${k} · ${a.slice(0,8)}…${a.slice(64)}`])));
        sel.value = archivo;
        const ms = numero(nodo, tx("Duration (ms)", "Duración (ms)"), duracion, 1000, 86400000);
        if (!duracion) ms.value = "";
        const fila = { nodo, leer: () => ({ archivo:sel.value, duracion:ms.valueAsNumber }) };
        nodo.append(boton(tx("Move up", "Subir"), () => {
          const i = filas.indexOf(fila); if (i > 0) { filas.splice(i,1); filas.splice(i-1,0,fila); pintar(); sel.focus(); }
        }), boton(tx("Remove track", "Quitar pista"), () => { filas.splice(filas.indexOf(fila),1); pintar(); }));
        filas.push(fila); pintar();
      }
      panel.append(lista, agregar);
      if (p) for (const t of p.pistas) insertar(t.archivo,t.duracion); else insertar(pista,0);
      return () => ({ id:id.value.trim(), bucle:bucle.checked, ...(inicio.value.trim() ? { inicio:inicio.value.trim() } : {}), pistas:filas.map(f => f.leer()) });
    }, config);
}

/** No upload or live changes: the operator installs the resulting files. */
export function editorReglas(origen: Origen, objetos: () => Obj[]) {
  let rules: Regla[] | undefined, programs: Programa[] | undefined;
  const status = el("p", { role: "status" });
  function check() {
    status.textContent = "";
    if (!rules || !programs) return tx("Finish editing or importing both drafts first.", "Termine de editar o importar ambos borradores.");
    if (!rules.length && !programs.length) return tx("Add a rule or playlist first.", "Añada una regla o lista primero.");
    const snapshot = objetos();
    // Commands are sinks, not signal edges. Only direct file sources are legal;
    // rejecting every linked target also rules out self-links and longer cycles.
    for (const [file, entries] of [[ARCHIVO, rules], [LISTAS, programs]] as const) {
      for (const [i, { id }] of entries.entries()) {
        const source = snapshot.find(o => o.id === id);
        const mirrors = snapshot.filter(o => o.fuenteVideo === id);
        if (!archivoVideo(source) || source.fuenteVideo || !mirrors.length || !mirrors.every(archivoVideo)) {
          return `entorno/${file}[${i}].id: ` + tx("Choose a local video source with a mirror, not a chain or cycle.",
            "Elija un origen de vídeo local con réplica, sin cadenas ni ciclos.");
        }
      }
    }
    return "";
  }
  const verify = boton(tx("Check local configuration", "Comprobar configuración local"), () => {
    status.textContent = check() || tx("Source links checked. Download each non-empty file separately.",
      "Vínculos comprobados. Descargue cada archivo no vacío por separado.") +
      ` entorno/${ARCHIVO}: ${rules?.length} · entorno/${LISTAS}: ${programs?.length}`;
  });
  return el("div", {}, el("p", { textContent:tx("Local drafts only. Download before leaving. Verify IDs, rights and roles at destination, merge into entorno/ and restart.",
    "Solo borradores locales. Descárguelos antes de salir. Compruebe los ID, derechos y roles en destino, incorpórelos a entorno/ y reinicie.") }),
    reglas(origen, { check, update(rows) { rules = rows; status.textContent = ""; } }),
    listas(origen, objetos, { check, update(rows) { programs = rows; status.textContent = ""; } }),
    verify, status, camaras(), conjuntos(origen, objetos, () => rules && programs && { reglas: rules, listas: programs }));
}
