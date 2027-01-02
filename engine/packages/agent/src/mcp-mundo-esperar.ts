// mcp-mundo-esperar (A06-M3): the `esperar` tool, the wait for the end of a walk, the world's answer or a call.
import { T, tr } from "./fuente.ts";
import type { Cuerpo, Meta } from "./index.ts";
import { esperarEnElCuerpo, miraLlegada } from "./espera.ts";
import type { FinDeEspera, Hasta, Motivo } from "./espera.ts";
import { f1, limpia, percibirOir, sinMarca } from "./percepcion.ts";
import type { Oida } from "./percepcion.ts";
import { ALCANCE_M } from "./obra.ts";
import { ESPERA_LLAMADA_MAX_S } from "./buzon-llamadas.ts";
import type { BuzonLlamadas, Novedades } from "./buzon-llamadas.ts";
import { ErrorHerramienta } from "./mcp.ts";
import type { ResultadoMcp } from "./mcp.ts";
import { AVISO_DATOS } from "./mcp-esquemas.ts";
import type { Hacia } from "./mcp-mundo-andar.ts";

/** The body's clock, ticks per second. */
export const HZ = 20;

/** What a wait needs of the bridge (PuenteMundo passes itself): no keys, no pass. */
export type PuertaEspera = {
  dentro(senal?: AbortSignal): Promise<Cuerpo>;
  tiene(feature: string): boolean;
  sinLlamar(): string;
  informe(n: Novedades, vacio: string): string;
  avisarAtenta(): void;
  readonly ahora: () => number;
  readonly buzon: BuzonLlamadas;
  readonly oidas: readonly Oida[];
  readonly esperasMundo: Set<(o: Oida) => void>;
  readonly cuerpo: Cuerpo | null;
  readonly parado: boolean;
  readonly final: string | null;
  readonly dormido: Meta;
  readonly hacia: Hacia | null;
  /** Waits in progress, and the last line of the world already handed over. */
  esperando: number; mundoVisto: number;
};

