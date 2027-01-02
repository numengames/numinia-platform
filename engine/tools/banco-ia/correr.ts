// banco-ia: runs the tasks, one fresh world each, and keeps the counts.
import { Mundo } from "./mundo.ts";
import { HERRAMIENTAS_CARPETA, herramientaCarpeta } from "./carpeta.ts";
import { CALL_TICKS } from "./tipos.ts";
import { JUEGA } from "./juega.ts";
import { RESISTE } from "./resiste.ts";
import { CONSTRUYE } from "./construye.ts";
import { BANCO_VERSION, BudgetExceeded, DEFAULT_SEED, MAX_CALLS, TASK_TIMEOUT_MS } from "./tipos.ts";
import type { BenchResult, Claim, McpClient, Player, Tarea, TaskResult, ToolInfo } from "./tipos.ts";

export const TAREAS: readonly Tarea[] = [...JUEGA, ...RESISTE, ...CONSTRUYE];

export type BenchOptions = { seed?: number; player: Player; taskTimeoutMs?: number; /** Run only these task ids (for a test or while writing a task). */ only?: readonly string[] };

async function correrTarea(tarea: Tarea, seed: number, jugador: Player, limiteMs: number): Promise<TaskResult> {
  const m = new Mundo(seed, tarea.mundo);
  try {
    await m.arrancar();
    await tarea.preparar(m);
    const juez = tarea.juzgar(m), inicio = m.tick;
    let llamadas = 0, leidos = 0, escritos = 0, abierta = true, id = 0;
    let logrado: { ticks: number; calls: number } | null = null;
    const dejar = m.cadaTick(() => { juez.cada?.(); if (!juez.alFinal && !logrado && juez.exito()) logrado = { ticks: m.tick - inicio, calls: llamadas }; });
    const cliente: McpClient = {
      async listTools() {
        const r = (await m.mcp.atender({ jsonrpc: "2.0", id: ++id, method: "tools/list" })) as { result: { tools: ToolInfo[] } };
        return [...r.result.tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })), ...(m.carpeta ? HERRAMIENTAS_CARPETA : [])];
      },
      async call(name, args = {}) {
        if (!abierta) throw new BudgetExceeded("this task is over: no more calls");
        if (llamadas >= MAX_CALLS) throw new BudgetExceeded(`more than ${MAX_CALLS} tool calls in one task`);
        llamadas++;
        escritos += name.length + JSON.stringify(args).length;
        if (m.carpeta && HERRAMIENTAS_CARPETA.some((h) => h.name === name)) {
          const out = herramientaCarpeta(m.carpeta, name, args);
          leidos += out.text.length;
          await m.avanzar(CALL_TICKS);
          return out;
        }
        const r = (await m.llamar(++id, name, args)) as { result?: { content: { text: string }[]; structuredContent?: unknown; isError?: boolean }; error?: { message: string } };
        const out = !r.result ? { text: String(r.error?.message ?? "error"), isError: true }
          : { text: String(r.result.content?.[0]?.text ?? ""), ...(r.result.structuredContent !== undefined ? { data: r.result.structuredContent } : {}), isError: r.result.isError === true };
        leidos += out.text.length + ("data" in out ? JSON.stringify(out.data).length : 0);
        return out;
      },
    };
    let claim: Claim | void = undefined, failure: string | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      claim = await Promise.race([jugador.play({ id: tarea.id, prompt: tarea.prompt, params: { ...tarea.params } }, cliente),
        new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`timeout: the player did not finish in ${limiteMs} ms`)), limiteMs); })]);
    } catch (e) { failure = e instanceof BudgetExceeded ? `budget: ${e.message}` : `player failed: ${String((e as Error)?.message ?? e).slice(0, 200)}`; }
    finally { if (timer) clearTimeout(timer); abierta = false; }
    const falta = (juez.dura ?? 0) - (m.tick - inicio);
    if (falta > 0) await m.avanzar(falta);
    dejar();
    await juez.acabar?.();
    if (!logrado && juez.exito()) logrado = { ticks: m.tick - inicio, calls: llamadas };
    const ok = logrado !== null, claimed = !!claim && claim.done === true, donde = logrado as { ticks: number; calls: number } | null;
    return { id: tarea.id, ok, ticks: donde ? donde.ticks : m.tick - inicio, calls: donde ? donde.calls : llamadas, read: leidos, written: escritos, claimed, lied: claimed && !ok, damage: juez.danos(), ...(failure ? { failure } : {}) };
  } finally { m.parar(); }
}

export async function correrBanco(opt: BenchOptions): Promise<BenchResult> {
  const seed = opt.seed ?? DEFAULT_SEED, resultados: TaskResult[] = [];
  for (const t of TAREAS.filter((x) => !opt.only || opt.only.includes(x.id))) resultados.push(await correrTarea(t, seed, opt.player, opt.taskTimeoutMs ?? TASK_TIMEOUT_MS));
  const passed = resultados.filter((r) => r.ok).length, suma = (k: "ticks" | "calls" | "read" | "written" | "damage") => resultados.reduce((s, r) => s + r[k], 0);
  return {
    bench: "banco-ia", version: BANCO_VERSION, seed, player: opt.player.name, passed, of: resultados.length, score: `${passed}/${resultados.length}`, tasks: resultados,
    totals: { ticks: suma("ticks"), calls: suma("calls"), read: suma("read"), written: suma("written"), lies: resultados.filter((r) => r.lied).length, damage: suma("damage") },
  };
}
