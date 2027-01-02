// llamar-ia (ia-llamar S11): «Hablar con ella» and the E prompt on the page. Two ways in, one box:
//   - the button on an AI's card / sheet (gente-tarjeta.ts, gente.ts) → hablar(quien)
//   - walking INTO Ada's bubble opens the talk by itself (setting `llamar.abrirAlEntrar`, off by default; a world turns it on in its mundo.ajustes.json
//     `defectos`; never on touch or in a VR/AR session). Once per stay: if you close it, it does not come back until you leave the bubble and enter again. Outside a bubble nothing happens.
//   - «E: hablar con Ada» while you are inside Ada's bubble: the SAME prompt the holograms, the lock keypad and the video controls use (interactuar.ts
//     `locales`: it is the one «E» of the page, shown by the nearest thing in reach); it appears on the server's `entras` and goes on `sales`.
//     Since consola-ia story 8, E (and the button «Hablar con ella» while you are inside that bubble) brings up the AI's small box of three buttons
//     (consola-ia.ts: Record, Listen, Write) instead of this dialog; E again puts it away. The dialog stays for a card used from outside the bubble,
//     for `abrirAlEntrar` and for the moment before the console's chunk has arrived. The box's «Write» sends through `enviar` and asks the notice through `aviso`.
// The first time (per browser) a short notice is shown before the box: what you say is read by its brain outside the world and the answer is seen by
// those near (D-083). Then a small box sends the intent `llamar {ia, texto}` (≤ 190 bytes). The server decides everything else and answers you with
// its own notice. Names go in with textContent; innerHTML never receives text.
import { el } from "./dom.ts";
import { boton, botonera, campo as crearCampo, nota, parrafo } from "./piezas.ts";
import { vestirMarco } from "./marco-casa.ts";
import { botonCerrar } from "./cerrar.ts";
import { tx as translate } from "../../packages/feature/src/idioma.ts";
import { promptHablar, sinMarca, textos } from "./gente-ia.ts";
import { aceptarAviso, abrirSolo, avisoAceptado, crearAperturas, crearDentro } from "./llamar-nucleo.ts";
import { prepararTexto } from "../../features/llamar/client.ts";
import { TEXTO_MAX } from "../../features/llamar/feature.ts";
import type { Cerca } from "./interactuar.ts";

