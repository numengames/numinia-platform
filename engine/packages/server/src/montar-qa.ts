// QA mounting: the /qa/* doors of a server in QA mode.
import type { IncomingMessage } from "node:http";
import { join } from "node:path";
import { fxToFloat } from "../../core/src/index.ts";
import type { Instance } from "../../instance/src/index.ts";
import { ClipsQA, CARPETA_CLIPS } from "./clips-qa.ts"; // QA: the clips a tester records with the Graboso, kept in the world's sessions folder (QA mode only)
import { FinQA } from "./qa-fin.ts"; // QA: the tester ends the session from the page (a marker file + a telemetry line; QA mode only)
import { lectorAventura } from "./aventura.ts";
import { GuionQA } from "./qa-guion.ts"; // QA: the list of tests the page's card walks through (QA mode only)
import type { ServerOptions } from "./server.ts";
import type { Sesiones } from "./sesiones.ts";
import type { crearQuienEnvia } from "./subida-qa.ts";
import { ipDeConexion } from "./tope-ip.ts";
import { VozQA, CARPETA_VOZ } from "./voz-qa.ts"; // QA: the tester's voice, kept in pieces in the world's sessions folder (QA mode only)

export type ContextoPuertasQA = {
  o: ServerOptions;
  sesiones: Sesiones;
  inst: Instance;
  log: (line: string) => void;
  quienEnvia: ReturnType<typeof crearQuienEnvia<Instance["conns"][number]>>;
};

export function crearPuertasQA({ o, sesiones, inst, log, quienEnvia }: ContextoPuertasQA) {
  const quienQA = (token: string) => { const q = quienEnvia(token); return q && { id: q.id, entity: q.conexion?.entity ?? -1 }; };
  const ipQA = (req: IncomingMessage) => ipDeConexion(req.socket.remoteAddress, req.headers["x-forwarded-for"], o.proxyConfiable === true);

  // QA: POST /qa/clip keeps a clip the tester recorded with the Graboso (only when the server allows QA mode; the route does not exist otherwise)
  const clipsQA = new ClipsQA({
    qa: o.qa === true, dir: sesiones.dir ? join(sesiones.dir, CARPETA_CLIPS) : null, log, topeMB: o.clips?.topeMB, totalMB: o.clips?.totalMB,
    quien: quienQA,
    ip: ipQA,
    apuntar: (entity, datos) => { const s = inst.sim; sesiones.clip(entity, { ...datos, ...(entity >= 0 && s.world.alive[entity] && s.tf.has[entity] ? { x: Math.round(fxToFloat(s.tf.cols.x[entity]!) * 10) / 10, z: Math.round(fxToFloat(s.tf.cols.z[entity]!) * 10) / 10 } : {}) }); },
  });

  // QA: POST /qa/voz keeps a piece of the tester's voice (only when the server allows QA mode; the route does not exist otherwise)
  const vozQA = new VozQA({
    qa: o.qa === true, dir: sesiones.dir ? join(sesiones.dir, CARPETA_VOZ) : null, log, topeMB: o.vozQA?.topeMB, totalMB: o.vozQA?.totalMB,
    quien: quienQA,
    ip: ipQA,
    apuntar: (entity, datos) => sesiones.voz(entity, datos),
  });

  // QA: POST /qa/terminar marks the end of the QA session (same door as /qa/voz; the route does not exist outside QA mode)
  const finQA = new FinQA({
    qa: o.qa === true, dir: sesiones.dir ?? null, log,
    quien: quienQA,
    apuntar: (entity, datos) => sesiones.fin(entity, datos),
  });

  // QA: GET /qa/pruebas, the world's own tests for the page's QA card (the route does not exist outside QA mode)
  const guionQA = new GuionQA({ qa: o.qa === true, lector: lectorAventura(o.aventura ?? null) });

  return { clipsQA, vozQA, finQA, guionQA };
}
