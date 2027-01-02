// A08-M5: what a person does with the body and the other tools lacked: jump, dash, and ask why it is not moving. Jump and dash are the
// same input a page sends (Cuerpo.pulsa), so the server and the simulation decide as for anyone. Taking, dropping and
// throwing already exist: «usar», and «hacer» with cogibles.soltar / cogibles.lanzar. Plugged in with `verbos` (verbos-mcp.ts).
import { T, tr } from "./fuente.ts";
import { porQueNoAvanza } from "../../sim/src/porque.ts";
import type { Motivo } from "../../sim/src/porque.ts";
import { BTN_IMPULSO, BTN_JUMP, STICK_MAX } from "../../sim/src/index.ts";
import { frenteDe } from "./index.ts";
import type { Cuerpo } from "./index.ts";
import { ErrorHerramienta } from "./mcp.ts";
import type { HerramientaMcp, ResultadoMcp } from "./mcp.ts";
import type { PuertaMundo } from "./mcp-mundo.ts";
import { f1 } from "./percepcion.ts";

const RUMBO = { type: "number", minimum: 0, maximum: 360, description: "heading in degrees (0° = +z, 90° = +x, 180° = −z, 270° = −x); without it, where you are facing" } as const;

/** Run `mirar` after each tick of the body until it says it is over, or the time is up. */
function trasPasos(c: Cuerpo, ms: number, mirar: (tick: number) => boolean, senal?: AbortSignal): Promise<void> {
  return new Promise((ok) => {
    let n = 0;
    const fin = () => { quitar(); clearTimeout(t); senal?.removeEventListener("abort", fin); ok(); };
    const t = setTimeout(fin, ms);
    const quitar = c.alPaso(() => { if (mirar(++n)) fin(); });
    senal?.addEventListener("abort", fin, { once: true });
  });
}

const POR_QUE: Readonly<Record<Motivo, string>> = {
  muro: "There is a wall (or a solid taller than a step) right in front.",
  cuesta: "The slope ahead is too steep to climb.",
  congelado: "You are frozen by the world: the body does not respond to walking until it ends.",
  sentado: "You are on a seat: walking or jumping gets you up.",
  nada: "Nothing stops you towards that heading.",
};

function porQue(c: Cuerpo, grados: number): { texto: string; datos: Record<string, unknown> } {
  const f = frenteDe(grados), { sim, modo } = c.s.propia();
  const r = porQueNoAvanza(sim, 0, Math.round(f.x * STICK_MAX), Math.round(f.z * STICK_MAX), modo);
  // the bridge loads no collision models: with a world that has some, «nada» is not certain
  const sinVer = r.motivo === "nada" && [...c.s.features.allState()].some(([, v]) => (v as { colision?: unknown }).colision === "malla");
  const desliza = r.desliza ? T(" Even so you slide sideways along it.") : "";
  return {
    texto: `${tr(POR_QUE[r.motivo])}${r.grados === undefined ? "" : ` (${T("about")} ${r.grados}°)`}${desliza}${sinVer ? T(" Careful: this world has models with their own collision that I cannot see; it could be one of them.") : ""}`,
    datos: { motivo: r.motivo, desliza: r.desliza, grados: Math.round(grados), pendiente: r.grados ?? null, seguro: !sinVer },
  };
}

const ESQUEMA = {
  type: "object", additionalProperties: false, required: ["motivo", "desliza", "grados", "pendiente", "seguro"],
  properties: {
    motivo: { type: "string", enum: ["muro", "cuesta", "congelado", "sentado", "nada"], description: "why you do not move towards that heading" },
    desliza: { type: "boolean", description: "true: straight ahead is closed but you slide sideways" },
    grados: { type: "number", description: "the heading asked about, in degrees" },
    pendiente: { type: ["number", "null"], description: "slope angle in degrees; null if the reason is not «cuesta»" },
    seguro: { type: "boolean", description: "false: there are model collisions this bridge cannot see" },
  },
} as const;

export function herramientasCuerpo(p: PuertaMundo): HerramientaMcp[] {
  const rumbo = (c: Cuerpo, a: Record<string, unknown>) => (typeof a.grados === "number" ? a.grados : c.rumbo().grados);
  const pregunta = async (a: Record<string, unknown>, senal?: AbortSignal): Promise<ResultadoMcp> => { const c = await p.dentro(senal); return porQue(c, rumbo(c, a)); };
  return [
    {
      name: "saltar", annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      description: T("Jump, with the same press as a person (if you are already in the air, it is their second jump). Returns when you land, with how high you went."),
      inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
      ejecutar: async (_a, senal) => {
        const c = await p.dentro(senal), y0 = c.s.selfPosition(1).y;
        let alto = y0, subio = false;
        c.pulsa = { botones: BTN_JUMP };
        await trasPasos(c, 4000, (n) => {
          const q = c.s.selfPosition(1);
          if (q.y > alto) alto = q.y;
          if (!q.grounded) subio = true;
          return subio ? q.grounded : n >= 10;
        }, senal);
        if (alto - y0 < 0.05) throw new ErrorHerramienta("SIN_CONFIRMAR", T`I do not see that it jumped. ${porQue(c, c.rumbo().grados).texto}`);
        return T`I jumped: I rose ${f1(alto - y0)} m and I am now ${f1(c.s.selfPosition(1).y)} m high.`;
      },
    },
    {
      name: "impulsarse", annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      description: T("A person's dash: 6 m at once along the ground towards a heading, stopping before a wall or the edge; then 2 s of wait. Not in the air."),
      inputSchema: { type: "object", properties: { grados: RUMBO }, required: [], additionalProperties: false },
      ejecutar: async (a, senal) => {
        const c = await p.dentro(senal), grados = rumbo(c, a), antes = c.s.predicho();
        let hecho = false;
        c.pulsa = { botones: BTN_IMPULSO, grados };
        // the dash is in the prediction at once; a few more ticks let the server's answer correct it
        await trasPasos(c, 2000, (n) => { hecho ||= antes.imp === 0 && c.s.predicho().imp > 0; return n >= (hecho ? 8 : 4); }, senal);
        const q = c.s.predicho();
        if (!hecho || q.imp === 0) throw new ErrorHerramienta("RECHAZADO_POR_EL_MUNDO", T`There was no dash: ${antes.imp > 0 ? T("it is still recharging") : T("you are in the air, with no room ahead or you cannot now")}. ${porQue(c, grados).texto}`);
        return T`Dash done: now at x ${f1(q.x)} z ${f1(q.z)} (${f1(Math.hypot(q.x - antes.x, q.z - antes.z))} m).`;
      },
    },
    {
      name: "por_que_no_avanzo", annotations: { readOnlyHint: true, openWorldHint: false },
      description: T("Why your body does not move towards a heading: a wall, too steep a slope, frozen, seated or nothing. Moves nothing."),
      inputSchema: { type: "object", properties: { grados: RUMBO }, required: [], additionalProperties: false },
      ejecutar: async (a, senal) => (await pregunta(a, senal)).texto, conDatos: pregunta, outputSchema: ESQUEMA as unknown as HerramientaMcp["outputSchema"],
    },
  ];
}
