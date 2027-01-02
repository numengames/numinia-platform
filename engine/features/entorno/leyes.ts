// World-only profiles. Keep numbers on the same integer grid on server and clients.
export const LEYES = "leyes.json";
type Ajustes = Record<string, number>;
type Zona = { iniciar: string; restaurar: string; fila: string; sinPerfil: string; laws: number; anomaly: boolean; ajustes: Ajustes; campos: number };
export type Profile = { fisica: string; global: string; zonas: Zona[]; iniciar: string; restaurar: string; ajustes: Ajustes; campos: number; marker: number };
const DEFAULT_ROW = "0,0,0,0,2000,100";

/** The visual laws, as bits of `entorno.visual`'s `campos`. `hora` and `ciclo` are one law: a zone that declares either has its own solar clock. */
export const CAMPO = { exposicion: 1, ambiente: 2, reloj: 4, sueloEscala: 8 } as const;
// name, min, max, steps per unit (the wire's)
const VISUALES = [["hora",0,24,20],["ciclo",0,1440,2],["exposicion",0.05,8,100],["ambiente",0,10,100],["sueloEscala",0.1,20,20]] as const;
const camposDe = (a: Ajustes): number => (a.exposicion !== undefined ? CAMPO.exposicion : 0) | (a.ambiente !== undefined ? CAMPO.ambiente : 0)
  | (a.hora !== undefined || a.ciclo !== undefined ? CAMPO.reloj : 0) | (a.sueloEscala !== undefined ? CAMPO.sueloEscala : 0);

// Keep six columns and valid fallback values for readers that ignore the global rectangle.
export function activeLaws(profile: Profile, global: boolean, enabled: readonly boolean[]) {
  const rows = [global ? profile.global : DEFAULT_ROW];
  const markers = [global ? profile.marker : 0];
  let skipGravity = 0, skipPace = 0;
  profile.zonas.forEach((zone, i) => {
    if (!(zone.iniciar ? enabled[i] : global)) return;
    if (!zone.laws && zone.campos) return; // only visual laws (visual-zones.ts): the simulation never hears of it
    const bit = 1 << (rows.length - 1);
    if (!(zone.laws & 1)) skipGravity |= bit;
    if (!(zone.laws & 2)) skipPace |= bit;
    rows.push(global ? zone.fila : zone.sinPerfil);
    markers.push(zone.anomaly ? zone.laws : 0);
  });
  // A single rectangle already carries the fallback. Preserve its exact legacy text
  // unless we need to distinguish a marked global law from an explicit override.
  if (rows.length > 2 || markers[0]) rows[0] = rows[0].replace(/^0,0,/, `${skipGravity},${skipPace},`);
  return { text: !global && rows.length === 1 ? "" : rows.join(";"), markers };
}
export function fisicaActiva(profile: Profile, global: boolean, enabled: readonly boolean[]) {
  return activeLaws(profile, global, enabled).text;
}
export function leerLeyes(raw: unknown, log: (msg: string) => void): Profile {
  const normal: Profile = { fisica: "", global: "", zonas: [], iniciar: "", restaurar: "", ajustes: {}, campos: 0, marker: 0 };
  if (raw === undefined) return normal;
  const error = (path: string) => { log(`${LEYES}.${path}: invalid value, using defaults; see docs/extender/leyes.md`); return normal; };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return error("perfil");
  const v = raw as Record<string,unknown>, zonas = v.zonas ?? [];
  if (!Array.isArray(zonas) || zonas.length > 8) return error("zonas");
  let global = "";
  let marker = 0;
  const controls: Zona[] = [];
  const used = new Set<string>();
  const numero = (x: unknown, a: number, b: number) => typeof x === "number" && Number.isFinite(x) && x >= a && x <= b;
  for (const [i,z] of [v,...zonas].entries()) {
    if (!z || typeof z !== "object" || Array.isArray(z)) return error(`zonas[${i-1}]`);
    if (z.anomalia !== undefined && typeof z.anomalia !== "boolean") return error(i ? `zonas[${i-1}].anomalia` : "anomalia");
    const laws = (z.gravedad != null ? 1 : 0) | (z.ritmo != null ? 2 : 0);
    const propios: Ajustes = {};
    if (i) for (const [k,min,max,paso] of VISUALES) {
      if (z[k] === undefined) continue;
      if (!numero(z[k],min,max)) return error(`zonas[${i-1}].${k}`);
      propios[k] = Math.round(z[k]*paso)/paso;
    }
    const campos = camposDe(propios);
    if (i && z.anomalia && !laws && !campos) return error(`zonas[${i-1}].anomalia`);
    if (!i && z.anomalia) marker = laws;
    const g = z.gravedad ?? v.gravedad ?? 20, ritmo = z.ritmo ?? v.ritmo ?? 1;
    if (!numero(g,1,50) || !numero(ritmo,0.25,2)) return error("gravedad/ritmo");
    const rect = i ? [z.x,z.z,z.ancho,z.fondo] : [0,0,0,0];
    if (i && !rect.every((n,j) => numero(n, j < 2 ? -2000 : 0.1, 2000))) return error(`zonas[${i-1}]`);
    const iniciar = z.iniciar ?? "", restaurar = z.restaurar ?? "";
    if (iniciar !== "" || restaurar !== "") {
      for (const id of [iniciar, restaurar]) {
        if (typeof id !== "string" || !/^[a-z0-9_-]{1,16}$/.test(id) || used.has(id))
          return error(`${i ? `zonas[${i-1}].` : ""}iniciar/restaurar`);
        used.add(id);
      }
    }
    const row = (gravity: number, pace: number) => [...rect,gravity,pace].map(n => Math.round(n*100)).join(",");
    const fila = row(g, ritmo);
    if (!i) global = fila;
    else controls.push({ iniciar, restaurar, fila, sinPerfil: row(z.gravedad ?? 20, z.ritmo ?? 1), laws, anomaly: z.anomalia === true, ajustes: propios, campos });
  }
  const iniciar = String(v.iniciar ?? ""), restaurar = String(v.restaurar ?? "");
  const ajustes: Ajustes = {};
  for (const [k,min,max,paso] of VISUALES) {
    if (v[k] === undefined) continue;
    if (!numero(v[k],min,max)) return error(k);
    ajustes[k] = Math.round(Number(v[k])*paso)/paso;
  }
  if (v.anomalia) {
    if (ajustes.exposicion !== undefined || ajustes.ambiente !== undefined) marker |= 4;
    if (ajustes.hora !== undefined || ajustes.ciclo !== undefined) marker |= 8;
    if (ajustes.sueloEscala !== undefined) marker |= 16;
    if (!marker) return error("anomalia");
  }
  const profile = { fisica: "", global, zonas: controls, iniciar, restaurar, ajustes, campos: camposDe(ajustes), marker };
  profile.fisica = fisicaActiva(profile, true, controls.map(() => true));
  return profile;
}
