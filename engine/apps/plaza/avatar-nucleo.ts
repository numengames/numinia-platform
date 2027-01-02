// avatar, the part the first frame needs: which model each person wears (packages/render/src/avatares.ts asks it on every
// sync) and the list the uploads are pushed into. The chooser itself, its cards and the upload are avatar.ts, which lands later.
import type { CatalogoAvatares } from "../../packages/render/src/index.ts";
import type { AvatarDelMundo } from "./catalogo-avatares.ts";
import { elegirAvatar } from "../../packages/render/src/avatares-politica.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

type Msg = Record<string, unknown>;
type Res = { ok: true } | { ok: false; why: string };
export type Eleccion = { tipo: "casa" | "subido" | "modelo"; modelo: number; sha: string; ext: string; escala?: number };

export type OpcionesAvatar = {
  session: {
    entity: number;
    features: { send(feature: string, intent: string, msg: Msg): Res; stateOf(feature: string): ReadonlyMap<string, Msg> };
  };
  catalogo: CatalogoAvatares | undefined;
  /** E3: this world's own avatars (entorno/avatares.json via GET /status), each offered with its credit; none = the picker as always. */
  delMundo?: readonly AvatarDelMundo[];
  origen: string;           // the instance's server, where /a/ lives (http://host:port)
  billete: () => string | null; // the guest token the page keeps (localStorage numinia.invitado)
  /** The player sheet, asked at each use (built after this chooser): «Back to You» reopens it. */
  ficha?: () => { abrir(pestana?: string): void } | undefined;
  /** ELE1: called once when the panel is built, so a late piece may add the «ask me again on entering» button (elegir-avatar-otra.ts); `decir` writes the status line. */
  alConstruir?: (dialogo: HTMLDialogElement, cuerpo: HTMLElement, decir: (t: string, tipo?: "info" | "ok" | "error") => void) => void;
};

export type NucleoAvatar = ReturnType<typeof crearNucleoAvatar>;

export function crearNucleoAvatar(o: OpcionesAvatar) {
  const casas = o.catalogo?.modelos ?? [];
  const nCasa = casas.length; // ux2-gente: the house models only (uploads are pushed after them); avatares.ts's default counts these
  const subidos = new Map<string, number>(); // "sha.ext" -> index pushed into casas (shared with avatares.ts)
  const delMundo = new Map<string, NonNullable<typeof o.delMundo>[number]>((o.delMundo ?? []).map((a) => [`${a.sha256}.vrm`, a] as const)); // E3: by file, so a chosen one is named as it is listed
  const defectoMundo = (o.delMundo ?? []).find((a) => a.porDefecto); // the world's «whoever chose nothing wears this» avatar (entorno/avatares.json porDefecto); a saved choice never reaches it
  function indiceDe(sha: string, ext: string): number {
    const k = `${sha}.${ext}`;
    let i = subidos.get(k);
    if (i === undefined) { i = casas.length; subidos.set(k, i); // casas already holds every earlier upload: adding subidos.size counted them twice (2nd pick = out of range)
      casas.push({ nombre: delMundo.get(k)?.nombre ?? tx("Uploaded avatar", "Avatar subido"), url: `${o.origen}/a/${sha}.${ext}` }); }
    return i;
  }

  return {
    casas, nCasa, delMundo, defectoMundo, indiceDe,
    /** packages/render/src/avatares.ts `eleccion`: turn this entity's avatar.state into a model index in
     * `o.catalogo.modelos` (the same array avatares.ts reads), or undefined to keep the old per-entity default. */
    eleccion(clave: number | "yo"): number | undefined {
      const entidad = clave === "yo" ? o.session.entity : clave;
      if (entidad < 0) return undefined;
      const v = o.session.features.stateOf("avatar").get(String(entidad)) as Eleccion | undefined;
      if (!v) return defectoMundo ? indiceDe(defectoMundo.sha256, "vrm") : undefined;
      if (v.tipo === "casa") return casas.length ? (((v.modelo % casas.length) + casas.length) % casas.length) : undefined;
      if (v.tipo === "subido" && v.sha) return indiceDe(v.sha, v.ext || "vrm");
      return undefined;
    },
    /** habitante@1 `apariencia`: the .glb of the world this entity wears instead of an avatar (its sha256 and size), or undefined. */
    cuerpoPropio(entidad: number): { sha: string; escala: number } | undefined {
      const v = o.session.features.stateOf("avatar").get(String(entidad)) as Eleccion | undefined;
      return v && v.tipo === "modelo" && v.sha ? { sha: v.sha, escala: Number(v.escala) || 1 } : undefined;
    },
    /** ux2-gente: the house avatar someone wears (catalogue id and name) — their choice, or the per-entity default
     * avatares.ts draws when they chose none; null for an uploaded one (it has no portrait) or no catalogue. */
    deQuien(entidad: number): { id: string; nombre: string } | null {
      if (!nCasa || entidad < 0) return null;
      const v = o.session.features.stateOf("avatar").get(String(entidad)) as Eleccion | undefined;
      if (v && v.tipo !== "casa") return null;
      if (!v && defectoMundo) return null; // wears the world's own avatar: no house portrait
      const i = v ? (((v.modelo % nCasa) + nCasa) % nCasa) : elegirAvatar(entidad, nCasa);
      const m = casas[i];
      return m?.id ? { id: m.id, nombre: m.nombre } : null;
    },
  };
}
