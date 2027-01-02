// mundo-cli (C6): the image's own tools for a world, so a machine never re-implements the engine's zip rules.
//   copia      the world in MOTOR_MUNDO (/mundo) as its mundo@2 zip, to stdout; works with the world running or stopped
//              (a read-only mount is enough: it writes nothing there). Running: the world as saved — the engine writes
//              what changed every second, and a journal line still being written is left out (consistent, ≤ 1 s behind)
//   comprobar  the zip on stdin: exit 0 = a world this engine reads; else exit 1 and ONE line saying why (stderr)
//   importar   the zip on stdin unpacked into MOTOR_MUNDO, which must be EMPTY; the same rules; nothing left on failure
//   docker run --rm --network none -v <datos/id>:/mundo:ro <imagen> copia      > mundo.zip
//   docker run --rm --network none -i <imagen> comprobar                      < mundo.zip
//   docker run --rm --network none -i -v <datos/id>:/mundo <imagen> importar   < mundo.zip
// Without a container: node packages/server/src/entrada.ts copia|comprobar|importar (MOTOR_MUNDO=<carpeta>).
import { createWriteStream, existsSync, mkdtempSync, readdirSync, statSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Readable, Writable } from "node:stream";
import { carpetaMundo, escribirManifiesto } from "./mundo-carpeta.ts";
import { idiomaDelMundo, IDIOMA_CODIGO } from "./idiomas.ts";
import { vozDe } from "./idioma-salida.ts";
import { CAMBIO_NOTA, cambiarPartes, cambiosDeMundo, exportarMundo, IMPORTANDO, importarMundo, PARTES, TOPES } from "./mundo-zip.ts";
import { infoMotor } from "./version.ts";
import { ErrorZip } from "./zip.ts";

const MB = 1024 * 1024;
export type Salida = { out: Writable; err: (linea: string) => void };

/** stdin to a file, at most `max` bytes (more = ErrorZip «grande»). */
async function aFichero(entrada: Readable, ruta: string, max: number): Promise<number> {
  return new Promise((ok, ko) => {
    const out = createWriteStream(ruta, { flags: "wx", mode: 0o600 });
    let n = 0, fuera = false;
    entrada.on("data", (c: Buffer) => {
      n += c.length;
      if (n > max && !fuera) { fuera = true; entrada.unpipe(out); out.destroy(); ko(new ErrorZip("grande", `el zip pasa de ${Math.round(max / MB)} MB`)); }
    });
    entrada.on("error", ko);
    out.on("error", (e) => { if (!fuera) ko(e); });
    out.on("finish", () => { if (!fuera) ok(n); });
    entrada.pipe(out);
  });
}

/** The language these tools speak: the world's own ficha.json (English when it names none, as the server does); with no
 *  ficha to read (no world, a zip that cannot be opened), MOTOR_IDIOMA; else Spanish. */
function idiomaCli(aventura?: string): string {
  if (aventura && existsSync(join(aventura, "ficha.json"))) return idiomaDelMundo(aventura);
  const v = (process.env.MOTOR_IDIOMA ?? "").trim();
  return IDIOMA_CODIGO.test(v) ? v : "es";
}
/** `es` for a Spanish world, `en` for any other. */
export const decirCli = (aventura?: string) => {
  const idioma = idiomaCli(aventura), voz = vozDe(idioma);
  return { t: (es: string, en: string) => (idioma === "es" ? es : en), voz, motivo: (e: unknown) => e instanceof ErrorZip ? `${voz(e.message)} (${idioma === "es" ? "regla" : "rule"}: ${e.regla})` : voz(String((e as Error)?.message ?? e)) };
};
const unaLinea = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 400);

export async function copia(raiz: string, s: Salida): Promise<number> {
  const c = carpetaMundo(raiz), d = decirCli(c.aventura);
  if (!existsSync(c.datos) && !existsSync(c.aventura) && !existsSync(c.manifiesto)) { s.err(d.t(`copia: en ${c.raiz} no hay un mundo (ni datos/ ni aventura/ ni mundo.json)`, `copy: there is no world in ${c.raiz} (no datos/, aventura/ or mundo.json)`)); return 1; }
  if (existsSync(join(c.raiz, CAMBIO_NOTA))) { s.err(d.t(`copia: en ${c.raiz} hay un cambio de mundo a medias: arranca el servidor para terminarlo y vuelve a copiar`, `copy: ${c.raiz} has a half-done world change: start the server to finish it, then copy again`)); return 1; }
  try {
    const r = await exportarMundo(s.out, { datos: c.datos, subidas: c.activos, aventura: existsSync(c.aventura) ? c.aventura : null, entorno: existsSync(c.entorno) ? c.entorno : null, apps: join(c.raiz, "apps") }, infoMotor());
    await new Promise<void>((ok) => (s.out === process.stdout ? ok() : s.out.end(ok)));
    for (const a of r.avisos) s.err(`${d.t("copia: ojo", "copy: note")}: ${unaLinea(d.voz(a))}`);
    const mb = (r.bytes / MB).toFixed(1);
    s.err(d.t(`copia: ${r.ficheros} ficheros del mundo, ${mb} MB (numinia-engine/mundo@2)`, `copy: ${r.ficheros} world files, ${mb} MB (numinia-engine/mundo@2)`));
    return 0;
  } catch (e) { s.err(`${d.t("copia: no pude hacerla", "copy: could not make it")}: ${unaLinea(d.motivo(e))}`); return 1; }
}

