// personas: you and the other players as drawn (capsules, bodies of their own, the VRM pass), and finding a person on the screen.
import * as THREE from "three/webgpu";
import { colocarRemoto, nuevaMarcha, seguir } from "../avatares-politica.ts";
import type { Marcha } from "../avatares-politica.ts";
import { personaEn, type Proyectada } from "../gente-politica.ts";
import { duracionHabla, peticionCuerpoPropio } from "../vida.ts";
import type { Placed, Thing } from "../index.ts";

const RAD = Math.PI / 180;

export type ContextoPersonas = {
  world: THREE.Object3D;
  camera: THREE.PerspectiveCamera;
  /** The canvas: screen points are CSS pixels of the page. */
  lienzo: { getBoundingClientRect(): { left: number; top: number; width: number; height: number } };
  /** Where you stand, or null while you are nowhere. */
  yo: () => { x: number; z: number } | null;
  /** The placed things as drawn: one of them between you and a person keeps the click. */
  cosas: () => THREE.Object3D[];
  /** habitante@1 `apariencia`: who wears a .glb of the world instead of an avatar, when the page says. */
  cuerpoPropio: () => ((id: number) => { sha: string; escala: number } | undefined) | undefined;
  /** J1: the VRM pass over the capsules (avatares.ts). */
  vrm: (self: THREE.Mesh | null, others: Map<number, THREE.Mesh>, primeraPersona: boolean, now: number) => void;
};

/** What dressing them needs from the view: a body of its own is a thing of the world. */
export type VistaDeCuerpos = { place(key: string, t: Thing | null): void; cam?: { primeraPersona?: () => boolean } };

