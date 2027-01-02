// The sound and video controls share one XR dialogue owner. Only a confirmed row sends an order.
import { tx } from "../../packages/feature/src/idioma.ts";
import type { Obj, Res } from "./constructor-tipos.ts";
import { crearMandoVR } from "./constructor-xr-mando.ts";

export type ClienteVideoVR = {
  estado?: { puede?: boolean; seleccionado?: string; ultimoRechazo?: string };
  mandarVideo?(id: string, accion: "play" | "pausa" | "posicion", ms?: number): Res;
  relojVideo?(id: string): { sonando: boolean; desdeMs: number; ms: number } | undefined;
  lista?(): Obj[];
  salidaVideo?(id: string, modo: string): Res;
  vincularVideo?(id: string, fuente: string): Res;
};

export function crearVideoVR(c: ClienteVideoVR, nota: (s: string) => void) {
  const mando = crearMandoVR(c, nota);
  let opciones: string[] = [], nombres = new Map<string, string>();
  // null follows the server; the empty string is an explicit choice of the screen's own file.
  let actual = "", elegido: string | null = null, aviso = "", alimenta = false;
  let pedido: { destino: string; origen: string } | null = null;
  const rotulo = (id: string) => id ? nombres.get(id) ?? id : tx("own file", "archivo propio");
  function decir(s: string): void { aviso = s; nota(s); }
  function actualizar(o: Obj): void {
    actual = String(o.fuenteVideo || "");
    const videos = (c.lista?.() ?? []).filter(x => x.tipo === "video");
    mando.actualizar(o, videos);
    alimenta = videos.some(x => x.fuenteVideo === o.id);
    nombres = new Map(videos.map(x => [x.id, x.nombre ? `${String(x.nombre).slice(0, 24)} (${x.id})` : x.id]));
    opciones = alimenta ? [] : ["", ...videos.filter(x => x.id !== o.id && !x.fuenteVideo).map(x => x.id)];
    if (elegido === actual) { elegido = null; aviso = ""; }
    if (elegido !== null && !opciones.includes(elegido)) {
      elegido = null; decir(tx("Source unavailable.", "Origen no disponible."));
    }
  }
  function escoger(id: string): void {
    elegido = id === actual ? null : id; aviso = ""; nota(rotulo(id));
  }
  return {
    sirve: (o: Obj | null) => !!c.lista && !!c.vincularVideo && o?.tipo === "video",
    abrir(o: Obj): void { mando.volver(); elegido = null; aviso = ""; actualizar(o); },
    enMando: mando.abierto,
    rechazoMando: mando.rechazo,
    actualizar,
    // A generic acknowledgement is not proof of success. Only the destination state confirms it.
    respuesta(destino: Obj | null, abierto: string, rechazo?: string): void {
      if (!pedido) return;
      if (rechazo !== undefined) {
        if (abierto === pedido.destino) decir(`No: ${rechazo}`);
        else nota(`No: ${rechazo}`);
        pedido = null;
      } else if (!destino || (destino.fuenteVideo || "") === pedido.origen) pedido = null;
    },
    pendiente: () => pedido?.destino,
    apuntar(o: Obj, id: string): void {
      if (mando.abierto()) return;
      actualizar(o);
      if (opciones.includes(id)) escoger(id);
      else { elegido = null; decir(tx("Choose an independent video screen.", "Elija una pantalla de vídeo independiente.")); }
    },
    elegir(o: Obj, n: number): void {
      const compartido = mando.abierto(), candidato = elegido;
      actualizar(o); // revalidate the displayed ID, never apply a replacement at the same index
      if (compartido) {
        if (mando.abierto()) mando.elegir(n);
        return;
      }
      if (n === 3 && candidato === null && mando.disponible()) { mando.elegir(n); return; }
      if (n === 1 || n === 2) {
        if (!opciones.length) return;
        const i = opciones.indexOf(elegido ?? actual);
        escoger(opciones[(i + (n === 1 ? -1 : 1) + opciones.length) % opciones.length]!);
      } else if (n === 3 && elegido !== null) {
        const origen = elegido;
        const r = c.vincularVideo?.(o.id, origen);
        if (r?.ok) pedido = { destino: o.id, origen };
        if (r) decir(r.ok ? tx("Request sent.", "Solicitud enviada.") : `No: ${r.why}`);
      }
    },
    dialogo(o: Obj) {
      if (mando.abierto()) return mando.dialogo();
      const ayuda = alimenta ? tx("Disconnect its replicas first.", "Desconecte primero sus réplicas.")
        : opciones.length === 1 && !actual ? tx("No other independent screen.", "No hay otra pantalla independiente.")
        : tx("Point or use Previous / Next.", "Señale o use Anterior / Siguiente.");
      const candidato = elegido === null ? ayuda : tx(`Choice: ${rotulo(elegido)}.`, `Elección: ${rotulo(elegido)}.`);
      const accion = elegido === null ? (mando.disponible() ? tx("Shared controls", "Mando compartido") : tx("No change", "Sin cambios"))
        : elegido ? tx("Use this source", "Usar este origen") : tx("Disconnect", "Desconectar");
      return {
        nombre: tx("Video source", "Origen de vídeo"),
        texto: `${rotulo(o.id)} · ${tx("Now", "Ahora")}: ${rotulo(actual)}. ${candidato} ${aviso}`.trim(),
        opciones: [tx("Previous", "Anterior"), tx("Next", "Siguiente"), accion, tx("Close", "Cerrar")],
      };
    },
  };
}