// P4: the evidence markers of the 3D view: a yellow plate with a number (1–16) over a marked thing.
import * as THREE from "three/webgpu";
import type { Rotulo } from "./rotulo-lienzo.ts";

export type ContextoMarcas = {
  world: THREE.Group;
  /** Link a new plate's program off the frame; it flips `listo` when done (vista/rotulos.ts). */
  enlazar: (r: Rotulo) => void;
};

const MARC_CELDA = 128, MARC_LADO_M = 0.42; // atlas cell (px); the sprite's side (m): a number 1–2 digits tall ≈ 0.2 m, legible from 2 m at eye height (C-24)

// ---- P4: evidence markers. One yellow plate with a black number per marked thing, drawn on this page only. The numbers 1–16
// come from ONE small atlas (a 4×4 canvas, drawn once, on the first marker); each number has one material whose texture shares
// that atlas' image (a clone with its own offset), and every marker is a Sprite (one shared geometry, facing the camera by itself).
// A marker is born hidden, its program is linked off the frame (enlazar) and it shows when done: no hitch. Same number =
// only moved; unmarking takes it away (the others are told their new numbers by the feature: it calls marcador again). ----
export function crearMarcas(ctx: ContextoMarcas) {
  const { world } = ctx;
  type Marcador = Rotulo & { n: number };
  const puestas = new Map<string, Marcador>();
  const matMarcador = new Map<number, THREE.SpriteMaterial>();
  let atlasMarcador: THREE.CanvasTexture | null = null;
  function atlasDeMarcadores(): THREE.CanvasTexture {
    if (atlasMarcador) return atlasMarcador;
    const c = document.createElement("canvas");
    c.width = c.height = MARC_CELDA * 4;
    const g = c.getContext("2d")!;
    for (let i = 0; i < 16; i++) {
      const ox = (i % 4) * MARC_CELDA, oy = Math.floor(i / 4) * MARC_CELDA;
      g.save(); g.translate(ox, oy);
      g.beginPath(); g.moveTo(MARC_CELDA / 2 - 14, 92); g.lineTo(MARC_CELDA / 2, 124); g.lineTo(MARC_CELDA / 2 + 14, 92); g.closePath(); // the tip, pointing at the thing
      g.fillStyle = "#ffd400"; g.fill(); g.lineWidth = 6; g.strokeStyle = "#111"; g.lineJoin = "round"; g.stroke();
      g.beginPath(); g.roundRect(10, 6, MARC_CELDA - 20, 90, 16); g.fillStyle = "#ffd400"; g.fill(); g.stroke(); // the plate over the tip's root
      g.fillStyle = "#ffd400"; g.fillRect(MARC_CELDA / 2 - 10, 88, 20, 10); // no seam between plate and tip
      g.fillStyle = "#111"; g.font = "bold 70px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(i + 1), MARC_CELDA / 2, 53);
      g.restore();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; // no mip bleeding between cells
    return (atlasMarcador = t);
  }
  function materialMarcador(n: number): THREE.SpriteMaterial {
    let m = matMarcador.get(n);
    if (m) return m;
    const i = Math.max(0, Math.min(15, n - 1)), t = atlasDeMarcadores().clone();
    t.repeat.set(0.25, 0.25); t.offset.set((i % 4) * 0.25, 1 - 0.25 * (Math.floor(i / 4) + 1)); t.needsUpdate = true;
    m = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false });
    matMarcador.set(n, m);
    return m;
  }
  function dropMarcador(key: string): void {
    const m = puestas.get(key);
    if (!m) return;
    world.remove(m.s); puestas.delete(key); // the material is shared (kept for the next marker with that number)
  }
  return {
    /** Shown once linked, always (no look-at logic). */
    mostrar(): void { for (const m of puestas.values()) m.s.visible = m.listo === 2; },
    /** The markers asked for already: a light change re-keys them. */
    ocultos(): THREE.Object3D[] { const o: THREE.Object3D[] = []; for (const m of puestas.values()) if (m.listo !== 0) o.push(m.s); return o; },
    marcador(key: string, t: { n: number; x: number; y: number; z: number } | null): void {
      if (!t) { dropMarcador(key); return; }
      const n = Math.max(1, Math.min(16, Math.round(t.n))), antes = puestas.get(key);
      if (antes && antes.n === n) { antes.s.position.set(t.x, t.y, t.z); antes.x = t.x; antes.y = t.y; antes.z = t.z; return; }
      dropMarcador(key);
      const s = new THREE.Sprite(materialMarcador(n));
      s.name = `marcador:${key}`; s.center.set(0.5, 0); s.scale.set(MARC_LADO_M, MARC_LADO_M, 1); s.position.set(t.x, t.y, t.z); s.renderOrder = 11; s.visible = false;
      const r: Marcador = { s, firma: String(n), x: t.x, y: t.y, z: t.z, marca: false, listo: 0, n };
      world.add(s); puestas.set(key, r);
      ctx.enlazar(r); // its program links off the frame; the rotulos pass shows it when done
    },
    marcadores(): [string, number][] { return [...puestas].map(([k, m]) => [k, m.n]); },
  };
}
