// Director: the server owns all permissions, scenes and summons. Players also see the narrator
// and invitation cards. The same orders remain available through chat in a headset.
import type { Cambio, Convocatoria } from "../../features/director/client.ts";
import { anunciar, crearDialogo, escribiendo } from "./paneles.ts";
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import type { ControlClase } from "./resultados-clase.ts";
import { el } from "./dom.ts";
import { atajoMundo, nombreEntorno, paginasMundo } from "./gestion-mundo.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { ajuste, boton, botonera, campo, deslizador, fila, ic, nota, parrafo, titulo, vacio } from "./piezas.ts";

type Director = {
  estado: { puede: boolean; escenas: { id: string; nombre: string; casa: boolean }[]; ultimoRechazo: string; narraciones: { texto: string; quien: string }[]; convocatorias: Convocatoria[]; respuestas: Map<number, { vienen: number; no: number }> };
  actual(): { id: string; nombre: string; quien: string } | null;
  escena(id: string): { ok: boolean; why?: string };
  narrar(t: string): { ok: boolean; why?: string };
  convocar(t?: string): { ok: boolean; why?: string };
  acudir(id: number, si: boolean): { ok: boolean; why?: string };
  alCambiar(f: (q: Cambio) => void): () => void;
};
type Ambiente = { valores(): Record<string, unknown> | undefined; ajustar(c: Record<string, unknown>): { ok: boolean; why?: string } };
type Vista = { beacon?(x: number, z: number, text: string, ms: number): void };
export const NARRACION_MS = 9000;
export const BALIZA_MS = 60_000;

