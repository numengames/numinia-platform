// mcp-mundo-obra: the bridge's build tools (colocar, mover, borrar, deshacer), through its door: the brakes, the one queue and
// the checks made right before each send.
import { T } from "./fuente.ts";
import { ErrorHerramienta } from "./mcp.ts";
import type { HerramientaMcp } from "./mcp.ts";
import type { CodigoError } from "./errores.ts";
import { ALCANCE_M, ALTURA_MAX, ESCALA_MAX, ESCALA_MIN, MOTIVO } from "./obra.ts";
import type { AccionObra, Modelo3D } from "./obra.ts";
import { f1 } from "./percepcion.ts";
import { num, obj } from "./mcp-mundo-esquema.ts";
import type { PuertaMundo } from "./mcp-mundo.ts";
import { limpia, montar } from "./percepcion.ts";

/** The code of a build that did not happen, from obra's reason (anything else is the world's own words). */
function codigoDeObra(motivo: string | undefined): CodigoError {
  if (motivo === MOTIVO.pendiente) return "RESPUESTA_PENDIENTE";
  if (motivo === MOTIVO.sinPregunta) return "RESPUESTA_PERDIDA";
  if (motivo === MOTIVO.sinRespuesta) return "SIN_CONFIRMAR";
  if (motivo === MOTIVO.noVeo) return "NO_VEO_OBJETO";
  if (motivo === MOTIVO.modelo) return "MODELO_DESCONOCIDO";
  if (motivo === MOTIVO.lejos) return "DEMASIADO_LEJOS";
  if (motivo === MOTIVO.numeros) return "ARGUMENTOS";
  return "RECHAZADO_POR_EL_MUNDO";
}

/** One build call at a time (the world answers each in order). */
function construir(p: PuertaMundo, reintentoS: () => number, accion: AccionObra, e: Record<string, unknown>, senal?: AbortSignal): Promise<string> {
  const freno = p.freno();
  if (freno) return Promise.reject(freno);
  return p.enFila(async () => {
    await p.dentro(senal);
    await p.obra()?.esperarPaso();
    await p.obra()?.preguntarPorLaPerdida();
    await p.dentro(senal); // the connection, the attention and the permission can change in those waits: checked now, with no other wait before the send
    const obra = p.obra();
    if (!obra) throw new ErrorHerramienta("SIN_CONEXION", T("The connection to the world has just dropped; I retry by myself."), Math.max(1, reintentoS()));
    const dormida = p.dormida();
    if (dormida) throw dormida;
    if (!p.puedeConstruir()) throw new ErrorHerramienta("SIN_PERMISO", T("This world does not let me build now: its owner opens it with /construir todos, or gives me a role that builds."));
    const r = await obra.hacer(accion, e, senal);
    if (!r.ok) { // with an id, «colocar» did place the object and only its size is missing
      const codigo = r.id ? "PUESTO_SIN_ESCALA" : r.anterior !== undefined ? "RESPUESTA_PENDIENTE" : codigoDeObra(r.motivo);
      const extra = r.id ? T` The object was placed all the same, without that size: it is object ${r.id}.` : "";
      // the world's own words can name a person or a thing: they go in the fence; the reasons written here do not need it
      const delMundo = r.motivo !== undefined && r.anterior === undefined && !(Object.values(MOTIVO) as string[]).includes(r.motivo);
      throw new ErrorHerramienta(codigo, delMundo ? montar(T`I could not ${accion}. The world's reason is below.${extra}`, [limpia(r.motivo!, 220)])
        : T`I could not ${accion}: ${r.motivo ?? T("the world did not allow it")}.${extra}`);
    }
    return r.id ?? "";
  });
}

/** The four build tools; `reintentoS` is how long the bridge is waiting before it reconnects. */
export function herramientasObra(p: PuertaMundo, biblioteca: readonly Modelo3D[], reintentoS: () => number): HerramientaMcp[] {
  const idObjeto = { type: "string", maxLength: 16, description: T("The id of the placed object in mirar → objetos[].id. Do not use modelos[].id or the name.") };
  const escala = {
    escala: num(T`same size on the three axes, ${ESCALA_MIN}–${ESCALA_MAX} (1 = the model's)`, ESCALA_MIN, ESCALA_MAX),
    escala_x: num(T`width, ${ESCALA_MIN}–${ESCALA_MAX} (beats «escala»)`, ESCALA_MIN, ESCALA_MAX), escala_y: num(`alto, ${ESCALA_MIN}–${ESCALA_MAX}`, ESCALA_MIN, ESCALA_MAX), escala_z: num(`fondo, ${ESCALA_MIN}–${ESCALA_MAX}`, ESCALA_MIN, ESCALA_MAX),
  };
  const ejes = (a: Record<string, unknown>) => ({ ...a, escala_x: a.escala_x ?? a.escala, escala_y: a.escala_y ?? a.escala, escala_z: a.escala_z ?? a.escala });
  const donde = (id: string) => {
    const v = p.cuerpo()?.s.features.stateOf("objetos").get(id);
    return v ? T`at x ${f1(Number(v.x))} y ${f1(Number(v.y))} z ${f1(Number(v.z))}, turn ${f1(Number(v.ry))}°, scale ${f1(Number(v.sx))}×${f1(Number(v.sy))}×${f1(Number(v.sz))}` : "";
  };
  return [
  {
    name: "colocar", description: T`Put a new object in the world, less than ${ALCANCE_M} m from you. Models: the ones «mirar» lists. Returns its id.`,
    inputSchema: obj({
      modelo: { type: "string", enum: biblioteca.map((m) => m.id), description: T("the library model") },
      x: num("metros"), z: num("metros"), y: num(T`height of its base, 0–${ALTURA_MAX} (0 = on the ground)`, 0, ALTURA_MAX), giro: num(T("degrees around the vertical axis, -180–180"), -180, 180),
      ...escala, nombre: { type: "string", description: T("short name (screen reader users hear it), or nothing if it is decoration"), maxLength: 40 },
    }, ["modelo", "x", "z"]),
    ejecutar: async (a, senal) => { const id = await construir(p, reintentoS, "colocar", ejes(a), senal); return T`Placed: object ${id} ${donde(id)}.`; },
  },
  {
    name: "mover", description: T("Change the place, height, turn or size of an object (by its id). What you do not say stays as it is."),
    inputSchema: obj({ id: idObjeto, x: num("metros"), y: num(T`height of its base, 0–${ALTURA_MAX}`, 0, ALTURA_MAX), z: num("metros"), giro: num("grados, -180–180", -180, 180), ...escala }, ["id"]),
    ejecutar: async (a, senal) => { await construir(p, reintentoS, "mover", ejes(a), senal); return T`Moved: object ${String(a.id)} ${donde(String(a.id))}.`; },
  },
  {
    name: "borrar", description: T("Remove an object from the world (by its id)."),
    inputSchema: obj({ id: idObjeto }, ["id"]),
    ejecutar: async (a, senal) => { await construir(p, reintentoS, "borrar", a, senal); return T`Removed: object ${String(a.id)}.`; },
  },
  {
    name: "deshacer", description: T("Undo your last change in the world."),
    inputSchema: obj({}),
    ejecutar: async (_a, senal) => { const id = await construir(p, reintentoS, "deshacer", {}, senal); return T`Your last change is undone${id ? ` (objeto ${id})` : ""}.`; },
  },
  ];
}