export async function comprobar(entrada: Readable, s: Salida, topes = TOPES): Promise<number> {
  const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "comprobar-"));
  const aventura = join(tmp, "mundo", "aventura");
  try {
    await aFichero(entrada, join(tmp, "mundo.zip"), topes.zip);
    const r = await importarMundo(join(tmp, "mundo.zip"), join(tmp, "mundo"), topes);
    const d = decirCli(aventura), mb = (r.bytes / MB).toFixed(1);
    for (const a of r.avisos) s.err(`${d.t("comprobar: ojo", "check: note")}: ${unaLinea(d.voz(a))}`);
    s.out.write(d.t(`vale: ${r.esquema}, ${r.ficheros} ficheros, ${mb} MB (${r.partes.join(", ") || "vacío"}); copia de ${r.motor || "?"} ${r.creado}\n`, `ok: ${r.esquema}, ${r.ficheros} files, ${mb} MB (${r.partes.join(", ") || "empty"}); copy from ${r.motor || "?"} ${r.creado}\n`));
    return 0;
  } catch (e) { const d = decirCli(aventura); s.err(`${d.t("no vale", "not valid")}: ${unaLinea(d.motivo(e))}`); return 1; }
  finally { await rm(tmp, { recursive: true, force: true }); }
}

export async function importar(entrada: Readable, raiz: string, s: Salida, topes = TOPES): Promise<number> {
  const c = carpetaMundo(raiz), antes = decirCli(c.aventura);
  try { if (!statSync(c.raiz).isDirectory()) throw new Error(); } catch { s.err(antes.t(`importar: no existe la carpeta ${c.raiz}`, `import: the folder ${c.raiz} does not exist`)); return 1; }
  const hay = readdirSync(c.raiz);
  if (hay.length) {
    const lista = `${hay.slice(0, 3).join(", ")}${hay.length > 3 ? "…" : ""}`;
    s.err(antes.t(`importar: ${c.raiz} no está vacía (${lista}): solo importo en una carpeta vacía`, `import: ${c.raiz} is not empty (${lista}): I only import into an empty folder`)); return 1;
  }
  const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "importar-"));
  const nuevo = join(c.raiz, `${IMPORTANDO}${process.pid}`);
  try {
    await aFichero(entrada, join(tmp, "mundo.zip"), topes.zip);
    const r = await importarMundo(join(tmp, "mundo.zip"), nuevo, topes);
    await cambiarPartes(c.raiz, cambiosDeMundo(nuevo)); // a cut here is finished at the next start
    await rm(nuevo, { recursive: true, force: true });
    await mkdir(c.raiz, { recursive: true });
    escribirManifiesto(c, infoMotor());
    const d = decirCli(c.aventura), mb = (r.bytes / MB).toFixed(1), ejemplo = r.partes.includes("aventura") ? "" : d.t("; la aventura de ejemplo se pone al arrancar", "; the example adventure is put in at start-up");
    for (const a of r.avisos) s.err(`${d.t("importar: ojo", "import: note")}: ${unaLinea(d.voz(a))}`);
    s.out.write(d.t(`importado: ${r.esquema}, ${r.ficheros} ficheros, ${mb} MB en ${c.raiz} (${r.partes.join(", ")}${ejemplo})\n`, `imported: ${r.esquema}, ${r.ficheros} files, ${mb} MB into ${c.raiz} (${r.partes.join(", ")}${ejemplo})\n`));
    return 0;
  } catch (e) {
    const d = decirCli(join(nuevo, "aventura"));
    s.err(`${d.t("importar: no vale", "import: not valid")}: ${unaLinea(d.motivo(e))}`);
    await rm(nuevo, { recursive: true, force: true });
    for (const p of [...PARTES, "mundo.json", CAMBIO_NOTA]) await rm(join(c.raiz, p), { recursive: true, force: true }); // back to empty
    return 1;
  } finally { await rm(tmp, { recursive: true, force: true }); }
}