export function montarDirector(o: { dj: Director; ambiente: Ambiente; view: Vista; clase?: ControlClase }): { abrir(): void; cerrar(): void } {
  const { dj, ambiente, view } = o;
  const cartel = el("div", { id: "narrador" });
  cartel.setAttribute("role", "status"); cartel.setAttribute("aria-live", "polite"); cartel.setAttribute("aria-atomic", "true");
  document.body.appendChild(cartel);
  let quitar = 0;
  const narrar = (n: { texto: string; quien: string }) => {
    cartel.replaceChildren(el("p", { className: "texto", textContent: n.texto }), el("p", { className: "quien", textContent: `— ${n.quien}` }));
    cartel.classList.add("visible");
    clearTimeout(quitar);
    quitar = window.setTimeout(() => { cartel.classList.remove("visible"); window.setTimeout(() => { if (!cartel.classList.contains("visible")) cartel.replaceChildren(); }, 400); }, NARRACION_MS);
  };

  // Accepting lights the way; it does not move anybody.
  const tarjetas = el("div", { id: "convocatorias" });
  ligar(tarjetas, "aria-label", "Summons", "Convocatorias");
  tarjetas.addEventListener("pointerdown", (e) => e.stopPropagation());
  document.body.appendChild(tarjetas);
  const pintarConvocatorias = () => {
    tarjetas.replaceChildren(...dj.estado.convocatorias.slice(-2).map((c) => {
      const ir = boton(tx("Go", "Ir"), { tipo: "primario" }), no = boton(tx("Not now", "Ahora no"));
      ir.addEventListener("click", () => { dj.acudir(c.id, true); view.beacon?.(c.x, c.z, tx(`${c.de} is waiting for you here`, `${c.de} te espera aquí`), BALIZA_MS); anunciar(tx(`Going to ${c.de}'s summons: follow the light.`, `Vas a la convocatoria de ${c.de}: sigue la luz.`)); pintarConvocatorias(); });
      no.addEventListener("click", () => { dj.acudir(c.id, false); pintarConvocatorias(); });
      const de = parrafo(tx(`${c.de} summons you`, `${c.de} te convoca`)); de.classList.add("de");
      const t = el("section", { className: "convocatoria" }, de, parrafo(c.texto), botonera(ir, no));
      t.setAttribute("aria-label", tx(`${c.de} summons you: ${c.texto}`, `${c.de} te convoca: ${c.texto}`));
      return t;
    }));
  };

  const puerta = el("button", { type: "button", id: "dirigir", hidden: !dj.estado.puede });
  const nombre = () => tx("Director", "Director");
  alCambiarIdioma(() => { puerta.title = nombre(); puerta.replaceChildren(ic("game-controller", 18), el("span", { textContent: puerta.title })); });
  const barra = document.getElementById("barra-arriba"), construir = document.getElementById("construir");
  if (barra && construir?.parentElement === barra) construir.after(puerta); else (barra ?? document.body).appendChild(puerta);
  puerta.addEventListener("click", (e) => { if (!dj.estado.puede) e.stopImmediatePropagation(); }, true);
  const ventana = crearDialogo({ id: "panel-director", titulo: nombre, tecla: "KeyK", accion: "director", boton: puerta, permitido: () => dj.estado.puede,
    alAbrir: () => { puerta.setAttribute("aria-pressed", "true"); paginas.refrescar(); pintarDiales(); },
    alCerrar: () => puerta.setAttribute("aria-pressed", "false"),
  });
  ventana.dialog.classList.add("ventana-mundo");
  ventana.cuerpo.addEventListener("keydown", (ev) => { if (teclaDeBoton(ev)) ev.stopPropagation(); });
  const abrir = () => { if (dj.estado.puede) ventana.abrir(); };
  const cerrar = () => ventana.cerrar();
  const fallo = (mensaje: string) => { estado.textContent = mensaje; };
  const decirFallo = (r: { ok: boolean; why?: string }) => { if (!r.ok) fallo(r.why ?? tx("Could not apply the change.", "No se pudo aplicar el cambio.")); else estado.textContent = ""; };

  const actualP = nota(""); actualP.classList.add("gestion-aviso");
  const escenasPropias = el("div", { className: "escenas lb-pestanas" }), escenasCasa = el("div", { className: "escenas casa lb-pestanas" });
  const pintarEscenas = () => {
    const a = dj.actual();
    const ficha = (s: { id: string; nombre: string; casa: boolean }) => {
      const b = boton(s.casa ? nombreEntorno(s.id, s.nombre) : s.nombre, { alPulsar: () => decirFallo(dj.escena(s.id)) });
      b.setAttribute("aria-pressed", String(s.id === a?.id)); b.dataset.escena = s.id;
      return b;
    };
    const propias = dj.estado.escenas.filter((s) => !s.casa), casa = dj.estado.escenas.filter((s) => s.casa);
    const foco = (document.activeElement as HTMLElement | null)?.dataset.escena;
    escenasPropias.classList.toggle("lb-pestanas", propias.length > 0);
    escenasPropias.replaceChildren(...(propias.length ? propias.map(ficha) : [vacio("flag", tx("This adventure has no scenes.", "Esta aventura no tiene escenas."), tx("Choose an environment under Scene.", "Elige un entorno en Escena."))]));
    escenasCasa.replaceChildren(...casa.map(ficha));
    if (foco) Array.from(ventana.dialog.querySelectorAll<HTMLButtonElement>("[data-escena]")).find((b) => b.dataset.escena === foco)?.focus({ preventScroll: true });
    const nombreActual = a && casa.some((s) => s.id === a.id) ? nombreEntorno(a.id, a.nombre) : a?.nombre;
    actualP.textContent = a ? tx(`Scene: ${nombreActual} · set by ${a.quien}`, `Escena: ${nombreActual} · elegida por ${a.quien}`) : tx("No scene set yet.", "Aún no se ha elegido una escena.");
  };
  const dial = (id: string, nombre: () => string, min: number, max: number, paso: number, formato: (v: number) => string, cambio: (v: number) => Record<string, unknown>) => {
    let espera = 0;
    const r = deslizador({ min, max, paso, valor: min, texto: formato, alCambiar: (v) => {
      clearTimeout(espera); espera = window.setTimeout(() => { if (dj.estado.puede) decirFallo(ambiente.ajustar(cambio(v))); }, 120);
    } });
    const input = r.querySelector("input")!, salida = r.querySelector("output")!; input.id = id;
    const fila = ajuste({ nombre: nombre(), control: r });
    alCambiarIdioma(() => { fila.querySelector("label")!.textContent = nombre(); });
    return { fila, poner(valor: unknown) {
      input.value = String(valor); const t = formato(Number(input.value)); salida.textContent = t; input.setAttribute("aria-valuetext", t);
    } };
  };
  const luz = dial("dj-luz", () => tx("Light", "Luz"), 0.2, 2.5, 0.05, (v) => v.toFixed(2), (exposicion) => ({ exposicion }));
  const niebla = dial("dj-niebla", () => tx("Far fog", "Niebla lejana"), 10, 600, 5, (v) => `${v} m`, (nieblaLejos) => ({ nieblaLejos, nieblaAuto: false }));
  const pintarDiales = () => {
    const v = ambiente.valores(); luz.poner(v?.exposicion ?? 1); niebla.poner(v?.nieblaLejos ?? 380);
  };
  const texto = campo(); texto.maxLength = 280; texto.id = "dj-texto";
  ligar(texto, "aria-label", "Voice of the world", "Voz del mundo");
  ligar(texto, "placeholder", "Message", "Mensaje");
  texto.addEventListener("input", () => { estado.textContent = ""; });
  const narrarB = ligar(boton("", { tipo: "primario" }), "textContent", "Narrate", "Narrar");
  const convocarB = ligar(boton(""), "textContent", "Summon here", "Convocar aquí");
  const respuestasP = nota(""); respuestasP.setAttribute("aria-live", "polite");
  narrarB.addEventListener("click", () => { const t = texto.value.trim(); if (!t) { fallo(tx("Write the line you want to narrate.", "Escribe la línea que quieres narrar.")); texto.focus(); return; } const r = dj.narrar(t); decirFallo(r); if (r.ok) texto.value = ""; });
  convocarB.addEventListener("click", () => { const r = dj.convocar(texto.value.trim()); decirFallo(r); if (r.ok) { texto.value = ""; respuestasP.textContent = tx("Summons sent.", "Convocatoria enviada."); } });
  texto.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); narrarB.click(); } });
  const voz = ajuste({ nombre: "", control: texto }); ligar(voz.querySelector("label")!, "textContent", "Voice of the world", "Voz del mundo");
  const escena = el("div", {}, ligar(titulo(""), "textContent", "Scene", "Escena"), escenasCasa, actualP, luz.fila, niebla.fila, voz, botonera(narrarB, convocarB), respuestasP);
  const aventura = el("div", {}, ligar(titulo(""), "textContent", "Adventure scenes", "Escenas de la aventura"), escenasPropias);
  const paginas = paginasMundo(ventana.cuerpo, nombre, [
    { id: "escena", icono: "game-controller", nombre: () => tx("Scene", "Escena"), contenido: escena },
    { id: "aventura", icono: "flag", nombre: () => tx("Adventure scenes", "Escenas de la aventura"), contenido: aventura },
  ]);
  const { estado } = paginas;
  const claseB = fila({ nombre: "", va: true }); claseB.id = "dj-clase";
  ligar(claseB.querySelector(".lb-fila-n")!, "textContent", "Class results", "Resultados de la clase");
  claseB.setAttribute("aria-controls", "resultados-clase");
  alCambiarIdioma(() => {
    const convocatoria = fila({ nombre: tx("Summons", "Convocatoria"), va: true, alPulsar: () => {
      paginas.izq.querySelector<HTMLButtonElement>("[data-vista=escena]")?.click(); texto.focus();
    } });
    paginas.izq.querySelector("[data-vista=escena]")?.before(...(o.clase ? [claseB] : []), convocatoria, atajoMundo("directos", ventana.dialog));
    pintarEscenas(); pintarConvocatorias();
  });
  let resultados: Promise<{ abrir(): void; cerrar(): void }> | undefined;
  claseB.addEventListener("click", () => {
    const caja = document.getElementById("resultados-clase"), clase = o.clase;
    if (!caja || !clase || !dj.estado.puede) return;
    resultados ??= import("./resultados-clase.ts").then((m) => m.crearResultadosClase(caja, { clase, escribiendo, anunciar }));
    void resultados.then((r) => { if (dj.estado.puede && ventana.abierto) { cerrar(); r.abrir(); } }, () => { resultados = undefined; fallo(tx("Could not open the class results.", "No se pudieron abrir los resultados de la clase.")); });
  });
  let ultimaNarracion = dj.estado.narraciones.length;
  dj.alCambiar((q) => {
    if (q === "permiso") { puerta.hidden = !dj.estado.puede; if (!dj.estado.puede) { cerrar(); void resultados?.then((r) => r.cerrar()); } }
    if (q === "escenas" || q === "actual" || q === "permiso") pintarEscenas();
    if (q === "actual") pintarDiales();
    if (q === "narracion" && dj.estado.narraciones.length !== ultimaNarracion) { ultimaNarracion = dj.estado.narraciones.length; const n = dj.estado.narraciones.at(-1); if (n) narrar(n); }
    if (q === "convocatoria") pintarConvocatorias();
    if (q === "respuestas") { const ultima = [...dj.estado.respuestas.entries()].at(-1); if (ultima) respuestasP.textContent = tx(`Coming: ${ultima[1].vienen} · not now: ${ultima[1].no}`, `Vienen ${ultima[1].vienen} · ahora no ${ultima[1].no}`); }
    if (q === "rechazado") fallo(dj.estado.ultimoRechazo);
  });
  return { abrir, cerrar };
}
