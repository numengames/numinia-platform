// What the director's report needs from the page: device, average fps, console errors, and an optional note per adventure.
import { tx } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";

type Envia = { equipo(d: { navegador: string; aparato: string; pantalla: string; fps: number; motor: string; errores: string }): unknown; nota(mision: string, texto: string): { ok: boolean; why?: string } };
type Menu = { agregar(e: { id: string; etiqueta: string; describe?: string; accion(): void }): unknown };

/** Cut to what the field takes, in bytes. */
const cortar = (s: string, max: number) => { const e = new TextEncoder(); let r = s.slice(0, max); while (e.encode(r).length > max) r = r.slice(0, -1); return r; };

export function montarMedidas(o: { menu: Menu; envia: Envia; aventuras: () => readonly { id: string; titulo: string }[]; fps: () => number; aparato: () => string; motor: () => string }): void {
  const errores: string[] = [];
  const anotar = (t: unknown) => { errores.push(String(t).slice(0, 160)); if (errores.length > 5) errores.shift(); };
  addEventListener("error", (e) => anotar(e.message));
  addEventListener("unhandledrejection", (e) => anotar(e.reason));
  const original = console.error.bind(console);
  console.error = (...a: unknown[]) => { anotar(a.join(" ")); original(...a); };
  let suma = 0, n = 0;
  setInterval(() => { const f = o.fps(); if (f > 0 && !document.hidden) { suma += f; n++; } }, 2000);
  const enviar = () => { o.envia.equipo({ navegador: cortar(navigator.userAgent, 200), aparato: o.aparato(), pantalla: `${screen.width}x${screen.height}@${devicePixelRatio}`.slice(0, 24), fps: n ? Math.round(suma / n) : 0, motor: cortar(o.motor(), 80), errores: cortar(errores.join(" | "), 512) }); };
  setTimeout(enviar, 5000);
  setInterval(enviar, 30_000);

  const sel = el("select", { id: "nota-aventura" });
  const caja = el("textarea", { id: "nota-texto" });
  caja.rows = 5; caja.maxLength = 400;
  const etiqueta = (para: string) => { const l = el("label", {}); l.htmlFor = para; return l; };
  const lSel = etiqueta(sel.id), lCaja = etiqueta(caja.id);
  const guardar = el("button", { type: "button" }), cerrar = el("button", { type: "button" }), estado = el("p", {});
  estado.setAttribute("role", "status");
  const dlg = el("dialog", { id: "nota-dialogo" }, lSel, sel, lCaja, caja, el("div", {}, guardar, cerrar), estado);
  for (const ev of ["pointerdown", "keydown"]) dlg.addEventListener(ev, (e) => e.stopPropagation());
  document.body.appendChild(dlg);
  cerrar.addEventListener("click", () => dlg.close());
  guardar.addEventListener("click", () => {
    if (!sel.value) return;
    const r = o.envia.nota(sel.value, cortar(caja.value, 500));
    estado.textContent = r.ok ? tx("Note sent.", "Nota enviada.") : (r.why ?? "");
    enviar();
  });
  o.menu.agregar({ id: "nota-aventura", etiqueta: tx("Leave a note", "Dejar una nota"), describe: tx("Send a note to the adventure director.", "Envía una nota a quien dirige la aventura."), accion: () => {
    lSel.textContent = tx("Adventure", "Aventura");
    lCaja.textContent = tx("Note for whoever directs (optional)", "Nota para quien dirige (opcional)");
    guardar.textContent = tx("Send", "Enviar"); cerrar.textContent = tx("Close", "Cerrar");
    sel.replaceChildren(...o.aventuras().map((a) => { const op = el("option", {}, a.titulo); op.value = a.id; return op; }));
    estado.textContent = sel.options.length ? "" : tx("No adventure started yet.", "Aún no has empezado ninguna aventura.");
    caja.value = "";
    dlg.showModal();
  } });
}
