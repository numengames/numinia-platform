// R1 · J5 · MIS-229: beacons and waypoints: a column of light with a text at a world point.
import * as THREE from "three/webgpu";
import type { Rayo } from "../rayo.ts"; // the beam of a beacon, special (motes, pulse, breathing ring, swell); tier D keeps the plain column. Its code (rayo.ts, with its shader) arrives with the first beacon.
import { rayoEspecial } from "../rayo-politica.ts";
import { puedeDestellar } from "../calma-politica.ts";
import { ACCION_CSS, ACCION_TINTA_CSS, PAPEL_CSS } from "../paleta.ts";
import { ajustar, columnaRayada, letra, rectRedondo } from "../letra-escena.ts";
import type { Nivel } from "../calidad.ts";

export type ContextoBalizas = {
  world: THREE.Group;
  camera: THREE.Camera;
  /** Where you stand (the beam swells as you arrive), or null before you are placed. */
  yo: () => { x: number; z: number } | null;
  nivel: () => Nivel;
  /** V7: «reduce motion» is on. */
  quieto: () => boolean;
  /** V7: the screen's flash limiter (`destellos`), read every time. */
  opts: { destellos?: () => boolean };
};

type Baliza = { group: THREE.Group; until: number; cartel: THREE.Mesh; rayo?: Rayo; nivel?: Nivel };
/** The sign (and beam) of a dropped beacon, kept for the next one: a new material means a new shader to link inside a frame. */
type Libre = Pick<Baliza, "cartel" | "rayo" | "nivel">;