export function crearPersonas(ctx: ContextoPersonas) {
  const { world, camera, lienzo } = ctx;
  const bodyGeo = new THREE.CapsuleGeometry(0.35, 1.0, 4, 12);
  const selfMat = new THREE.MeshStandardMaterial({ color: 0xe07a3f });
  const otherMat = new THREE.MeshStandardMaterial({ color: 0x6d7f99 });
  const selfMesh = new THREE.Mesh(bodyGeo, selfMat);
  selfMesh.visible = false;
  world.add(selfMesh);
  const others = new Map<number, THREE.Mesh>();
  const cuerposPropios = new Map<number, { marcha: Marcha; rumboFijo?: number }>(), sinCuerpo = new Map<number, THREE.Mesh>(); let antesPropios = -1; // habitante@1 `apariencia`: who wears a .glb of the world, and the others for the VRM pass
  const hablaHasta = new Map<number, number>(); // 11-11: until when an entity's words are being said (its bubble), for a body's talking clip
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();

  return {
    bodyGeo, selfMat, otherMat, selfMesh, others,
    /** The capsules for this frame: yours, and one for each player of the list (the rest are taken away). */
    colocar(self: { x: number; z: number; y?: number } | null, list: Placed[], trackChanges = false): boolean {
      let changed = others.size !== list.length;
      if (self) { selfMesh.visible = true; selfMesh.position.set(self.x, (self.y ?? 0) + 0.85, self.z); }
      const seen = new Set<number>();
      for (const o of list) {
        seen.add(o.id);
        let m = others.get(o.id);
        if (!m) { changed = true; m = new THREE.Mesh(bodyGeo, otherMat); world.add(m); others.set(o.id, m); }
        else if (trackChanges && !changed) changed = m.position.x !== o.x || m.position.z !== o.z || m.position.y !== (o.y ?? 0) + 0.85 || m.userData.sinDatos !== o.sinDatos;
        colocarRemoto(m, o);
      }
      for (const [id, m] of others) if (!seen.has(id)) { world.remove(m); others.delete(id); }
      return changed;
    },
    /** Who is drawn over each capsule, after `colocar` (and whatever moves the capsules this frame). */
    vestir(hayYo: boolean, now: number, vista: VistaDeCuerpos): void {
      // habitante@1 `apariencia`: an AI that has a body of its own is drawn as a model of the world (the same path as a person of the
      // world, `place`), turned where it walks (our models face +z: yaw = atan2(vx, vz), the avatars' rule); its capsule hides, no VRM is dressed on it.
      const propios = ctx.cuerpoPropio();
      if (propios || cuerposPropios.size) {
        const dtC = antesPropios < 0 ? 0 : Math.min(0.25, (now - antesPropios) / 1000); antesPropios = now;
        for (const [id, m] of others) {
          const c = propios?.(id);
          if (!c) continue;
          let k = cuerposPropios.get(id);
          if (!k) { k = { marcha: nuevaMarcha() }; cuerposPropios.set(id, k); }
          seguir(k.marcha, m.position.x, m.position.z, dtC);
          m.layers.mask = 0; // the capsule's way of saying «something else draws this one» (avatares.ts does the same)
          // 11-11: a body of its own lives like a person of the world (vida.ts): its idle clip (respira/idle), its talking clip
          // (habla/talk) while its words are on screen, its walking clip (camina/walk) while it moves; a model without clips stays still (animate:false: only an idle clip of its own makes the loader animate it, so a clipless body stays baked/LOD).
          const anda = k.marcha.velocidad > 0.3, ry = (!anda && k.rumboFijo !== undefined ? k.rumboFijo : k.marcha.rumbo) / RAD;
          vista.place(`cuerpo:${id}`, { model: c.sha, x: m.position.x, y: m.position.y - 0.85, z: m.position.z, rx: 0, ry, rz: 0, sx: c.escala, sy: c.escala, sz: c.escala, ...peticionCuerpoPropio(id, hablaHasta.get(id) ?? 0, now, anda) });
        }
        for (const id of cuerposPropios.keys()) {
          const m = others.get(id);
          if (m && propios?.(id)) continue;
          vista.place(`cuerpo:${id}`, null); cuerposPropios.delete(id); if (m) m.layers.mask = 1; // it left, or changed body: the capsule comes back (a VRM, if it gets one, hides it again)
        }
        sinCuerpo.clear();
        for (const [id, m] of others) if (!cuerposPropios.has(id)) sinCuerpo.set(id, m);
      }
      // J1: VRMs follow the capsules (hops and jumps included); yours hides in first person (camera branch: view.cam)
      ctx.vrm(hayYo ? selfMesh : null, cuerposPropios.size ? sinCuerpo : others, !!vista.cam?.primeraPersona?.(), now);
    },
    /** A player says `text` (its bubble lasts `ms`): a body of its own moves its mouth while it says it. */
    dice(id: number, text: string, ms: number): void { hablaHasta.set(id, performance.now() + duracionHabla(text, ms)); },
    /** A body of its own faces `rumbo` (radians) while it stands; `undefined` = walk-driven again. */
    encarar(id: number, rumbo: number | undefined): void { const k = cuerposPropios.get(id); if (k) k.rumboFijo = rumbo; },
    /** ux2-gente: the entity of the other person under a screen point (the nearest), or null. Each body is projected
     * feet and head (cheap: one Vector3 per person on a click, never per frame); the rule is gente-politica.ts. */
    pickPerson(clientX: number, clientY: number): number | null {
      const r = lienzo.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      camera.updateMatrixWorld();
      const v = new THREE.Vector3(), lista: Proyectada[] = [];
      const aPantalla = (x: number, y: number, z: number) => { v.set(x, y, z).project(camera); return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }; };
      for (const [id, m] of others) {
        if (!m.visible && !m.parent) continue;
        const prof = v.copy(m.position).applyMatrix4(camera.matrixWorldInverse).z * -1;
        lista.push({ id, prof, pies: aPantalla(m.position.x, m.position.y - 0.85, m.position.z), cabeza: aPantalla(m.position.x, m.position.y + 0.9, m.position.z) });
      }
      const q = personaEn(lista, clientX, clientY);
      if (q === null) return null;
      // not through a wall: a thing drawn between you and them (nearer than their body) keeps the click
      const m = others.get(q)!;
      ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hasta = camera.getWorldPosition(v).distanceTo(m.position) - 0.6;
      const tapa = ray.intersectObjects(ctx.cosas(), true).find((h: THREE.Intersection) => h.object.visible);
      return tapa && tapa.distance < hasta ? null : q;
    },
    /** ux2-gente: where a person's head is on the screen (CSS pixels) and how far from you, for the small card beside
     * them; null when they are gone or behind the camera. */
    personaEnPantalla(id: number): { x: number; y: number; m: number } | null {
      const m = others.get(id); if (!m) return null;
      const r = lienzo.getBoundingClientRect();
      camera.updateMatrixWorld();
      const v = new THREE.Vector3(m.position.x, m.position.y + 0.95, m.position.z).project(camera);
      if (v.z > 1 || v.z < -1) return null;
      const yo = ctx.yo();
      const d = yo ? Math.hypot(m.position.x - yo.x, m.position.z - yo.z) : 0;
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, m: d };
    },
    /** 11-11: where a point of the world is on the screen (CSS pixels), for a box that stays beside someone who is
     * not a player (a person of the world, pnj); null when it is behind the camera. */
    puntoEnPantalla(x: number, y: number, z: number): { x: number; y: number } | null {
      const r = lienzo.getBoundingClientRect();
      camera.updateMatrixWorld();
      const v = new THREE.Vector3(x, y, z).project(camera);
      if (v.z > 1 || v.z < -1) return null;
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    },
  };
}
