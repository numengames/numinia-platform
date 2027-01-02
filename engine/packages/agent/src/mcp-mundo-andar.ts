// mcp-mundo-andar: the bridge's walking tools (ir_a, seguir, parar), through its door, and how a thing of the world is named.
import { T } from "./fuente.ts";
import type { Interact, Msg } from "../../feature/src/index.ts";
import { fillTemplate } from "../../feature/src/index.ts";
import type { Cuerpo, Meta } from "./index.ts";
import { ErrorHerramienta } from "./mcp.ts";
import type { HerramientaMcp } from "./mcp.ts";
import { ALCANCE_M } from "./obra.ts";
import { f1, limpia, sinMarca } from "./percepcion.ts";
import { num, obj } from "./mcp-mundo-esquema.ts";
import type { PuertaMundo } from "./mcp-mundo.ts";

/** A thing of the world as the AI names it in `usar` and `ir_a`: «feature/key», as «mirar» prints it. */
export const COSA_MAX = 80;
/** `seguir`: how far from the person it stays (metres) and how far it can see who to follow (its body names people within 24 m). */
export const SEGUIR_DIST_MIN = 1, SEGUIR_DIST_MAX = 5, SEGUIR_DIST_DEF = 2, SEGUIR_VISTA_M = 20;

/** «feature/key» as «mirar» prints a thing → the thing, its card's interact and where it is; a tool error when it is not one. */
export function cosa(c: Cuerpo, texto: unknown): { feature: string; key: string; v: Msg; it: Interact; nombre: string; prompt: string; x: number; z: number; radio: number } {
  const s = String(texto ?? "").trim(), i = s.indexOf("/");
  const feature = i > 0 ? s.slice(0, i) : s, key = i > 0 ? s.slice(i + 1) : "";
  const f = c.s.features.catalog?.features.find((x) => x.id === feature);
  const card = f?.state?.card, it = card?.interact;
  if (!f || !card || !it || !card.at) throw new ErrorHerramienta("NO_ES_COSA", T`«${limpia(s)}» is not a thing used up close: give me «feature/key» as «mirar» writes it (for example pnj/alma).`);
  const v = key ? c.s.features.stateOf(feature).get(key) : undefined;
  if (!v) throw new ErrorHerramienta("NO_VEO_COSA", T`I see no thing «${limpia(s)}» in the world now: «mirar» lists the ones there are.`);
  const vals = { key, ...v }, radio = typeof it.radius === "number" ? it.radius : Number(v[it.radius]);
  return { feature, key, v, it, nombre: fillTemplate(card.name, vals).trim(), prompt: fillTemplate(it.prompt, vals), x: Number(v[card.at[0]]), z: Number(v[card.at[1]]), radio: Number.isFinite(radio) ? radio : 0 };
}

/** What the last `ir_a` walked to, for whoever waits for the arrival. */
export type Hacia = { meta: Meta; cosa?: string; persona?: number };

