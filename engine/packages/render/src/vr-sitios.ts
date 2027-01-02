// C2 + C7: where the headset's panels stand — the one drag manager that moves them by their handles, and the spot
// each one takes from the layers (player > world > the engine's own birth place).
import * as THREE from "three/webgpu";
import type { Panel } from "./manos.ts";
import type { ManosXR } from "./vr-tipos.ts";
import { crearGestorArrastre, type ManoGestor } from "./panel-movible.ts";
import type { LadoMano } from "./condiciones-vr-geom.ts";
import { puntoDeSitio, sitioDePunto, type SitioCuerpo, type IdSitioVR } from "./sitios-vr.ts"; // C7: a panel's spot measured from the body (pure)

export type ContextoSitiosVR = {
  rig: THREE.Group;
  manos: ManosXR | undefined;
  /** Where the head is, as the last `leerOjos()` read it. */
  ojo: THREE.Vector3;
  leerOjos(): void;
  /** The panels that have a spot, those open now (panel null when it is not). */
  abiertos(): { id: IdSitioVR; panel: Panel | null }[];
  /** The ENGINE's own place for the open panel `id`: where it is born. */
  colocarNace(id: IdSitioVR): void;
  /** The panel `id` was just put by a spot. */
  colocado(id: IdSitioVR): void;
};

export function crearSitiosVR(ctx: ContextoSitiosVR) {
  const { rig } = ctx;
  /** C2: ONE drag manager for every panel of `paneles()` that declares an `asa` (the entry bubble's top bar, and whatever comes next); only one moves at a time. */
  const arrastres = crearGestorArrastre<Panel>({
    // C7: letting go of a panel that really travelled tells the page its new spot (measured from the body); a double trigger on a handle sends it back to its own place
    alSoltar(p, movido) { const id = idDePanel(p); if (!id || !movido) return; const s = sitioDeMundo(p.asa!.pos()); sueltas++; for (const f of oyentesSitios.solto) try { f(id, s); } catch (e) { console.warn("[sitios-vr]", e); } },
    alVolver(p) { const id = idDePanel(p); if (!id) return; volvidas++; for (const f of oyentesSitios.volver) try { f(id); } catch (e) { console.warn("[sitios-vr]", e); } colocarSegunCapas(id); },
  });
  /** What each hand says this frame to the drag manager: its buttons, its ray and WHICH panel (and row) the ray is on. */
  const manosParaAsas = (): ManoGestor<Panel>[] => (["izq", "der"] as LadoMano[]).flatMap((lado) => {
    const en = ctx.manos?.entrada?.(lado); if (!en) return [];
    const s = ctx.manos?.sondeo?.(lado), fila = s?.apunta?.startsWith("panel:") ? Number(s.apunta.slice(6)) : 0;
    return [{ lado, gatillo: en.gatillo > 0.5, rayo: ctx.manos?.rayo?.(lado) ?? null, apunta: s?.panel && fila ? { panel: s.panel, fila } : null }];
  });
  // C7: three layers in the headset. The ENGINE's spot is each panel's own birth place (in front of you); the WORLD's and the PLAYER's are
  // `SitioCuerpo` (measured from the body, sitios-vr.ts), and the page (apps/plaza/xr.ts) composes them (player > world) in the function it
  // gives `sitios()`: `undefined` = none of them says anything, so the panel is born where it always was.
  let resolverSitio: (id: string) => SitioCuerpo | undefined = () => undefined;
  const oyentesSitios = { solto: new Set<(id: string, s: SitioCuerpo) => void>(), volver: new Set<(id: string) => void>(), recolocar: new Set<() => void>() };
  let sueltas = 0, volvidas = 0;
  const sitioV = new THREE.Vector3();
  const idDePanel = (p: Panel): IdSitioVR | null => ctx.abiertos().find((x) => x.panel === p)?.id ?? null;
  /** A world point → the spot measured from the body (the rig's own frame), and back. */
  function sitioDeMundo(p: { x: number; y: number; z: number }): SitioCuerpo { rig.updateMatrixWorld(true); sitioV.set(p.x, p.y, p.z); rig.worldToLocal(sitioV); return sitioDePunto(sitioV); }
  function mundoDeSitio(s: SitioCuerpo): { x: number; y: number; z: number } { rig.updateMatrixWorld(true); const l = puntoDeSitio(s); sitioV.set(l.x, l.y, l.z); rig.localToWorld(sitioV); return { x: sitioV.x, y: sitioV.y, z: sitioV.z }; }
  /** Put the open panel `id` at spot `s`, facing the head (the same «poner» the hand's drag uses). False when it is not open. */
  function colocarEnSitio(id: IdSitioVR, s: SitioCuerpo): boolean {
    const p = ctx.abiertos().find((x) => x.id === id)?.panel;
    if (!p?.asa) return false;
    ctx.leerOjos();
    p.asa.poner(mundoDeSitio(s), ctx.ojo);
    ctx.colocado(id);
    return true;
  }
  /** The panel `id` goes where the layers say now (player > world), else to its own place. */
  function colocarSegunCapas(id: IdSitioVR): void { const s = resolverSitio(id); if (!s || !colocarEnSitio(id, s)) ctx.colocarNace(id); }
  /** A panel that is opening: at the spot the layers give it, if any (its own birth placement has just run). */
  function aplicarSitio(id: IdSitioVR): boolean { const s = resolverSitio(id); return !!s && colocarEnSitio(id, s); }
  return {
    arrastres, manosParaAsas, oyentesSitios, sitioDeMundo, colocarEnSitio, colocarSegunCapas, aplicarSitio,
    /** What the layers say for the panel `id` now. */
    resolver(id: string): SitioCuerpo | undefined { return resolverSitio(id); },
    ponerResolver(fn: (id: string) => SitioCuerpo | undefined): void { resolverSitio = fn; },
    /** For checks: how many times the page was told of a drop, and of a «back to its place». */
    cuentas(): { sueltas: number; volvidas: number } { return { sueltas, volvidas }; },
  };
}
