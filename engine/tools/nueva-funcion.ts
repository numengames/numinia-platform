// nueva-funcion — creates a new piece with one command, or takes one out (A01-M11). Recipe: docs/EXTENDER.md.
//   node tools/nueva-funcion.ts <id>            folder (declaration, server, page with its texts in two languages), document and test
//   node tools/nueva-funcion.ts <id> --quitar   the reverse, for any piece nothing else in the engine imports
// Creating edits three existing files: features/servidor.ts, features/cliente.ts and docs/FUNCIONES.md (rewritten by its generator).
// The piece is born as a world switch (off), so it needs no entry in features/piezas-base.ts, and its switch lives in the
// server's store, so it needs no file in features/formatos.ts.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const LISTAS = [["features/servidor.ts", "server"], ["features/cliente.ts", "client"]] as const;
const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

const camel = (id: string) => id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());

/** The new piece's own files. */
export function ficheros(id: string): Record<string, string> {
  const n = camel(id);
  return {
    [`features/${id}/feature.ts`]: `// ${id} — declaration. A new piece (tools/nueva-funcion.ts): a world switch, off by default, and one verb. Change it into yours.
// Recipe: docs/extender/${id}.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** The state entry that exists only while the piece is on. */
export const CLAVE = "mundo";
/** Why an order was refused; the page says it in the person's language (client.ts). */
export const MOTIVOS = ["apagada", "permiso", "igual", "cambiado"] as const;
export type Motivo = (typeof MOTIVOS)[number];

export const ${n} = defineFeature({
  id: "${id}",
  entrada: { via: "ninguna" }, // no row in a window yet: a person cannot switch it (verb encender); give it one and say where here
  encendido: "fichero", encendidoMotivo: "its own \`encender\` verb keeps it; not on the list of functions yet",
  version: 1,
  level: "base",
  describe: "Pieza nueva «${id}»: di aquí qué hace. Con interruptor del mundo, apagada por defecto.",
  store: { describe: "Si la pieza está encendida (\`estado\`). No va a las páginas.", personas: false },
  state: {
    describe: "Una entrada, «mundo», solo mientras está encendida.",
    fields: { activa: { kind: "bool", default: true } },
  },
  intents: {
    encender: { describe: "Encender o apagar esta pieza del mundo (activa). Solo quien dirige o manda.", spoken: "encender o apagar ${id}", fields: explica({ activa: { kind: "bool" } }, { activa: "true = encender, false = apagar" }), rate: { perSecond: 1, burst: 6 } },
    usar: { describe: "Usar la pieza: quien está cerca se entera.", spoken: "usar ${id}", fields: {}, rate: { perSecond: 1, burst: 3 } },
  },
  events: {
    hecho: { describe: "Alguien cercano (o tú) ha usado la pieza.", fields: { quien: { kind: "int", min: 0, max: 65535 } }, announce: "silent" }, // the page announces it, in its language
    rechazado: { describe: "A ti solo: la orden no se hizo, y por qué.", fields: { motivo: { kind: "enum", values: [...MOTIVOS] } }, announce: "silent" }, // the page announces it, in its language
    permiso: { describe: "A ti solo: si puedes encender y apagar piezas del mundo.", fields: { encender: { kind: "bool" } }, announce: "silent" },
  },
});
`,
    [`features/${id}/server.ts`]: `// ${id} — server part. The server decides: the switch (features/interruptor.ts) and the verb. Kept in the server's store.
import { serverPart } from "../../packages/feature/src/index.ts";
import { puedeInterruptor, vigilarPermiso, conDeshacer } from "../interruptor.ts";
import { CLAVE, ${n} } from "./feature.ts";
import type { Motivo } from "./feature.ts";

const CERCA_M = 30;

export default serverPart(${n}, (api) => {
  let encendida = (api.store.get("estado") as { activa?: boolean } | undefined)?.activa === true;
  const publicar = () => { if (encendida) api.state.set(CLAVE, { activa: true }); else api.state.delete(CLAVE); };
  const no = (e: number, motivo: Motivo) => { api.emit("rechazado", { motivo }, { to: e }); };
  api.on("encender", conDeshacer(api, "${id}", () => encendida, (e, m) => {
    if (!puedeInterruptor(api, e)) return no(e, "permiso");
    const activa = m.activa === true;
    if (activa === encendida) return no(e, "igual");
    encendida = activa;
    api.store.set("estado", { activa });
    publicar();
  }, (e) => no(e, "cambiado")));
  vigilarPermiso(api);
  api.on("usar", (e) => {
    if (!encendida) return no(e, "apagada");
    api.emit("hecho", { quien: e }, { near: e, radius: CERCA_M });
  });
  publicar();
});
`,
    [`features/${id}/client.ts`]: `// ${id} — page part: one button (and the agents' verb), and every notice in the two languages. The page only asks and shows.
import { clientPart } from "../../packages/feature/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { CLAVE, ${n} } from "./feature.ts";
import type { Motivo } from "./feature.ts";

const NOMBRE = () => tx("${id}", "${id}");
const POR_QUE: Record<Motivo, () => string> = {
  apagada: () => tx("This is off in this world.", "Esto está apagado en este mundo."),
  permiso: () => tx("Only who directs or rules here can switch it.", "Solo quien dirige o manda aquí puede encenderlo o apagarlo."),
  igual: () => tx("It already is that way.", "Ya está así."),
  cambiado: () => tx("Somebody changed it since: not undone.", "Otra persona lo cambió después: no se deshace."),
};

export default clientPart(${n}, (api) => {
  api.on("hecho", (m) => {
    api.view.label(Number(m.quien), NOMBRE(), 2000);
    api.view.announce?.({ feature: "${id}", event: "hecho", text: tx("Someone used ${id}", "Alguien ha usado ${id}"), sound: "suave", importance: 0 });
  });
  api.on("rechazado", (m) => { api.view.announce?.({ feature: "${id}", event: "rechazado", text: POR_QUE[m.motivo as Motivo](), sound: "error", importance: 1 }); });
  api.action({
    id: "${id}",
    get label() { return NOMBRE(); },
    get description() { return tx("Use ${id}", "Usar ${id}"); },
    run: () => { api.send("usar", {}); },
    disponible: () => api.state.get(CLAVE)?.activa === true,
  });
});
`,
    [`docs/extender/${id}.md`]: `# ${id}

Qué hace: dilo en una línea (y en \`describe\`, \`features/${id}/feature.ts\`).

- **Encender**: interruptor del mundo, apagado al nacer; solo quien dirige o manda (\`encender\`). Se guarda en el almacén del servidor.
- **Usar**: botón en la página o el verbo \`usar\` (agentes). Lo oye quien está a menos de 30 m.
- **Prueba**: \`node --test test/${id}.test.ts\`.
- **Quitar**: \`node tools/nueva-funcion.ts ${id} --quitar\`.

Antes de publicar: cambia el nombre que se ve (\`NOMBRE\` en \`client.ts\`) por uno en inglés y en español.
`,
    [`test/${id}.test.ts`]: `// ${id}: off at birth, switched on by who may, its verb heard by those near, its texts in two languages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import servidor from "../features/${id}/server.ts";
import pagina from "../features/${id}/client.ts";

test("${id}: refused while off, then switched on and heard, in the page's language", () => {
  const dichos: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [servidor], puede: () => true });
  const t = inst.join(0);
  const s = new ClientSession(t, { features: [pagina], view: { label() {}, bounce() {}, announce: (a) => dichos.push(a.text) } });
  const pump = () => { for (let i = 0; i < 6; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump();
  fijarIdioma("es");
  s.features.send("${id}", "usar", {}); pump();
  assert.equal(dichos.at(-1), "Esto está apagado en este mundo.");
  s.features.send("${id}", "encender", { activa: true }); pump();
  fijarIdioma("en");
  s.features.send("${id}", "usar", {}); pump();
  assert.equal(dichos.at(-1), "Someone used ${id}");
});
`,
  };
}

