// The panel knows the server's command, not the decoder or a live server time.
// Show the start anchor, never extrapolate from a local clock or guess a duration.
import { tx } from "../../packages/feature/src/idioma.ts";
import type { Obj } from "./constructor-tipos.ts";
import type { ClienteVideoVR } from "./constructor-xr-video.ts";

const archivo = (o: Obj) => o.tipo === "video" && (o.ext === "mp4" || o.ext === "webm") &&
  typeof o.modelo === "string" && /^[a-f0-9]{64}$/.test(o.modelo);
const segundos = (ms: number) => tx(`${ms / 1000} s`, `${String(ms / 1000).replace(".", ",")} s`);
const pasos = [1000, 100, 10, 1, 10000, 60000, 3600000, 36000000, 360000000];

export function crearMandoVR(c: ClienteVideoVR, nota: (s: string) => void) {
  let origen = "", aviso = "", paso = 0, ms = 0;
  const modos = ["auto", "imagen", "audio", "ambos"];
  const etiqueta = (i: number) => tx(["Default", "Picture", "Audio", "Both"][i]!, ["Predeterminada", "Imagen", "Sonido", "Ambos"][i]!);
  let destino = "", indice = 0, actual = 0;
  let pagina: "salida" | "fuente" | "mando" | "posicion" | "confirmar" = "fuente";
  function volver() { pagina = "fuente"; aviso = ""; }
  function actualizar(o: Obj, lista: Obj[]) {
    const id = String(o.fuenteVideo || o.id);
    const valido = c.estado?.puede && c.estado.seleccionado === o.id && c.mandarVideo && c.relojVideo && archivo(o) &&
      lista.some(x => x.id === id && !x.fuenteVideo && archivo(x)) &&
      lista.some(x => x.id !== id && x.fuenteVideo === id && archivo(x) && (!o.fuenteVideo || x.id === o.id));
    const nuevo = valido ? id : "";
    if (nuevo !== origen || destino !== o.id) { volver(); origen = nuevo; destino = o.id; }
    actual = Math.max(0, modos.indexOf(String(o.salidaVideo ?? "auto")));
  }
  function decir(s: string) { aviso = s; nota(s); }
  function elegir(n: number) {
    if (!origen || !Number.isInteger(n) || n < 1 || n > 4) return;
    if (pagina === "fuente") { pagina = "mando"; return; }
    if (pagina === "salida") {
      if (n === 4) return volver();
      if (n === 3) { pagina = "mando"; return; }
      if (n === 1) { indice = (indice + 1) % modos.length; return; }
      const r = c.salidaVideo?.(destino, modos[indice]!);
      if (r) decir(r.ok ? tx("Request sent.", "Solicitud enviada.") : `No: ${r.why}`);
      return;
    }
    if (pagina === "posicion") {
      if (n === 4) { pagina = "confirmar"; return; }
      if (n === 3) paso = (paso + 1) % pasos.length;
      else ms = Math.min(2_000_000_000, Math.max(0, ms + (n === 1 ? -1 : 1) * pasos[paso]!));
      nota(segundos(n === 3 ? pasos[paso]! : ms)); return;
    }
    if (pagina === "confirmar") {
      if (n === 2) { pagina = "posicion"; return; }
      if (n === 3) { ms = 0; nota(segundos(ms)); return; }
      if (n === 4) { pagina = "mando"; aviso = ""; return; }
    } else {
      if (n === 4) { if (c.salidaVideo) { indice = actual; pagina = "salida"; } else volver(); return; }
      if (n === 3) {
        ms = Math.max(0, Math.min(2_000_000_000, Math.round(c.relojVideo?.(origen)?.ms ?? 0)));
        paso = 0; aviso = ""; pagina = "posicion"; return;
      }
    }
    const accion = pagina === "confirmar" ? "posicion" : n === 1 ? "play" : "pausa";
    const r = c.mandarVideo?.(origen, accion, accion === "posicion" ? ms : 0);
    if (!r) return;
    if (r.ok) pagina = "mando";
    decir(r.ok ? tx("Request sent.", "Solicitud enviada.") : `No: ${r.why}`);
  }
  function dialogo() {
    if (pagina === "salida") return {
      nombre: tx("This output", "Esta salida"), texto: `${destino}: ${etiqueta(actual)}. ${aviso}`,
      opciones: [tx("Next mode", "Otro modo"), tx(`Apply: ${etiqueta(indice)}`, `Aplicar: ${etiqueta(indice)}`), tx("Controls", "Mando"), tx("Back to source", "Volver al origen")],
    };
    const r = c.relojVideo?.(origen);
    const estado = !r ? tx("Automatic loop or syncing", "Bucle automático o sincronizando")
      : r.sonando ? tx(`Play from ${segundos(r.ms)}`, `Marcha desde ${segundos(r.ms)}`)
      : tx(`Paused at ${segundos(r.ms)}`, `Pausa en ${segundos(r.ms)}`);
    const seekTarget = pagina === "mando" ? "" : tx(` · Target: ${segundos(ms)}`, ` · Destino: ${segundos(ms)}`);
    const salto = segundos(pasos[paso]!);
    return {
      nombre: tx("Shared video controls", "Mando compartido de vídeo"),
      texto: `${tx("Source", "Origen")}: ${origen} · ${estado}${seekTarget}. ${aviso}`.trim(),
      opciones: pagina === "mando" ? [tx("Resume", "Reanudar"), tx("Pause", "Pausar"), tx("Set position", "Fijar posición"), c.salidaVideo ? tx("Output / back", "Salida / volver") : tx("Back to source", "Volver al origen")]
        : pagina === "posicion" ? [tx(`Subtract ${salto}`, `Restar ${salto}`), tx(`Add ${salto}`, `Sumar ${salto}`), tx("Change step", "Cambiar paso"), tx("Review", "Revisar")]
        : [tx(`Apply ${segundos(ms)}`, `Aplicar ${segundos(ms)}`), tx("Adjust", "Ajustar"), tx("Set target to zero", "Poner destino a cero"), tx("Cancel", "Cancelar")],
    };
  }
  return { actualizar, volver, elegir, dialogo, disponible: () => !!origen, abierto: () => pagina !== "fuente",
    rechazo: () => decir(`${tx("Server rejection", "Rechazo del servidor")}: ${c.estado?.ultimoRechazo ?? ""}`) };
}