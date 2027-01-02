// Only page input is gated. A neutral tick still predicts gravity and sends input to the server.
// A chooser is due once per page; a reconnect needs a new world frame, not another choice.
export function crearControlEntrada(o: {
  cerrada(): boolean;
  descartar(): void;
  elegir(terminar: (hecha?: boolean) => void): void;
}) {
  let destapada = false, mundo = false, eleccion: "pendiente" | "eligiendo" | "hecha" = "pendiente";
  let activo = false, entrada = false;
  const puede = () => activo && !o.cerrada();
  const tecla = (e: { repeat: boolean }) => !e.repeat && puede();
  // A press and release between two ticks still counts for one tick, never across a closed gate.
  const sujetas = new Set<string>(), nuevas = new Set<string>();
  // Keys physically down, whatever the gate: the first handover adopts them, so a W held through the fade is the first step.
  const abajo = new Set<string>();
  const keys = {
    pulsar(e: { code: string; repeat: boolean }) {
      if (!e.repeat) abajo.add(e.code);
      if (tecla(e)) { sujetas.add(e.code); nuevas.add(e.code); }
    },
    soltar(e: { code: string }) { sujetas.delete(e.code); abajo.delete(e.code); },
    has: (code: string) => sujetas.has(code) || nuevas.has(code),
    get size() { return sujetas.size || nuevas.size; },
    finTick() { if (nuevas.size) nuevas.clear(); },
    clear() { sujetas.clear(); nuevas.clear(); },
    // Focus lost: a keyup may never come, so nothing is held any more.
    olvidar() { sujetas.clear(); nuevas.clear(); abajo.clear(); },
  };
  // Unlike keydown and pointerdown these are levels, not edges. Only an observed neutral rearms that source.
  const retenidos = new Set<string>();
  const sostenido = (id: string, pulsado: boolean) => {
    if (!pulsado) { retenidos.delete(id); return false; }
    if (!puede()) retenidos.add(id);
    return !retenidos.has(id);
  };
  const ejes = (id: "pad" | "vr" | "ar", par: [number, number] | null) => sostenido(id, !!(par && (par[0] || par[1]))) ? par : null;
  const revisar = () => {
    const listo = destapada && mundo && !o.cerrada();
    if (listo && eleccion === "pendiente") {
      eleccion = "eligiendo";
      o.elegir((hecha = true) => { eleccion = hecha ? "hecha" : "pendiente"; revisar(); });
      return;
    }
    const jugar = listo && eleccion === "hecha";
    if (activo !== jugar) {
      activo = false;
      keys.clear();
      o.descartar(); // also on opening: an XR button may have arrived after the last tick
      activo = jugar;
      // Only the first handover adopts the keys already down and the sticks already pushed; after a later gate a key must be released and pressed again.
      if (jugar && !entrada) { entrada = true; for (const code of abajo) sujetas.add(code); retenidos.clear(); }
    }
  };
  return {
    puede, revisar, sostenido, ejes, tecla, keys,
    destapar() { destapada = true; revisar(); },
    dibujar() { mundo = true; revisar(); },
    cortar() { mundo = false; revisar(); },
    esperaMundo: () => !mundo,
  };
}
