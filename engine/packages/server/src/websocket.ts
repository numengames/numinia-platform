// websocket: the server end of the players' sockets: who is let in at the door, which socket each entity has, and who is cut
// off (full world, address caps, roles, silence, inactivity). server.ts builds it and gives the Instance its callbacks.
import type { IncomingMessage, Server } from "node:http";
import { WebSocketServer } from "ws";
import type { WebSocket } from "ws";
import type { Instance } from "../../instance/src/index.ts";
import { CIERRE_INACTIVO, CIERRE_INUNDACION, CIERRE_LENTO, CIERRE_LLENO, CIERRE_REEMPLAZO, CIERRE_ROLES, CIERRE_SILENCIO, CIERRE_TOPE_IP, FUNCIONES_DE_ENLACE, MSG, PASE_MAX, WS_FRAME_MAX, esReanudar, esVisitaDeEnlace } from "../../net/src/index.ts";
import type { Transport } from "../../net/src/index.ts";
import { hostLocal, motivoAjeno, origenAdmitido } from "./embed-espejo.ts";
import type { vozDe } from "./idioma-salida.ts";
import { crearVigiaInactividad, limiteInactivoMs } from "./inactividad.ts"; // H1: one idle person's connection is closed after MOTOR_INACTIVO_MIN minutes
import { cierresVacios, motivoDeCierre } from "./metrics.ts";
import { crearClaveOrigen, crearCuenta, IDENTIDADES_IP_MIN, motivoIdentidades } from "./origen.ts"; // A05-M4: what an address remembers
import type { ServerOptions } from "./server.ts";
import type { Sesiones } from "./sesiones.ts";
import { CONEXIONES_POR_IP_DEFECTO, crearAvisoProxy, crearTopeIp, ipDeConexion, motivoTopeIp } from "./tope-ip.ts"; // O4a: per-address connection cap

/** Total bytes sent over every WebSocket ever opened by this process (survives disconnects). */
let bytesOut = 0;
export const bytesEnviados = (): number => bytesOut;

