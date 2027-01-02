// Local preview only. No session, live labels, player slots, commands or clocks.
import { tx } from "../../packages/feature/src/idioma.ts";
import { apilarAviso, avisosVisibles, MARCOS_PLAZA, visibleEn, type Densidad } from "../../packages/client/src/densidad.ts";
import { plano as bagLayout } from "./bolsa-rejilla.ts";
import { caja, type Caja, type estados } from "./autor-modelo.ts";

type State = typeof estados[number];
// The HUD can keep updating while the editor is open. Never restore an entire stale style attribute.
export function previewStyles() {
  const undo: (() => void)[] = [];
  function set(style: CSSStyleDeclaration, key: "opacity" | "translate" | "scale" | "transform-origin", value: string) {
    const previous = style.getPropertyValue(key), priority = style.getPropertyPriority(key);
    style.setProperty(key, value, "important");
    const applied = style.getPropertyValue(key);
    undo.push(() => {
      if (style.getPropertyValue(key) !== applied || style.getPropertyPriority(key) !== "important") return;
      if (previous) style.setProperty(key, previous, priority);
      else style.removeProperty(key);
    });
  }
  return { set, restore() { while (undo.length) undo.pop()!(); } };
}

const slots = bagLayout([]).huecos;
export const variants = () => ({
  Aventura: [tx("Available", "Disponible"), tx("Accepted", "Aceptada"), tx("Three active", "Tres activas")],
  Objetivo: [tx("Active", "Activo"), tx("Partial", "Parcial"), tx("Complete", "Completado")],
  Aviso: ["1", "2", "3"],
  Habilidad: [tx("Ready", "Lista"), "1 s", "4 s", "8 s"],
  bag: [tx("Empty", "Vacía"), tx("Full", "Llena")],
  dialogue: [tx("Question", "Pregunta"), tx("Reply", "Respuesta")],
} satisfies Partial<Record<State, string[]>>);
export const defaults = () => ({ Aventura: 0, Objetivo: 1, Aviso: 2, Habilidad: 2, bag: 0, dialogue: 0 });
export type Variant = keyof ReturnType<typeof defaults>;
export type Sample = { box: Caja; title: string; lines: string[]; meter?: number; inventory?: number; cooldown?: number };

