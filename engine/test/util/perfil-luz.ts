import { crearEntorno } from "../../features/entorno/server.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";

// Run the actual feature callbacks without a world, transport or disk storage.
export function profile(file?: unknown, saved?: Msg, rules?: unknown) {
  let value = saved;
  const handlers: Record<string, (from: number, data: Msg) => void> = {};
  let direct: (data: Msg) => void;
  crearEntorno(file, "en", rules).setup({
    state: { get: () => value, set: (_key: string, next: Msg) => { value = next; return true; } },
    on: (name: string, f: typeof handlers[string]) => { handlers[name] = f; },
    listen: (feature: string, event: string, f: typeof direct) => {
      if (feature === "director" && event === "aplicar") direct = f;
    },
    puede: () => true, who: () => undefined, log() {}, emit() {}, onJoin() {}, onIdentify() {}, onTick() {},
  } as unknown as ServerApi);
  return { read: () => value!, restore: () => handlers.restaurar!(1, {}),
    preset: () => handlers.preset!(1, { nombre: "día" }),
    cue: () => direct({ entorno: JSON.stringify({ luz: { ambiente: 0 } }) }) };
}
