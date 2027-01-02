// N12: what a drawn frame draws as one instanced or merged mesh instead of many: copies of a model, pinned things, the far
// crowd, capsules, signs and pillars. Their roots show only while the frame is drawn; ahorro-cuadro.ts calls the steps in order.
import * as THREE from "three/webgpu";
import { crearLotes, type Parte } from "../lotes.ts";
import { crearPaginas, crearUniones } from "../juntos.ts";
import { crearFijados, type Fijado } from "../fijados.ts";
import { crearHitosMalla } from "../hitos-malla.ts";
import { INSTANCIAR_DESDE, INSTANCIAR_DESDE_VR, instanciarDesde, tapadoPorNiebla } from "../dibujo-politica.ts";
import { MULTITUD, hayQueCargar, limitesMultitud, repartirHorneados } from "../multitud-politica.ts"; // A4: the far crowd baked (the heavy half, multitud.ts, is loaded when it is needed)
import type { crearHerramientas } from "./herramientas-modelos.ts";
import type { Slot } from "./ranura.ts";

/** The frame being drawn, as ahorro-cuadro.ts sees it: the eye, how far the fog lets it see, and how to hide until after. */
export type Cuadro = { ojo: THREE.Vector3; lejos: number; ocultar: (o: THREE.Object3D) => void };
/** What one step drew instanced: copies, and in how many lotes. */
export type Dibujadas = { instanciadas: number; lotes: number };

export type ContextoInstancias = {
  world: THREE.Group; things: Map<string, Slot>; hitos: THREE.Mesh[]; pillarGeo: THREE.BufferGeometry;
  bodyGeo: THREE.BufferGeometry; otherMat: THREE.Material; others: Map<number, THREE.Mesh>;
  multitud: boolean; movil: boolean; enXR: () => boolean;
  getTools: ReturnType<typeof crearHerramientas>; assetUrl: (model: string) => string;
  /** Model loads in flight. */
  enVuelo: () => number;
  /** The thing under a gizmo now, or null. */
  enEdicion: () => string | null;
};

/** What only a headset draws as instances (copies from INSTANCIAR_DESDE_VR on): their meshes do not exist on the desktop. */
export function instanciasSoloVR(things: Map<string, Slot>, copiasDe: (model: string) => number): THREE.Group {
  const modelos = new Set<string>(), standIns = new THREE.Group();
  for (const t of things.values()) {
    if (!t.partes || t.mixer || t.model.startsWith("~") || modelos.has(t.model) || copiasDe(t.model) < INSTANCIAR_DESDE_VR) continue;
    modelos.add(t.model);
    for (const q of t.partes) { const im = new THREE.InstancedMesh(q.geo, q.mat, 1); im.castShadow = q.sombra && !q.sinSombra; im.receiveShadow = !q.sinSombra; if (q.sinSombra) im.userData.sinSombra = true; standIns.add(im); }
  }
  return standIns;
}

