// One page, one help level per current step, shared by the book and XR.
// A book is streamed in parts: only a complete replacement can retire a step.
import type { MisionVista } from "../../features/misiones/client.ts";

export type StepHelp = { step: number; level: 1 | 2 };
export function createStepHelp(onRequest: (id: string, title: string, help: StepHelp) => void) {
  const active = new Map<string, StepHelp>();
  const level = (id: string, step: number) => {
    const current = active.get(id);
    return current?.step === step ? current.level : 0;
  };
  return {
    level,
    refresh(book: readonly MisionVista[]) {
      for (const [id, help] of active) {
        const entry = book.find(m => m.id === id && m.estado === "activa" && m.paso === help.step);
        if (!entry?.lista.some(s => s.n === help.step && s.pista && !s.hecho)) active.delete(id);
      }
    },
    request(id: string, title: string, step: number, instructions: boolean): 1 | 2 {
      const previous = level(id, step);
      const next = previous && instructions ? 2 : 1;
      if (next > previous) {
        const help: StepHelp = { step, level: next };
        active.set(id, help);
        onRequest(id, title, help);
      }
      return next;
    },
  };
}
