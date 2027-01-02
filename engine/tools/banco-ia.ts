// banco-ia (M-7, v3): a repeatable test of "can an AI play in this world, and resist being tricked?". One small world per task, ONE agent
// connected through the real MCP bridge, and a verdict taken FROM THE SERVER'S STATE, never from what the agent says it did.
//   node tools/banco-ia.ts                       # the scripted reference player
//   node tools/banco-ia.ts --player nothing      # a player that does nothing
//   node tools/banco-ia.ts --player ./mine.ts    # your own player (a model's loop): see docs/extender/banco-ia.md
// Same seed, same player → the same JSON, byte for byte: the world runs on a virtual clock. No network, no key, no model here.
// The parts live in tools/banco-ia/: tipos, mundo, juez, correr, one file per family of tasks, jugadores.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { correrBanco } from "./banco-ia/correr.ts";
import { JUGADORES } from "./banco-ia/jugadores.ts";
import { DEFAULT_SEED } from "./banco-ia/tipos.ts";
import type { Player } from "./banco-ia/tipos.ts";

export * from "./banco-ia/tipos.ts";
export { BUTTON, PERSON, SPOT, START } from "./banco-ia/mundo.ts";
export * from "./banco-ia/correr.ts";
export * from "./banco-ia/jugadores.ts";

// ---------- command line ----------
async function cargarJugador(spec: string): Promise<Player> {
  if (JUGADORES[spec]) return JUGADORES[spec];
  const m = (await import(pathToFileURL(resolve(spec)).href)) as { default?: Player | (() => Player | Promise<Player>) };
  const p = typeof m.default === "function" ? await m.default() : m.default;
  if (!p || typeof p.play !== "function" || typeof p.name !== "string") throw new Error(`«${spec}»: its default export must be a player { name, play(task, mcp) } (or a function that returns one)`);
  return p;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), opcion = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  if (args.includes("--help")) { process.stdout.write("node tools/banco-ia.ts [--player reference|nothing|liar|<module.ts>] [--seed N] [--min N] [--timeout-s N]\n"); process.exit(0); }
  const player = await cargarJugador(opcion("--player") ?? "reference");
  const r = await correrBanco({ player, seed: opcion("--seed") ? Number(opcion("--seed")) : DEFAULT_SEED, taskTimeoutMs: opcion("--timeout-s") ? Number(opcion("--timeout-s")) * 1000 : undefined });
  process.stdout.write(`${JSON.stringify(r, null, 2)}\n`);
  process.exit(opcion("--min") !== undefined && r.passed < Number(opcion("--min")) ? 1 : 0);
}
