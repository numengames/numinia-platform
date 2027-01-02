import * as THREE from "three/webgpu";

type Punto = [number, number, number];
type Config = { nombre: string; desde: Punto; hacia: Punto; fov: number; pantallas: { en: Punto; giro: number; ancho: number }[] };
export function crearCamarasMundo(renderer: THREE.WebGPURenderer, scene: THREE.Scene, world: THREE.Group, movil: boolean, viewer: () => THREE.Camera) {
  const grupo = new THREE.Group(), plano = new THREE.PlaneGeometry(1, 1);
  const normal = new THREE.Vector3(), direction = new THREE.Vector3(), center = new THREE.Vector3();
  world.add(grupo);
  const fuentes: { cam: THREE.PerspectiveCamera; mat: THREE.MeshBasicMaterial; rt?: THREE.RenderTarget; visible: boolean; fallo: boolean }[] = [];
  let turno = 0, proxima = 0;
  function agregar(datos: string) {
    if (fuentes.length >= 4) return;
    const c: Config = JSON.parse(datos);
    const cam = new THREE.PerspectiveCamera(c.fov, 16 / 9, 0.1, 180);
    cam.position.set(...c.desde); cam.lookAt(...c.hacia);
    const mat = new THREE.MeshBasicMaterial({ color: 0x141820, toneMapped: false });
    const fuente = { cam, mat, visible: false, fallo: false };
    fuentes.push(fuente);
    for (const p of c.pantallas) {
      const pantalla = new THREE.Mesh(plano, mat);
      pantalla.name = c.nombre; pantalla.position.set(...p.en);
      pantalla.rotation.y = THREE.MathUtils.degToRad(p.giro);
      pantalla.scale.set(p.ancho, p.ancho * 9 / 16, 1);
      // Draw submission includes back faces and auxiliary views (e.g. the XR mirror).
      // Only a front-facing screen in the viewer's pass requests the next image.
      pantalla.onAfterRender = (_renderer, _scene, camera) => {
        if (fuente.visible || fuente.fallo || !grupo.visible || camera !== viewer()) return;
        normal.setFromMatrixColumn(pantalla.matrixWorld, 2);
        center.setFromMatrixPosition(pantalla.matrixWorld);
        direction.setFromMatrixPosition(camera.matrixWorld).sub(center);
        fuente.visible = normal.dot(direction) > 0;
      };
      grupo.add(pantalla);
    }
  }
  function activa() {
    return world.visible && grupo.visible && !document.hidden && fuentes.some(f => f.visible && !f.fallo);
  }
  function cuadro(nivel: string) {
    // Consume only the previous main frame, never the union of an entire cooldown.
    try { if (activa()) actualizar(nivel); }
    finally { for (const f of fuentes) f.visible = false; }
  }
  function actualizar(nivel: string) {
    const ahora = performance.now();
    if (ahora < proxima) return;
    const bajo = movil || renderer.xr.isPresenting || nivel === "C" || nivel === "D";
    for (let i = 0; i < fuentes.length; i++) {
      const f = fuentes[turno++ % fuentes.length]!;
      if (!f.visible || f.fallo) continue;
      const ancho = nivel === "D" ? 160 : bajo ? 256 : 512;
      proxima = ahora + (nivel === "D" ? 500 : bajo ? 200 : 100);
      const antes = renderer.getRenderTarget();
      grupo.visible = false;
      try {
        if (!f.rt) {
          f.rt = new THREE.RenderTarget(ancho, ancho * 9 / 16);
          f.mat.map = f.rt.texture; f.mat.color.set(0xffffff); f.mat.needsUpdate = true;
        } else if (f.rt.width !== ancho) f.rt.setSize(ancho, ancho * 9 / 16);
        renderer.setRenderTarget(f.rt); renderer.render(scene, f.cam);
      } catch { f.fallo = true; console.warn("[camera] render unavailable"); }
      finally { renderer.setRenderTarget(antes); grupo.visible = true; }
      if (f.fallo) {
        f.mat.map = null; f.mat.color.set(0x141820); f.mat.needsUpdate = true;
        f.rt?.dispose(); f.rt = undefined;
      }
      break;
    }
  }
  return { agregar, cuadro, activa, soltar() {
    grupo.removeFromParent(); grupo.clear(); plano.dispose();
    for (const f of fuentes) { f.mat.dispose(); f.rt?.dispose(); }
    fuentes.length = 0;
  } };
}