/** [ir_a, seguir, parar]; `pideLlamada` throws when asleep and uncalled, `fueA` remembers where `ir_a` went. */
export function herramientasAndar(p: PuertaMundo, pideLlamada: () => void, fueA: (h: Hacia) => void): [HerramientaMcp, HerramientaMcp, HerramientaMcp] {
  return [
  {
    name: "ir_a", description: T`Walk to a point of the floor {x, z}, to someone {persona: their name as you see it in mirar} or to a thing of the world {cosa: «feature/key» as mirar writes it} to have it within reach, less than ${ALCANCE_M} m away. To know you arrived: «esperar». {reptar: true}: crawl there (low and slow); you stand up when the walk ends, if there is room.`,
    inputSchema: obj({ x: num("metros"), z: num("metros"), persona: { type: "string", description: T("the name of someone nearby"), maxLength: 60 }, cosa: { type: "string", description: T("a thing of the world, «feature/key» (e.g. pnj/alma)"), maxLength: COSA_MAX }, reptar: { type: "boolean", description: T("true: crawl during this walk") } }),
    ejecutar: async (a, senal) => {
      const c = await p.dentro(senal), me = c.posicion();
      const anda = (x: number, z: number, que: { cosa?: string; persona?: number } = {}) => { c.irA(x, z, a.reptar === true); fueA({ meta: c.meta, ...que }); };
      if (typeof a.cosa === "string" && a.cosa.trim()) {
        const k = cosa(c, a.cosa), d = Math.hypot(k.x - me.x, k.z - me.z);
        if (d > ALCANCE_M) throw new ErrorHerramienta("DEMASIADO_LEJOS", T`«${limpia(`${k.feature}/${k.key}`)}» is ${f1(d)} m away: at most ${ALCANCE_M} m at a time (go first to a point halfway with ir_a {x, z}).`);
        const quedo = Math.min(1.2, Math.max(0, k.radio - 0.8)); // stop inside its reach: the body halts 0.6 m short of its point
        const dd = Math.max(d, 0.001);
        anda(k.x - ((k.x - me.x) / dd) * quedo, k.z - ((k.z - me.z) / dd) * quedo, { cosa: `${k.feature}/${k.key}` });
        return T`I am going to «${limpia(`${k.feature}/${k.key}`)}» (it is ${f1(d)} m away; it is used from less than ${f1(k.radio)} m). When you arrive, «usar».`;
      }
      if (typeof a.persona === "string" && a.persona.trim()) {
        pideLlamada();
        const k = a.persona.trim().toLowerCase();
        const g = c.cercanos(ALCANCE_M).find((x) => x.nombre && sinMarca(x.nombre).toLowerCase() === k) ?? c.cercanos(ALCANCE_M).find((x) => x.nombre && sinMarca(x.nombre).toLowerCase().startsWith(k));
        if (!g) throw new ErrorHerramienta("NO_VEO_PERSONA", T`I see nobody like that within ${ALCANCE_M} m (check the names with «mirar»).`);
        const d = Math.max(g.distancia, 0.001), quedo = Math.min(1.5, d);
        anda(g.x - ((g.x - me.x) / d) * quedo, g.z - ((g.z - me.z) / d) * quedo, { persona: g.entidad });
        return T`I am going to that person (they are ${f1(g.distancia)} m away).`;
      }
      if (typeof a.x !== "number" || typeof a.z !== "number") throw new ErrorHerramienta("ARGUMENTOS", "Dime {x, z}, {persona} o {cosa}.");
      const d = Math.hypot(a.x - me.x, a.z - me.z);
      if (d > ALCANCE_M) throw new ErrorHerramienta("DEMASIADO_LEJOS", T`That point is ${f1(d)} m away: at most ${ALCANCE_M} m at a time.`);
      anda(a.x, a.z);
      return T`Going to x ${f1(a.x)} z ${f1(a.z)} (${f1(d)} m).`;
    },
  },
  {
    name: "seguir", description: T`Accompany someone: you walk behind that person {persona: their name as you see it in mirar} and stay {distancia} m from them (1–${SEGUIR_DIST_MAX}, default ${SEGUIR_DIST_DEF}). You follow at their pace until you call «parar» or «ir_a». If the person goes far away or leaves the world, you stay still. It returns at once; look again to know whether you are with them. Asleep, you follow nobody; falling asleep stops you.`,
    inputSchema: obj({ persona: { type: "string", description: T("the name of someone nearby, as you see it in mirar"), maxLength: 60 }, distancia: num(T`how many metres you stay from them, ${SEGUIR_DIST_MIN}–${SEGUIR_DIST_MAX} (default ${SEGUIR_DIST_DEF})`, SEGUIR_DIST_MIN, SEGUIR_DIST_MAX) }, ["persona"]),
    ejecutar: async (a, senal) => {
      const c = await p.dentro(senal), k = String(a.persona).trim().toLowerCase();
      if (p.dormida()) throw new ErrorHerramienta("DORMIDA", T("I am asleep (low attention): I follow nobody now, even if called. Whoever manages me on numinia.com can wake me."));
      const quien = c.cercanos(SEGUIR_VISTA_M).filter((x) => x.nombre);
      const g = quien.find((x) => sinMarca(x.nombre!).toLowerCase() === k) ?? quien.find((x) => sinMarca(x.nombre!).toLowerCase().startsWith(k));
      if (!k || !g) throw new ErrorHerramienta("NO_VEO_PERSONA", T`I see nobody like that within ${SEGUIR_VISTA_M} m: I cannot follow them. Check the names with «mirar» and try again with one of them.`);
      const distancia = typeof a.distancia === "number" ? a.distancia : SEGUIR_DIST_DEF;
      c.seguir(g.entidad, distancia);
      return T`I am following that person (they are ${f1(g.distancia)} m away; I will stay ${f1(distancia)} m behind). I follow until you call «parar».`;
    },
  },
  {
    name: "parar", description: T("Stay still where you are: you stop following someone or walking somewhere. Nothing else changes."),
    inputSchema: obj({}),
    ejecutar: async (_a, senal) => {
      const c = await p.dentro(senal), iba = c.meta;
      c.parar();
      return iba ? T`Stopped. I stop ${iba.tipo === "seguir" ? "seguir a esa persona" : "andar hacia donde iba"}.` : T("I was already stopped.");
    },
  },
  ];
}