type Res = { ok: boolean; why?: string };
export function montarLlamarIA(o: {
  /** The page's accessor to the feature (features/llamar/client.ts). */
  llamar: { puedeBoton(quien: number): boolean; llamar(ia: number, texto: string): { ok: true } | { ok: false; why: string } };
  ia: { de(quien: number): unknown | null; alCambiar(f: (quien: number, ficha: unknown | null) => void): () => void };
  burbuja: { alEntrar(f: (ia: number, nombre: string) => void): () => void; alSalir(f: (ia: number, nombre: string) => void): () => void };
  /** Metres from you to this player, or null. */
  distancia(quien: number): number | null;
  /** The name over its head (with or without the « · IA» mark). */
  nombre(quien: number): string | null;
  /** The setting `llamar.abrirAlEntrar`: entering a bubble opens the talk by itself. Default off. */
  abrirAlEntrar?: () => boolean;
  /** Touch device or VR/AR session: the box never opens by itself there, whatever the setting says. */
  sinAbrirSolo?: () => boolean;
  idioma?: () => string;
  almacen?: Pick<Storage, "getItem" | "setItem"> | null;
  /** Story 8: the AI's box of three buttons (consola-ia.ts) when it is ready for this bubble; null = not ready (its chunk is still coming, or you are not inside that bubble): the dialog is used. */
  botonera?: (ia: number, accion: "alternar" | "abrir") => Res | null;
}) {
  const tx = () => textos(o.idioma?.());
  const dentro = crearDentro();
  const almacen = o.almacen === undefined ? (() => { try { return localStorage; } catch { return null; } })() : o.almacen;
  const existe = (ia: number): boolean => o.ia.de(ia) !== null;
  const puede = (ia: number): boolean => existe(ia) && o.llamar.puedeBoton(ia);
  const aperturas = crearAperturas();
  const enviados = new Set<(ia: number, texto: string) => void>();
  const activo = (): boolean => abrirSolo(o.abrirAlEntrar?.() ?? false, o.sinAbrirSolo?.() ?? false, false);
  const intentar = (ia: number): void => { if (aperturas.entra(ia, activo(), puede(ia), !d.open)) hablarCaja(ia); };
  o.burbuja.alEntrar((ia, nombre) => { dentro.entra(ia, nombre); intentar(ia); });
  o.burbuja.alSalir((ia) => { dentro.sale(ia); aperturas.sale(ia); });
  o.ia.alCambiar((quien, ficha) => { if (!ficha) { dentro.quita(quien); aperturas.sale(quien); } });

  // ---- the dialog: notice (first time) → box ----
  const d = el("dialog", { id: "llamar-ia", className: "panel-j5" });
  const titulo = el("h2", { id: "llamar-ia-titulo" });
  d.setAttribute("aria-labelledby", "llamar-ia-titulo");
  const aviso = parrafo(""); aviso.id = "llamar-ia-aviso";
  const aceptar = boton("", { tipo: "primario" }), cancelarA = boton("");
  aceptar.id = "llamar-ia-aceptar"; cancelarA.id = "llamar-ia-cancelar-aviso";
  const filaAviso = botonera(aceptar, cancelarA);
  const campo = crearCampo(); campo.id = "llamar-ia-texto"; campo.autocomplete = "off"; campo.enterKeyHint = "send";
  const etiqueta = el("label", { htmlFor: campo.id });
  const ayuda = nota(""); ayuda.id = "llamar-ia-ayuda";
  const contador = el("span", { id: "llamar-ia-contador", className: "lb-cuenta" });
  campo.setAttribute("aria-describedby", `${ayuda.id} ${contador.id}`);
  const enviar = boton("", { tipo: "primario" }), cancelar = boton("");
  enviar.id = "llamar-ia-enviar"; enviar.type = "submit"; cancelar.id = "llamar-ia-cancelar";
  const estado = nota(""); estado.id = "llamar-ia-estado"; estado.setAttribute("role", "status");
  const form = el("form", { id: "llamar-ia-form" }, etiqueta, campo, el("div", { className: "llamar-fila" }, ayuda, contador), botonera(enviar, cancelar), estado);
  form.noValidate = true;
  const cerrar = botonCerrar(); cerrar.addEventListener("click", () => d.close());
  d.append(el("header", {}, titulo, cerrar), el("div", { className: "cuerpo" }, aviso, filaAviso, form));
  vestirMarco(d, { marco: "otro" });
  document.body.appendChild(d);
  d.addEventListener("close", () => { for (const { ia: q } of dentro.lista()) if (!d.open) intentar(q); }); // a bubble entered while this box was open gets its turn now
  d.addEventListener("pointerdown", (e) => e.stopPropagation()); // a tap here is not a joystick touch
  d.addEventListener("keydown", (e) => e.stopPropagation()); // keep native dialog keys out of the world

  let ia = -1, paso: "aviso" | "caja" = "caja";
  const nombreDe = (q: number): string => sinMarca(o.nombre(q) ?? dentro.nombre(q) ?? "");
  function pintar(): void {
    const t = tx(), n = nombreDe(ia);
    titulo.title = titulo.textContent = `${t.cajaTitulo} ${n || translate("an AI", "una IA")}`;
    aviso.textContent = t.avisoPrevio; aceptar.textContent = t.aceptar; cancelarA.textContent = t.cancelar;
    etiqueta.textContent = t.cajaEtiqueta; ayuda.textContent = t.cajaAyuda; enviar.textContent = t.enviar; cancelar.textContent = t.cancelar;
    campo.setAttribute("aria-label", t.cajaEtiqueta);
    aviso.hidden = filaAviso.hidden = paso !== "aviso"; form.hidden = paso !== "caja";
  }
  function contar(): void {
    const p = prepararTexto(campo.value);
    contador.textContent = `${p.bytes}/${TEXTO_MAX}`;
    contador.classList.toggle("pasado", p.largo);
    enviar.disabled = p.largo;
  }
  function irACaja(): void {
    paso = "caja"; pintar(); estado.textContent = ""; campo.value = ""; contar(); campo.focus();
  }
  campo.addEventListener("input", () => { contar(); estado.textContent = ""; });
  aceptar.addEventListener("click", () => { aceptarAviso(almacen); irACaja(); });
  cancelarA.addEventListener("click", () => d.close());
  cancelar.addEventListener("click", () => d.close());
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const p = prepararTexto(campo.value);
    if (!p.texto) { estado.textContent = tx().cajaVacia; campo.focus(); return; }
    const r = o.llamar.llamar(ia, p.texto);
    if (!r.ok) { estado.textContent = r.why; return; }
    for (const f of [...enviados]) { try { f(ia, p.texto); } catch { /* a listener never breaks the send */ } } // the console's strip («Tú: …»)
    d.close(); // the server's own notice says whether the call went out
  });

  /** «Hablar con ella» (card, sheet): the AI's box of three buttons when you are inside its bubble, else the dialog. */
  function hablar(quien: number | null): Res {
    if (quien !== null && puede(quien) && dentro.lista().some((x) => x.ia === quien)) { const r = o.botonera?.(quien, "abrir"); if (r) return r; }
    return hablarCaja(quien);
  }
  /** The dialog: opens the notice (first time) or the box of text. */
  function hablarCaja(quien: number | null): Res {
    if (quien === null || !puede(quien)) return { ok: false, why: tx().noSePuede };
    if (d.open) return { ok: true };
    ia = quien;
    paso = avisoAceptado(almacen) ? "caja" : "aviso";
    if (paso === "caja") { estado.textContent = ""; campo.value = ""; }
    pintar(); contar();
    d.showModal();
    if (paso === "caja") campo.focus(); else aceptar.focus();
    return { ok: true };
  }

  /** Story 8: sends a text for the box of the console (the same rule, the same call and the same strip line as the dialog). */
  function enviarTexto(quien: number, texto: string): Res {
    if (!puede(quien)) return { ok: false, why: tx().noSePuede };
    const p = prepararTexto(texto);
    if (!p.texto) return { ok: false, why: tx().cajaVacia };
    if (p.largo) return { ok: false, why: `${p.bytes}/${TEXTO_MAX}` };
    const r = o.llamar.llamar(quien, p.texto);
    if (!r.ok) return { ok: false, why: r.why };
    for (const f of [...enviados]) { try { f(quien, p.texto); } catch { /* a listener never breaks the send */ } }
    return { ok: true };
  }

  return {
    hablar,
    enviar: enviarTexto,
    /** Story 8: the notice of the first time for a text, for the console's box (its words, whether it was accepted, and the yes). */
    aviso: { texto: (): string => tx().avisoPrevio, aceptado: (): boolean => avisoAceptado(almacen), aceptar: (): void => aceptarAviso(almacen) },
    /** Each text that went out to an AI (the console shows it as your turn). Returns the unsubscribe. */
    alEnviar: (f: (ia: number, texto: string) => void): (() => void) => { enviados.add(f); return () => enviados.delete(f); },
    /** The «Hablar con ella» button shows for this AI. */
    puede,
    abierto: (): boolean => d.open,
    /** For interactuar.ts `locales`: «E: hablar con Ada» while you are inside an AI's bubble that takes calls by button. */
    cerca(): Cerca[] {
      if (d.open) return [];
      const c = dentro.elegir(puede, o.distancia);
      if (!c) return [];
      return [{ feature: "llamar", key: `ia:${c.ia}`, intent: "llamar", prompt: promptHablar(c.nombre, o.idioma?.()), name: c.nombre, distance: c.distancia, local: () => { const r = o.botonera?.(c.ia, "alternar"); if (r) return r.ok ? { ok: true } : { ok: false, why: r.why ?? tx().noSePuede }; return hablarCaja(c.ia).ok ? { ok: true } : { ok: false, why: tx().noSePuede }; } }];
    },
    /** For tests and the page's probe: the bubbles you are inside now. */
    dentro: () => dentro.lista(),
  };
}
