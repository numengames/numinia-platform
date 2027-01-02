// One anchor from the density table for every short notice. The senders keep their own
// timers and live regions. No animation loop: only observe the slots we need.
export function observarAvisos(guardar: (texto: string, mision: boolean) => void, convocatorias: (caja: HTMLElement) => void): void {
  const nota = document.getElementById("mision-nota"), fin = document.getElementById("mision-completada");
  const escuchar = (caja: HTMLElement, contenido: () => string) => {
    const copiar = () => {
      const texto = contenido().trim();
      if (texto) { caja.title = texto; guardar(texto, caja.id !== "narrador"); }
    };
    new MutationObserver(copiar).observe(caja, { childList: true });
    copiar();
  };
  if (nota) escuchar(nota, () => nota.hidden || fin?.classList.contains("visible") ? "" : nota.textContent ?? "");
  if (fin) escuchar(fin, () => Array.from(fin.querySelectorAll("p:not(.solo-lector)"), (p) => p.textContent).join(": "));
  // The director mounts lazily and creates both slots together. Stop watching the body then.
  const buscar = () => {
    const voz = document.getElementById("narrador"), caja = document.getElementById("convocatorias");
    if (!voz || !caja) return;
    espera.disconnect();
    escuchar(voz, () => Array.from(voz.children, (p) => p.textContent).join(" "));
    convocatorias(caja);
  };
  const espera = new MutationObserver(buscar);
  espera.observe(document.body, { childList: true });
  buscar();
}

export type CajaPx = { left: number; top: number; width: number; height: number };
export type Zona = { x: number; y: number; ancho: number };

/** Gap between the notices' stack and the first quest notice below it, in px. */
export const HUECO_AVISOS = 8;
/** Where the zone starts when the stack cannot be measured (not mounted, or hidden): top centre, 440 px wide, under the top row. */
export const ZONA_POR_DEFECTO = { y: 64, ancho: 440 } as const;
/** The zone never starts above this line: the top row (character name, «now» line, buttons) is 16–60 px and a wide quest notice would touch it. */
export const Y_MIN_AVISOS = 64;

/**
 * Centre the zone on the anchor, always inside the window. A separate zone below a stack
 * clears the top row too. Mutually exclusive notices share the anchor's exact position.
 */
export function zonaDeAvisos(pila: CajaPx | null, vista: { w: number; h: number }, sitio: "debajo" | "mismo" = "debajo"): Zona {
  if (!pila || !(pila.width > 0) || !Number.isFinite(pila.left) || !Number.isFinite(pila.top)) {
    return { x: Math.round(vista.w / 2), y: ZONA_POR_DEFECTO.y, ancho: Math.min(ZONA_POR_DEFECTO.ancho, vista.w - 16) };
  }
  const ancho = Math.max(160, Math.min(pila.width, vista.w - 16));
  const x = Math.min(Math.max(pila.left + pila.width / 2, 8 + ancho / 2), vista.w - 8 - ancho / 2);
  const y = sitio === "mismo" ? pila.top : Math.max(Y_MIN_AVISOS, pila.top + (pila.height > 0 ? pila.height + HUECO_AVISOS : 0));
  return { x: Math.round(x), y: Math.round(Math.min(Math.max(y, 0), Math.max(0, vista.h - 48))), ancho: Math.round(ancho) };
}

/** The CSS custom properties that tema.css/movil.css read (`--avisos-x`, `--avisos-y`, `--avisos-ancho`). */
export function variablesDeZona(z: Zona): Record<string, string> {
  return { "--avisos-x": `${z.x}px`, "--avisos-y": `${z.y}px`, "--avisos-ancho": `${z.ancho}px` };
}

/** Starts watching the stack; returns the stop function. Safe to call once the page has #avisos-pila. */
export function montarZonaAvisos(): () => void {
  const pila = document.getElementById("avisos-pila"), html = document.documentElement;
  if (!pila) return () => {};
  let espera = 0;
  const poner = () => {
    espera = 0;
    const r = pila.getBoundingClientRect();
    // All participants use the same slot, never the space below an outgoing notice.
    const v = variablesDeZona(zonaDeAvisos(r, { w: window.innerWidth, h: window.innerHeight }, "mismo"));
    for (const [k, val] of Object.entries(v)) if (html.style.getPropertyValue(k) !== val) html.style.setProperty(k, val);
  };
  const pedir = () => { if (!espera) espera = requestAnimationFrame(poner); };
  const ro = new ResizeObserver(pedir); ro.observe(pila);
  const mo = new MutationObserver(pedir);
  mo.observe(pila, { childList: true, attributes: true, attributeFilter: ["style", "class", "hidden"] });
  mo.observe(html, { attributes: true, attributeFilter: ["data-densidad-nivel", "data-aparato", "class"] });
  // The anchor can move without changing size, even while empty.
  const dialogo = document.getElementById("dialogo"), micro = document.getElementById("microfono-aviso");
  if (dialogo) mo.observe(dialogo, { attributeFilter: ["hidden", "data-ficha"] });
  if (micro) ro.observe(micro);
  window.addEventListener("resize", pedir);
  pedir();
  return () => { ro.disconnect(); mo.disconnect(); window.removeEventListener("resize", pedir); if (espera) cancelAnimationFrame(espera); };
}