/** A list file with the piece added or removed: its import line before the list, its name at the list's end. */
export function enLista(texto: string, id: string, parte: "server" | "client", quitar: boolean): string {
  const hallada = texto.match(new RegExp(`^import (\\w+) from "\\./${id}/${parte}\\.ts";.*\\n`, "m"));
  if (quitar) {
    if (!hallada) return texto;
    return texto.replace(hallada[0], "").replace(/^(const funciones\b.*?= \[)(.*)(\];.*)$/m, (_, a: string, dentro: string, c: string) =>
      a + dentro.split(", ").filter((x) => x !== hallada[1] && x !== `...${hallada[1]}`).join(", ") + c);
  }
  const nombre = `pieza${camel(id).replace(/^./, (c) => c.toUpperCase())}`;
  return texto
    .replace(/^const funciones\b/m, `import ${nombre} from "./${id}/${parte}.ts";\nconst funciones`)
    .replace(/^(const funciones\b.*)\];/m, `$1, ${nombre}];`);
}

function codigo(raiz: string, dir: string): string[] {
  if (!existsSync(join(raiz, dir))) return [];
  return readdirSync(join(raiz, dir), { withFileTypes: true }).flatMap((d) =>
    d.name === "node_modules" || d.name === "dist" ? [] : d.isDirectory() ? codigo(raiz, `${dir}/${d.name}`) : /\.(ts|mjs)$/.test(d.name) ? [`${dir}/${d.name}`] : []);
}

