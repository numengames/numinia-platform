// J5 · U22: the names that stay over things: kept, linked off the frame, and who shows one in this frame.
import * as THREE from "three/webgpu";
import { elegirMirado, escalaAcotada, nombreVisible, NOMBRE_ESCALA, yPlacaSobreCabeza, NOMBRE_GRADOS_MAX, type Mirable } from "../carteles.ts";
import { escalaPlacaPx, opacidadPlaca } from "../rotulos-apilar.ts";
import { NOMBRE_VISIBLE_M, type createNombres } from "../nombres.ts";
import { calentarOcultos, ESPERA_MAX_MS } from "../precompilar.ts";
import { dibujarRotulo, ROT_ANCHO, ROT_M, ROT_NOMBRE, type DatosRotulo, type Rotulo } from "./rotulo-lienzo.ts";
import { crearPilaDePlacas, type PlacaPlana } from "./rotulos-placas.ts";
import type { Slot } from "./ranura.ts";

export type ContextoRotulos = {
  world: THREE.Group;
  camera: THREE.PerspectiveCamera;
  renderer: { initTexture(t: THREE.Texture): void; readonly domElement: { readonly clientWidth: number } };
  /** The placed thing under a key, to sit its name over the model's head. */
  cosa: (key: string) => Slot | undefined;
  /** J3: the names over avatars, which take part in choosing who is looked at. */
  nombres: Pick<ReturnType<typeof createNombres>, "candidatos" | "update">;
  /** compileAsync keyed the way a frame is drawn now (stereo in a headset). */
  compilar: (o: THREE.Object3D) => Promise<void>;
  /** P4: the evidence markers are switched on in the same pass, once the names over avatars are placed. */
  mostrarMarcas: () => void;
};

/** how far (m) a flat plate that is `siempre` is shown by itself. */
const PLACA_SIEMPRE_M = 14;