export function sampleScene(active: ReadonlySet<string>, v: ReturnType<typeof defaults>, width: number, height: number, density: Densidad = "completo") {
  const result = new Map<string, Sample>();
  const put = (id: string, title: string, lines: string[], x: number, y: number, w: number, h: number, detail: Partial<Sample> = {}) => {
    result.set(id, { title, lines, box: caja(Math.max(0, x) / width, Math.max(0, y) / height, w, h), ...detail });
  };
  const labels = variants();
  const center = width / 2;
  // Keep the character visible when stacking contexts. Only unplaced samples
  // use these defaults; an explicit draft box always takes precedence.
  const sideBag = active.has('bag') && (active.has('Combate') || active.has('dialogue'));
  const sideDialogue = active.has('bag') || active.has('Combate');
  const dialogueY = Math.max(16, height - 286);
  const combatY = active.has('dialogue') ? Math.max(16, Math.min(240, dialogueY - 82 - 12)) : 240;
  if (active.has("Objetivo") || active.has("Aventura")) {
    const lines: string[] = [];
    if (active.has("Aventura")) lines.push(labels.Aventura[v.Aventura]);
    const progress = active.has("Objetivo") ? [0, 2, 5][v.Objetivo] : undefined;
    if (progress !== undefined) lines.push(`${labels.Objetivo[v.Objetivo]} · ${progress}/5`);
    if (v.Aventura === 2 && active.has("Aventura")) lines.push(`${tx("Adventure", "Aventura")} II · 1/3`, `${tx("Adventure", "Aventura")} III · 3/4`);
    put("hud.ahora", active.has("Aventura") ? tx("Adventure", "Aventura") : tx("Objective", "Objetivo"), lines, 16, 86, 260, 54 + lines.length * 22, progress === undefined ? {} : {meter: progress / 5});
  }
  let y = 82;
  if (active.has("Aviso")) {
    const stack = [tx("New objective", "Nuevo objetivo"), tx("Item found", "Objeto encontrado"), tx("Progress updated", "Progreso actualizado")]
      .slice(0, v.Aviso + 1).reduce<ReturnType<typeof apilarAviso>>((items, text) => apilarAviso(items, text, 0), []);
    const lines = avisosVisibles(stack, 0, density).map(item => item.texto);
    const h = 44 + 34 * lines.length;
    put("hud.avisos", `${tx("Notices", "Avisos")} · ${lines.length}`, lines, center - 170, y, 340, h);
    y += h + 8;
  }
  if (active.has("Criatura")) put("hud.objetivo", tx("Creature", "Criatura"), ["70/100"], center - 140, y, 280, 78, {meter: .7});
  if (active.has("Combate")) put("hud.personaje", tx("Combat", "Combate"), [tx("Health · 36/100", "Salud · 36/100")], 16, combatY, 260, 82, {meter: .36});
  if (active.has("Evento")) put("hud.contadores", tx("Event", "Evento"), ["3/8"], 16, 330, 160, 62);
  if (active.has("Chat")) put("hud.chat", "Chat", [tx("Sample message", "Mensaje de ejemplo"), tx("Write…", "Escribe…")], 16, height - 172, 260, 94);
  if (active.has("Panel")) put("libro", tx("Book", "Libro"), [tx("Adventures", "Aventuras"), tx("Actions", "Acciones"), tx("Map", "Mapa")], 16, 404, 228, 116);
  if (active.has("interaction")) put("hud.accion", tx("Interact", "Interactuar"), [tx("E · Examine", "E · Examinar")], center - 150, height - 216, 300, 62);
  if (active.has("Habilidad")) {
    const seconds = [0, 1, 4, 8][v.Habilidad];
    put("hud.habilidades", tx("Skills", "Habilidades"), [labels.Habilidad[v.Habilidad], labels.Habilidad[0], labels.Habilidad[0]], center - 180, height - 146, 360, 82, {cooldown: seconds});
  }
  if (active.has("bag")) {
    const count = v.bag ? slots : 0;
    put("inventario", `${tx("Bag", "Mochila")} · ${labels.bag[v.bag]}`, [`${count} / ${slots}`], sideBag ? width - 314 - 16 : center - 157, Math.max(y, height / 2 - 180), 314, 330, {inventory: count, meter: count / slots});
  }
  if (active.has("dialogue")) {
    const lines = v.dialogue ? [tx("You can continue.", "Puedes continuar."), tx("Goodbye", "Adiós")] : [tx("Ready to continue?", "¿Quieres continuar?"), tx("Yes", "Sí"), tx("Not yet", "Todavía no")];
    put("dialogo", tx("Conversation", "Conversación"), lines, sideDialogue ? 16 : center - 170, dialogueY, sideDialogue ? 260 : 340, 128);
  }
  // A filtered sample still owns its live counterpart. Otherwise the real HUD leaks into the simulation.
  const suppressed = new Set<string>();
  for (const frame of MARCOS_PLAZA) if (!visibleEn(frame, density) && result.delete(frame.id)) suppressed.add(frame.id);
  return { fixtures: result, suppressed };
}

export function samples(...args: Parameters<typeof sampleScene>) {
  return sampleScene(...args).fixtures;
}

// The parent is an editor selection button, never a game control. Use spans only.
export function renderSample(node: HTMLElement, sample: Sample) {
  const {title, lines, meter, inventory, cooldown} = sample;
  node.classList.add("sample");
  node.setAttribute("aria-label", [tx("Simulation", "Simulación"), title, ...lines].join(" · "));
  const span = (parent: HTMLElement, text: string, kind: string) => {
    const item = document.createElement("span");
    item.className = kind; item.textContent = text; parent.append(item); return item;
  };
  span(node, title, "sample-title");
  if (inventory !== undefined) {
    const grid = span(node, "", "sample-grid");
    grid.setAttribute("aria-hidden", "true");
    for (let i = 0; i < slots; i++) span(grid, i < inventory ? ["◆", "●", "✦"][i % 3] : "", "sample-slot");
  }
  const row = span(node, "", cooldown === undefined ? "sample-lines" : "sample-skills");
  lines.forEach((text, i) => {
    const cell = span(row, text, "sample-line");
    if (!i && cooldown) cell.style.setProperty("--remaining", `${100 * cooldown / 8}%`);
  });
  if (meter !== undefined) span(span(node, "", "sample-meter"), "", "sample-fill").style.width = `${100 * meter}%`;
}
