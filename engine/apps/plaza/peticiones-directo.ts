// Only a private notice can add a request. Opening the book never asks for or grants permission.
import type { ajustes, LiveNotice } from "../../features/ficha-mundo/client.ts";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { crearDialogo } from "./paneles.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { boton, botonera, cabeza, datos, dosPaginas, fila, leer, nota, parrafo, titulo, vacio, volverALista } from "./piezas.ts";

export function mountRequests(live: typeof ajustes.live, person: (id: number) => string | undefined, screen: (key: string) => string, moderates: () => boolean) {
  const name = () => tx("Live requests", "Peticiones de directo");
  const launch = boton("", { icono: "globe-hemisphere-west" });
  launch.id = "abrir-directos"; launch.setAttribute("aria-live", "polite");
  launch.addEventListener("pointerdown", e => e.stopPropagation());
  let selected: number | undefined;
  const dialog = crearDialogo({ id: "live-requests", titulo: name, boton: launch, tecla: "", accion: "directos", permitido: () => !!live.inbox.size,
    alAbrir: () => { selected = undefined; raiz.classList.remove("lb-leyendo"); paint(); }, alCerrar: () => paint() });
  const { raiz, izq, pag } = dosPaginas(dialog.cuerpo);
  for (const root of [dialog.dialog, launch] as HTMLElement[]) root.addEventListener("keydown", (e) => { if (teclaDeBoton(e)) e.stopPropagation(); });
  document.body.append(launch);
  const back = volverALista(raiz, name());
  back.addEventListener("click", () => (izq.querySelector<HTMLButtonElement>('[aria-current="true"]') ?? izq.querySelector<HTMLButtonElement>(".lb-fila"))?.focus());
  const who = (r: LiveNotice) => `\u2068${person(r.applicant) || tx("Guest", "Visitante")}\u2069 (#${r.applicant})`;
  const where = (r: LiveNotice) => `\u2068${screen(r.screen) || r.screen}\u2069`;
  const status = (r: LiveNotice) => r.outcome === "pending" ? tx("Pending", "Pendiente") : tx("Allowed", "Con permiso");
  const error = nota(""); error.setAttribute("role", "alert");
  function detail(r: LiveNotice) {
    const pending = r.outcome === "pending";
    function decision(action: "allow" | "deny" | "revoke", text: string) {
      const b = boton(text, { tipo: action === "allow" ? "primario" : action === "revoke" ? "destructivo" : undefined, alPulsar: () => {
        if (live.inbox.get(r.ticket) !== r || selected !== r.ticket) return;
        const result = live.decide(r.ticket, action);
        error.textContent = result?.ok ? "" : result?.why || tx("Not connected. Try again.", "Sin conexión. Vuelve a intentarlo.");
      } });
      b.setAttribute("aria-label", `${text}: ${who(r)} · ${where(r)} [\u2068${r.screen}\u2069]`);
      return b;
    }
    pag.append(...cabeza(status(r), where(r)), datos([[tx("Requested by", "Solicitante"), who(r)], [tx("Screen key", "Clave de la pantalla"), r.screen]]),
      parrafo(pending ? tx("Allow this person to share live until they leave?", "¿Permites que esta persona emita en directo hasta que salga del mundo?") : tx("Permission ends when this person leaves the world.", "El permiso termina cuando esta persona sale del mundo.")),
      pending ? botonera(decision("allow", tx("Allow", "Aceptar")), decision("deny", tx("Deny", "Rechazar"))) : botonera(decision("revoke", tx("Revoke permission", "Retirar permiso"))), error);
  }
  function paint() {
    const list = [...live.inbox.values()];
    const waiting = list.filter(r => r.outcome === "pending").length;
    launch.hidden = !list.length || dialog.abierto;
    const counts = tx(`Pending: ${waiting} · Allowed: ${list.length - waiting}`, `Pendientes: ${waiting} · Con permiso: ${list.length - waiting}`);
    launch.lastElementChild!.textContent = `${name()} · ${list.length}`;
    launch.title = counts; launch.setAttribute("aria-label", `${name()} · ${counts}`);
    if (!dialog.abierto) {
      selected = undefined; izq.replaceChildren(); pag.replaceChildren();
      return;
    }
    const active = document.activeElement, focus = izq.contains(active) || pag.contains(active);
    const current = selected === undefined ? undefined : live.inbox.get(selected);
    if (!current) selected = undefined;
    back.lastElementChild!.textContent = tx("Back to the list", "Volver a la lista"); error.textContent = "";
    izq.replaceChildren(...cabeza(tx("Game · Screens", "Juego · Pantallas"), name()));
    pag.replaceChildren(back);
    if (!list.length) {
      leer(raiz);
      izq.append(fila({ nombre: tx("Game", "Juego"), icono: "globe-hemisphere-west", va: true, alPulsar: dialog.cerrar }));
      if (moderates()) pag.append(vacio("globe-hemisphere-west", tx("No live requests", "No hay peticiones de directo"), tx("New requests will appear here.", "Aquí verás las nuevas peticiones.")));
      else pag.append(titulo(tx("Restricted access", "Acceso condicionado")), parrafo(tx("Only people who direct or manage the world can review live requests.", "Solo quien dirige o administra el mundo puede revisar las peticiones de directo.")), boton(tx("Back to the game", "Volver al juego"), { alPulsar: dialog.cerrar }));
    } else {
      for (const r of list) izq.append(fila({ nombre: where(r), sub: `${who(r)} · ${status(r)}`, icono: "globe-hemisphere-west", va: true, actual: r === current,
        alPulsar: () => { selected = r.ticket; leer(raiz); paint(); pag.scrollTop = 0; } }));
      if (current) detail(current);
      else pag.append(vacio("globe-hemisphere-west", tx("Select a request", "Elige una petición"), tx("Choose a screen to review who can share live.", "Elige una pantalla para revisar quién puede emitir en directo.")));
    }
    if (focus) {
      const target = pag.offsetWidth ? pag.querySelector<HTMLElement>("h2, .lb-vacio") : izq.querySelector<HTMLElement>(".lb-fila");
      if (target) { if (target.tagName !== "BUTTON") target.tabIndex = -1; target.focus({ preventScroll: true }); }
    }
  }
  live.subscribe(paint); alCambiarIdioma(paint);
  return dialog.abrir;
}
