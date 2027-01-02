// The scaffold of a small playable world: one person, one thing and one quest of three steps (go, take, bring back).
//   node packages/cli/src/nuevo-mundo.ts (in the repository also node tools/nuevo-mundo.ts) <new or empty folder> [--name=…] [--person=…] [--greeting=…] [--quest=…] [--place=…] [--thing=…]
// It writes text files only, in the formats the server reads, and checks them with the server's own loaders before writing:
// nothing is written when an option does not fit, and a folder with anything in it is never touched. The environment is the
// one of plantillas/blank-world. It stores no roles, so the world is born closed to building, like any other.
// The order of work (make, check, fix, play) is skills/build-a-numinia-world/from-a-sentence.md.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { validarFicha } from "../../server/src/aventura.ts";
import { cargarAventura } from "../../../features/misiones/formato.ts";

export const DEFAULTS = { name: "A small world", person: "Robin", greeting: "Welcome. I could use a hand.", quest: "A helping hand", place: "Old stone", thing: "Lost lantern" };
export type Options = typeof DEFAULTS;
const USAGE = `usage: node tools/nuevo-mundo.ts <new or empty folder> ${Object.keys(DEFAULTS).map((k) => `[--${k}="…"]`).join(" ")}`;

const slug = (t: string, other: string): string => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32).replace(/^-+|-+$/g, "") || other;

/** The files of the world, by path inside it. */
export function worldFiles(o: Options): Record<string, unknown> {
  const person = slug(o.person, "guide");
  let thing = slug(o.thing, "thing");
  if (thing === person) thing = `${thing.slice(0, 26)}-thing`;
  const quest = slug(o.quest, "first-quest");
  const bye = (texto: string) => ({ texto, accion: { tipo: "despedir" } });
  return {
    "aventura/ficha.json": { formato: "ficha@1", nombre: o.name, version: "0.1.0", descripcion: `${o.person} needs help: ${o.quest}.` },
    [`aventura/pnj/${person}.json`]: {
      formato: "pnj@1", id: person, nombre: o.person, posicion: { x: 4, z: -4 }, radio: 3,
      dialogo: {
        entradas: [
          { si: { mision: quest, estado: "hecha" }, nodo: "thanks" },
          { si: { mision: quest, estado: "activa", paso: "bring" }, nodo: "bring" },
          { si: { mision: quest, estado: "activa" }, nodo: "waiting" },
          { nodo: "hello" },
        ],
        nodos: {
          hello: { texto: o.greeting, opciones: [{ texto: "I will help.", accion: { tipo: "dar_mision", mision: quest } }, bye("Not now.")] },
          waiting: { texto: "Take your time. Your adventure book (key J) shows the way.", opciones: [bye("On my way.")] },
          bring: { texto: "Did you find it?", opciones: [{ texto: "Here it is.", accion: { tipo: "entregar", mision: quest } }, bye("Not yet.")] },
          thanks: { texto: "Thank you for your help.", opciones: [bye("Goodbye.")] },
        },
      },
    },
    [`aventura/cosas/${thing}.json`]: { formato: "cosa@1", id: thing, nombre: o.thing, posicion: { x: 8, z: -10 }, radio: 2, aviso: "pick it up", apariencia: { escala: 0.45 } },
    [`aventura/misiones/${quest}.json`]: {
      formato: "mision@1", id: quest, titulo: o.quest, descripcion: `${o.person} asks for help.`,
      pasos: [
        { id: "place", tipo: "llega_a", texto: `Go to: ${o.place}`, lugar: o.place, x: -10, z: -10, radio: 3 },
        { id: "take", tipo: "coge", texto: `Take: ${o.thing}`, cosa: thing },
        { id: "bring", tipo: "entrega", texto: `Bring it back to ${o.person}`, cosa: thing, pnj: person },
      ],
      recompensas: [{ tipo: "insignia", id: "helper", nombre: "Helper" }],
    },
  };
}

const leemeIA = (o: Options): string => `# LEEME-IA · this world

## What it is about
${o.name}: a small world with one person, one thing and one quest of three steps.

## What you may build
Nothing unless the owner gives you the right to build. Then: a few pieces at a time, and only near the entry point.

## Style
Simple, calm, human scale. Leave a free passage.

## What you must not touch
What you did not put there, the world's files and its keys.
`;

/** Writes the world into `folder`. A list of problems (and nothing written) when it cannot. */
export function makeWorld(folder: string, o: Options): string[] {
  const root = resolve(folder);
  if (existsSync(root)) {
    let inside: string[];
    try { inside = readdirSync(root); } catch { return [`${root}: it is not a folder; give a new or empty folder`]; }
    if (inside.length) return [`${root}: the folder is not empty (${inside.slice(0, 3).join(", ")}${inside.length > 3 ? ", …" : ""}); nothing is written over it: give a new or empty folder`];
  }
  const bad = Object.entries(o).filter(([, v]) => !v.trim() || /[<>\u0000-\u001f]/.test(v)).map(([k]) => `--${k}: a text of one line, not empty, without < >`);
  if (bad.length) return bad;
  const files = worldFiles(o);
  const read = (dir: string) => Object.entries(files).filter(([p]) => p.startsWith(`aventura/${dir}/`)).map(([p, v]) => ({ fichero: p.slice("aventura/".length), texto: JSON.stringify(v) }));
  const card = validarFicha(files["aventura/ficha.json"]);
  const problems = [...(card.ok ? [] : card.issues), ...cargarAventura({ misiones: read("misiones"), pnj: read("pnj"), cosas: read("cosas") }, { idioma: "en" }).issues];
  if (problems.length) return [...problems.map((i) => `${i.path}: ${i.message}`), "These files are made from your options: shorten or change the option named there and run it again."];
  for (const dir of ["misiones", "pnj", "cosas"]) mkdirSync(join(root, "aventura", dir), { recursive: true });
  for (const [path, v] of Object.entries(files)) writeFileSync(join(root, path), `${JSON.stringify(v, null, 2)}\n`, { flag: "wx" });
  writeFileSync(join(root, "aventura", "LEEME-IA.md"), leemeIA(o), { flag: "wx" });
  cpSync(join(import.meta.dirname, "..", "..", "..", "plantillas", "blank-world", "entorno"), join(root, "entorno"), { recursive: true, errorOnExist: true, force: false });
  return [];
}

export function main(args: string[]): number {
  const o: Options = { ...DEFAULTS }, folders: string[] = [];
  for (const a of args) {
    const m = /^--([^=]+)=([\s\S]*)$/.exec(a);
    if (m && Object.hasOwn(DEFAULTS, m[1])) o[m[1] as keyof Options] = m[2];
    else if (a.startsWith("-")) { console.error(`${a}: unknown option (write it as --key="value")\n${USAGE}`); return 2; }
    else folders.push(a);
  }
  if (folders.length !== 1 || !folders[0]) { console.error(USAGE); return 2; }
  const problems = makeWorld(folders[0], o);
  for (const p of problems) console.error(p);
  if (!problems.length) console.log(`World made in ${resolve(folders[0])}. Next: node packages/cli/src/check.ts <that folder>`);
  return problems.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
