// A07: what the server says to a client is in the world's language. (1) No Spanish literal that can reach a client lacks its English.
// (2) A real server: permission refusal, invalid pass, refused upload, full world — English in an `en` world, today's Spanish in `es`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { unidades } from "./util/coste.ts";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { WebSocket } from "ws";
import { startServer } from "../packages/server/src/server.ts";
import { presentado } from "./presentarse.ts";
import { spawnSync } from "node:child_process";
import { extrasDelZip } from "../packages/server/src/mundo-extras.ts";
import { extraEnIdioma } from "../packages/server/src/mundo-pagina.ts";
import { enIngles, jsonEnVoz, vozDe } from "../packages/server/src/idioma-salida.ts";
import { TEXTOS_EN } from "../packages/server/src/textos-en.ts";
import { percibirMirar } from "../packages/agent/src/percepcion.ts";
import { literales, pareceCastellano } from "./literales-servidor.ts";
import { carpeta } from "./util/tmp.ts";

// Every file of packages/server/src and packages/instance/src is watched, but for these, whose words never reach a client:
const NO_LLEGAN = [
  "bench", "bench-piezas", "swarm", "bots", "bots-mapa", "puertas", "sesiones-ver", // load tests and terminal reports
  "importar-aligerar", "importar-hyp", "importar-hyperfy", "importar-reglas", "optimizar", "optimizar-cli", "optimizar-cola", "optimizar-hilo", "lod", "texturas-nivel", // terminal tools and the background copies (log)
  "entrada", "main", "mundo-cli", "mundo-carpeta", "mundo-plantilla", "dormir", "habitantes-proceso", "guion-trabajador", // start-up and command line
  "bienes", "cadena", "concesiones", // the ledger's terminal command
  "portero", "portero-config", "portero-cupo", "portero-espera", "portero-http", "portero-medidas", "portero-proceso", // the front door: its page is already es or en, by the browser's language
  "mundo-extras", // the zip's extras: en through mundo-pagina.ts (test below)
  "textos-en", "mundo-pagina", // the table itself, and the es→en pairs of the /mundo page
];
// The Spanish of a watched file that never leaves as it is (log, start-up, the other half of a pair): listed one by one, with why.
const FUERA = JSON.parse(readFileSync("test/textos-servidor.fuera.json", "utf8")) as Record<string, { porQue: string; textos: string[] }>;

test("every Spanish text that can reach a client has its English", () => {
  const faltan: string[] = [];
  for (const paquete of ["server", "instance"]) for (const f of readdirSync(`packages/${paquete}/src`).sort()) {
    const nombre = f.slice(0, -3);
    if (!f.endsWith(".ts") || NO_LLEGAN.includes(nombre)) continue;
    let fuente = readFileSync(`packages/${paquete}/src/${f}`, "utf8"), antes = 0;
    // roles-mundo.ts opens with feature declarations, translated by the agent's table (test/textos-ingles.test.ts)
    if (nombre === "roles-mundo") { const i = fuente.indexOf("export function crearRoles"); antes = fuente.slice(0, i).split("\n").length - 1; fuente = fuente.slice(i); }
    const sabidos = new Set(FUERA[`${paquete}/${nombre}`]?.textos);
    for (const l of literales(fuente)) if (pareceCastellano(l.texto) && enIngles(l.texto) === l.texto && !sabidos.has(l.texto) && l.texto.replace(/\{\d+\}/g, "").trim()) faltan.push(`${paquete}/${f}:${antes + l.linea} ${JSON.stringify(l.texto)}`);
  }
  assert.deepEqual(faltan, [], "add the English to packages/server/src/textos-en.ts (or, if it never reaches a client, the text to test/textos-servidor.fuera.json)");
});

async function mundo(idioma: string) {
  const aventura = carpeta("idioma-srv-");
  writeFileSync(join(aventura, "ficha.json"), JSON.stringify({ formato: "ficha@1", nombre: "Plaza", descripcion: "Un sitio", aforo: 2, ...(idioma === "en" ? {} : { idioma }) }));
  const activos = carpeta("idioma-act-");
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, log: () => {}, secret: "una-clave-de-prueba-larga", admin: "codigo-de-administracion-de-prueba", aventura, subidas: activos, motor: { build: "dev", commit: "0".repeat(40), imagen: "" } });
  const base = `http://127.0.0.1:${srv.port}`;
  const cierra = (ws: WebSocket) => new Promise<string>((r) => ws.on("close", (_c, m) => r(m.toString())));
  try {
    // a permission refusal and an invalid pass, over HTTP
    const permiso = await (await fetch(`${base}/apps/nada/main.ts`, { method: "PUT", body: "x" })).json() as { texto: string };
    const pase = await (await fetch(`${base}/apps/nada/main.ts`, { method: "PUT", body: "x", headers: { authorization: "Bearer mal" } })).json() as { texto: string };
    const subida = await (await fetch(`${base}/a/${"a".repeat(64)}.png`, { method: "PUT", body: "x" })).json() as { error: string };
    const dentro: WebSocket[] = []; // the world fills (aforo 2) and the next socket is refused at the door
    for (let n = 0; n < 2; n++) { const ws = presentado(new WebSocket(`ws://127.0.0.1:${srv.port}/ws`)); dentro.push(ws); await new Promise((r) => ws.once("message", r)); }
    const lleno = await cierra(new WebSocket(`ws://127.0.0.1:${srv.port}/ws`));
    for (const ws of dentro) ws.close();
    return { permiso: permiso.texto, pase: pase.texto, subida: subida.error, lleno };
  } finally { await srv.close(); }
}

