// Environment, world card and elements. A request never changes a switch: the server's reply does.
import { alCambiarIdioma, idiomaActivo, ligar, tx } from "../../packages/feature/src/idioma.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts";
import { ACEPTA_FONDO, CIELO_NOMBRE, COLORES, NOMBRE_FICHERO, aHex, cambioColor, notaNivel, opcionesFondo } from "./entorno-fino-logica.ts";
import type { CampoFondo } from "./entorno-fino-logica.ts";
import { crearFila } from "./interruptor-ui.ts";
import { atajoMundo, paginasMundo, enlaceMundo, nombreEntorno } from "./gestion-mundo.ts";
import { el } from "./dom.ts";
import * as p from "./piezas.ts";
import { crearReset, textoConfirmacion } from "./reset-mundo-logica.ts";

type Res = { ok: true } | { ok: false; why: string };
type Valores = Record<string, unknown>;
type Ambiente = {
  estado: { puede: boolean; ultimoRechazo: string };
  presets: string[]; suelos: { id: string; nombre: string }[]; cielos?: { id: string; nombre: string; hdr: string }[];
  valores(): Valores | undefined; preset(n: string): Res; ajustar(c: Valores): Res; restaurar(): Res;
};
type Elementos = {
  estado: { puede: boolean; seleccionado: string; ultimoRechazo: string };
  tipos: string[];
  seleccion(): (Valores & { id: string }) | null;
  aqui(): { x: number; z: number };
  vaciar?(): Res;
  poner(tipo: string, donde?: { x: number; y?: number; z: number }): Res; escalar(f: number): Res; desplazar(dx: number, dz: number): Res; quitar(): Res;
};
type Naturaleza = { estado: { ultimoRechazo: string }; activa(): boolean; poner(activa: boolean): Res };
type Base = Naturaleza & { restaurar(): Res; semilla(): number; ponerSemilla(n: number): Res };
type Objetos = { reiniciar(): Res };
export type Fondos = { subir(file: File, campo: CampoFondo): Promise<{ ok: true; nombre: string } | { ok: false; why: string }>; nivel(): string };
type Vista = {
  cam?: { yaw?: () => number };
  sueloBajo?: (x: number, y: number) => { x: number; y?: number; z: number } | null;
};
type Par = () => string;
const ELEMENTO_NOMBRE: Record<string, Par> = { agua: () => tx("Water", "Agua"), fuego: () => tx("Fire", "Fuego"), humo: () => tx("Smoke", "Humo"), polvo: () => tx("Dust", "Polvo") };
const nomPar = (tabla: Record<string, Par>, k: string): Par => tabla[k] ?? (() => k);
const rotulo = (nombre: Par, control: HTMLElement) => {
  const fila = p.ajuste({ nombre: nombre(), control });
  alCambiarIdioma(() => { fila.querySelector("label")!.textContent = nombre(); });
  return fila;
};
const titulo = (nivel: "h2" | "h3", nombre: Par) => {
  const h = nivel === "h2" ? p.titulo("") : p.grupo("");
  alCambiarIdioma(() => { (h.firstElementChild ?? h).textContent = nombre(); });
  return h;
};

