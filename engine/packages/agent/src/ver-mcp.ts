// `ver` (A10-M2): the same things `mirar` tells this AI, drawn as a top-down PNG plus a numbered legend. Its ONLY input is the data
// of `mirar`, so it cannot show what the text hides. Node only (plano.ts uses node:zlib): plugged in through `mas` by
// tools/mcp-mundo.ts, never part of the neutral bundle.
import { T } from "./fuente.ts";
import { ErrorHerramienta } from "./mcp.ts";
import type { HerramientaMcp } from "./mcp.ts";
import { material } from "./percepcion.ts";
import { dibujarPlano } from "./plano.ts";
import type { Marca } from "./plano.ts";

/** At most one image in this time, per bridge. */
export const VER_MIN_MS = 2000;
/** A bigger PNG is not sent. */
export const VER_PNG_MAX_BYTES = 65_536;
const RADIO_MAX = 40;

export const INSTRUCCIONES_VER = "To see the layout around you, «ver» draws what «mirar» tells you as a map image with numbers.";

type Punto = { x: number; z: number };
type DatosMirar = {
  yo: Punto; rumbo?: Punto;
  objetos?: (Punto & { id: string; modelo: string; nombre: string })[];
  cosas?: (Punto & { clave: string; rol: string; nombre: string })[];
  gente?: (Punto & { entidad: number; ia: boolean; nombre: string })[];
  total?: { cosas?: number; objetos?: number };
};

// Numbers: placed objects from 1, world things from 101, people from 201 (one kind appearing never renumbers another).
const porId = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

/** The map and its legend, from the data of one `mirar`. Names go only in the legend, inside the fence. */
export function verPlano(d: DatosMirar, radio: number): { texto: string; png: Buffer } {
  const marcas: Marca[] = [], lineas: string[] = [];
  const anota = (n: number, tipo: Marca["tipo"], p: Punto, linea: string) => { marcas.push({ n, tipo, x: p.x, z: p.z }); lineas.push(`${n} · ${linea} · x ${p.x} z ${p.z}`); };
  [...(d.objetos ?? [])].sort((a, b) => porId(a.id, b.id)).forEach((o, i) => anota(1 + i, "objeto", o, `${T("object")} ${o.id} · ${o.modelo} · «${o.nombre}»`));
  [...(d.cosas ?? [])].sort((a, b) => porId(a.clave, b.clave)).forEach((c, i) => anota(101 + i, "cosa", c, `${T("thing")} ${c.clave} · ${c.rol} «${c.nombre}»`));
  [...(d.gente ?? [])].sort((a, b) => a.entidad - b.entidad).forEach((g, i) => anota(201 + i, "persona", g, `${T("person")} «${g.nombre}»${g.ia ? " (IA)" : ""}`));
  const faltan = d.total ? T` Not all are drawn: only the closest ones «mirar» lists.` : "";
  const texto = [
    T`Map seen from above, ${radio} m around you: right = +x, down = +z; you are the black arrow in the centre (x ${d.yo.x} z ${d.yo.z}), pointing where you face. Grid and scale bar every ${radio > 20 ? 10 : 5} m, labelled with world coordinates.`,
    T`Green squares = placed objects (1…), orange diamonds = world things (101…), blue discs = people (201…).${faltan}`,
    material(lineas),
  ].join("\n");
  return { texto, png: dibujarPlano({ yo: d.yo, ...(d.rumbo ? { rumbo: d.rumbo } : {}), radio, marcas }) };
}

/** The tool. `mirar` is the bridge's own tool; `ahora` is injectable for tests. */
export function herramientasVer(mirar: () => HerramientaMcp, ahora: () => number = () => performance.now()): HerramientaMcp[] {
  let ultima = -Infinity;
  const ver = async (a: Record<string, unknown>, senal?: AbortSignal) => {
    const antes = ultima, t = ahora(), falta = VER_MIN_MS - (t - antes);
    if (falta > 0) throw new ErrorHerramienta("DEMASIADO_RAPIDO", T`At most one image every ${VER_MIN_MS / 1000} s.`, Math.ceil(falta / 1000));
    ultima = t;
    try {
      const radio = typeof a.radio === "number" ? a.radio : RADIO_MAX;
      // `quieto` (not in mirar's schema, so no client can send it): this look does not count as told for `mirar {cambios: true}`
      const { datos } = await mirar().conDatos!({ radio, quieto: true }, senal);
      const r = verPlano(datos as DatosMirar, radio);
      if (r.png.length > VER_PNG_MAX_BYTES) throw new ErrorHerramienta("FALLO_INTERNO", T`The image is too big to send.`);
      return { texto: r.texto, png: r.png.toString("base64") };
    } catch (e) { ultima = antes; throw e; } // a look that gave no image does not count
  };
  return [{
    name: "ver",
    description: T`A picture (PNG) of what is around you, seen from above, to place things and find your way: the same people, world things and objects «mirar» tells you, each with a number that the text explains. One every ${VER_MIN_MS / 1000} s.`,
    inputSchema: { type: "object", properties: { radio: { type: "number", description: T`metres from you to the edge of the map, 5–${RADIO_MAX} (default ${RADIO_MAX})`, minimum: 5, maximum: RADIO_MAX } }, required: [], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
    ejecutar: async (a, senal) => (await ver(a, senal)).texto,
    conImagen: ver,
  }];
}
