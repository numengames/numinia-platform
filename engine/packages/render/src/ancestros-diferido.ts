// ancestros-diferido: the always-present face of the Salón de los Ancestros (3D). The real code (ancestros.ts: the wall mesh, the hall's light,
// the hologram's bust and its plates) is fetched with the first non-empty list of walls, holograms or panels, so a world with no hall (a blank
// `ancestros.json`) never downloads it. While the chunk loads the face keeps the last list of each kind and hands them over when it lands;
// what was said meanwhile (`dice`) is said then, in order. With nothing loaded it answers empty: no walls, nothing lit, nothing busy.
import type { crearSalon, Muro3D, Holograma3D, Panel3D } from "./ancestros.ts";

type Real = ReturnType<typeof crearSalon>;
type Ayudas = Parameters<typeof crearSalon>[0];
const VACIO = { muros: 0, techo: false, luz: false, hologramas: 0, paneles: 0, encendidos: 0, placas: 0 } as const;

export function salonDiferido(h: Ayudas, traer: () => Promise<{ crearSalon: (h: Ayudas) => Real }> = () => import("./ancestros.ts")): Real {
  let real: Real | null = null, carga: Promise<void> | null = null;
  const quiere: { muros?: Muro3D[]; hologramas?: Holograma3D[]; paneles?: Panel3D[] } = {};
  const dichos: Array<[string, string, number | undefined]> = [];
  const cargar = (): void => {
    carga ??= traer().then((m) => {
      const r = m.crearSalon(h);
      if (quiere.muros) r.muros(quiere.muros);
      if (quiere.hologramas) r.hologramas(quiere.hologramas);
      if (quiere.paneles) r.paneles(quiere.paneles);
      for (const [id, texto, ms] of dichos.splice(0)) r.dice(id, texto, ms);
      real = r;
    }).catch((e) => { carga = null; console.warn(`[ancestros] no se pudo cargar el salón: ${(e as Error)?.message ?? e}`); });
  };
  const pone = <K extends keyof typeof quiere>(k: K, lista: NonNullable<(typeof quiere)[K]>): void => {
    if (real) { (real[k] as (l: typeof lista) => void)(lista); return; }
    if (!lista.length && !quiere[k]?.length) return; // an empty list over nothing: nothing to build, nothing to fetch
    quiere[k] = lista; cargar();
  };
  return {
    muros: (l: Muro3D[]): void => pone("muros", l),
    hologramas: (l: Holograma3D[]): void => pone("hologramas", l),
    paneles: (l: Panel3D[]): void => pone("paneles", l),
    dice(id: string, texto: string, ms?: number): void { if (real) real.dice(id, texto, ms); else if (carga && quiere.hologramas?.some((x) => x.id === id)) dichos.push([id, texto, ms]); },
    actualizar(dt: number, self: { x: number; z: number } | null): void { real?.actualizar(dt, self); },
    ocupado: (self: { x: number; z: number } | null): boolean => real?.ocupado(self) ?? false,
    contar: () => real?.contar() ?? { ...VACIO },
    rumboDe: (id: string): number | null => real?.rumboDe(id) ?? null,
  } as Real;
}
