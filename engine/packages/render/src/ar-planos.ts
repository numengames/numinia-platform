// AR1: bounded planes from an XR frame, with no three.js (plain numbers, so it runs in tests and in any session).
// What may be claimed about a spot in the room, in order of strength:
//   - a KNOWN PLANE: the device reported a polygon with extent (floor, table, wall, ceiling) and the spot lies on it;
//   - a POINT: a hit with no plane around it. It has no extent; never a floor, never a table;
//   - NO DATA: the device reports nothing (feature absent or nothing seen yet).
// «Floor» and «table» are claimed only from the device's own semantic label or from a person's confirmed mark. A horizontal plane
// with no label stays «horizontal» (certeza «ninguna»): height alone cannot tell a low table from the floor. The only height
// inference is the ceiling (well above the eyes), a wall from a vertical normal. The caller may then ask the person to mark
// and confirm (`marcaManual` + `confirmarMarca`), never invent the hit.
export type V3 = [number, number, number];
export type ClasePlano = "suelo" | "mesa" | "pared" | "techo" | "horizontal" | "inclinado";
/** «dispositivo» the device's own label; «inferida» from geometry; «manual» a person's mark; «ninguna» not known. */
export type Certeza = "dispositivo" | "inferida" | "manual" | "ninguna";
export type PlanoAR = {
  id: string; clase: ClasePlano; certeza: Certeza;
  /** The person confirmed it (only a manual mark can be unconfirmed-then-confirmed; a device plane is never «confirmado»). */
  confirmado: boolean;
  /** The plane's centre point in the reference space (its pose origin). */
  origen: V3; normal: V3;
  /** Height (y) of the plane's origin. */
  altura: number;
  /** Extent in metres along the plane's own x and z axes (0 for a manual mark). */
  ancho: number; largo: number; area: number;
  /** The bounded polygon in reference space (empty for a manual mark). */
  poligono: V3[];
  /** The plane's own x/z axes, for projecting a point (private to this module's maths, handy for tests). */
  ejes: { x: V3; z: V3 };
};
export type Impacto = { tipo: "plano"; plano: PlanoAR } | { tipo: "punto"; plano?: undefined } | { tipo: "sin-datos"; plano?: undefined };

/** Under this the polygon is noise (20 cm × 20 cm). */
export const AREA_MIN = 0.04;
/** How far off the surface a point may lie and still count as on it (m). */
export const TOLERANCIA = 0.05;
/** A horizontal plane this much above the eyes can only be a ceiling (m). */
export const TECHO_SOBRE_OJOS = 0.4;

type PuntoXR = { x: number; y: number; z: number };
/** The part of an XRPlane this reads (so a fake in a test is enough). */
export type PlanoXR = { planeSpace: unknown; polygon?: readonly PuntoXR[]; orientation?: string | null; semanticLabel?: string; id?: string };
export type FrameXR = { detectedPlanes?: Iterable<PlanoXR>; getPose?: (espacio: unknown, ref: unknown) => { transform: { matrix: ArrayLike<number> } } | null | undefined };

const ETIQUETA: Record<string, ClasePlano> = { floor: "suelo", table: "mesa", desk: "mesa", wall: "pared", ceiling: "techo" };
const ids = new WeakMap<object, string>();
let contador = 0;
const idDe = (p: PlanoXR): string => {
  if (typeof p.id === "string" && p.id) return p.id;
  let v = ids.get(p); if (!v) { v = `plano-${++contador}`; ids.set(p, v); }
  return v;
};
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const num = (n: number) => Number.isFinite(n);