// ---- J5: names that stay over things (people of the world). Sprites: they face the camera by themselves, so
// nothing runs per frame; the fog fades the far ones. pickThing tells which thing (or name) is under a screen point.
// U14 (4): a label may carry a second, smaller line under the name (a person's trade) and a mark above it («!» in a
// warm colour: something for you now; «✓» in green: done). Its canvas is drawn again only when its text or mark
// changes — a new position just moves it — so standing still costs nothing (tagDraws() counts the canvases drawn).
//
// ---- U22: who shows a name. The one in the middle of your view (a person, or a name over a thing), whoever speaks,
// everybody while `verTodos` is held (Alt, a touch button, a gamepad button). 
// Size: a plate never takes more than 8° of the view (carteles.ts), so near the person it shrinks instead of filling the screen.
export function crearRotulos(ctx: ContextoRotulos) {
  const { world, camera, renderer, nombres } = ctx;
  const tags = new Map<string, Rotulo>();
  // A name over a placed model (same key, e.g. `pnj:brainiac`) sits NOMBRE_SOBRE_CABEZA_M over the top of that model, measured once
  // when it has loaded (relative to its origin, so a walking person keeps it); anything else keeps the height its feature gave.
  const altoModelo = new Map<string, number>();
  const cajaNombre = new THREE.Box3();
  const cabezaDe = (k: string): number | null => {
    const sl = ctx.cosa(k);
    if (!sl || !sl.loaded || sl.failed) return null;
    let h = altoModelo.get(k);
    if (h === undefined) {
      sl.group.updateWorldMatrix(true, true); cajaNombre.setFromObject(sl.group, true);
      if (cajaNombre.isEmpty() || cajaNombre.max.y - sl.group.position.y > 4) return null; // nothing yet, or not a person-sized thing
      h = cajaNombre.max.y - sl.group.position.y; altoModelo.set(k, h);
    }
    return sl.group.position.y + h;
  };
  let tagDibujos = 0;
  let verTodos = false, hablando: string | null = null, miradoPrevio: string | null = null, rotulosPendiente = true;
  const ojoC = new THREE.Vector3(), alanteC = new THREE.Vector3(), qC = new THREE.Quaternion();
  const pila = crearPilaDePlacas(camera), planas: PlacaPlana[] = [];

  /** t_159e18d2: a name plate is born hidden and has its own material, so its first draw linked a program (a new plate: 3-50 ms inside the frame). Link it now, keyed as a
   * frame draws it (compileAsync); `listo` flips when done (or after ESPERA_MAX_MS) and actualizar shows it. Other plates' programs are reused: this is a cheap call. */
  function enlazar(r: Rotulo): void {
    r.listo = 1;
    let p: Promise<unknown> = Promise.resolve();
    try { r.s.material.map && renderer.initTexture(r.s.material.map); p = calentarOcultos([r.s as never], ((o: THREE.Object3D) => ctx.compilar(o)) as never); } catch { /* a lost device: show it anyway */ }
    void Promise.race([p.catch(() => {}), new Promise((ok) => setTimeout(ok, ESPERA_MAX_MS))]).then(() => { if (r.listo === 1) { r.listo = 2; rotulosPendiente = true; } });
  }

  function dropTag(key: string): void {
    const r = tags.get(key);
    if (!r) return;
    world.remove(r.s); r.s.material.map?.dispose(); r.s.material.dispose(); tags.delete(key);
  }

  function actualizar(now: number): void {
    rotulosPendiente = false;
    camera.getWorldPosition(ojoC); camera.getWorldQuaternion(qC); alanteC.set(0, 0, -1).applyQuaternion(qC);
    const cand: Mirable<string>[] = nombres.candidatos().map((c) => ({ ...c, clave: `a:${String(c.clave)}` }));
    for (const [k, r] of tags) cand.push({ clave: `t:${k}`, x: r.x, z: r.z, pies: r.y - 2.2, cabeza: r.y });
    const mirado = verTodos ? null : elegirMirado(ojoC, alanteC, cand, miradoPrevio, NOMBRE_VISIBLE_M);
    miradoPrevio = mirado;
    nombres.update(now, { todos: verTodos, mirado: mirado?.startsWith("a:") ? (mirado.slice(2) === "self" ? "self" : Number(mirado.slice(2))) : null });
    ctx.mostrarMarcas();
    const alto = ROT_NOMBRE * ROT_M;
    planas.length = 0;
    for (const [k, r] of tags) {
      const d = Math.hypot(r.x - ojoC.x, r.y - ojoC.y, r.z - ojoC.z);
      const quiere = nombreVisible({ todos: verTodos && d <= NOMBRE_VISIBLE_M, mirado: mirado === `t:${k}`, habla: hablando === k }) || (r.siempre === true && d <= PLACA_SIEMPRE_M); // (a «!» / «✓» mark does not keep the plate on: the story asks for the one you look at and who speaks) · a flat plate with `siempre` is shown when near
      if (quiere && r.listo === 0) enlazar(r); // its program links off the frame; the plate shows when it is done (a few frames)
      r.s.visible = quiere && r.listo === 2;
      if (!r.s.visible) continue;
      const opaca = r.plano ? opacidadPlaca(d) : 1; // a flat plate fades from 32 m and is gone at 40 m
      if (opaca <= 0) { r.s.visible = false; continue; }
      if (r.plano) { r.s.material.transparent = true; r.s.material.opacity = opaca; }
      const me = camera.matrixWorld.elements, prof = -((r.x - me[12]!) * me[8]! + (r.y - me[13]!) * me[9]! + (r.z - me[14]!) * me[10]!); // depth along the view axis: what the pixels follow
      const e = r.plano ? escalaPlacaPx(ROT_ANCHO * ROT_M, prof > 0.2 ? prof : d, (camera.projectionMatrix.elements[0] ?? 1) * (renderer.domElement.clientWidth || innerWidth) / 2) // a flat plate is 90 to 220 px wide on the screen, whatever the distance
        : escalaAcotada(1, alto, d, NOMBRE_GRADOS_MAX) * NOMBRE_ESCALA; // whole plate (mark, trade) shrinks with its name line; names 35 % smaller
      r.s.scale.set(ROT_ANCHO * ROT_M * e, r.s.userData.alto * e, 1);
      if (r.plano) { r.s.position.y = r.y - (ROT_NOMBRE / 2) * ROT_M; planas.push({ k, r, d, e }); }
      else { const c = cabezaDe(k); if (c !== null) r.s.position.y = yPlacaSobreCabeza(c, r.s.scale.y, r.s.center.y); } // the plate's bottom edge just over the head
    }
    pila.apilar(planas);
  }

  return {
    /** The names alive, by key (the hands, the fog cut). */
    tags: tags as ReadonlyMap<string, Rotulo>,
    enlazar,
    /** Who shows a name in this frame, how big and how high. */
    actualizar,
    /** Something changed that decides who shows a name: the next frame looks again. */
    pendiente(): void { rotulosPendiente = true; },
    ocupado: (): boolean => verTodos || rotulosPendiente,
    /** The plates asked for already: a light change re-keys them. */
    ocultos(): THREE.Object3D[] { const o: THREE.Object3D[] = []; for (const r of tags.values()) if (r.listo !== 0) o.push(r.s); return o; },
    tag(key: string, t: DatosRotulo | null): void {
      if (!t) { dropTag(key); return; }
      const firma = `${t.mark || ""}\n${t.text}\n${t.sub ?? ""}\n${t.plano ? "p" : ""}`, y = t.y - (ROT_NOMBRE / 2) * ROT_M, antes = tags.get(key);
      if (antes && antes.firma === firma) { antes.s.position.set(t.x, y, t.z); antes.x = t.x; antes.y = t.y; antes.z = t.z; antes.tope = t.tope; antes.siempre = t.siempre; return; }
      dropTag(key);
      const c = dibujarRotulo(t); tagDibujos++;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
      s.name = `nombre:${key}`; s.center.set(0.5, 0); s.userData.alto = c.height * ROT_M; s.scale.set(ROT_ANCHO * ROT_M, c.height * ROT_M, 1); s.position.set(t.x, y, t.z); s.renderOrder = 10;
      s.visible = false; // U22: shown by actualizar (looked at, speaking, marked, or «todos»)
      world.add(s); tags.set(key, { s, firma, x: t.x, y: t.y, z: t.z, marca: !!t.mark, listo: 0, ...(t.plano ? { plano: true, tope: t.tope, siempre: t.siempre } : {}) });
    },
    tagCount(): number { return tags.size; },
    placas(): { clave: string; nivel: number; x0: number; x1: number; y0: number; y1: number; visible: boolean }[] { return pila.ultimas().map((p) => ({ clave: p.clave, nivel: p.nivel, x0: p.x0, x1: p.x1, y0: p.y0, y1: p.y0 + p.h, visible: p.nivel >= 0 && (tags.get(p.clave)?.s.visible ?? false) })); },
    tagDraws(): number { return tagDibujos; },
    verNombres(todos: boolean): void { if (verTodos !== todos) { verTodos = todos; rotulosPendiente = true; } },
    hablando(clave: string | null): void { if (hablando !== clave) { hablando = clave; rotulosPendiente = true; } },
  };
}
