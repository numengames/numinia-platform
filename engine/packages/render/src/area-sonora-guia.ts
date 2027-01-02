import * as THREE from "three/webgpu";
import { bordeUtil, type AreaSonora } from "./area-sonora.ts";

/** A single non-pickable editor overlay, in the upright unit skin's local coordinates.
 * Continuous lines show the limit, broken lines the start of the soft edge. */
export function soundGuide(area: AreaSonora, radius: number) {
  const vertices: number[] = [];
  const cylinder = area.forma === "cilindro";
  const sphere = area.forma === "esfera";
  const step = Math.PI / 24;
  function outline(inset: number) {
    const r = 1 - inset / radius;
    const floor = cylinder ? -0.5 : 0;
    const top = cylinder ? 0.5 - inset / area.altura : r;
    const stride = inset ? 2 : 1;
    for (let i = 0; i < 48; i += stride) {
      const a = i * step, b = (i + 1) * step;
      const x = r * Math.cos(a), z = r * Math.sin(a), u = r * Math.cos(b), v = r * Math.sin(b);
      vertices.push(x, floor, z, u, floor, v);
      if (cylinder) {
        vertices.push(x, top, z, u, top, v);
        if (i % 12 === 0) vertices.push(x, floor, z, x, top, z);
      } else if (sphere || i < 24) {
        vertices.push(x, z, 0, u, v, 0, 0, z, x, 0, v, u);
      }
    }
  }
  outline(0);
  const edge = bordeUtil(area, radius);
  if (edge > 0) outline(edge);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0.85, depthWrite: false }));
  lines.name = "sound-area-guide";
  lines.userData.sinCaja = true;
  lines.raycast = () => {};
  return lines;
}