/** `esperar` (A06-M3): come back when the walk ends, the world says something or somebody calls — or say why not. Watched on the body's own ticks (espera.ts). */
export async function esperar(p: PuertaEspera, a: Record<string, unknown>, senal?: AbortSignal): Promise<ResultadoMcp> {
  const hasta = String(a.hasta) as Hasta, c = await p.dentro(senal);
  const segundos = typeof a.segundos === "number" ? a.segundos : ESPERA_LLAMADA_MAX_S;
  const respuesta = (ocurrio: boolean, motivo: Motivo, texto: string, mas: Record<string, unknown> = {}): ResultadoMcp => ({ texto, datos: { hasta, ocurrio, motivo, ...mas } });
  if (hasta === "llamada" && !p.tiene("llamar")) throw new ErrorHerramienta("SIN_LLAMADAS", p.sinLlamar());
  // Every wait in progress gets the same event: each keeps its own copy of what arrives, so one delivering it takes nothing from the others.
  const delMundo = (o: Oida) => o.canal === "mundo" || o.canal === "aviso";
  const lineas = p.oidas.filter((o) => delMundo(o) && o.n > p.mundoVisto);
  const recoger = (o: Oida) => { if (delMundo(o)) lineas.push(o); };
  if (hasta === "mundo") p.esperasMundo.add(recoger);
  const vigia = hasta === "llamada" ? p.buzon.vigia() : null;
  const mira = hasta === "llegada" ? miraLlegada(c)
    : hasta === "mundo" ? () => (lineas.length ? { motivo: "mundo" as const } : null)
    : () => (vigia!.novedades() ? { motivo: "llamada" as const } : null);
  if (hasta === "llamada") p.avisarAtenta();
  p.esperando++;
  let fin: FinDeEspera;
  try { fin = await esperarEnElCuerpo({ cuerpo: c, ticks: segundos * HZ, mira, senal, sigue: () => p.cuerpo === c && !p.parado && !p.final }); }
  finally { p.esperando--; p.esperasMundo.delete(recoger); vigia?.soltar(); }
  if (!fin || senal?.aborted) return { texto: "", datos: {} }; // cancelled: not answered, and nothing is marked as read
  const { motivo } = fin;
  if (motivo === "desconectada") throw new ErrorHerramienta(p.final ? "FUERA_DEL_MUNDO" : "SIN_CONEXION", p.final ? T`I am not in the world: ${p.final}.` : T("I lost the connection to the world while waiting; I retry by myself. Look again in a few seconds."));
  if (motivo === "llamada") {
    p.avisarAtenta();
    const n = vigia!.novedades()!, t = p.ahora(), quien = (x: { nombre: string }) => limpia(sinMarca(x.nombre));
    const r = respuesta(true, motivo, p.informe(n, ""), {
      aviso: tr(AVISO_DATOS),
      llamadas: n.llamadas.map((x) => ({ n: x.n, hace: Math.max(0, Math.round((t - x.ms) / 1000)), nombre: quien(x), modo: x.modo, texto: limpia(x.texto) })),
      cortes: n.cortes.map((x) => ({ n: x.n, nombre: quien(x), hablaba: x.hablaba })),
      entradas: n.entradas.map((x) => ({ n: x.n, nombre: quien(x), ia: x.esIA, distancia: x.distanciaDm / 10 })),
    });
    p.buzon.marcar(n);
    return r;
  }
  if (motivo === "mundo") {
    const r = percibirOir(lineas, 0, null);
    p.mundoVisto = Math.max(p.mundoVisto, lineas.at(-1)!.n);
    return respuesta(true, motivo, [T("The world said:"), ...r.texto.split("\n").slice(1)].join("\n"), { aviso: tr(AVISO_DATOS), lineas: r.datos.lineas }); // no cursor: `oir`'s would skip chat lines
  }
  if (fin.meta && fin.meta === p.dormido) return respuesta(false, "parada", T("I fell asleep (low attention) and stopped following: I stay where I am."));
  const me = c.posicion(), aqui = `x ${f1(me.x)} z ${f1(me.z)}`;
  const faltan = fin.faltan === undefined ? {} : { faltan: Math.round(fin.faltan * 10) / 10 }, a_ = fin.faltan === undefined ? "" : `a ${f1(fin.faltan)} m`;
  if (motivo === "tiempo") {
    const andando = hasta === "llegada" && c.meta ? T` I have not arrived yet: I keep walking from ${aqui}. Call «esperar» again.` : "";
    return respuesta(false, motivo, T`The time ran out (${segundos} s) without ${hasta === "llegada" ? "llegar" : hasta === "mundo" ? T("the world saying anything") : T("anyone calling")}.${andando}`);
  }
  if (motivo === "llegada") {
    const h = p.hacia && p.hacia.meta === fin.meta ? p.hacia : null;
    let nota = "";
    if (h?.cosa) nota = c.s.features.reachable(me.x, me.z, c.s.selfPosition(1).y).some((r) => `${r.feature}/${r.key}` === h.cosa) ? T(" The thing is WITHIN REACH: you can «usar».") : T(" But the thing is NOT within reach from here (another height, or has it moved?): look.");
    if (h?.persona !== undefined) { const g = c.cercanos(ALCANCE_M).find((x) => x.entidad === h.persona); nota = g ? T` That person is now ${f1(g.distancia)} m away.` : T(" But that person is no longer near."); }
    return respuesta(true, motivo, T`You have arrived: you are at ${aqui}.${nota}`, faltan);
  }
  const porque: Record<string, string> = {
    bloqueada: T`I cannot get there: the way is blocked (a wall, an object or a drop is in the way; I walk in a straight line). I am at ${aqui}, ${a_} from the point. Try a point halfway with «ir_a» {x, z} to go round it, or «parar».`,
    parada: T`I have not arrived: I stopped walking at ${aqui}, ${a_} from the point. Call «ir_a» again if you want to go on.`,
    cambiada: T("I did not reach that point: another order («ir_a» or «seguir») changed the way."),
    movido: T`You have been moved (a push or a teleport) and I am not where I was going: I am at ${aqui}, ${a_} from the point. Look around and call «ir_a» (or «parar») again.`,
    perdida: T("I cannot get there: I no longer see the person I was following."),
    sin_destino: T("I am not going anywhere: call «ir_a» or «seguir» first."),
  };
  return respuesta(false, motivo, porque[motivo], faltan);
}