/** Who else imports the piece (the two lists aside). */
export function quienImporta(raiz: string, id: string): string[] {
  const import_ = new RegExp(`(from|import\\()\\s*["'](\\.\\./)+(features/)?${id}/|(from|import\\()\\s*["']\\./${id}/`);
  return ["features", "packages", "apps", "tools"].flatMap((d) => codigo(raiz, d)).filter((f) =>
    !f.startsWith(`features/${id}/`) && !LISTAS.some(([l]) => l === f) && import_.test(readFileSync(join(raiz, f), "utf8")));
}

async function indice(raiz: string): Promise<void> {
  const g = await import(pathToFileURL(join(raiz, "tools/indice-funciones.ts")).href) as { FICHERO: string; generar(r: string): Promise<string> };
  writeFileSync(join(raiz, g.FICHERO), await g.generar(raiz));
}

export async function crear(raiz: string, id: string): Promise<string[]> {
  if (!ID.test(id) || id.length > 30) throw new Error(`'${id}': use lower-case letters, digits and single hyphens (30 at most), like my-piece`);
  const nuevos = ficheros(id);
  const ocupado = [`features/${id}`, ...Object.keys(nuevos)].find((f) => existsSync(join(raiz, f)));
  if (ocupado) throw new Error(`${ocupado} already exists: choose another id (nothing was written)`);
  for (const [f, texto] of Object.entries(nuevos)) { mkdirSync(dirname(join(raiz, f)), { recursive: true }); writeFileSync(join(raiz, f), texto, { flag: "wx" }); }
  for (const [f, parte] of LISTAS) writeFileSync(join(raiz, f), enLista(readFileSync(join(raiz, f), "utf8"), id, parte, false));
  await indice(raiz);
  return Object.keys(nuevos);
}

/** Takes a piece out. Refuses, touching nothing, when the engine (features/, packages/) imports it: the server would not start.
 *  Returns the page and tool files that still import it, to be cleaned by hand. */
export async function quitar(raiz: string, id: string): Promise<string[]> {
  if (!ID.test(id) || !existsSync(join(raiz, `features/${id}/feature.ts`))) throw new Error(`there is no piece features/${id}/`);
  const usos = quienImporta(raiz, id), motor = usos.filter((f) => f.startsWith("features/") || f.startsWith("packages/"));
  if (motor.length) throw new Error(`'${id}' cannot be removed yet, the engine imports it from: ${motor.join(", ")}. Take those uses out first (nothing was changed)`);
  const listas = LISTAS.map(([f, parte]) => [f, enLista(readFileSync(join(raiz, f), "utf8"), id, parte, true)] as const);
  const sigue = listas.find(([, texto]) => new RegExp(`["']\\./${id}/`).test(texto));
  if (sigue) throw new Error(`'${id}': ${sigue[0]} imports it in a way this command does not write; take that line out by hand (nothing was changed)`);
  for (const [f, texto] of listas) writeFileSync(join(raiz, f), texto);
  // the lines other lists keep by the piece's id: why it has no switch, and the English of its notices
  for (const f of ["features/piezas-base.ts", "packages/feature/src/avisos-en.ts"]) {
    if (!existsSync(join(raiz, f))) continue;
    const linea = new RegExp(`^\\s*(${id.includes("-") ? `"${id}"` : `"?${id}"?`}\\s*:|"${id}\\.[\\w-]+"\\s*:).*\\n`, "gm");
    writeFileSync(join(raiz, f), readFileSync(join(raiz, f), "utf8").replace(linea, ""));
  }
  // and the layer exceptions it asked for as an importer: an unused one fails the layers check
  const capas = join(raiz, "tools/layers.json");
  writeFileSync(capas, readFileSync(capas, "utf8").replace(new RegExp(`^\\s*\\{ "from": "features/${id}["/].*\\n`, "gm"), "").replace(/,(\s*\n\s*\])/g, "$1"));
  for (const f of [`features/${id}`, `docs/extender/${id}.md`, `test/${id}.test.ts`]) rmSync(join(raiz, f), { recursive: true, force: true });
  await indice(raiz);
  return usos;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [id, opcion] = process.argv.slice(2);
  try {
    if (!id || (opcion !== undefined && opcion !== "--quitar")) throw new Error("use: node tools/nueva-funcion.ts <id> [--quitar]");
    if (opcion) {
      const usos = await quitar(RAIZ, id);
      console.log(`features/${id}/ removed.${usos.length ? ` Still import it (the page or a tool will not build until cleaned): ${usos.join(", ")}` : ""}`);
    } else {
      const nuevos = await crear(RAIZ, id);
      console.log(`Created:\n  ${nuevos.join("\n  ")}\nEdited: features/servidor.ts, features/cliente.ts, docs/FUNCIONES.md\nNow: node --test test/${id}.test.ts && npm run layers && npm run tipos`);
    }
  } catch (err) { console.error((err as Error).message); process.exitCode = 1; }
}