test("a real server: an en world refuses in English", async () => {
  assert.deepEqual(await mundo("en"), {
    permiso: "The numinia.com pass or the administration code is missing: send it in the header Authorization: Bearer <…>",
    pase: "That pass or code is not valid.",
    subida: "Your guest ticket is missing: enter the world before uploading.",
    lleno: "full 2/2",
  });
});

test("a real server: an es world refuses with today's Spanish", async () => {
  assert.deepEqual(await mundo("es"), {
    permiso: "Falta el pase de numinia.com o el código de administración: envíalo en la cabecera Authorization: Bearer <…>",
    pase: "Ese pase o código no vale.",
    subida: "Falta tu billete de invitado: entra en el mundo antes de subir.",
    lleno: "lleno 2/2",
  });
});

test("the table keeps the holes, and a Spanish world is untouched", () => {
  for (const [es, en] of Object.entries(TEXTOS_EN)) for (const h of en.match(/\{\+?\d+\}/g) ?? []) assert.ok(es.includes(h.replace("+", "")), es);
  const es = "Te han vetado en este mundo: spam";
  assert.equal(vozDe("es")(es), es);
  assert.equal(vozDe("en")(es), "You have been banned from this world: spam");
  assert.equal(vozDe("en")("lleno 2/2"), "full 2/2");
  assert.equal(jsonEnVoz(`{"error":"conflicto","texto":"Ese pase o código no vale."}`, enIngles), `{"error":"conflicto","texto":"That pass or code is not valid."}`);
  assert.equal(jsonEnVoz("not json", enIngles), "not json");
});

test("mirar in an en world has no «Construir»", () => {
  const { texto } = percibirMirar({ mundo: "plaza", ficha: null, yo: { nombre: "Ana", entidad: 1, x: 0, y: 0, z: 0 }, puedeConstruir: true, burbuja: { funcion: false, dentro: [] }, gente: [], cosas: [], objetos: [], alcance: 20 });
  assert.match(texto, /Build: yes/);
  assert.doesNotMatch(texto, /Construir/);
});

test("a name, a report's reason and a ban's reason equal to entries of the table come through as written", () => {
  for (const x of ["fuera", "sin permisos", "lento", "a, fuera, b", "x: fuera"]) {
    assert.equal(enIngles(`${x} te ha devuelto la palabra: ya te leen y te oyen.`), `${x} has unmuted you: you can be read and heard again.`);
    assert.equal(enIngles(`Te han vetado en este mundo: ${x}`), `You have been banned from this world: ${x}`);
    assert.equal(enIngles(`Estás vetado en este mundo: ${x}`), `You are banned from this world: ${x}`);
    assert.equal(enIngles(`01:00 UTC · Ana denuncia a ${x}: «${x}»`), `01:00 UTC · Ana reports ${x}: «${x}»`);
    assert.equal(enIngles(`Aviso para moderación: ${x} denuncia a Bo: «${x}». /denuncias para ver los últimos.`), `Report for moderation: ${x} reports Bo: «${x}». /denuncias to see the latest.`);
  }
  // a hole that does carry the server's words is still said in English
  assert.equal(enIngles("Ahora solo entran miembros. Escribe /solo-miembros sí o /solo-miembros no."), "Now only members come in. Type /solo-miembros sí or /solo-miembros no.");
});