export function crearBalizas(ctx: ContextoBalizas) {
  const { world, camera, quieto, opts } = ctx;
  // beacons (R1): a column of light with a text at a world point; expires on its own
  const beacons: Baliza[] = [];
  let rayoQuieto = false; // «menos movimiento»: the beams stand on one still pose and never swell
  let rayoMod: typeof import("../rayo.ts") | null = null, rayoCarga: Promise<typeof import("../rayo.ts")> | null = null;
  const traerRayo = (): Promise<typeof import("../rayo.ts")> => (rayoCarga ??= import("../rayo.ts").then((m) => (rayoMod = m)).catch((e) => { rayoCarga = null; throw e; }));
  const texto = (c: HTMLCanvasElement): THREE.CanvasTexture => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }; // sRGB, or ink reads as grey
  const beaconGeo = columnaRayada(0.6, 40), beaconTagGeo = new THREE.PlaneGeometry(2.56, 0.64); // one column and one sign plane for every beacon; the sign is no bigger than a person
  // the plain column: ink and paper stripes at half strength, so it reads over a light sky, a light floor and a dark night (an additive light would be lost in the day)
  const beaconMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  let libre: Libre | null = null; // one spare is enough: «Set destination» drops a waypoint before it adds the next
  let liberado = false;
  function destruir(l: Libre): void {
    const m = l.cartel.material as THREE.MeshBasicMaterial;
    m.map?.dispose(); m.dispose();
    l.rayo?.liberar();
  }
  function dropBeacon(b: Baliza): void {
    world.remove(b.group);
    b.group.clear();
    const l: Libre = { cartel: b.cartel, rayo: b.rayo, nivel: b.nivel };
    if (liberado) destruir(l);
    else if (!libre) libre = l;
    else if (!libre.rayo && l.rayo) { destruir(libre); libre = l; } // keep the set that already has its beam
    else destruir(l);
  }
  function crearCartel(): THREE.Mesh {
    const c = document.createElement("canvas"); c.width = 256; c.height = 64;
    const cartel = new THREE.Mesh(beaconTagGeo, new THREE.MeshBasicMaterial({ map: texto(c), transparent: true, depthWrite: false, toneMapped: false }));
    cartel.position.y = 4.3; cartel.renderOrder = 10; // U14 (4): over a person's label with its trade and mark (its top: ~3.7 m)
    return cartel;
  }
  function escribir(cartel: THREE.Mesh, text: string): void {
    const map = (cartel.material as THREE.MeshBasicMaterial).map!;
    const g = (map.image as HTMLCanvasElement).getContext("2d")!;
    g.clearRect(0, 0, 256, 64);
    // the same piece as the «E» prompt: ink with paper letters, plus a paper rim so it does not vanish at night
    g.fillStyle = PAPEL_CSS; rectRedondo(g, 0, 0, 256, 64, 10); g.fill();
    g.fillStyle = ACCION_CSS; rectRedondo(g, 3, 3, 250, 58, 8); g.fill();
    g.fillStyle = ACCION_TINTA_CSS; g.font = letra(600, 26); g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(ajustar(g, text, 256 - 32), 128, 34); // a long name ends in «…»
    map.needsUpdate = true;
  }
  // J5: waypoints («Marcar destino» on the map): the same column, kept until dropped; `ocupado` ignores them (cool phones)
  const waypoints = new Map<number, Baliza>();
  let waypointSeq = 0;

  function poner(x: number, z: number, text: string, ms: number): Baliza | null {
    if (liberado) return null;
    const group = new THREE.Group();
    const previa = libre;
    libre = null;
    const tag = previa?.cartel ?? crearCartel();
    escribir(tag, text);
    const nivel = ctx.nivel();
    let r = previa?.rayo;
    if (r && previa!.nivel !== nivel) { r.liberar(); r = undefined; } // the tier changed: the mote count is fixed when a beam is built
    const b: Baliza = { group, until: performance.now() + ms, cartel: tag };
    const vestir = (rayo: Rayo, de: Nivel): void => { group.clear(); group.add(rayo.malla, tag, rayo.motas); b.rayo = rayo; b.nivel = de; }; // children[1] stays the tag
    if (r) { r.reiniciar(); vestir(r, nivel); }
    else { const col = new THREE.Mesh(beaconGeo, beaconMat); col.position.y = 20; group.add(col, tag); } // the plain column: tier D keeps it; the others have it until rayo.ts arrives
    group.position.set(x, 0, z);
    world.add(group);
    if (!r && rayoEspecial(nivel)) { // MIS-229: the special beam takes the column's place when its code is here
      traerRayo().then((m) => {
        const ahora = ctx.nivel(); // the beacon may be gone, or the tier changed, while the code was on its way
        if (group.parent && rayoEspecial(ahora)) vestir(m.crearRayo(ahora), ahora);
      }).catch((e) => { console.warn(`[rayo] no se pudo cargar el rayo: ${(e as Error)?.message ?? e}`); });
    }
    return b;
  }

  return {
    /** Per frame: the signs face the camera, the beams move, the expired ones go. */
    actualizar(now: number): void {
      rayoMod?.relojDelRayo(now, rayoQuieto);
      const yo = ctx.yo();
      const verRayo = (b: { group: THREE.Group; rayo?: Rayo }) => b.rayo?.actualizar(now, yo ? Math.hypot(yo.x - b.group.position.x, yo.z - b.group.position.z) : null, rayoQuieto, () => puedeDestellar(quieto(), opts.destellos));
      for (const w of waypoints.values()) { w.group.children[1].quaternion.copy(camera.quaternion); verRayo(w); }
      for (let i = beacons.length - 1; i >= 0; i--) {
        const b = beacons[i];
        if (now > b.until) { dropBeacon(b); beacons.splice(i, 1); } else { b.group.children[1].quaternion.copy(camera.quaternion); verRayo(b); }
      }
    },
    /** A timed beacon is alive: the page keeps drawing. */
    ocupado: (): boolean => beacons.length > 0,
    beacon(x: number, z: number, text: string, ms: number): void { const b = poner(x, z, text, ms); if (b) beacons.push(b); },
    rayoQuieto(si: boolean): void { rayoQuieto = si; },
    rayoDestello(): void { if (rayoQuieto || !puedeDestellar(quieto(), opts.destellos)) return; const t = performance.now(); for (const b of [...beacons, ...waypoints.values()]) b.rayo?.destellar(t); },
    rayos(): { especial: boolean; destello: number; cerca: number; motas: number }[] { return [...beacons, ...waypoints.values()].map((b) => ({ especial: !!b.rayo, ...(b.rayo?.estado() ?? { destello: 0, cerca: 0, motas: 0 }) })); },
    beaconCount(): number { return beacons.length + waypoints.size; },
    waypoint(x: number, z: number, text: string): number { const b = poner(x, z, text, Infinity); waypointSeq++; if (b) waypoints.set(waypointSeq, b); return waypointSeq; },
    dropWaypoint(id: number): void { const w = waypoints.get(id); if (w) { dropBeacon(w); waypoints.delete(id); } },
    /** The view is going away: materials, textures and geometries go back. Nothing is put up afterwards. */
    liberar(): void {
      if (liberado) return;
      liberado = true;
      for (const b of [...beacons.splice(0), ...waypoints.values()]) dropBeacon(b);
      waypoints.clear();
      if (libre) { destruir(libre); libre = null; }
      beaconGeo.dispose(); beaconTagGeo.dispose(); beaconMat.dispose();
    },
  };
}