/** Reads the frame's detected planes; returns only bounded ones (polygon of ≥ 3 points and at least AREA_MIN m²). Never throws. */
export function leerPlanos(frame: FrameXR | null | undefined, ref: unknown, opc: { ojoY?: number } = {}): PlanoAR[] {
  const fuera: PlanoAR[] = [];
  let lista: PlanoXR[] = [];
  try { lista = frame?.detectedPlanes ? [...frame.detectedPlanes] : []; } catch { return fuera; }
  for (const p of lista) {
    try {
      const pose = frame?.getPose?.(p.planeSpace, ref);
      const m = pose?.transform.matrix;
      const poly = p.polygon;
      if (!m || m.length < 16 || !poly || poly.length < 3) continue;
      const ex: V3 = [m[0], m[1], m[2]], ny: V3 = [m[4], m[5], m[6]], ez: V3 = [m[8], m[9], m[10]], o: V3 = [m[12], m[13], m[14]];
      if (![...ex, ...ny, ...ez, ...o].every(num)) continue;
      let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity, a2 = 0;
      const mundo: V3[] = [];
      for (let i = 0; i < poly.length; i++) {
        const q = poly[i], r = poly[(i + 1) % poly.length];
        if (!num(q.x) || !num(q.z)) throw new Error("polygon");
        minx = Math.min(minx, q.x); maxx = Math.max(maxx, q.x); minz = Math.min(minz, q.z); maxz = Math.max(maxz, q.z);
        a2 += q.x * r.z - r.x * q.z;
        mundo.push([o[0] + ex[0] * q.x + ez[0] * q.z, o[1] + ex[1] * q.x + ez[1] * q.z, o[2] + ex[2] * q.x + ez[2] * q.z]);
      }
      const area = Math.abs(a2) / 2;
      if (area < AREA_MIN) continue;
      const horiz = Math.abs(ny[1]) > 0.9, vert = Math.abs(ny[1]) < 0.3;
      let clase: ClasePlano = horiz ? "horizontal" : vert ? "pared" : "inclinado";
      let certeza: Certeza = vert ? "inferida" : "ninguna";
      const dicha = p.semanticLabel ? ETIQUETA[p.semanticLabel] : undefined;
      // a label that contradicts the geometry (a «floor» standing upright) is not trusted
      if (dicha && ((dicha === "pared") === vert) && (dicha === "pared" || horiz)) { clase = dicha; certeza = "dispositivo"; }
      else if (horiz && opc.ojoY !== undefined && o[1] > opc.ojoY + TECHO_SOBRE_OJOS) { clase = "techo"; certeza = "inferida"; }
      fuera.push({ id: idDe(p), clase, certeza, confirmado: false, origen: o, normal: ny, altura: o[1], ancho: maxx - minx, largo: maxz - minz, area, poligono: mundo, ejes: { x: ex, z: ez } });
    } catch { /* one odd plane must not hide the rest */ }
  }
  return fuera;
}

function dentroDelPoligono(px: number, pz: number, pl: PlanoAR): boolean {
  // project the polygon's world points back onto the plane's own axes
  const { x, z } = pl.ejes;
  const pts = pl.poligono.map((w): [number, number] => { const d: V3 = [w[0] - pl.origen[0], w[1] - pl.origen[1], w[2] - pl.origen[2]]; return [dot(d, x), dot(d, z)]; });
  let dentro = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) dentro = !dentro;
  }
  return dentro;
}

/** What may be said about a spot: on a known plane, a bare point, or nothing known. A manual mark has no extent, so it is a point. */
export function impactoSobre(punto: V3, planos: readonly PlanoAR[], tolerancia = TOLERANCIA): Impacto {
  if (!planos.length) return { tipo: "sin-datos" };
  let mejor: PlanoAR | null = null, mejorD = Infinity;
  for (const pl of planos) {
    if (!pl.poligono.length) continue;
    const d: V3 = [punto[0] - pl.origen[0], punto[1] - pl.origen[1], punto[2] - pl.origen[2]];
    const fuera = Math.abs(dot(d, pl.normal));
    if (fuera > tolerancia || fuera >= mejorD) continue;
    if (dentroDelPoligono(dot(d, pl.ejes.x), dot(d, pl.ejes.z), pl)) { mejor = pl; mejorD = fuera; }
  }
  return mejor ? { tipo: "plano", plano: mejor } : { tipo: "punto" };
}

/** A person's mark of a spot («this is the floor»): no extent, unconfirmed until `confirmarMarca`. It is never produced from a hit on its own. */
export function marcaManual(punto: V3, clase: Exclude<ClasePlano, "inclinado">, id = `marca-${clase}`): PlanoAR {
  const normal: V3 = clase === "pared" ? [0, 0, 1] : [0, 1, 0];
  return { id, clase, certeza: "manual", confirmado: false, origen: [...punto], normal, altura: punto[1], ancho: 0, largo: 0, area: 0, poligono: [], ejes: { x: [1, 0, 0], z: [0, 0, 1] } };
}
/** The person said yes. Returns a copy; only a manual mark changes (a device plane keeps its own certainty). */
export function confirmarMarca(p: PlanoAR): PlanoAR { return p.certeza === "manual" ? { ...p, confirmado: true } : p; }

/** A short string that changes when a plane appears, goes, changes class or moves by ≥ 1 cm: call the game only then. */
export function firmaPlanos(planos: readonly PlanoAR[]): string {
  const cm = (v: V3) => v.map(n => Math.round(n * 100)).join(",");
  return planos.map(p => `${p.id}:${p.clase}:${p.certeza}:${cm(p.origen)}:${cm(p.normal)}:${p.poligono.map(cm).join(";")}`).join("|");
}
