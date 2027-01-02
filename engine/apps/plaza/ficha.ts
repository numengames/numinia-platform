// Player sheet (C). The sections remain open to world features; only the selected tab is refreshed.
import { el } from "./dom.ts";
import { crearDialogo } from "./paneles.ts";
import { teclas } from "./teclas.ts";
import { resumenTexto } from "./inventario-resumen.ts";
import { retratoDe, insigniasDelLibro, lineaDeTu, equipoDeLaLista, aventurasEnCurso } from "./tu-logica.ts";
import { ICONO_TIPO, SILUETA, nombreConCuenta, rarezaDe, type Objeto } from "./bolsa-rejilla.ts";
import { HUECOS_HOLO, dibujoHolo } from "./ficha-holo.ts";
import { montarCambioDeNombre } from "./ficha-nombre.ts";
import { ESCALERA } from "./escalera.ts";
import { boton, botonera, datos, fila, ic, nota, pestanas, titulo } from "./piezas.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts";

export type HostFicha = {
  session: { entity: number; who: { id: string; nombre: string } | null; stats: { rttMs: number; visible: number } };
  view: { backend: string; power: { mobile: boolean; battery: boolean; scale: number; targetFps(active: boolean): number }; vr: { active: boolean }; ar: { state: string } };
  desde(): number;
  otros(): Record<string, any>;
  avatar?(): { id?: string; nombre: string } | null;
  cambiarAvatar?(): void;
  miNombre?(): string | null;
  ponerNombre?(nombre: string): { ok: true } | { ok: false; why: string };
  mundo?(): string;
};
export type Seccion = { titulo: string | (() => string); orden: number; vivo?: boolean; pestana?: string; sinTitulo?: boolean; pintar(caja: HTMLElement): void };
export const PESTANAS = [
  { id: "personaje", titulo: "Personaje" }, // i18n-ok: key; displayed through tituloPestana
  { id: "reserva", titulo: "Reserva" }, // i18n-ok: key; displayed through tituloPestana
] as const;
export const tituloPestana = (id: string): string => id === "personaje" ? tx("Character", "Personaje") : id === "reserva" ? tx("Reserve", "Reserva") : id === "insignias" ? tx("Badges", "Insignias") : id;
const PESTANA_DE: Record<string, string> = { inventario: "reserva", reserva: "reserva" };
export { ESCALERA };
export const estadoVisible = (e: string): string => e === "Estable" ? tx("Stable", "Estable") : e === "Desestabilizado" ? tx("Destabilised", "Desestabilizado") : e === "Confundido" ? tx("Confused", "Confundido") : e === "Colapsado" ? tx("Collapsed", "Colapsado") : e === "Aletargado" ? tx("Lethargic", "Aletargado") : e;

export function pares(caja: HTMLElement, filas: [string, string][]): void {
  const firma = JSON.stringify(filas);
  if (caja.dataset.firma === firma) return;
  caja.dataset.firma = firma;
  caja.replaceChildren(datos(filas));
}
const texto = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };

