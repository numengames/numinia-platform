// web-diferida: the always-present face of the web screens (N17). The real code (web.ts: the panel's canvas, the CSS 3D layer, the iframes' rules)
// is fetched with the first screen a world puts, so a world with no web screen never downloads it. Until it is here the face keeps WHAT IS WANTED
// (the screens by id, the listeners of «Abrir fuera de VR») and hands it over the moment the chunk lands: nothing a page asks while it loads is lost.
// Nothing here draws; web.ts does. The type of the real thing is the face's own: same calls, same answers (empty while nothing is loaded).
import type { crearPantallasWeb, PantallaVista } from "./web.ts";

type Real = ReturnType<typeof crearPantallasWeb>;
type Ayudas = Parameters<typeof crearPantallasWeb>[0];

export function pantallasWebDiferidas(h: Ayudas, traer: () => Promise<{ crearPantallasWeb: (h: Ayudas) => Real }> = () => import("./web.ts")): Real {
  let real: Real | null = null, carga: Promise<void> | null = null;
  const quiere = new Map<string, PantallaVista>();                       // screens asked for while the chunk loads (by id: the last ask wins, a quitar cancels)
  const oyentes = new Map<(p: PantallaVista) => void, (() => void) | null>(); // «Abrir fuera de VR» listeners → how to take each away once registered for real
  let traductor: Parameters<Real["traducir"]>[0] | null = null; // the page's translator, handed over before the first screen is put
  const cargar = (): void => {
    carga ??= traer().then((m) => {
      const r = m.crearPantallasWeb(h);
      if (traductor) r.traducir(traductor);
      for (const f of oyentes.keys()) oyentes.set(f, r.alAbrirFuera(f));
      for (const p of quiere.values()) r.poner(p);
      quiere.clear(); real = r;
    }).catch((e) => { carga = null; console.warn(`[web] no se pudo cargar las pantallas web: ${(e as Error)?.message ?? e}`); });
  };
  return {
    poner(p: PantallaVista): void { if (real) real.poner(p); else { quiere.set(p.id, p); cargar(); } },
    quitar(id: string): void { if (real) real.quitar(id); else quiere.delete(id); },
    traducir(f: Parameters<Real["traducir"]>[0]): void { traductor = f; real?.traducir(f); },
    ids: (): string[] => (real ? real.ids() : [...quiere.keys()]),
    actualizar(): void { real?.actualizar(); },
    paneles: () => real?.paneles() ?? [],
    alAbrirFuera(f: (p: PantallaVista) => void): () => void {
      if (real) return real.alAbrirFuera(f);
      oyentes.set(f, null);
      return () => { const quita = oyentes.get(f); oyentes.delete(f); quita?.(); };
    },
    estado: () => real?.estado() ?? [],
    puntoEnPantalla: (id: string, px: number, py: number) => real?.puntoEnPantalla(id, px, py) ?? null,
    get agujero(): boolean { return real?.agujero ?? false; },
    botonMundo: (id: string) => real?.botonMundo(id) ?? null,
  } as Real;
}