export function montarEntorno(amb: Ambiente, elem: Elementos, vista: Vista, natu?: Naturaleza, padre?: HTMLElement, base?: Base, objetos?: Objetos, fondos?: Fondos, ventana?: { abierto(): boolean; sincronizar(puede: boolean): void }): void {
  const panel = el("section", { id: "panel-entorno", hidden: true });
  ligar(panel, "aria-label", "Environment and elements", "Entorno y elementos");
  (padre ?? document.body).appendChild(panel);
  const dialog = panel.closest("dialog");

  const decir = (r: Res) => { estado.textContent = r.ok ? tx("Done.", "Hecho.") : `No: ${r.why}`; };
  const boton = (texto: Par, ayuda: Par, fn: () => Res) => {
    const b = p.boton("", { alPulsar: (ev) => { decir(fn()); if (ev.detail > 0) b.blur(); } });
    alCambiarIdioma(() => { b.textContent = texto(); b.title = ayuda(); });
    return b;
  };
  const fila = (nombre: Par, ...hijos: HTMLElement[]) => {
    const d = p.botonera(...hijos); d.setAttribute("role", "group");
    alCambiarIdioma(() => d.setAttribute("aria-label", nombre())); return d;
  };
  const presets = amb.presets.map((id) => {
    const nombre = () => nombreEntorno(id);
    const b = boton(nombre, () => tx(`Set ${nombre()} without changing the ground`, `Poner ${nombre()} sin cambiar el suelo`), () => amb.preset(id));
    b.dataset.preset = id; return b;
  });
  const escenas = fila(() => tx("Named environments", "Entornos con nombre"), ...presets); escenas.classList.add("lb-pestanas");
  // Throttle live previews, then send the last value on release. Server sync never dispatches input.
  const sincronizar: ((v: Valores) => void)[] = [];
  const deslizador = (nombre: Par, campo: string, min: number, max: number, paso: number, formato: (v: number) => string) => {
    let ultimo = 0, espera: ReturnType<typeof setTimeout> | undefined;
    const enviar = () => { espera = undefined; ultimo = performance.now(); decir(amb.ajustar({ [campo]: Number(input.value) })); };
    const rango = p.deslizador({ min, max, paso, valor: min, texto: formato, alCambiar: () => {
      if (performance.now() - ultimo > 150) { clearTimeout(espera); enviar(); } else espera ??= setTimeout(enviar, 150);
    } });
    const input = rango.querySelector("input")!, salida = rango.querySelector("output")!;
    alCambiarIdioma(() => input.setAttribute("aria-label", nombre()));
    input.addEventListener("change", () => { clearTimeout(espera); enviar(); });
    sincronizar.push((v) => {
      if (document.activeElement === input) return;
      input.value = String(v[campo]); const t = formato(Number(input.value));
      if (salida.textContent !== t) { salida.textContent = t; input.setAttribute("aria-valuetext", t); }
    });
    return rotulo(nombre, rango);
  };
  const suelo = p.selector(amb.suelos.map((s) => ({ id: s.id, texto: s.nombre })), "", (valor) => decir(amb.ajustar({ suelo: valor })));
  ligar(suelo, "aria-label", "Ground", "Suelo");
  const cieloTipo = p.selector(Object.entries(CIELO_NOMBRE).map(([id, texto]) => ({ id, texto })), "", (cielo) => decir(amb.ajustar({ cielo })));
  ligar(cieloTipo, "aria-label", "Sky type", "Tipo de cielo");
  alCambiarIdioma(() => { for (const op of cieloTipo.options) op.textContent = CIELO_NOMBRE[op.value]; });
  const colores = COLORES.map((c) => {
    const input = p.campo({ tipo: "color" }); input.id = `entorno-color-${c.campo}`;
    alCambiarIdioma(() => input.setAttribute("aria-label", c.texto));
    let espera: ReturnType<typeof setTimeout> | undefined;
    const enviar = () => { espera = undefined; const cambio = cambioColor(c.campo, input.value); if (cambio) decir(amb.ajustar(cambio)); };
    input.addEventListener("input", () => { espera ??= setTimeout(enviar, 150); });
    input.addEventListener("change", () => { clearTimeout(espera); enviar(); });
    sincronizar.push((v) => { if (document.activeElement !== input) input.value = aHex(Number(v[c.campo])); });
    return rotulo(() => c.texto, input);
  });
  const nieblaAuto = boton(() => tx("Use the sky colour for fog", "Niebla del color del cielo"), () => tx("Match the fog to the horizon again", "Volver a usar el color del horizonte"), () => amb.ajustar({ nieblaAuto: true }));
  nieblaAuto.id = "entorno-niebla-auto";
  const solRealBtn = boton(() => tx("Offer the real sun", "Ofrecer el sol real"), () => tx("Players can opt in from Settings. Their location stays in their browser.", "Cada jugador puede activarlo en Ajustes. Su ubicación se queda en su navegador."), () => amb.ajustar({ solReal: amb.valores()?.solReal !== true }));
  solRealBtn.id = "entorno-sol-real";
  const fondoFila = (campo: CampoFondo, texto: Par, ayuda: Par) => {
    const select = p.selector<string>([], "", (valor) => decir(amb.ajustar({ [campo]: valor }))); select.id = `entorno-${campo}`;
    alCambiarIdioma(() => { select.setAttribute("aria-label", texto()); select.title = ayuda(); });
    let pintado = "";
    sincronizar.push((v) => {
      const actual = String(v[campo] ?? ""), clave = `${actual}|${amb.cielos?.length ?? 0}|${idiomaActivo()}`;
      if (document.activeElement === select || (clave === pintado && select.value === actual)) return;
      pintado = clave;
      select.replaceChildren(...opcionesFondo(campo, actual, amb.cielos ?? []).map((op) => el("option", { value: op.valor, textContent: op.texto })));
      select.value = actual; select.title = `${select.selectedOptions[0]?.textContent} · ${ayuda()}`;
    });
    const entrada = el("input", { type: "file", accept: ACEPTA_FONDO[campo], hidden: true, id: `entorno-${campo}-fichero` });
    const subir = p.boton("", { alPulsar: () => entrada.click() });
    subir.id = `entorno-${campo}-subir`; subir.hidden = !fondos;
    ligar(subir, "textContent", "Upload…", "Subir…");
    alCambiarIdioma(() => { subir.title = tx(`${ayuda()} Use a file you own or a CC0 file.`, `${ayuda()} Usa un archivo tuyo o con licencia CC0.`); subir.setAttribute("aria-label", `${subir.textContent} ${texto()}`); });
    entrada.addEventListener("change", () => {
      const f = entrada.files?.[0]; entrada.value = "";
      if (!f || !fondos) return;
      estado.textContent = tx(`Uploading «${f.name}»…`, `Subiendo «${f.name}»…`);
      void fondos.subir(f, campo).then((r) => decir(r.ok ? amb.ajustar({ [campo]: r.nombre }) : r)).catch((e: unknown) => { estado.textContent = `No: ${(e as Error)?.message ?? e}`; });
    });
    const caja = el("div", {}, titulo("h3", texto), fila(texto, select, subir), entrada); caja.dataset.campo = campo;
    return caja;
  };
  const notaFondo = p.nota(""); notaFondo.id = "entorno-nota-nivel";

  // The actual buttons keep the ids naturaleza-interruptor and espacio-base-interruptor.
  const interruptor = (id: string, mando?: Naturaleza) => {
    let pendiente: boolean | undefined;
    const f = crearFila({ id, etiqueta: "", alPulsar: (puntero) => {
      if (!mando || pendiente !== undefined || !amb.estado.puede) return;
      const quiero = !mando.activa(), r = mando.poner(quiero);
      if (r.ok) { pendiente = quiero; estado.textContent = tx("Waiting for the world…", "Esperando al mundo…"); } else decir(r);
      if (puntero) f.boton.blur(); pintar();
    } });
    const pintar = () => {
      f.fila.hidden = !mando || !amb.estado.puede;
      if (!mando) return;
      const activa = mando.activa();
      if (pendiente !== undefined && (activa === pendiente || mando.estado.ultimoRechazo)) {
        if (activa === pendiente) estado.textContent = `${f.texto.textContent}: ${activa ? tx("on", "sí") : tx("off", "no")}.`;
        pendiente = undefined;
      }
      f.aplicar({ activa, esperando: pendiente !== undefined });
    };
    return { ...f, pintar };
  };
  const nat = interruptor("naturaleza", natu), espacio = interruptor("espacio-base", base);
  const natTexto = nat.texto, baseTexto = espacio.texto;
  ligar(natTexto, "textContent", "Nature", "Naturaleza"); ligar(baseTexto, "textContent", "Base space", "Espacio base");
  ligar(nat.boton, "title", "Trees, grass, water and wildlife over the base terrain.", "Árboles, hierba, agua y fauna sobre el relieve del espacio base.");
  ligar(espacio.boton, "title", "A night landscape with a grid floor. Nature can stay on.", "Un paisaje nocturno con suelo de líneas. Puedes mantener la naturaleza encendida.");
  const semInput = p.campo({ tipo: "number" });
  Object.assign(semInput, { id: "espacio-base-semilla", min: "0", max: "2147483647", step: "1" });
  ligar(semInput, "title", "The same seed gives the same relief.", "La misma semilla da el mismo relieve.");
  let editando = false;
  semInput.addEventListener("input", () => { editando = true; estado.textContent = ""; });
  const semIr = () => {
    const n = semInput.valueAsNumber;
    if (!base || !Number.isInteger(n) || n < 0 || n > 2147483647) {
      semInput.focus();
      return { ok: false as const, why: tx("Use a whole number between 0 and 2147483647.", "Usa un número entero entre 0 y 2147483647.") };
    }
    const r = base.ponerSemilla(n); if (r.ok) editando = false; return r;
  };
  const semAplicar = boton(() => tx("Apply", "Aplicar"), () => tx("Use this seed", "Usar esta semilla"), semIr);
  semInput.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && !ev.isComposing) { ev.preventDefault(); ev.stopPropagation(); semAplicar.click(); }
  });
  const semAzar = boton(() => tx("Another at random", "Otra al azar"), () => tx("Try a random seed", "Probar otra semilla al azar"), () => { semInput.value = String(Math.floor(Math.random() * 1_000_000)); return semIr(); });
  const filaSemilla = el("div", {}, rotulo(() => tx("Seed", "Semilla"), semInput), p.botonera(semAplicar, semAzar));

  // Never send a reset on the first click. Leaving the question also cancels it.
  const restaurarBoton = p.boton("", { tipo: "destructivo" }); restaurarBoton.id = "mundo-restaurar";
  ligar(restaurarBoton, "textContent", "Restore the world", "Restaurar el mundo");
  const sino = p.parrafo(""); sino.id = "mundo-restaurar-aviso"; alCambiarIdioma(() => { sino.textContent = textoConfirmacion(tx); });
  const si = p.boton("", { tipo: "destructivo" }); si.id = "mundo-restaurar-si"; ligar(si, "textContent", "Yes, restore the world", "Sí, restaurar el mundo");
  const no = p.boton(""); no.id = "mundo-restaurar-no"; ligar(no, "textContent", "No, leave it as it is", "No, dejarlo como está");
  const confirmar = el("div", { hidden: true }, sino, p.botonera(si, no)); confirmar.setAttribute("role", "group");
  ligar(confirmar, "aria-label", "Confirm restoring the world", "Confirmar restaurar el mundo");
  confirmar.setAttribute("aria-describedby", "mundo-restaurar-aviso");
  const ocultar = () => { confirmar.hidden = true; restaurarBoton.hidden = false; delete confirmar.dataset.escPropio; };
  const reset = crearReset({
    naturalezaActiva: () => !!natu?.activa(), apagarNaturaleza: () => { natu?.poner(false); },
    restaurarBase: () => base?.restaurar(), reiniciarObjetos: () => objetos?.reiniciar(), vaciarElementos: () => elem.vaciar?.(),
  }, { poner: (f, ms) => setTimeout(() => { f(); const dentro = confirmar.contains(document.activeElement); ocultar(); if (dentro) restaurarBoton.focus(); }, ms) });
  restaurarBoton.addEventListener("click", () => { reset.pedir(); restaurarBoton.hidden = true; confirmar.hidden = false; confirmar.dataset.escPropio = ""; no.focus(); });
  const cerrarConfirmar = () => { reset.cancelar(); ocultar(); };
  const dejar = () => { cerrarConfirmar(); estado.textContent = tx("Left as it was.", "Dejado como estaba."); restaurarBoton.focus(); };
  no.addEventListener("click", dejar);
  confirmar.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); dejar(); } });
  si.addEventListener("click", () => {
    if (!amb.estado.puede) { cerrarConfirmar(); return; }
    const r = reset.confirmar(); ocultar(); restaurarBoton.focus();
    if (r.hecho) estado.textContent = r.fallos.length ? tx(`Not quite: ${r.fallos[0]}`, `No del todo: ${r.fallos[0]}`) : tx("World restored: you are back in the base space.", "Mundo restaurado: vuelves al espacio base.");
  });
  dialog?.addEventListener("close", cerrarConfirmar);

  // Elements are placed under the centre of the view, or three metres ahead.
  const delante = (): { x: number; z: number } | undefined => {
    const punto = vista.sueloBajo?.(innerWidth / 2, innerHeight / 2);
    if (punto && Number.isFinite(punto.x) && Number.isFinite(punto.z)) return { x: punto.x, z: punto.z };
    const yaw = vista.cam?.yaw?.(); if (typeof yaw !== "number") return undefined;
    const aqui = elem.aqui(); return { x: aqui.x - Math.sin(yaw) * 3, z: aqui.z - Math.cos(yaw) * 3 };
  };
  const sel = p.parrafo("");
  const mover = (flecha: string, ayuda: Par, dx: number, dz: number) => {
    const b = boton(() => flecha, ayuda, () => elem.desplazar(dx, dz));
    alCambiarIdioma(() => b.setAttribute("aria-label", ayuda())); return b;
  };
  const quitar = boton(() => tx("Remove", "Quitar"), () => tx("Remove the element from the world", "Quitar el elemento del mundo"), () => elem.quitar()); quitar.classList.add("lb-destructivo");
  const cambiar = el("div", {}, p.botonera(
    boton(() => tx("Bigger", "Más grande"), () => tx("Enlarge by 25 %", "Agrandar un 25 %"), () => elem.escalar(1.25)),
    boton(() => tx("Smaller", "Más pequeño"), () => tx("Shrink by 20 %", "Reducir un 20 %"), () => elem.escalar(0.8))),
    p.botonera(mover("←", () => tx("Move 1 m left", "Mover 1 m a la izquierda"), -1, 0), mover("→", () => tx("Move 1 m right", "Mover 1 m a la derecha"), 1, 0),
      mover("↑", () => tx("Move 1 m away", "Mover 1 m hacia el fondo"), 0, -1), mover("↓", () => tx("Move 1 m closer", "Mover 1 m hacia ti"), 0, 1)), quitar);
  const elementos = el("div", {}, titulo("h2", () => tx("Elements", "Elementos")), titulo("h3", () => tx("Place in front of you", "Poner delante de ti")),
    p.botonera(...elem.tipos.map((t) => {
      const nom = nomPar(ELEMENTO_NOMBRE, t);
      return boton(() => tx(`Place ${nom().toLowerCase()}`, `Poner ${nom().toLowerCase()}`), () => tx(`Place ${nom()} in front of you`, `Poner ${nom()} delante de ti`), () => elem.poner(t, delante()));
    })), titulo("h3", () => tx("Change the element", "Cambiar el elemento")), sel, cambiar);
  const aviso = ligar(p.nota(""), "textContent", "Changes apply to everyone in this world.", "Los cambios se aplican a todos en este mundo."); aviso.classList.add("gestion-aviso");
  const escena = el("div", {}, titulo("h2", () => tx("Scene", "Escena")), escenas, aviso,
    deslizador(() => tx("Light", "Luz"), "exposicion", 0.2, 2.5, 0.05, (v) => v.toFixed(2)),
    deslizador(() => tx("Far fog", "Niebla lejana"), "nieblaLejos", 0, 600, 5, (v) => !v ? tx("no fog", "sin niebla") : `${v} m`), nat.fila, espacio.fila, filaSemilla,
    deslizador(() => tx("Sun height", "Altura del sol"), "solAltura", -30, 90, 1, (v) => `${v}°`),
    deslizador(() => tx("Sun heading", "Rumbo del sol"), "solRumbo", -180, 180, 5, (v) => `${v}°`),
    deslizador(() => tx("Wind", "Viento"), "vientoFuerza", 0, 25, 0.5, (v) => `${v} m/s`),
    deslizador(() => tx("Sun strength", "Fuerza del sol"), "solIntensidad", 0, 10, 0.1, (v) => v.toFixed(1)),
    p.botonera(solRealBtn), rotulo(() => tx("Ground", "Suelo"), suelo),
    p.botonera(boton(() => tx("Restore the original environment", "Recuperar el entorno original"), () => tx("Go back to the environment the world comes with", "Volver al entorno con el que viene el mundo"), () => amb.restaurar())),
    ...(base ? [p.botonera(restaurarBoton), confirmar] : []));
  const cielo = el("div", {}, titulo("h2", () => tx("Sky, fog and sun", "Cielo, niebla y sol")), rotulo(() => tx("Sky", "Cielo"), cieloTipo), ...colores,
    deslizador(() => tx("Fog (near)", "Niebla (cerca)"), "nieblaCerca", 0, 600, 5, (v) => `${v} m`), p.botonera(nieblaAuto),
    deslizador(() => tx("Depth in shade", "Volumen en sombra"), "ambienteRelieve", 0, 1, 0.05, (v) => !v ? tx("off", "apagado") : v.toFixed(2)),
    fondoFila("imagen", () => tx("Sky background (image)", "Fondo del cielo (imagen)"), () => tx("A 360° picture (.hdr, .png, .jpg, .webp).", "Una imagen de 360° (.hdr, .png, .jpg, .webp).")),
    fondoFila("hdr", () => tx("Sky light (HDR)", "Luz del cielo (HDR)"), () => tx("An .hdr file for lighting and reflections.", "Un archivo .hdr para la luz y los reflejos.")), notaFondo);

  // Both chunks mount under the same parent, in either order. Move the live form once, not a copy.
  const ficha = el("div", {}, titulo("h2", () => tx("World card", "Ficha del mundo")));
  const ajustes = () => tx("World settings", "Ajustes del mundo"), gestion = () => tx("Management shortcuts", "Accesos de gestión");
  const admin = el("div");
  alCambiarIdioma(() => {
    const ayuda = p.nota(tx("Choose a tool. If someone asks to share their screen, you’ll see the request here.", "Elige una herramienta. Si alguien pide compartir su pantalla, verás su petición aquí."));
    ayuda.classList.add("gestion-aviso");
    admin.replaceChildren(p.titulo(tx("World management", "Gestión del mundo")), ayuda);
    if (dialog) admin.append(atajoMundo("directos", dialog), atajoMundo("resultados", dialog), enlaceMundo("ir-editar", dialog));
  });
  let tarjeta: HTMLElement | null = null;
  const paginas = paginasMundo(panel, () => tx("Environment", "Entorno"), [
    { id: "escena", icono: "mountains", nombre: () => tx("Environment", "Entorno"), contenido: escena, visible: () => amb.estado.puede },
    { id: "cielo", icono: "sun", nombre: () => tx("Sky, fog and sun", "Cielo, niebla y sol"), contenido: cielo, visible: () => amb.estado.puede },
    { id: "elementos", icono: "", nombre: () => tx("Elements", "Elementos"), contenido: elementos, visible: () => elem.estado.puede },
    { id: "ficha", icono: "", nombre: ajustes, contenido: ficha, portada: ajustes, visible: () => !!tarjeta && !tarjeta.hidden },
    { id: "gestion", icono: "list", nombre: gestion, contenido: admin, portada: gestion, visible: () => amb.estado.puede || elem.estado.puede },
  ]);
  const { estado } = paginas;
  paginas.izq.addEventListener("click", cerrarConfirmar);
  paginas.pag.querySelector(".lb-volver")?.addEventListener("click", cerrarConfirmar);
  const pintar = () => {
    tarjeta ??= padre?.querySelector<HTMLElement>("#ficha-mundo") ?? null;
    if (tarjeta && tarjeta.parentElement !== ficha) {
      ficha.append(tarjeta);
      const h = tarjeta.querySelector("h3"); if (h) h.hidden = true;
      for (const label of tarjeta.querySelectorAll("label")) {
        const c = label.querySelector<HTMLInputElement | HTMLSelectElement>("input,select"); if (!c) continue;
        const pista = label.querySelector<HTMLElement>(".pista");
        c.classList.add("lb-campo");
        if (c instanceof HTMLInputElement && c.type === "text") {
          if (c.id === "ficha-portada") ligar(c, "placeholder", "Image file", "Archivo de imagen");
          const describir = () => { c.title = c.value; };
          for (const evento of ["input", "focus", "pointerenter"]) c.addEventListener(evento, describir);
        }
        const fila = p.ajuste({ nombre: "", control: c });
        if (c instanceof HTMLSelectElement) {
          const describir = () => { c.title = c.selectedOptions[0]?.textContent ?? ""; };
          c.addEventListener("change", describir); c.addEventListener("focus", describir); c.addEventListener("pointerenter", describir);
          describir();
        }
        const rotulo = fila.querySelector("label")!;
        // Keep the text nodes bound to the current language and the live capacity hint.
        if (label.firstChild) rotulo.append(label.firstChild);
        if (pista) { pista.id = `${c.id}-ayuda`; c.setAttribute("aria-describedby", pista.id); fila.append(pista); }
        label.replaceWith(fila);
      }
      const guardar = tarjeta.querySelector<HTMLButtonElement>("#ficha-guardar");
      guardar?.classList.add("lb-btn", "lb-primario");
      // Point to the field before sending malformed input. Only the server knows which images exist.
      const nombre = tarjeta.querySelector<HTMLInputElement>("#ficha-nombre");
      const portada = tarjeta.querySelector<HTMLInputElement>("#ficha-portada");
      if (nombre && portada) {
        for (const campo of [nombre, portada]) campo.addEventListener("input", () => {
          campo.removeAttribute("aria-invalid");
          estado.textContent = "";
        });
        guardar?.addEventListener("click", (ev) => {
          const archivo = portada.value.trim();
          const noEsImagen = archivo && (!NOMBRE_FICHERO.test(archivo) || archivo.endsWith(".hdr"));
          const campo = !nombre.value.trim() ? nombre : noEsImagen ? portada : null;
          if (!campo) return;
          ev.stopImmediatePropagation();
          campo.setAttribute("aria-invalid", "true");
          campo.focus();
          estado.textContent = campo === nombre ? tx("Give the world a title.", "Ponle un título al mundo.")
            : tx("Choose a PNG, JPG or WebP from this world, or leave the field blank.", "Elige una imagen PNG, JPG o WebP de este mundo o deja el campo vacío.");
        }, true);
      }
    }
    const puede = amb.estado.puede || elem.estado.puede;
    ventana?.sincronizar(puede);
    const mostrar = puede && (!ventana || ventana.abierto());
    if (panel.hidden === mostrar) {
      panel.hidden = !mostrar;
      // The book cannot reset a scroll position while this section has no layout box.
      if (mostrar) paginas.izq.scrollTop = paginas.pag.scrollTop = 0;
    }
    if (!mostrar) return;
    paginas.refrescar();
    if (!amb.estado.puede && reset.preguntando()) cerrarConfirmar();
    const v = amb.valores();
    if (v) {
      for (const actualizar of sincronizar) actualizar(v);
      if (document.activeElement !== suelo) suelo.value = String(v.suelo);
      if (document.activeElement !== cieloTipo) cieloTipo.value = String(v.cielo);
      nieblaAuto.setAttribute("aria-pressed", String(v.nieblaAuto !== false));
      solRealBtn.setAttribute("aria-pressed", String(v.solReal === true));
      notaFondo.textContent = fondos ? notaNivel(fondos.nivel()) : ""; notaFondo.hidden = !notaFondo.textContent;
      for (const b of presets) b.setAttribute("aria-pressed", String(b.dataset.preset === v.preset));
    }
    const o = elem.seleccion(), nm = String(o?.nombre ?? "") || nomPar(ELEMENTO_NOMBRE, String(o?.tipo))();
    sel.textContent = o ? tx(`Element: ${nm} · ${o.id}`, `Elemento: ${nm} · ${o.id}`) : tx("No element selected or within 12 m.", "Ningún elemento seleccionado ni a menos de 12 m.");
    cambiar.hidden = !o;
    nat.pintar(); espacio.pintar();
    filaSemilla.hidden = !amb.estado.puede || !base;
    if (base && !editando && document.activeElement !== semInput) semInput.value = String(base.semilla());
    const rechazo = amb.estado.ultimoRechazo || elem.estado.ultimoRechazo || natu?.estado.ultimoRechazo || base?.estado.ultimoRechazo;
    if (rechazo) { estado.textContent = `No: ${rechazo}`; amb.estado.ultimoRechazo = ""; elem.estado.ultimoRechazo = ""; if (natu) natu.estado.ultimoRechazo = ""; if (base) base.estado.ultimoRechazo = ""; }
  };
  dialog?.addEventListener("toggle", pintar);
  cadaVisible(pintar, 300);
}
