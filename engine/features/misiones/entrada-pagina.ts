// misiones — the way in, on the page: someone who holds no adventure is told which one this world suggests, without opening
// the book and without being made to take it. A small labelled region with real buttons; it never takes the focus, says
// itself once, and leaves when an adventure is in the book or on «Not now». Accepting stays with the guide (the server's rule).
import { tx } from "../../packages/feature/src/idioma.ts";

export type Suggestion = { mision: string; titulo: string; pnj: string };
export type EntryDeps = {
  /** The guide as this page knows it now (null = too far to be known yet). */
  guide(pnj: string): { name: string; at: { x: number; z: number } | null } | null;
  show(x: number, z: number, name: string, asked: Suggestion): void;
  say(text: string): void;
};

/** What to suggest: the world's marked start, only to someone whose book is empty and who has not said no. */
export function suggestion<R extends Suggestion & { recomendada?: boolean }>(catalog: readonly R[], held: number, dismissed: boolean): R | null {
  return held || dismissed ? null : catalog.find((r) => r.recomendada) ?? null;
}

export function crearEntrada(d: EntryDeps): { pintar(row: Suggestion | null): void; dismissed(): boolean } {
  let box: HTMLElement | null = null, signature = "", no = false;
  const quit = () => { box?.remove(); box = null; signature = ""; };
  const button = (key: string, label: string, act: () => void) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.dataset.k = key; b.style.cssText = "min-height:44px;padding:0 14px;cursor:pointer";
    b.addEventListener("click", act);
    return b;
  };
  return {
    dismissed: () => no,
    pintar(row) {
      if (!row) return quit();
      const g = d.guide(row.pnj), at = g?.at, text = tx(`Suggested start: ${row.titulo}`, `Para empezar: ${row.titulo}`)
        + (g ? tx(` · talk to ${g.name}`, ` · hable con ${g.name}`) : tx(" · its giver is not in sight yet", " · todavía no se ve a quien la da"));
      const next = `${text}|${!!at}`;
      if (next === signature) return;
      const first = !box, focus = (box?.contains(document.activeElement) && (document.activeElement as HTMLElement).dataset.k) || "";
      signature = next;
      if (!box) {
        box = document.createElement("section");
        box.setAttribute("aria-label", tx("Suggested adventure", "Aventura propuesta"));
        box.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:calc(96px + env(safe-area-inset-bottom));z-index:20;width:max-content;max-width:min(92vw,28rem);display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;padding:10px 14px;border-radius:12px;background:#1b1512;color:#f9ebdc";
        for (const e of ["pointerdown", "keydown"]) box.addEventListener(e, (ev) => ev.stopPropagation()); // not a joystick touch, not a jump
        document.body.append(box);
      }
      const p = document.createElement("p"); p.textContent = text; p.style.margin = "0";
      const buttons = [button("no", tx("Not now", "Ahora no"), () => { no = true; quit(); })];
      if (g && at) buttons.unshift(button("way", tx("Show me the way", "Enséñeme el camino"), () => { d.show(at.x, at.z, g.name, row); d.say(tx(`A light marks ${g.name}.`, `Una luz señala a ${g.name}.`)); }));
      box.replaceChildren(p, ...buttons);
      if (focus) buttons.find((b) => b.dataset.k === focus)?.focus({ preventScroll: true });
      if (first) d.say(text);
    },
  };
}
