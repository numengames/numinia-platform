// Browser bench for the zone's visual laws: the real server and client parts over the in-memory transport, drawn by the
// real render/entorno.ts on one floor and one block. Synthetic data only. Loaded by test/leyes-visuales.browser.mjs.
import * as THREE from "three/webgpu";
import { fx } from "../../packages/core/src/index.ts";
import type { Msg } from "../../packages/feature/src/index.ts";
import { Instance } from "../../packages/instance/src/index.ts";
import { ClientSession } from "../../packages/client/src/index.ts";
import { crearEntorno as render } from "../../packages/render/src/entorno.ts";
import { crearEntorno } from "../../features/entorno/server.ts";
import { crearCliente } from "../../features/entorno/client.ts";
import { crearDisparadores, leerDisparadores } from "../../features/disparadores/server.ts";
import { crearCliente as buttons } from "../../features/disparadores/client.ts";
import { montarSolReal } from "../../apps/plaza/sol-real.ts";

export async function banco(mundo: unknown, reglas: unknown) {
  const renderer = new THREE.WebGPURenderer({ forceWebGL: true });
  renderer.setSize(320, 200);
  await renderer.init();
  document.body.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1.6, 0.1, 600);
  camera.position.set(-6, 4, -6); camera.lookAt(0, 0.5, 0);
  const world = new THREE.Group(), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial());
  ground.rotation.x = -Math.PI / 2;
  const block = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2, 1.5), new THREE.MeshStandardMaterial({ color: 0xbcbcbc }));
  block.position.y = 1;
  scene.add(world, hemi, sun, sun.target); world.add(ground, block);
  const view = render({ renderer, scene, world, camera, hemi, sun, ground, grid: new THREE.Group(), hitos: [],
    aparato: { mobile: false }, fichero: (n: string) => `/a/${n}`, foco: () => ({ x: 0, z: 0 }) } as never);
  view.nubesQuietas(true);

  const defs = leerDisparadores({ disparadores: ["on", "off"].map(id =>
    ({ id, tipo: "boton", nombre: id, x: 0, z: 0, receptores: [{ accion: "mueve", objeto: "marker" }] })) });
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 1, puede: () => true,
    features: [crearEntorno(mundo as never, "en", reglas as never), crearDisparadores({ disparadores: defs.disparadores })] });
  const env = crearCliente(), d = buttons();
  const t = inst.join(0), session = new ClientSession(t, { features: [env.part, ...d.parts], view: { entorno: (v: Msg) => view.aplicar(v) } as never });
  const pump = (n = 6) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump();

  const settings = new Map<string, unknown>();
  const listeners: ((id: string, v: unknown) => void)[] = [];
  const ajustes = { get: (id: string) => settings.get(id), set: (id: string, v: unknown) => { settings.set(id, v); for (const f of listeners) f(id, v); },
    alCambiar: (f: (id: string, v: unknown) => void) => listeners.push(f) };
  let sol: ReturnType<typeof montarSolReal> | null = null;
  let reloj = Date.UTC(2027, 5, 21, 12);

  /** Draw for long enough for the delayed sky bake, then read what was drawn. */
  async function foto() {
    for (let i = 0; i < 24; i++) { view.actualizar(); renderer.render(scene, camera); await new Promise(r => setTimeout(r, 25)); }
    view.actualizar(); renderer.render(scene, camera);
    const c = document.createElement("canvas"); c.width = 320; c.height = 200;
    const g = c.getContext("2d")!; g.drawImage(renderer.domElement, 0, 0);
    const px = g.getImageData(0, 0, 320, 200).data;
    let lum = 0; for (let i = 0; i < px.length; i += 4) lum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    const e = view.estado(), map = (ground.material as THREE.MeshStandardMaterial).map;
    return { luz: Math.round(lum / (320 * 200) * 10) / 10, exposicion: e.exposicion, ambiente: e.ambiente, sol: e.sol.altura, rumbo: e.sol.rumbo,
      metros: e.suelo.metros, repite: map ? Math.round(map.repeat.x * 100) / 100 : null };
  }

  return {
    foto,
    va(x: number) { inst.sim.tf.cols.x[session.entity] = fx(x); inst.sim.tf.cols.z[session.entity] = 0; pump(); },
    pulsa(id: string) { d.disparadores.pulsar(id); pump(); },
    ajustar(c: Msg) { const r = env.ambiente.ajustar(c); pump(); if (!r.ok) throw new Error(`ajustar ${JSON.stringify(c)}`); },
    preset(n: string) { const r = env.ambiente.preset(n); pump(); if (!r.ok) throw new Error(`preset ${n}`); },
    restaurar() { env.ambiente.restaurar(); pump(); },
    solReal() {
      sol = montarSolReal({ view: { entorno: view }, ajustes, cadaMs: 1_000_000,
        geo: { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 40, longitude: -4 } }) } as never,
        ahora: () => reloj });
      ajustes.set("graficos.solReal", true);
    },
    revisarSol() { sol!.revisar(); },
    /** Move the visitor's clock (minutes from solar noon) and let the periodic check run. */
    minutos(m: number) { reloj = Date.UTC(2027, 5, 21, 12) + m * 60_000; sol!.revisar(); },
    sinSolReal() { ajustes.set("graficos.solReal", false); },
    nivel(n: "A" | "B") { view.simularNivel(n); },
    horneados() { return view.estado().horneados; },
  };
}