export function crearInstancias(ctx: ContextoInstancias) {
  const { world, things, others, getTools, assetUrl } = ctx;
  const lotes = crearLotes(world);
  // A11-M1B: signs (their pictures in shared pages), dressed blocks, floor marks and AI rings: one call per material (juntos.ts)
  const uniones = crearUniones(world), paginas = crearPaginas(uniones);
  const rotulos: THREE.Mesh[] = [], sueltas = new Map<THREE.Material, THREE.Mesh[]>();
  const apuntar = (o: THREE.Object3D): void => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    const mat = m.material as THREE.Material;
    if (!m.userData.junta && !mat.userData?.junta) return;
    m.updateWorldMatrix(true, false);
    const l = sueltas.get(mat);
    if (l) l.push(m); else sueltas.set(mat, [m]);
  };
  const fijados = crearFijados(world); // MIS-200 t_e41c0a12: pinned things merged by material and cell (fijados.ts); shown only while the frame is drawn
  const fijosCuadro: Fijado[] = [], fijosSlots: Slot[] = [], instanciados = new Set<Slot>();
  const hitosMalla = crearHitosMalla(ctx.hitos, ctx.pillarGeo, lotes.raiz); // MIS-200: the pillars are ONE instanced call (hitos-malla.ts); lotes.raiz shows only while the frame is drawn
  const capsulasParte: Parte[] = [{ geo: ctx.bodyGeo, mat: ctx.otherMat, sombra: false }];
  const porLote = new Map<string, { partes: Parte[]; color: string; slots: Slot[] }>();
  const idPartes = new WeakMap<Parte[], number>();
  let nPartes = 0;
  const capsulasCuadro: THREE.Mesh[] = [], matricesTmp: THREE.Matrix4[] = [];
  // A4: the far crowd baked. `multi` is the lazy half (multitud.ts), null until enough people are not full avatars.
  const multiOn = ctx.multitud;
  let multi: import("../multitud.ts").Multitud | null = null, multiPedida = false;
  const multiHorneados = new Set<number>(), ultimoHorneado = new Map<number, number>(), capsulasIds: number[] = [], candidatosH: { id: number; d2: number }[] = [];
  const ROBOT_CASA = "047f5e5fb3bb6d378bd1df16ca6137f2a596c99b3a1b5690b4020c05aaf6f319"; // the house robot (features/objetos/biblioteca.json), CC0
  const CAPACIDAD_HORNEADOS = Math.max(MULTITUD.escritorio.horneadosMax, MULTITUD.visor.horneadosMax, MULTITUD.movil.horneadosMax);
  const matricesDe = (objs: readonly THREE.Object3D[]): THREE.Matrix4[] => {
    matricesTmp.length = objs.length;
    for (let i = 0; i < objs.length; i++) { objs[i].updateWorldMatrix(false, false); matricesTmp[i] = objs[i].matrixWorld; } // world never moves
    return matricesTmp;
  };

  return {
    /** A new frame: forget what the last one gathered. */
    empezar(): void {
      for (const v of porLote.values()) v.slots.length = 0;
      capsulasCuadro.length = 0; capsulasIds.length = 0;
    },
    /** A still, baked thing that is drawn this frame: a candidate for a lote. */
    apuntarCosa(k: string, s: Slot): void {
      if (!s.partes || s.mixer || s.want.tela || k.startsWith("~")) return; // dressed in a fabric (TEX1): drawn by its own meshes; a held copy too: its matrix is read every frame
      // the same model can hold two kinds of parts (baked when it stands still, whole when `animar` is on): copies share a lote only if they share the parts, or the two kinds overwrite each other's group every frame and neither reaches the threshold
      let id = idPartes.get(s.partes); if (id === undefined) idPartes.set(s.partes, (id = ++nPartes));
      const color = s.want.color ?? "", clave = `${s.model}|${color}|${id}`;
      let v = porLote.get(clave);
      if (!v || v.partes !== s.partes) porLote.set(clave, (v = { partes: s.partes, color, slots: [] }));
      v.slots.push(s);
    },
    /** The lotes of the gathered copies, then the pinned things no lote draws. */
    dibujarCosas(c: Cuadro): Dibujadas {
      let instanciadas = 0;
      lotes.empezar();
      let nLotes = 0;
      const desde = instanciarDesde(ctx.enXR());
      for (const [clave, v] of porLote) {
        if (v.slots.length < desde) continue;
        lotes.dibujar(clave, v.partes, v.color, matricesDe(v.slots.map((s) => s.group)));
        for (const s of v.slots) c.ocultar(s.group);
        instanciadas += v.slots.length; nLotes++;
        for (const s of v.slots) instanciados.add(s);
      }
      // pinned, still (no mixer: `animar` is on by default, a model without clips has none), unpainted copies that no lote draws: one mesh per material and cell instead of one per model part
      fijosCuadro.length = 0; fijosSlots.length = 0;
      const enEdicion = ctx.enEdicion(); // EDI1: a pinned thing under a gizmo is turned or scaled live: it stays its own mesh, so a drag does not rebuild its cell every frame
      for (const [k, s] of things) {
        const g = s.group;
        if (k === enEdicion || !s.want.fijo || s.want.gira || !s.loaded || !s.partes || s.mixer || s.want.color || s.want.tela || k.startsWith("~") || !g.visible || g.parent !== world || instanciados.has(s)) continue;
        g.updateWorldMatrix(true, false);
        fijosCuadro.push({ id: k, partes: s.partes, matriz: g.matrixWorld, x: g.position.x, z: g.position.z }); fijosSlots.push(s);
      }
      instanciados.clear();
      fijados.actualizar(fijosCuadro);
      for (let i = 0; i < fijosSlots.length; i++) if (fijados.cubre(fijosCuadro[i].id)) { const g = fijosSlots[i].group; if (g.visible) c.ocultar(g); }
      fijados.antes((x, y, z, r) => tapadoPorNiebla(x - c.ojo.x, y - c.ojo.y, z - c.ojo.z, r, c.lejos));
      return { instanciadas, lotes: nLotes };
    },
    /** A person drawn as a capsule this frame. */
    capsula(id: number, m: THREE.Mesh): void { capsulasCuadro.push(m); capsulasIds.push(id); },
    /** The far crowd baked, or the capsules as one lote; closes the lotes of the frame. */
    dibujarCapsulas(c: Cuadro): Dibujadas {
      let instanciadas = 0, nLotes = 0;
      if (multiOn) { // A4: the people who are not full avatars are drawn baked (one call) once the crowd is ready, else they stay capsules
        const l = limitesMultitud({ mobile: ctx.movil, xr: ctx.enXR() });
        if (!multiPedida && hayQueCargar(capsulasCuadro.length, l)) {
          multiPedida = true;
          void import("../multitud.ts").then(async (m) => {
            const t = await getTools();
            multi = m.crearMultitud({ padre: world, capacidad: CAPACIDAD_HORNEADOS, cargar: () => t.load(assetUrl(ROBOT_CASA)) as unknown as Promise<import("../crowd.ts").Gltf> });
            multi.pedir();
          }).catch((e: unknown) => console.warn(`[multitud] no se pudo cargar: ${(e as Error)?.message ?? e}`));
        }
        if (multi) {
          const t = performance.now();
          candidatosH.length = 0;
          for (let i = 0; i < capsulasCuadro.length; i++) { const p = capsulasCuadro[i].position; candidatosH.push({ id: capsulasIds[i], d2: (p.x - c.ojo.x) ** 2 + (p.z - c.ojo.z) ** 2 }); }
          repartirHorneados(multiHorneados, candidatosH, multi.lista(), ultimoHorneado, t, l);
          multi.dibujar(multiHorneados, others, t);
          let k = 0;
          for (let i = 0; i < capsulasCuadro.length; i++) {
            if (multiHorneados.has(capsulasIds[i])) c.ocultar(capsulasCuadro[i]);
            else capsulasCuadro[k++] = capsulasCuadro[i];
          }
          capsulasCuadro.length = k;
          if (ultimoHorneado.size > multiHorneados.size + 64) for (const id of ultimoHorneado.keys()) if (!others.has(id)) ultimoHorneado.delete(id);
        }
      }
      if (capsulasCuadro.length >= INSTANCIAR_DESDE) {
        lotes.dibujar("~capsulas", capsulasParte, "", matricesDe(capsulasCuadro));
        for (const m of capsulasCuadro) c.ocultar(m);
        instanciadas += capsulasCuadro.length; nLotes++;
      }
      lotes.terminar();
      return { instanciadas, lotes: nLotes };
    },
    /** Signs, dressed blocks, floor marks and AI rings: one call per material. */
    juntar(c: Cuadro): void {
      uniones.empezar();
      rotulos.length = 0; sueltas.clear();
      for (const s of things.values()) {
        if (s.want.kind === "imagen" && s.medio) rotulos.push(s.medio.obj as THREE.Mesh);
        else if (s.want.tela && s.loaded && s.group.visible && s.group.parent === world) s.group.traverseVisible(apuntar);
      }
      for (const o of world.children) apuntar(o);
      for (const [mat, mallas] of sueltas) if (mallas.length > 1) { uniones.dibujar(mat, mallas); for (const m of mallas) c.ocultar(m); }
      for (const m of paginas.dibujar(rotulos, (m) => m.visible && !!m.parent && m.parent.visible && m.parent.parent === world, ctx.enVuelo() === 0)) c.ocultar(m);
    },
    /** Right before the draw: the instanced roots come into view. */
    mostrar(): void {
      hitosMalla.antes();
      lotes.raiz.visible = true; fijados.raiz.visible = true; uniones.raiz.visible = true; multi?.mostrar();
    },
    /** Right after the draw: they leave it. */
    esconder(): void {
      hitosMalla.despues();
      lotes.raiz.visible = false; fijados.raiz.visible = false; uniones.raiz.visible = false; multi?.ocultar();
    },
    /** The hidden roots whose programs must link with the world's. */
    raices: (): THREE.Object3D[] => [lotes.raiz, fijados.raiz],
    /** Geometries of a file that was released: their lotes go with them. */
    soltar(geos: Parameters<typeof lotes.soltar>[0]): void { lotes.soltar(geos); porLote.clear(); },
    estado: () => lotes.estado(),
    /** A4: the baked far crowd (for checks). */
    multitud(): { activa: boolean; horneados: number; estado: string; dibujados: number; capacidad: number; cargaMs: number; horneadoMs: number; bytes: number; triangulos: number } {
      return { activa: multiOn, horneados: multiHorneados.size, ...(multi?.stats() ?? { estado: "dormida", dibujados: 0, capacidad: 0, cargaMs: 0, horneadoMs: 0, bytes: 0, triangulos: 0 }) };
    },
  };
}
