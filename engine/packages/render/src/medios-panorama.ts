// Personal, monoscopic equirectangular projection. The original screen stays in the editor's
// box; its front centre is tangent to the sphere. The viewer stands half a screen width ahead.
import * as THREE from "three/webgpu";

export type Panorama = 0 | 180 | 360;

export function createPanorama(parent: THREE.Group, degrees: 180 | 360, texture: THREE.Texture) {
  const arc = degrees * Math.PI / 180;
  // Centre U=0.5 on -Z. Reflect X in geometry, not the object transform: inward winding,
  // readable from inside and no second face. One segment per 7.5 degrees on both axes.
  const geometry = new THREE.SphereGeometry(1, degrees / 7.5, 24, 1.5 * Math.PI - arc / 2, arc);
  geometry.scale(-1, 1, 1);
  const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.sinCaja = true;
  mesh.raycast = () => {};
  mesh.visible = false;
  parent.add(mesh);
  return {
    degrees,
    paint(map: THREE.Texture, visible: boolean) {
      material.map = map;
      mesh.visible = visible;
    },
    fit(scale: THREE.Vector3, aspect: number) {
      const radius = Math.abs(scale.x * aspect) / 2;
      mesh.scale.set(aspect / 2, radius / (Math.abs(scale.y) || 1), radius / (Math.abs(scale.z) || 1));
      mesh.position.z = mesh.scale.z;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose(); // The source owns the shared texture.
    },
  };
}
