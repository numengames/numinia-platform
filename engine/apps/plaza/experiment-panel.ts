import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { experimentControls, type ExperimentSource } from "./experiment-controls.ts";
import { boton, nota } from "./piezas.ts";

// The wire drawer owns this section. Only track walking while it is expanded and visible.
export function mountExperiments(dialog: HTMLDialogElement, parent: HTMLElement, source: ExperimentSource, notify: (message: string) => void) {
  const panel = document.createElement("details"), title = document.createElement("summary");
  title.className = "lb-p"; title.style.minHeight = "var(--n-control)"; title.style.cursor = "pointer";
  panel.append(title);
  parent.prepend(panel);
  function makeGroup(id: string) {
    const box = document.createElement("section"), status = document.createElement("h3");
    status.className = "lb-grupo";
    status.setAttribute("role", "status");
    box.append(status);
    panel.append(box);
    const rows = Array.from({ length: 4 }, (_, i) => {
      const line = document.createElement("div"), button = boton(""), why = nota("");
      line.className = "lb-ajuste";
      why.className = "lb-ajuste-t"; why.style.margin = "0";
      why.id = `experiment-${id}-${i}`;
      button.setAttribute("aria-describedby", why.id);
      line.append(button, why);
      box.append(line);
      return { button, why };
    });
    return { box, status, rows };
  }
  const groups = new Map<string, ReturnType<typeof makeGroup>>();
  function refresh() {
    const data = experimentControls(source, notify);
    if (panel.hidden !== !data.length) panel.hidden = !data.length;
    const heading = tx("Run experiments", "Dirigir experimentos");
    if (title.textContent !== heading) title.textContent = heading;
    for (const [id, group] of groups) if (!data.some(g => g.id === id)) {
      group.box.remove(); groups.delete(id);
    }
    for (const g of data) {
      const ui = groups.get(g.id) ?? makeGroup(g.id);
      groups.set(g.id, ui);
      const text = `${g.id} · ${g.status}`;
      if (ui.status.textContent !== text) ui.status.textContent = text;
      const primary = g === data[0] ? g.controls.slice(0, 2).find(c => !c.disabled) : undefined;
      g.controls.forEach((c, i) => {
        const { button, why } = ui.rows[i];
        if (button.textContent !== c.label) button.textContent = c.label;
        const label = `${c.label} · ${g.id}`;
        if (button.getAttribute("aria-label") !== label) button.setAttribute("aria-label", label);
        if (button.disabled !== !!c.disabled) {
          if (c.disabled && button === document.activeElement) title.focus();
          button.disabled = !!c.disabled;
        }
        button.classList.toggle("lb-primario", c === primary);
        button.onclick = c.press;
        if (why.textContent !== c.disabled) why.textContent = c.disabled;
      });
    }
  }
  let timer: number | undefined;
  function sync() {
    if (dialog.open) refresh();
    const track = dialog.open && panel.open && !panel.hidden;
    if (track && timer === undefined) timer = window.setInterval(sync, 400);
    if (!track && timer !== undefined) { window.clearInterval(timer); timer = undefined; }
  }
  source.builder.escuchar(change => { if (change === "experimento" || change === "permiso") sync(); });
  source.wires.alCambiar(() => { if (panel.open && !panel.hidden) sync(); });
  panel.addEventListener("toggle", sync);
  new MutationObserver(sync).observe(dialog, { attributes: true, attributeFilter: ["open"] });
  alCambiarIdioma(sync);
}