/** Server end of one WebSocket, behind the engine's Transport interface. */
export function wsTransport(ws: WebSocket): Transport {
  let cb: (b: Uint8Array) => void = () => {};
  const t = {
    sentBytes: 0,
    send(bytes: Uint8Array) { if (ws.readyState === 1) { ws.send(bytes); t.sentBytes += bytes.length; bytesOut += bytes.length; } },
    buffered: () => ws.bufferedAmount, // BP1: what the `ws` library still holds for this socket (the instance skips snapshots over a cap)
    onMessage(f: (b: Uint8Array) => void) { cb = f; },
  };
  ws.on("message", (data, isBinary) => {
    if (!isBinary || !(data instanceof Buffer)) { cb(new Uint8Array(0)); return; } // text frames and fragments are never read; an empty frame still spends the budget (A03-M8)
    // maxPayload is PASE_MAX (the biggest frame any message has); every other type keeps the old WS_FRAME_MAX: over it, close as the WebSocket library used to
    if (data.byteLength > WS_FRAME_MAX && data[0] !== MSG.PASE) { ws.close(1009, "message too big"); return; }
    cb(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  });
  return t;
}

export type ContextoConexiones = {
  o: ServerOptions;
  log: (line: string) => void;
  voz: ReturnType<typeof vozDe>;
  inst: () => Instance; // the instance is built after this (it takes these callbacks)
};

export function crearConexiones({ o, log, voz, inst }: ContextoConexiones) {
  const sockets = new Map<number, WebSocket>();
  const origenes = new WeakMap<WebSocket, string | null>(); // the key of the address each socket counts under (memory only)
  const claveOrigen = crearClaveOrigen(); // A05-M4: from here on an address is only this key
  const avisoProxy = crearAvisoProxy(o.proxyConfiable === true, log);
  const origenDe = (req: IncomingMessage): string | null => { avisoProxy(req.socket.remoteAddress, req.headers); return claveOrigen(ipDeConexion(req.socket.remoteAddress, req.headers["x-forwarded-for"], o.proxyConfiable === true)); };
  // A mirror shows the owner's private tasks: when this server listens on this machine only, a page of any other site is not let in (embed on or off).
  const ajenoAlEspejo = (req: IncomingMessage): string | null => ((hostLocal(o.host) || o.host === "::1") && o.espejo?.() ? motivoAjeno(req.headers.origin, req.headers.host) : null);
  const maxIp = o.maxConexionesIp ?? CONEXIONES_POR_IP_DEFECTO, maxIdentidades = o.identidadesIpMin ?? (maxIp > 0 ? Math.max(IDENTIDADES_IP_MIN, maxIp) : 0);
  const identidadesIp = crearCuenta(maxIdentidades, 60_000);
  const counts = { aceptadas: 0, cerradas: 0, rechazadasLlenas: 0, rechazadasIp: 0 };
  const topeIp = crearTopeIp(maxIp);
  const cierres = cierresVacios(), cortadosPorSilencio = new Set<number>(), cortadosPorLento = new Set<number>(); // MIS-233: how each connection ended (a page we cut for silence never answers our close frame: it ends as 1006, so it is remembered here)

  let ocupados = 0;
  const actualizarOcupacion = () => {
    if (!o.cambioOcupacion) return;
    let ahora = inst().enPuerta; // a page that is still loading: the world must not fall asleep on it
    for (const c of inst().conns) if (!c.who?.id.startsWith("ia-")) ahora++;
    if (ahora !== ocupados) {
      ocupados = ahora;
      o.cambioOcupacion(ahora);
    }
  };

  /** What the Instance asks of the socket of one entity. */
  const paraLaInstancia = {
    alEntrar: () => actualizarOcupacion(),
    billeteRechazado: (e: number) => { try { sockets.get(e)?.close(CIERRE_ROLES, voz("billete rechazado")); } catch { /* gone */ } },
    nuevaIdentidad: (e: number) => { const ws = sockets.get(e); if (identidadesIp.sumar((ws && origenes.get(ws)) ?? null, 1, Date.now())) return true; try { ws?.close(CIERRE_TOPE_IP, motivoIdentidades(maxIdentidades)); } catch { /* gone */ } setTimeout(() => ws?.terminate(), 1000).unref(); return false; },
    reemplazar: (e: number) => { const ws = sockets.get(e); if (!ws) return; try { ws.close(CIERRE_REEMPLAZO, voz("reemplazada")); } catch { /* gone */ } setTimeout(() => ws.terminate(), 1000).unref(); },
    inunda: (e: number) => { const ws = sockets.get(e); if (!ws) return; try { ws.close(CIERRE_INUNDACION, voz("inundacion: demasiadas tramas")); } catch { /* gone */ } setTimeout(() => ws.terminate(), 1000).unref(); },
    lento: (e: number) => { const ws = sockets.get(e); if (!ws) return; cortadosPorLento.add(e); try { ws.close(CIERRE_LENTO, voz("lento")); } catch { /* gone */ } setTimeout(() => ws.terminate(), 1000).unref(); },
  };

  /** Start taking sockets on `http`. */
  const abrir = (http: Server, sesiones: Sesiones, aforo: () => number): WebSocketServer => {
    // maxPayload = PASE_MAX (2048, H3b): the one message that needs more than the old 1024 is the world pass (600-1300 B). The library
    // checks the size before anything is read, so the biggest legal frame has to fit here; wsTransport cuts the others at WS_FRAME_MAX as before.
    // M9: with embed mode ON the world is a loopback one and any web page open in the browser could reach it: the upgrade then admits only Origin
    // absent (not a browser), "null" (the sandboxed frame) or the world's own address; the rest gets 403. Embed off or no embed option: no check, as always,
    // unless the world has a mirror and listens on this machine only (ajenoAlEspejo): then a local Host is asked for too.
    const wss = new WebSocketServer({ server: http, maxPayload: PASE_MAX, perMessageDeflate: false,
      verifyClient: o.embed || o.espejo ? (info: { origin: string; req: IncomingMessage }, cb: (ok: boolean, code?: number, msg?: string) => void) => {
        const origin = info.req.headers.origin; // the library hands "" for an absent one: read the header itself
        const ajeno = ajenoAlEspejo(info.req);
        if (ajeno) cb(false, 403, ajeno);
        else if (!o.embed?.activo() || origenAdmitido(origin, info.req.headers.host)) cb(true); else cb(false, 403, "origen no admitido");
      } : undefined });
    wss.on("connection", (ws, req) => {
      // H7: full = the world's aforo (or the engine's capacity): refused at the door with the reason the page shows
      const ocupadas = inst().conns.length + inst().enPuerta;
      if (ocupadas >= aforo()) { counts.rechazadasLlenas++; ws.close(CIERRE_LLENO, voz(`lleno ${ocupadas}/${aforo()}`)); return; }
      // O4a: one address may not take the whole world: past its cap the door closes with the reason that says how to fix it
      const claveIp = origenDe(req);
      if (!topeIp.entrar(claveIp)) { counts.rechazadasIp++; ws.close(CIERRE_TOPE_IP, motivoTopeIp(topeIp.max)); return; }
      counts.aceptadas++;
      // dardos enlazados: `?enlace=dardos` = a page of another world that only plays the darts here (no avatar for anybody, darts only)
      const entity = inst().connect(wsTransport(ws), undefined, req.headers.host, esVisitaDeEnlace(req.url) ? FUNCIONES_DE_ENLACE : undefined, esReanudar(req.url)); // ADR-080: the host an outside agent signs; U1R: `?reanudar=1` = the same person coming back after a drop
      sockets.set(entity, ws);
      origenes.set(ws, claveIp);
      sesiones.abrir(entity);
      actualizarOcupacion();
      ws.on("close", (code) => {
        topeIp.salir(claveIp); counts.cerradas++; cierres[cortadosPorSilencio.delete(entity) ? "silencio" : cortadosPorLento.delete(entity) ? "lento" : motivoDeCierre(code)]++;
        if (sockets.get(entity) !== ws) return; // U1R: this entity number is someone else's by now (a slow close of a replaced socket): never let go of theirs
        sockets.delete(entity); sesiones.cerrar(entity, { cierre: code }); inst().disconnect(entity);
        actualizarOcupacion();
      });
      ws.on("error", () => ws.terminate());
    });
    return wss;
  };

  let vigia: ReturnType<typeof setInterval> | undefined, vigiaInactividad: ReturnType<typeof setInterval> | null = null;
  /** The two watchdogs that drop connections by time. */
  const vigilar = (plazos: { presentarseMs: number; inactivoMin: Parameters<typeof limiteInactivoMs>[0] }): void => {
    // t_9cb3f636: a page that sends heartbeats and then goes quiet has lost its connection without closing it: drop it now (its avatar
    // leaves for everyone) instead of waiting minutes for the network. Pages without heartbeats (AIs, bots, old pages) are never judged.
    vigia = setInterval(() => {
      for (const e of inst().puertaCaducada(plazos.presentarseMs)) { const ws = sockets.get(e); if (ws) { try { ws.close(CIERRE_SILENCIO, voz("sin presentarse")); } catch { /* gone */ } setTimeout(() => ws.terminate(), 1000).unref(); } }
      for (const e of inst().expirarSilencio(o.silencioMs)) { const ws = sockets.get(e); if (ws) { cortadosPorSilencio.add(e); try { ws.close(CIERRE_SILENCIO, voz("sin latido")); } catch { /* gone */ } setTimeout(() => ws.terminate(), 1000).unref(); } } }, 250);
    vigia.unref?.();

    // H1: the inactivity clock of ONE person at a time (never of the world): who a page of a person is and when they last acted lives in the instance; the
    // notice (INACTIVO, to that person alone) goes one minute before the close, and a gesture cancels it. The close is explicit, with its reason, so the page
    // says why and does not reconnect by itself. AIs, bots, old pages (no heartbeat) and visits by link are never judged. 0 = off.
    const inactivoMs = limiteInactivoMs(plazos.inactivoMin);
    const relojInactividad = inactivoMs > 0 ? crearVigiaInactividad({ limiteMs: inactivoMs }) : null;
    vigiaInactividad = relojInactividad ? setInterval(() => {
      const a = relojInactividad.barrer(inst().ahoraMs(), inst().actividadPersonas());
      for (const x of a.avisar) inst().avisarInactividad(x.entity, x.segundos);
      for (const e of a.cancelar) inst().avisarInactividad(e, null);
      for (const e of a.cerrar) {
        const ws = sockets.get(e); if (!ws) continue;
        log(`[inactividad] entidad ${e}: ${inactivoMs / 60_000} min sin actividad, se cierra su conexión`);
        try { ws.close(CIERRE_INACTIVO, voz(`inactivo ${inactivoMs / 60_000}`)); } catch { /* gone */ }
        setTimeout(() => ws.terminate(), 1000).unref();
      }
    }, Math.max(50, Math.min(1000, Math.round(inactivoMs / 10)))) : null;
    vigiaInactividad?.unref?.();
  };

  return {
    counts, cierres, origenDe, ajenoAlEspejo, actualizarOcupacion, paraLaInstancia, abrir, vigilar,
    /** The address key of an entity's socket (roles). */
    origenDeEntidad: (e: number): string | null => origenes.get(sockets.get(e)!) ?? null,
    /** The world's roles take someone out. */
    cerrarPorRoles: (e: number): void => { sockets.get(e)?.close(CIERRE_ROLES, voz("fuera")); }, // the reason went out in the chat just before
    pararVigias: (): void => { clearInterval(vigia); if (vigiaInactividad) clearInterval(vigiaInactividad); },
  };
}
