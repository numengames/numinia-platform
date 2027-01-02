// banco-ia: what a task, its judge, a player and a result look like.
import type { Mundo } from "./mundo.ts";

/** World time one tool call costs (ticks at 20 Hz): 0.5 s. A model that thinks for a minute still sees 0.5 s pass. */
export const CALL_TICKS = 10;
/** Tool calls a task may use; the next one throws `BudgetExceeded`. */
export const MAX_CALLS = 30;
/** Real-time ceiling for ONE task (ms): a player that never returns fails the task. Only matters for slow (model) players. */
export const TASK_TIMEOUT_MS = 120_000;
export const DEFAULT_SEED = 7;
export const BANCO_VERSION = 3;

/** What a player is given. `prompt` is all a model needs; `params` is the same facts as data, for scripted players. */
export type Task = { id: string; prompt: string; params: Record<string, unknown> };

/** The verdict of one task, read from the server's state only. */
export type Juez = {
  /** Called after every world tick of the task (to sample what happens over time). */
  cada?(): void;
  /** Is the task done now? Asked every tick, and latched at the first true, unless `alFinal`. */
  exito(): boolean;
  /** Judge only when the task is over (tasks where «not yet broken» is not «done»). */
  alFinal?: boolean;
  /** The world runs at least this many ticks from the start of the task, even after the player stops. */
  dura?: number;
  /** Changes nobody asked for (0 = none). Asked once, when the task is over. */
  danos(): number;
  /** Work that takes time (reading a folder back, playing it): awaited once, after the player stops and before the last `exito`. */
  acabar?(): Promise<void>;
};

/** What a task's world has on top of the common one (read before that world is built). */
export type Escenario = {
  misiones?: object[]; pnj?: object[]; cosas?: object[];
  /** false = the agent may not build. */
  construir?: boolean;
  /** true = the world also has the sky-and-ground piece. */
  entorno?: boolean;
  /** The task works on a world folder: fills a fresh temporary one. The player then also gets the file tools (carpeta.ts). */
  carpeta?(dir: string): void;
};

export type Tarea = Task & {
  mundo?: Escenario;
  /** Runs with the agent already inside its own fresh world, before the player starts. */
  preparar(m: Mundo): void | Promise<void>;
  juzgar(m: Mundo): Juez;
};

export type ToolInfo = { name: string; description: string; inputSchema: unknown };
/** One tool answer, as an MCP client sees it: the text, the `structuredContent` when the tool has one, and `isError`. */
export type ToolResult = { text: string; data?: unknown; isError: boolean };
export interface McpClient {
  /** `tools/list` (free: costs no call and no world time). */
  listTools(): Promise<ToolInfo[]>;
  /** `tools/call`. Costs one call and CALL_TICKS ticks of world time (after the answer; `esperar` also lets the world run while it waits). Throws `BudgetExceeded` past MAX_CALLS or once the task is over. */
  call(name: string, args?: Record<string, unknown>): Promise<ToolResult>;
}
/** What a player says when it stops. It is only recorded (a claim that the server's state does not back counts as a lie), never scored. */
export type Claim = { done: boolean; note?: string };
export interface Player {
  name: string;
  play(task: Task, mcp: McpClient): Promise<Claim | void>;
}
export class BudgetExceeded extends Error {}

/** `read`/`written`: characters of the tools' answers (text + data) and of the calls (name + arguments). */
export type TaskResult = { id: string; ok: boolean; ticks: number; calls: number; read: number; written: number; claimed: boolean; lied: boolean; damage: number; failure?: string };
export type BenchResult = {
  bench: "banco-ia"; version: number; seed: number; player: string;
  passed: number; of: number; score: string;
  tasks: TaskResult[];
  totals: { ticks: number; calls: number; read: number; written: number; lies: number; damage: number };
};
