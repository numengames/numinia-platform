// The page's two calls for the VR movement help (`menuVR.ayuda`, xr-menu.ts): open the first-time guide when VR starts and the extras are on
// screen, and tell it when a gesture happened (the hands' «salto» event). Also repaints the wrist help when the input changes (hands <->
// controllers), so the card shows the device in use now without restarting the session. Pure: every browser piece comes in as a parameter,
// so test/guia-vr-cable.test.ts runs it with stubs. Not yet tried on a real headset. Walking and braking have no hand event: «Next» moves them.
export type FuenteXR = { addEventListener?: (t: string, f: () => void) => void };
export type CableGuiaVR = {
  /** three's WebXR manager (`view.renderer.xr`): «sessionstart» and the live session. */
  xr: { addEventListener?: (t: string, f: () => void) => void; getSession?: () => FuenteXR | null };
  /** `view.vr`: `estadoPaneles().extras` is true once the headset extras are drawn (a menu opened before that is not seen). */
  vr: { estadoPaneles: () => { extras: boolean } };
  /** `view.manos.on`: the hands' events. */
  manos: { on: (f: (e: { tipo: string }) => void) => unknown };
  /** `menuVR.ayuda`. */
  ayuda: { alEntrar: () => boolean; hecho: (e: "andar" | "frenar" | "saltar") => boolean; refrescar: () => void };
  /** Repeat `f` every `ms`; returns the function that stops it (the page: setInterval/clearInterval). */
  cada: (f: () => void, ms: number) => () => void;
};
const MS = 250, MAX_INTENTOS = 60; // 15 s: more than the 6 s ceiling of «extras»

/** Wire it. Returns `{ intentar }` for checks; the page just calls this once when the VR chunk lands. */
export function cablearGuiaVR(c: CableGuiaVR): { intentar: () => boolean; abierta: () => boolean } {
  let parar: (() => void) | null = null, abierta = false, sesion: FuenteXR | null = null;
  const intentar = (): boolean => {
    if (abierta || !c.vr.estadoPaneles().extras) return false;
    try { abierta = c.ayuda.alEntrar(); } catch { abierta = false; }
    return abierta;
  };
  const cerrarEspera = () => { parar?.(); parar = null; };
  const empezar = () => {
    abierta = false; cerrarEspera();
    const s = c.xr.getSession?.() ?? null;
    if (!s) return;
    if (s !== sesion) {
      sesion = s;
      // hands <-> controllers: repaint the help; and a person whose hands were not listed yet gets the guide as soon as they are
      s.addEventListener?.("inputsourceschange", () => { c.ayuda.refrescar(); intentar(); });
      s.addEventListener?.("end", () => { cerrarEspera(); abierta = false; sesion = null; });
    }
    let n = 0;
    parar = c.cada(() => { if (intentar() || ++n >= MAX_INTENTOS || !c.xr.getSession?.()) cerrarEspera(); }, MS);
  };
  c.xr.addEventListener?.("sessionstart", empezar);
  c.manos.on((e) => { if (e.tipo === "salto") c.ayuda.hecho("saltar"); });
  return { intentar, abierta: () => abierta };
}
