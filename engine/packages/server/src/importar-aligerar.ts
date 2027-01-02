// importar-aligerar: the async second half of a world import (the first, importar-hyperfy.ts, is synchronous).
// 1. A .glb over the upload cap (`limits.json` upload_max_glb; the cap is never raised) is made lighter: the house optimiser
//    (optimizar.ts) and then the optional `aligerar` hook (tools/aligerar-activos.ts: lossless), the smaller result wins. A file that
//    now fits is written under its new sha256 and every thing that used it is repointed; one that still does not fit stays
//    flagged («split it by zones»). 2. Every thing with `colision: "malla"` has its triangles read now (the same reader the
//    server uses); one the server could not build (too many triangles, Draco…) is lowered to `caja` and reported, so a world
//    never ships a collision it will not have. Rewrites `datos/objetos.json` and the report. Never throws on a bad file.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { carpetaMundo } from "./mundo-carpeta.ts";
import { TOPES_MB } from "../../net/src/ficheros.ts";
import { optimizarGlb } from "./optimizar.ts";
import { triangulosDeGlb, TRIANGULOS_MAX_MALLA } from "../../sim/src/colision-glb.ts";
import { informeTexto, type InformeImportacion } from "./importar-hyperfy.ts";

export type Aligerar = (bytes: Uint8Array) => Promise<Uint8Array | null>;
export type InformeAligerado = { archivo: string; nuevo: string | null; antes: number; despues: number; metodo: string };

export async function aligerarImportacion(destino: string, informe: InformeImportacion, opts: { aligerar?: Aligerar; trianguloMax?: number } = {}): Promise<InformeImportacion> {
  const c = carpetaMundo(destino), fichero = join(c.datos, "objetos.json");
  if (!existsSync(fichero)) return informe;
  const doc = JSON.parse(readFileSync(fichero, "utf8")) as { state: [string, { value: Record<string, unknown> }][] };
  const avisos = informe.avisos ?? (informe.avisos = []);
  const tope = TOPES_MB.glb * 1024 * 1024, aligerados: InformeAligerado[] = [];
  const nuevoDe = new Map<string, string>(); // old sha256 → new sha256

  for (const av of [...avisos]) {
    if (av.tipo !== "tamano" || !av.archivo.endsWith(".glb")) continue;
    const sha = av.archivo.slice(0, -4), ruta = join(c.activos, av.archivo);
    if (!existsSync(ruta)) continue;
    const bytes = readFileSync(ruta);
    const candidatos: { b: Uint8Array; metodo: string }[] = [];
    try { const r = await optimizarGlb(bytes); if (r.bytes) candidatos.push({ b: r.bytes, metodo: "optimizar" }); } catch { /* keep going */ }
    if (opts.aligerar) { try { const b = await opts.aligerar(bytes); if (b) candidatos.push({ b, metodo: "aligerar-activos" }); } catch { /* keep going */ } }
    candidatos.sort((a, b) => a.b.length - b.b.length);
    const mejor = candidatos[0];
    if (!mejor || mejor.b.length >= bytes.length) { aligerados.push({ archivo: av.archivo, nuevo: null, antes: bytes.length, despues: bytes.length, metodo: "ninguno" }); continue; }
    if (mejor.b.length > tope) { aligerados.push({ archivo: av.archivo, nuevo: null, antes: bytes.length, despues: mejor.b.length, metodo: mejor.metodo }); av.detalle += `; aligerado a ${(mejor.b.length / 1048576).toFixed(1)} MB (${mejor.metodo}) y aún pasa del tope: divídelo por zonas en varios modelos`; continue; }
    const nuevo = createHash("sha256").update(mejor.b).digest("hex");
    writeFileSync(join(c.activos, `${nuevo}.glb`), mejor.b);
    if (nuevo !== sha) unlinkSync(ruta);
    nuevoDe.set(sha, nuevo);
    aligerados.push({ archivo: av.archivo, nuevo: `${nuevo}.glb`, antes: bytes.length, despues: mejor.b.length, metodo: mejor.metodo });
    avisos.splice(avisos.indexOf(av), 1);
  }
  for (const [, { value }] of doc.state) { const n = nuevoDe.get(String(value.modelo)); if (n && value.ext === "glb") value.modelo = n; }
  const copiados = informe.activos.copiados;
  for (const a of aligerados) if (a.nuevo) { const i = copiados.findIndex((x) => `${x.sha256}.${x.ext}` === a.archivo); if (i >= 0) copiados[i] = { sha256: a.nuevo.slice(0, -4), ext: "glb", bytes: a.despues }; }

  // malla things: can the server build them? if not → caja (every `malla` thing was given its box by the first half).
  const mallas: { id: string; nombre: string; triangulos: number }[] = [];
  const col = informe.colision;
  const max = opts.trianguloMax ?? TRIANGULOS_MAX_MALLA;
  for (const [id, { value }] of doc.state) {
    if (value.colision !== "malla") continue;
    const ruta = join(c.activos, `${String(value.modelo)}.${String(value.ext)}`);
    const bajar = (razon: string) => {
      const caja = Number(value.bx1) > Number(value.bx0);
      value.colision = caja ? "caja" : "ninguna"; value.solido = caja;
      if (col) { col.malla--; if (caja) col.caja++; else { col.ninguna++; col.sinColision.push({ id, nombre: String(value.nombre), razon }); } }
      avisos.push({ tipo: "colision", archivo: id, detalle: `«${String(value.nombre)}»: la malla no se puede construir (${razon}); ${caja ? "queda con colisión de caja" : "queda sin colisión"}. Aligera el modelo o quita su regla «malla»` });
    };
    if (!existsSync(ruta)) { bajar("falta el fichero del modelo"); continue; }
    const r = await triangulosDeGlb(readFileSync(ruta), { max });
    if (!r.ok) { bajar(r.issues[0]?.message ?? "no se lee"); continue; }
    mallas.push({ id, nombre: String(value.nombre), triangulos: r.value.triangulos });
  }
  if (col) col.mallas = mallas;
  informe.aligerados = aligerados;
  writeFileSync(fichero, JSON.stringify(doc));
  writeFileSync(join(destino, "informe-importacion.json"), JSON.stringify(informe, null, 1) + "\n");
  writeFileSync(join(destino, "informe-importacion.txt"), informeTexto(informe));
  return informe;
}
