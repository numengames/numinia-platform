// The book's page «Edit interface»: what the doors (book's foot and index, Settings, menu) open. Two views, as the approved
// wireframes: «bars and accesses», and «other blocks» with a plan of the screen where a block is moved as a draft that is
// applied or cancelled. Editing on the screen itself (frames, windows, the world's spots) stays in edicion.ts.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { ajustarPaso, PASO_DISPOSICION } from "../../packages/client/src/disposicion.ts";
import { colocarFichas, type FichaPlano } from "./edicion-plano.ts";
import { cintasDePagina } from "./barra-cintas-ui.ts";
import { el } from "./dom.ts";
import { crearDialogo } from "./paneles.ts";
import { ajuste, boton, botonera, cabeza, dosPaginas, fila, interruptor, nota, parrafo, titulo, vacio } from "./piezas.ts";
import { puedeFijarMundo } from "./capa-mundo.ts";

void import("./edicion-libro-estilo.ts").catch(() => null); // under node there is no CSS

type Editor = ReturnType<typeof import("./edicion.ts").montarEdicion>;
let pagina: { abrir(): void } | null = null;

export function abrirPortada(ed: Editor, autor?: () => Promise<void>): void {
  (pagina ??= montar(ed, autor)).abrir();
}

function montar(ed: Editor, autor?: () => Promise<void>): { abrir(): void } {
  let vista: "inicio" | "bloques" | "autor" = "inicio", borrador: ReturnType<Editor["layout"]> | null = null, elegido = "";
  const descartar = (): void => { if (borrador) { ed.descartarPlano(borrador); borrador = null; } };
  const d = crearDialogo({ id: "editar-interfaz", titulo: () => tx("Edit interface", "Editar interfaz"), tecla: "", accion: "editar", permitido: () => ed.disponible && !ed.abierto, boton: document.createElement("button"),
    alAbrir: () => { descartar(); vista = "inicio"; pintarVista(); }, alCerrar: () => {
    if (d.abierto) return;
    descartar(); vista = "inicio";
    // The source section has already closed. Never take focus from another window or the on-screen editor.
    if (document.activeElement === document.body && !ed.abierto && !document.querySelector("dialog[open]")) document.getElementById("misiones")?.focus({ preventScroll: true });
  } });
  const h2 = d.dialog.querySelector("h2")!;
  const enfocar = (s: string): void => d.cuerpo.querySelector<HTMLElement>(s)?.focus();
  const salir = (): void => { borrador = null; vista = "inicio"; inicio(); enfocar('[data-ir="bloques"]'); };
  function propuesta(): void {
    if (!autor) return;
    vista = "autor";
    const { izq, pag } = dosPaginas(d.cuerpo, "ed");
    izq.classList.add("ed-propuesta");
    const nombre = tx("Default design", "Diseño predeterminado");
    h2.textContent = nombre;
    izq.append(...cabeza(tx("Proposal · PC", "Propuesta · PC"), nombre),
      fila({ icono: "globe-hemisphere-west", nombre: tx("Game", "Juego"), va: true, alPulsar: d.cerrar }));
    const puede = puedeFijarMundo();
    const abrir = boton(tx("View in editor", "Ver con edición"), { icono: "eye", alPulsar: async () => {
      abrir.disabled = true;
      try {
        await autor();
        if (document.getElementById("autor-pc")) { d.cerrar(); return; }
      } catch { /* Keep the page open for another attempt. */ }
      abrir.disabled = false;
      error.hidden = false;
      abrir.focus();
    } });
    const error = parrafo(tx("The editor could not open. Try again on your computer.", "No se pudo abrir el editor. Vuelve a intentarlo en el ordenador."));
    error.hidden = true; error.setAttribute("role", "alert");
    pag.append(titulo(puede ? tx("Local draft", "Borrador local") : tx("Restricted access", "Acceso condicionado")),
      nota(puede ? tx("Try a design on this computer. Saving a draft does not change the world.", "Prueba un diseño en este ordenador. Guardar un borrador no cambia el mundo.")
        : tx("You can try a design and save it on this computer. You don’t have permission to change it for everyone.", "Puedes probar un diseño y guardarlo en este ordenador. No tienes permiso para cambiarlo para todos.")), abrir, error);
    abrir.focus();
  }

  function inicio(): void {
    h2.textContent = tx("Edit interface", "Editar interfaz");
    const { izq, pag } = dosPaginas(d.cuerpo, "ed");
    const ajustes = fila({ icono: "gear", nombre: tx("Settings", "Ajustes"), va: true, datos: { ir: "ajustes" }, alPulsar: () => { d.cerrar(); document.getElementById("ajustes-abrir")?.click(); } });
    izq.append(...cabeza("", tx("Edit interface", "Editar interfaz")), ajustes);
    if (autor) izq.append(fila({ nombre: tx("Default design", "Diseño predeterminado"), va: true, datos: { ir: "autor" }, alPulsar: propuesta }));
    const cintas = cintasDePagina();
    pag.append(titulo(tx("Bars and shortcuts", "Barras y accesos")));
    if (cintas) {
      const filas = cintas.filas();
      pag.append(nota(filas.length ? tx("Group your shortcuts. Drag the handle to move a bar or change its orientation below.", "Crea grupos de accesos. Usa el asa para moverlos y cambia la orientación de cada barra.")
        : tx("You have no extra bars yet. Choose “Edit bars” to create one or move the main bar.", "Aún no tienes barras propias. En «Editar barras» puedes crear una o mover la principal.")),
        boton(tx("Edit bars", "Editar barras"), { icono: "arrows-out-cardinal", tipo: "primario", alPulsar: () => { d.cerrar(); cintas.editar(); } }));
      filas.forEach((f, i) => {
        const girar = f.vertical ? tx("Make horizontal", "Poner horizontal") : tx("Make vertical", "Poner vertical");
        const b = boton(f.vertical ? tx("Vertical", "Vertical") : tx("Horizontal", "Horizontal"), { titulo: girar, alPulsar: () => { cintas.girar(i); inicio(); enfocar(`[data-cinta="${i}"]`); } });
        b.setAttribute("aria-label", `${f.titulo}: ${b.textContent}. ${girar}`);
        b.dataset.cinta = String(i);
        pag.append(ajuste({ nombre: f.titulo, control: b }));
      });
    } else pag.append(vacio("arrows-out-cardinal", tx("No bars to edit here.", "Aquí no hay barras que puedas editar.")));
    const otros = boton(tx("Move other blocks", "Mover otros bloques"), { alPulsar: () => { borrador = ed.layout(); vista = "bloques"; bloques(); enfocar('[aria-current="true"], .lb-vacio button'); } });
    otros.dataset.ir = "bloques";
    pag.append(botonera(otros, boton(tx("Move on the screen", "Mover en la pantalla"), { titulo: tx("Blocks and windows, right where they are", "Bloques y ventanas, donde están"), alPulsar: () => { d.cerrar(); ed.abrir(); } })));
  }

  function bloques(): void {
    h2.textContent = tx("Other blocks", "Otros bloques");
    const { izq, pag } = dosPaginas(d.cuerpo, "ed");
    // only what is on this screen, or what the player took off it (so it can come back)
    const todos = ed.bloques().filter((b) => b.caja || !b.visible).map((b) => ({ ...b, nombre: b.nombre.split(":")[0] }));
    const orden = ["hud.misiones", "hud.minimapa", "hud.chat", "hud.barra"];
    const prioridad = (id: string): number => orden.includes(id) ? orden.indexOf(id) : orden.length;
    todos.sort((a, b) => prioridad(a.id) - prioridad(b.id));
    izq.append(...cabeza(tx("Block positions", "Posición de los bloques"), tx("Edit interface", "Editar interfaz")));
    if (!todos.length) {
      pag.append(vacio("arrows-out-cardinal", tx("No blocks to move here.", "No hay bloques que mover aquí."), boton(tx("Back", "Volver"), { alPulsar: salir })));
      return;
    }
    if (!todos.some((b) => b.id === elegido)) elegido = todos.find((b) => b.caja)?.id ?? todos[0].id;
    const plano = el("div", { className: "ed-plano" });
    const cuadricula = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    cuadricula.setAttribute("aria-hidden", "true");
    const lineas = document.createElementNS(cuadricula.namespaceURI, "path");
    lineas.setAttribute("d", Array.from({ length: 16 }, (_, i) => {
      const p = (i + 1) * 28;
      return `M${p} 0v230M0 ${p}h520`;
    }).join(""));
    cuadricula.append(lineas); plano.append(cuadricula);
    const cortos: Record<string, string> = {
      "hud.barra": tx("Buttons", "Botones"), "hud.acciones": tx("Actions", "Acciones"),
      "hud.avisos": tx("Notice", "Aviso"), "hud.accion": tx("Action", "Acción"),
    };
    const nombre = titulo(""), visible = interruptor(true, (v) => { ed.mostrar(elegido, v); pintar(); });
    const lista = new Map<string, HTMLButtonElement>(), fichas = new Map<string, HTMLButtonElement>();
    const elegir = (id: string): void => { elegido = id; pintar(); };
    const empujar = (id: string, dx: number, dy: number): void => { ed.empujar(id, dx, dy); pintar(); };
    const flechas: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowRight: [1, 0] };
    for (const b of todos) {
      const f = fila({ nombre: b.nombre, va: true, actual: false, datos: { bloque: b.id }, alPulsar: () => elegir(b.id) });
      lista.set(b.id, f);
      const x = boton(cortos[b.id] ?? b.nombre, { titulo: b.nombre });
      x.setAttribute("aria-label", b.nombre);
      x.classList.add("ed-ficha");
      x.type = "button"; x.dataset.ficha = b.id;
      let desde: { x: number; y: number } | null = null;
      x.addEventListener("pointerdown", (e) => { elegir(b.id); desde = { x: e.clientX, y: e.clientY }; x.setPointerCapture(e.pointerId); });
      x.addEventListener("pointermove", (e) => {
        if (!desde) return;
        const kx = innerWidth / plano.clientWidth, ky = innerHeight / plano.clientHeight;
        const dx = ajustarPaso((e.clientX - desde.x) * kx), dy = ajustarPaso((e.clientY - desde.y) * ky);
        if (!dx && !dy) return;
        desde.x += dx / kx; desde.y += dy / ky; empujar(b.id, dx, dy);
      });
      x.addEventListener("pointerup", () => { desde = null; }); x.addEventListener("pointercancel", () => { desde = null; });
      x.addEventListener("click", () => elegir(b.id));
      for (const control of [f, x]) control.addEventListener("keydown", (e) => {
        const v = flechas[e.key]; if (!v) return;
        e.preventDefault(); e.stopPropagation(); elegido = b.id;
        if (x.hidden) { pintar(); return; }
        const paso = (e.shiftKey ? 5 : 1) * PASO_DISPOSICION; empujar(b.id, v[0] * paso, v[1] * paso);
      });
      fichas.set(b.id, x); plano.append(x);
    }
    function pintar(): void {
      const posiciones: FichaPlano[] = [];
      for (const b of ed.bloques()) {
        if (!fichas.has(b.id)) continue;
        const x = fichas.get(b.id)!, actual = b.id === elegido;
        lista.get(b.id)!.setAttribute("aria-current", String(actual));
        x.setAttribute("aria-pressed", String(actual));
        x.hidden = !b.caja;
        if (b.caja) {
          const ficha = { boton: x, caja: b.caja };
          if (actual) posiciones.unshift(ficha); else posiciones.push(ficha);
        }
        if (actual) {
          nombre.textContent = b.nombre.split(":")[0]; visible.checked = b.visible;
          for (const flecha of direcciones.children) (flecha as HTMLButtonElement).disabled = !b.caja;
        }
      }
      colocarFichas(plano, posiciones);
    }
    const mover = (signo: string, en: string, es: string, dx: number, dy: number): HTMLButtonElement => {
      const b = boton(signo, { alPulsar: () => empujar(elegido, dx * PASO_DISPOSICION * 2, dy * PASO_DISPOSICION * 2) });
      b.setAttribute("aria-label", tx(en, es)); return b;
    };
    const direcciones = botonera(mover("←", "Left", "Izquierda", -1, 0), mover("↑", "Up", "Arriba", 0, -1), mover("↓", "Down", "Abajo", 0, 1), mover("→", "Right", "Derecha", 1, 0));
    const error = parrafo(tx("Could not save. Allow storage in your browser and try again.", "No se pudo guardar. Permite que el navegador guarde datos y vuelve a intentarlo."));
    error.hidden = true; error.setAttribute("role", "alert");
    izq.append(...lista.values(), nota(tx("Choose a block. Drag it on the plan or use the arrows.", "Elige un bloque. Arrástralo dentro del plano o usa las flechas.")));
    pag.append(nombre, plano, direcciones,
      botonera(
        boton(tx("Default position", "De serie"), { alPulsar: () => { ed.deSerie(elegido); pintar(); } }),
        boton(tx("Cancel", "Cancelar"), { alPulsar: () => { descartar(); salir(); } }),
        boton(tx("Apply", "Aplicar"), { tipo: "primario", alPulsar: () => {
          if (ed.aplicarPlano()) salir(); else { error.hidden = false; error.scrollIntoView({ block: "nearest" }); }
        } }),
      ), error, ajuste({ nombre: tx("On screen", "En pantalla"), control: visible }));
    pintar();
  }

  const pintarVista = (): void => { if (vista === "inicio") inicio(); else if (vista === "autor") propuesta(); else bloques(); };
  window.addEventListener("resize", () => {
    if (!d.abierto) return;
    if (!ed.disponible) d.cerrar(); else if (vista === "bloques") bloques();
  });
  alCambiarIdioma(() => { if (d.abierto) pintarVista(); });
  return { abrir: d.abrir };
}
