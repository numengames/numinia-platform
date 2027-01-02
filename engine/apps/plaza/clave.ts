// clave, the page's controller: asks a question and sends the typed answer; the server decides (features/clave).
// Both doors call `pedir(id)`: a dialogue option with `responde` (misiones `alEscribe`) and a lock of method `palabra`
// (apps/plaza/cerradura.ts). How it is typed comes from what the device can do (./clave-logica.ts): a text box, the headset's
// system keyboard, or the in-world keyboard of the VR panel (packages/render/src/menu-teclado.ts, drawn by xr-menu.ts through `vistaVR()`).
// Everything the browser gives is injected, so the node tests drive it with fakes (test/clave-pagina.test.ts).
import { crearTeclado, type Tecla } from "../../packages/render/src/menu-teclado.ts";
import { formaDeResponder, type FormaDeResponder } from "./clave-logica.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

type Res = { ok: true } | { ok: false; why: string };
/** The text box part (apps/plaza/clave-html.ts in the page, a fake in the tests). */
export type CajaClave = {
  mostrar(pregunta: string): void;
  ocultar(): void;
  nota(texto: string): void;
  /** Does the box have the keyboard's focus now (checked after asking for the system keyboard in an immersive session)? */
  enfocada(): boolean;
};
export type OpcionesClave = {
  clave: {
    pregunta(id: string, idioma: string): string;
    responder(id: string, texto: string): Res;
    alCambiar(f: (que: string, id: string) => void): () => void;
    estado: { ultimoFallo: string; ultimaEspera: number; ultimoRechazo: string };
  };
  caja: CajaClave;
  inmersivo: () => boolean;
  /** `XRSession.isSystemKeyboardSupported` of the running session. */
  tecladoSistema: () => boolean;
  idioma: () => string;
  /** Show the VR panel so the in-world keyboard is seen (xr-menu.ts). */
  abrirPanelVR?: () => void;
  esperar?: (f: () => void, ms: number) => unknown;
  /** The most bytes the server accepts. */
  max?: number;
};
export type VistaTecladoVR = { tipo: "teclado"; pregunta: string; texto: string; mayus: boolean; nota: string; etiqueta: (t: Tecla) => string; pulsar: (id: string) => void };

export function montarClave(o: OpcionesClave) {
  const esperar = o.esperar ?? ((f, ms) => setTimeout(f, ms));
  const teclado = crearTeclado(o.max ?? 64);
  let activa: string | null = null, forma: FormaDeResponder = "html", nota = "";

  const cerrar = (): void => { if (activa === null) return; activa = null; nota = ""; teclado.limpiar(); o.caja.ocultar(); };
  const pregunta = (): string => (activa ? o.clave.pregunta(activa, o.idioma()) : "");

  /** Open the question `id`. Call it inside the click or the key press (a system keyboard needs a gesture). */
  function pedir(id: string): Res {
    const texto = o.clave.pregunta(id, o.idioma());
    if (!texto) return { ok: false, why: tx(`there is no question «${id}» in this world`, `no hay ninguna pregunta «${id}» en este mundo`) };
    cerrar();
    activa = id; nota = ""; teclado.limpiar();
    forma = formaDeResponder({ inmersivo: o.inmersivo(), tecladoSistema: o.tecladoSistema() });
    if (forma === "teclado-vr") { o.abrirPanelVR?.(); return { ok: true }; }
    o.caja.mostrar(texto);
    if (forma === "sistema") {
      // the runtime may refuse to show its keyboard: if the box did not keep the focus, the in-world keyboard takes over
      esperar(() => {
        if (activa !== id || forma !== "sistema" || o.caja.enfocada()) return;
        o.caja.ocultar();
        forma = formaDeResponder({ inmersivo: o.inmersivo(), tecladoSistema: o.tecladoSistema() }, true);
        o.abrirPanelVR?.();
      }, 700);
    }
    return { ok: true };
  }

  /** The text box sent its text (Enter / «Send»). */
  function enviar(texto: string): Res {
    if (activa === null) return { ok: false, why: tx("no question is open", "no hay ninguna pregunta abierta") };
    return o.clave.responder(activa, texto);
  }

  o.clave.alCambiar((que, id) => {
    if (activa === null) return;
    if (que === "acierto" && id === activa) { cerrar(); return; }
    if (que === "fallo" && id === activa) { nota = o.clave.estado.ultimoFallo; o.caja.nota(nota); teclado.limpiar(); }
    if (que === "rechazado") { nota = o.clave.estado.ultimoRechazo; o.caja.nota(nota); }
  });

  return {
    pedir, enviar, cerrar,
    abierta: (): string | null => activa,
    forma: (): FormaDeResponder | null => (activa ? forma : null),
    /** What the VR panel draws while the in-world keyboard is the way to type; null otherwise (leaving VR closes it). */
    vistaVR(): VistaTecladoVR | null {
      if (activa === null || forma !== "teclado-vr") return null;
      if (!o.inmersivo()) { cerrar(); return null; }
      return {
        tipo: "teclado", pregunta: pregunta(), texto: teclado.texto, mayus: teclado.mayus,
        nota: nota || tx("Type the answer, then press ↵.", "Escribe la respuesta y pulsa ↵."),
        etiqueta: (t) => teclado.etiqueta(t),
        pulsar: (tecla) => {
          const efecto = teclado.pulsar(tecla);
          if (efecto === "cerrar") { cerrar(); return; }
          if (efecto === "enviar") {
            if (!teclado.texto) { nota = tx("Write something first.", "Escribe algo primero."); return; }
            const r = enviar(teclado.texto);
            if (!r.ok) nota = r.why;
          }
        },
      };
    },
  };
}
