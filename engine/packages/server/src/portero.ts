// Loopback-only composition root. Keep the public port stable across cold starts.
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { configPortero, caraDormida, faltaEnMotor, type ConfigPortero } from "./portero-config.ts";
import { proceso } from "./portero-proceso.ts";
import { cupo } from "./portero-cupo.ts";
import { puerta } from "./portero-http.ts";
import { medidas, vista } from "./portero-medidas.ts";
import { leerVacioMin } from "./dormir.ts";

export async function iniciarPortero(c: ConfigPortero, www: string) {
  const mundos = new Map(c.mundos.map(m => [m.id, m]));
  const hijos = new Set<ReturnType<typeof proceso>>();
  const puertas: Server[] = [];
  let cerrado = false;
  const datos = medidas(c.archivo);
  let disponibilidad = 0;
  const plazas = cupo(c.maximo, (id, cambio) => {
    if (cerrado) throw new Error("Gate shutting down");
    const hijo = proceso(mundos.get(id)!, n => {
      if (n === 0) disponibilidad++;
      cambio(n);
    }, www);
    hijos.add(hijo);
    void hijo.salida.then(() => { hijos.delete(hijo); disponibilidad++; });
    return hijo;
  }, datos.registrar);
  async function escuchar(s: Server, puerto: number) {
    s.listen(puerto, "127.0.0.1");
    await once(s, "listening");
    puertas.push(s);
    return (s.address() as { port: number }).port;
  }
  async function cerrar() {
    if (cerrado) return;
    cerrado = true;
    for (const s of puertas) { s.close(); s.closeAllConnections(); }
    await Promise.all([...hijos].map(h => h.parar()));
    datos.cerrar();
  }
  try {
    const puertos: number[] = [];
    for (const m of c.mundos) {
      const s = puerta({ actual: () => plazas.actual(m.id), despertar: () => plazas.despertar(m.id),
        disponibilidad: () => disponibilidad, ficha: caraDormida(m.carpeta) });
      puertos.push(await escuchar(s, m.puerto));
    }
    const panel = createServer((req, res) => {
      res.setHeader("cache-control", "no-store");
      if (req.method !== "GET") return res.writeHead(405).end();
      if (req.url === "/resumen") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(datos.resumen()));
      if (req.url === "/") return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(vista());
      res.writeHead(404).end();
      return undefined;
    });
    return { puertos, medidas: await escuchar(panel, c.medidas), cerrar };
  } catch (e) { await cerrar(); throw e; }
}

async function main() {
  const archivo = process.argv[2];
  let raw: unknown;
  try { raw = JSON.parse(readFileSync(archivo, "utf8")); }
  catch { throw new Error("Run npm run portero -- /absolute/path/to/registry.json with a readable JSON registry."); }
  const r = configPortero(raw, process.env.MOTOR_MAX_MUNDOS);
  if (!r.ok) throw new Error(`${r.issues[0].path}: ${r.issues[0].message}`);
  const c = r.value;
  const vacio = leerVacioMin(process.env.MOTOR_VACIO_MIN);
  if (!vacio.ok) throw new Error(vacio.error);
  const www = fileURLToPath(new URL("../../../dist/plaza", import.meta.url));
  if (!statSync(join(www, "index.html"), { throwIfNoEntry: false })?.isFile()) throw new Error("Build the page first: npm run build");
  const dirs = new Set<string>();
  for (const m of c.mundos) {
    if (!statSync(m.carpeta, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`${m.id}: create the world directory first.`);
    const dir = realpathSync(m.carpeta);
    if (dirs.has(dir)) throw new Error(`${m.id}: two worlds point to the same directory.`);
    dirs.add(dir);
    if (m.entorno?.some(f => !statSync(f, { throwIfNoEntry: false })?.isFile())) throw new Error(`${m.id}: missing environment file.`);
    const falta = m.motor === undefined ? null : faltaEnMotor(m.motor);
    if (falta) throw new Error(`${m.id}: ${falta}.`);
  }
  if (process.argv[3] === "--check") { console.log(`OK: ${dirs.size} worlds, cap ${c.maximo}`); return; }
  const gate = await iniciarPortero(c, www);
  for (const sig of ["SIGTERM", "SIGINT"] as const) process.once(sig, () => void gate.cerrar());
  console.log(`[portero] ${dirs.size} worlds, cap ${c.maximo}, measures http://127.0.0.1:${gate.medidas}/`);
}
if (import.meta.main) main().catch(e => { console.error(`[portero] ${e.message}`); process.exitCode = 1; });
