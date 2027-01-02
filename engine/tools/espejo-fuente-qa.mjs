// The QA Range's test source for the mirror (features/espejo): it plays the outside system that publishes things into the world.
// Started by the workshop's QA tab while a QA session runs; never part of a real world.
// Usage: node tools/espejo-fuente-qa.mjs <link port> <world folder>
//   The key is read from <world folder>/enlace.env (MOTOR_ENLACE_CLAVE=…, written once by the engine, mode 600) and never printed.
//   It retries until the world's link answers, publishes two scheduled tasks in the zone «qa-reloj», answers every request
//   («Tarea pausada.» / «Tarea lanzada.») and reconnects if the world restarts. Stop it with SIGTERM.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import WebSocket from "ws";
import { firmarReto } from "../packages/server/src/enlace-espejo.ts";

const [puertoTxt, mundo] = process.argv.slice(2);
const puerto = Number(puertoTxt);
if (!Number.isInteger(puerto) || puerto < 1024 || !mundo) { console.error("Uso: node tools/espejo-fuente-qa.mjs <puerto del enlace> <carpeta del mundo>"); process.exit(2); }

const COSAS = [
  { tipo: "cron", id: "qa-copia", titulo: "Copia nocturna", estado: "programado", zona: "qa-reloj", acciones: ["cron.pausar", "cron.ejecutar"] },
  { tipo: "cron", id: "qa-informe", titulo: "Informe semanal", estado: "programado", zona: "qa-reloj", acciones: ["cron.pausar", "cron.ejecutar"] },
];
const RESPUESTA = { "cron.pausar": "Tarea pausada.", "cron.ejecutar": "Tarea lanzada." };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

function clave() {
  const f = join(mundo, "enlace.env");
  if (!existsSync(f)) return null;
  const m = /^MOTOR_ENLACE_CLAVE=(.+)$/m.exec(readFileSync(f, "utf8"));
  return m ? m[1].trim() : null;
}

function conectar(k) {
  return new Promise((fin) => {
    const ws = new WebSocket(`ws://127.0.0.1:${puerto}/`);
    const mandar = (m) => ws.send(JSON.stringify({ v: 1, ...m }));
    ws.on("message", (d) => {
      let m; try { m = JSON.parse(String(d)); } catch { return; }
      if (m.t === "reto") mandar({ t: "hola", plugin: "qa-range", hermes_version: "0.0-qa", firma: firmarReto(k, m.nonce) });
      else if (m.t === "hola") { mandar({ t: "lote", objetos: COSAS }); console.log("[espejo-qa] conectada: 2 tareas publicadas"); }
      else if (m.t === "peticion") { console.log(`[espejo-qa] petición ${m.verbo}`); mandar({ t: "resultado", peticion: m.id, ok: true, texto: RESPUESTA[m.verbo] ?? "Hecho." }); }
    });
    ws.on("error", () => {});
    ws.on("close", () => fin());
  });
}

let parar = false;
process.on("SIGTERM", () => { parar = true; process.exit(0); });
while (!parar) {
  const k = clave();
  if (k) await conectar(k);
  await dormir(2000);
}