test("a world's content asked over HTTP arrives byte for byte; only the server's words are translated", async () => {
  const contenido = `{"texto":"fuera","motivo":"sin permisos",  "cosas":[{"message":"lento"}]}`;
  const apps = carpeta("idioma-apps-");
  mkdirSync(join(apps, "cartel"));
  writeFileSync(join(apps, "cartel", "app.json"), JSON.stringify({ schema: "numinia-engine/app@1", id: "cartel", nombre: "fuera", version: "1.0.0", licencia: "AGPL-3.0-only", activos: [], main: "main.ts", eventos: [], ficha: { hablado: "cartel", describe: "fuera" } }));
  writeFileSync(join(apps, "cartel", "main.ts"), contenido);
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, log: () => {}, secret: "una-clave-de-prueba-larga", admin: "codigo-de-administracion-de-prueba", apps, motor: { build: "dev", commit: "0".repeat(40), imagen: "" } });
  try {
    const r = await fetch(`http://127.0.0.1:${srv.port}/apps/cartel/main.ts`, { headers: { authorization: "Bearer codigo-de-administracion-de-prueba" } });
    assert.equal(r.status, 200);
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), Buffer.from(contenido));
  } finally { await srv.close(); }
  for (const ruta of ["/apps", "/sesiones", "/status", "/agentes"]) assert.equal(jsonEnVoz(contenido, enIngles, 200, ruta), contenido, ruta);
  // a door's answer: its own words, never what is nested in it
  assert.equal(jsonEnVoz(`{"ok":true,"texto":"sin permisos","agente":{"motivo":"fuera"}}`, enIngles, 200, "/agentes"), `{"ok":true,"texto":"no permissions","agente":{"motivo":"fuera"}}`);
  assert.equal(jsonEnVoz(`{"ok":false,"problemas":[{"path":"texto","message":"no es un objeto"}]}`, enIngles, 200, "/espejo/embed"), `{"ok":false,"problemas":[{"path":"texto","message":"not an object"}]}`);
});

test("a 1 MB answer: world content is not even read", (t) => {
  const mb = JSON.stringify({ ok: true, cosas: Array.from({ length: 20000 }, (_, i) => ({ n: i, texto: "un texto del mundo numero " + i })) });
  for (const [ruta, estado] of [["/apps", 200], ["/agentes", 200], ["/apps", 500]] as const) {
    const u = unidades(() => assert.equal(jsonEnVoz(mb, enIngles, estado, ruta), mb));
    t.diagnostic(`${mb.length} bytes, ${estado} ${ruta}: ${u.toFixed(1)} CPU units`);
    assert.ok(u < 200, `${u.toFixed(1)} CPU units`);
  }
});

test("nested server texts are said in English too; a model too heavy is said once", () => {
  assert.equal(enIngles("mundo.json no es JSON válido (Unexpected token; pista: falta una coma entre dos valores): ábrelo, arréglalo y vuelve a comprimir la carpeta"), "mundo.json is not valid JSON (Unexpected token; hint: a comma is missing between two values): open it, fix it and compress the folder again");
  assert.equal(enIngles("El modelo pesa demasiado: tiene 9 triángulos. / The model is too heavy: it has 9 triangles."), "The model is too heavy: it has 9 triangles.");
});

test("the /mundo page is in English on an en world and as written on an es one", async () => {
  for (const idioma of ["en", "es"]) {
    const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, datos: carpeta("pagina-"), admin: "a-code-of-the-test-123", idioma, reiniciar: () => {} });
    try {
      const html = await (await fetch(`http://127.0.0.1:${srv.port}/mundo`)).text();
      if (idioma === "es") assert.match(html, /<html lang="es">[\s\S]*Descargar el mundo/);
      else { assert.match(html, /Download the world \(\.zip\)/); assert.doesNotMatch(html.replace(/\/\/ .*$/gm, ""), /[áéíóúñ¿]| el | mundo /); }
      const mal = await (await fetch(`http://127.0.0.1:${srv.port}/mundo/zip`, { method: "POST", body: "codigo=no", headers: { "content-type": "application/x-www-form-urlencoded" } })).text();
      assert.match(mal, idioma === "es" ? /Código equivocado/ : /Wrong code.*That is not the administration code\..*>Back</);
    } finally { await srv.close(); }
  }
});

test("the zip's extras are in English for an en world, and untouched otherwise", () => {
  const m = { build: "c57dbb7 2026-12-26", commit: "c57dbb7cc4c51b0834184f1dd47b311e47fde234", imagen: "ghcr.io/numengames/numinia-engine:sha-c57dbb7" };
  for (const x of extrasDelZip(m)) {
    assert.equal(extraEnIdioma(x.texto, "es"), x.texto);
    const en = extraEnIdioma(x.texto, "en").replace(/\/(dueño)|MUNDO|arrancar|instalar-motor|SHA256SUMS|aventura\/|datos\/|entorno\/|sesiones\//g, "");
    assert.doesNotMatch(en, /[áéíóúñ¿]| el | la | de | los | que |hace falta/, x.nombre);
    if (x.nombre === "arrancar.sh") assert.equal(spawnSync("bash", ["-n", "-c", extraEnIdioma(x.texto, "en")]).status, 0, "still valid bash");
  }
});