export function montarFicha(h: HostFicha, abridor: HTMLButtonElement) {
  const secciones = new Map<string, Seccion>(), cajas = new Map<string, HTMLElement>();
  void import("./ficha-estilo.ts").catch(() => null);
  const atajo = (accion: string) => document.documentElement.dataset.aparato?.startsWith("movil") ? "" : teclas.etiqueta(accion);
  const nombrePanel = () => [tx("You", "Tú"), atajo("ficha")].filter(Boolean).join(" · ");
  const panel = crearDialogo({ id: "ficha", titulo: nombrePanel, tecla: "KeyC", accion: "ficha", boton: abridor, alAbrir: construir });
  teclas.alCambiar(() => texto(panel.dialog.querySelector("h2")!, nombrePanel()));
  let activa = "personaje", deEspalda = false;
  const nombreActual = (): string => h.miNombre?.()?.trim() || h.session.who?.nombre?.trim() || tx("Guest", "Invitado");
  const ver = (id: "aventuras" | "insignias"): void => {
    const libro = h.otros().libro;
    if (!libro?.abrir) return;
    panel.cerrar();
    if (id === "insignias") libro.abrir?.("insignias");
    else libro.abrir?.("aventuras");
  };
  function pintar(s: Seccion, c: HTMLElement): void {
    try { s.pintar(c); } catch { delete c.dataset.firma; c.replaceChildren(nota(tx("Could not load this section. Reopen the sheet to try again.", "No se pudo cargar esta sección. Vuelve a abrir la ficha para reintentar."))); }
  }
  function construir(): void {
    cajas.clear();
    const cambiar = (id: string) => { activa = id; construir(); document.getElementById(`ficha-pestana-${id}`)?.focus(); };
    const nav = pestanas({ rotulo: tx("Your sheet", "Tu ficha"), opciones: PESTANAS.map(({ id }) => ({ id, texto: tituloPestana(id) })), elegida: activa, alElegir: cambiar }).el;
    nav.setAttribute("role", "tablist");
    for (const b of Array.from(nav.children) as HTMLButtonElement[]) {
      const id = b.dataset.id!; b.id = `ficha-pestana-${id}`; b.dataset.pestana = id;
      b.removeAttribute("aria-pressed"); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(id === activa)); b.setAttribute("aria-controls", "ficha-hoja"); b.tabIndex = id === activa ? 0 : -1;
      b.prepend(ic(id === "personaje" ? "user" : "backpack", 18));
    }
    nav.addEventListener("keydown", (e) => {
      const i = PESTANAS.findIndex((t) => t.id === activa), d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!d && e.key !== "Home" && e.key !== "End") return;
      e.preventDefault(); cambiar(PESTANAS[e.key === "Home" ? 0 : e.key === "End" ? PESTANAS.length - 1 : (i + d + PESTANAS.length) % PESTANAS.length].id);
    });
    const hoja = el("div", { className: "hoja", id: "ficha-hoja" }); hoja.dataset.pestana = activa; hoja.setAttribute("role", "tabpanel"); hoja.setAttribute("aria-labelledby", `ficha-pestana-${activa}`);
    for (const [id, s] of [...secciones].sort((a, b) => a[1].orden - b[1].orden)) {
      const p = s.pestana ?? PESTANA_DE[id];
      if ((PESTANAS.some((x) => x.id === p) ? p : "personaje") !== activa) continue;
      const sec = el("section"), t = titulo(typeof s.titulo === "function" ? s.titulo() : s.titulo), caja = el("div");
      t.id = `ficha-${id}`; sec.dataset.seccion = id; sec.setAttribute("aria-labelledby", t.id);
      if (s.sinTitulo || id === "inventario") {
        sec.removeAttribute("aria-labelledby"); sec.setAttribute("aria-label", t.textContent ?? "");
      } else sec.append(t);
      sec.append(caja); hoja.append(sec); cajas.set(id, caja); pintar(s, caja);
    }
    const inv = h.otros().inventario;
    if (activa === "reserva" && inv?.abrir) {
      const k = atajo("bolsa");
      const b = fila({ nombre: tx("Bag", "Mochila"), icono: "backpack", marca: k, va: !k, alPulsar: () => { panel.cerrar(); inv.abrir(); } });
      if (k) b.setAttribute("aria-keyshortcuts", k); hoja.append(b);
    }
    panel.cuerpo.replaceChildren(nav, hoja);
  }
  cadaVisible(() => {
    if (!panel.abierto) return;
    for (const [id, s] of secciones) { const c = cajas.get(id); if (s.vivo && c) pintar(s, c); }
  }, 1000);
  const api = {
    abrir: (pestana?: string) => { if (pestana === "insignias") return ver("insignias"); if (pestana && PESTANAS.some((t) => t.id === pestana) && pestana !== activa) { activa = pestana; if (panel.abierto) construir(); } panel.abrir(); },
    cerrar: () => panel.cerrar(), abierto: () => panel.abierto, pestana: () => activa,
    seccion(id: string, s: Seccion): void { secciones.set(id, s); if (panel.abierto) construir(); },
    quitarSeccion(id: string): void { secciones.delete(id); if (panel.abierto) construir(); },
    texto: (): string => panel.dialog.textContent ?? "",
  };

  function personaje(c: HTMLElement): () => void {
    const nombre = titulo(""), linea = nota(""); nombre.classList.add("tu-nombre"); linea.classList.add("tu-linea");
    const id = el("div", { className: "fi-id" }, nombre, linea);
    if (h.ponerNombre) montarCambioDeNombre(id, { actual: nombreActual, pedir: h.ponerNombre, cambiado: actualizar });
    const centro = el("div", { className: "tu-marco" }, dibujoHolo());
    const izq = el("div", { className: "fi-col" }), der = el("div", { className: "fi-col" });
    const figura = el("div", { className: "fi-holo" }, izq, centro, der); figura.setAttribute("role", "group");
    const estado = el("span"), equipo = el("span"), carga = el("span"); equipo.setAttribute("aria-live", "polite");
    const rotuloCarga = tx("Load", "Carga"); carga.setAttribute("role", "meter"); carga.setAttribute("aria-label", rotuloCarga); carga.setAttribute("aria-valuemin", "0");
    let seleccion = "", resumen = "";
    const huecos = HUECOS_HOLO.map((s) => {
      const b = boton("", { tipo: "silencioso" }); b.dataset.h = s.id;
      (s.lado === "i" ? izq : der).append(b);
      b.addEventListener("click", () => { seleccion = seleccion === s.id ? "" : s.id; mostrarEquipo(); });
      return b;
    });
    function mostrarEquipo(): void {
      for (const b of huecos) b.setAttribute("aria-pressed", String(b.dataset.h === seleccion));
      texto(equipo, huecos.find(b => b.dataset.h === seleccion)?.title ?? resumen);
    }
    const girar = boton("", { icono: "arrow-clockwise", alPulsar: () => { deEspalda = !deEspalda; actualizar(); } }); girar.classList.add("tu-girar");
    const acciones = botonera(girar); acciones.classList.add("tu-acciones");
    if (h.cambiarAvatar) {
      const cambiar = boton(tx("Change avatar", "Cambiar avatar"), { alPulsar: () => { panel.cerrar(); h.cambiarAvatar!(); } }); cambiar.classList.add("tu-cambiar"); acciones.prepend(cambiar);
    }
    const aventuras = boton(tx("See adventures", "Ver aventuras"), { alPulsar: () => ver("aventuras") }); aventuras.classList.add("tu-libro");
    const insignias = boton(tx("See badges", "Ver insignias"), { alPulsar: () => ver("insignias") }); insignias.classList.add("tu-ver-libro");
    const ficha = datos([[tx("State", "Estado"), estado], [tx("You carry", "Llevas contigo"), equipo], [tx("Adventures under way", "Aventuras en curso"), aventuras], [rotuloCarga, carga], [tx("Badges", "Insignias"), insignias]]);
    const ocultar = (n: HTMLElement, v: boolean) => { n.closest("dl > div")!.toggleAttribute("hidden", v); };
    c.replaceChildren(id, figura, acciones, ficha);
    let foto = "", firma = "", sinGiro: string | undefined;
    function actualizar(): void {
      const otros = h.otros(), av = h.avatar?.(), inicio = h.desde();
      const e = estadoVisible(otros.estado?.actual?.() || "Estable");
      texto(nombre, nombreActual()); if (nombre.title !== nombre.textContent) nombre.title = nombre.textContent ?? "";
      texto(linea, `${tituloPestana("personaje")} · ${av?.nombre || e}`); texto(estado, e);
      estado.title = ["Estable", ...ESCALERA].map(estadoVisible).join(" → ");
      linea.title = lineaDeTu({ avatar: av?.nombre, mundo: h.mundo?.(), ms: inicio ? performance.now() - inicio : 0 });
      girar.hidden = sinGiro === av?.id || !retratoDe(av?.id, "espalda"); if (girar.hidden) deEspalda = false;
      girar.title = deEspalda ? tx("Turn to the front", "Girar de frente") : tx("Turn to the back", "Girar de espalda"); girar.setAttribute("aria-label", girar.title);
      const url = retratoDe(av?.id, deEspalda ? "espalda" : "cuerpo") ?? "";
      if (foto !== url) {
        foto = url; centro.querySelector("img")?.remove(); centro.classList.remove("con-retrato");
        if (url) {
          // The 512 × 768 WebP goes straight to the compositor, never through a CSS-sized canvas.
          const img = el("img", { decoding: "async", alt: `${av!.nombre}, ${deEspalda ? tx("back", "de espalda") : tx("front", "de frente")}` });
          img.onload = () => { if (img.parentNode === centro) centro.classList.add("con-retrato"); };
          img.onerror = () => {
            if (img.parentNode !== centro) return;
            img.remove(); sinGiro = av?.id; girar.hidden = true;
            if (deEspalda) { deEspalda = false; actualizar(); }
          };
          centro.append(img); img.src = url;
        }
      }
      const inv = otros.inventario, r = inv?.resumen?.(); ocultar(equipo, !r);
      if (r) {
        const { arma, reliquias } = equipoDeLaLista(inv.lista?.()), nueva = JSON.stringify([arma, reliquias, r]);
        if (nueva !== firma) {
          firma = nueva; resumen = r.portados ? resumenTexto(r) : tx("Nothing equipped", "Sin equipar");
          figura.setAttribute("aria-label", tx(`Equipment: ${r.portados} of 4`, `Equipo: ${r.portados} de 4`));
          HUECOS_HOLO.forEach((s, i) => {
            const obj = s.forma === "arma" ? arma : reliquias[s.idx], b = huecos[i];
            b.replaceChildren(ic(obj ? obj.icono || ICONO_TIPO[obj.tipo] : SILUETA[s.forma], 26));
            b.title = obj ? nombreConCuenta(obj) : s.forma === "arma" ? tx("No weapon", "Sin arma") : tx("No relic", "Sin reliquia");
            if (obj) b.dataset.r = rarezaDe(obj); else delete b.dataset.r;
            b.setAttribute("aria-label", `${s.forma === "arma" ? tx("Weapon", "Arma") : tx(`Relic ${s.idx + 1}`, `Reliquia ${s.idx + 1}`)}: ${b.title}`);
          });
          mostrarEquipo();
        }
      }
      for (const b of huecos) b.hidden = !r;
      const cg = otros.carga?.actual?.(), hayCarga = Number.isFinite(cg?.valor) && Number.isFinite(cg?.max) && cg.max > 0;
      ocultar(carga, !hayCarga);
      if (hayCarga) {
        const m = Math.round(cg.max), v = Math.max(0, Math.min(m, Math.round(cg.valor)));
        texto(carga, `${v} / ${m}`); carga.setAttribute("aria-valuemax", String(m)); carga.setAttribute("aria-valuenow", String(v));
      }
      const libro = otros.misiones?.libro?.(), lista = Array.isArray(libro) ? libro : [];
      ocultar(aventuras, !otros.libro?.abrir); ocultar(insignias, !otros.libro?.abrir);
      const diario = tx("Open the adventure journal", "Abrir el libro de aventuras"), tecla = atajo("misiones");
      const enCurso = aventurasEnCurso(lista).map(a => [a.titulo, a.pasos ? `${Math.min(a.pasos, a.paso + 1)} / ${a.pasos}` : "", a.siguiente].filter(Boolean).join(" · ")).join("\n");
      aventuras.title = [tecla ? `${diario} (${tecla})` : diario, enCurso || tx("No adventure under way. Talk to people in the plaza to start one.", "Ninguna aventura en curso. Habla con la gente de la plaza para empezar una.")].join("\n");
      insignias.title = insigniasDelLibro(lista).map(x => `${x.conseguida ? "✓" : tx("Pending", "Pendiente")} · ${x.nombre} · ${x.mision}`).join("\n") || tx("Finish adventures to earn badges.", "Termina aventuras para ganar insignias.");
    }
    return actualizar;
  }
  let fichaActual: HTMLElement | null = null, refrescar: () => void;
  api.seccion("personaje", { titulo: () => tituloPestana("personaje"), orden: 10, vivo: true, sinTitulo: true, pintar(c) {
    if (fichaActual !== c || !c.querySelector(".fi-id")) { refrescar = personaje(c); fichaActual = c; }
    refrescar();
  } });
  api.seccion("reserva", { titulo: () => tituloPestana("reserva"), orden: 60, vivo: true, pintar(c) {
    const inv = h.otros().inventario, r = inv?.resumen?.(), lista: Objeto[] = inv?.lista?.() ?? [];
    const firma = JSON.stringify([r, lista]); if (c.dataset.firma === firma) return;
    c.dataset.firma = firma;
    if (!r) { c.replaceChildren(nota(tx("This world has no inventory.", "Este mundo no guarda inventario."))); return; }
    if (!lista.length) { c.replaceChildren(nota(tx("Your reserve is empty. Open the bag to manage your items.", "Tu reserva está vacía. Abre la mochila para organizar tus objetos."))); return; }
    c.replaceChildren(datos(lista.map(o => [nombreConCuenta(o), o.portado ? tx("With you", "Contigo") : tx("Stored", "Guardado")])), nota(resumenTexto(r)));
  } });
  api.seccion("inventario", { titulo: () => tx("Goods and receipts", "Bienes y recibos"), orden: 70, pintar: c => c.replaceChildren(nota(tx("This world does not store goods.", "Este mundo no guarda bienes."))) });
  return api;
}
