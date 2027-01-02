// What the parts of one mounted map are handed: the page's side (`HostMapa`) and the state they share and change.
import type { Marcador } from "../../packages/client/src/mapa.ts";
import type { ImagenCenital, Huella } from "../../packages/render/src/index.ts";

export type Vec = { x: number; z: number };
export type Ficha = { feature: string; key: string; role: string; name: string; description?: string; at?: Vec };
export type HostMapa = {
  session: { entity: number; selfPosition(alpha: number): Vec; remotePositions(): { id: number; x: number; z: number }[]; features: { cards(): Ficha[]; stateVersion?: number; catalog?: unknown }; who: { id: string; nombre: string } | null };
  view: {
    power: { mobile: boolean };
    vr: { active: boolean; menu?: { abierto: boolean; vista: string } }; ar: { state: string };
    beacon(x: number, z: number, text: string, ms: number): void;
    waypoint?(x: number, z: number, text: string): number; dropWaypoint?(id: number): void;
    cenital?(o?: { px?: number; incluir?: Vec; modo?: "gpu" | "huellas"; corte?: number }): Promise<ImagenCenital>;
    huellas?(): Huella[]; cenitalVersion?(): number;
    /** U14: the height (m) where the world's maps are cut (entorno `mapa.corte`); 0 = not cut. */
    mapaCorte?(): number;
    cam?: { yaw?(): number };
  };
  /** Handed over by the page, read at each use: the optional contracts of other pieces (misiones, chat, ia). */
  otros(): Record<string, any>;
  /** U27 (MVL1): go to a marked site of the map (features/teletransporte): omitted = no «Ir» button (this world's page did not wire it). */
  teletransporte?: { activo(): boolean; ir(x: number, z: number, nombre: string): void | { ok: true } | { ok: false; why: string } };
  /** MIS-257: walk by yourself to a point on the ground (packages/client/src/ir-andando.ts; the page feeds the stick). Omitted = no «Ir» that walks. */
  andar?: { ir(d: { x: number; z: number; nombre: string }): { ok: true } | { ok: false; motivo: "ya-estas" | "lejos" | "invalido" }; parar(): void; activo(): boolean };
  /** C2: called after «Ir» sent the trip, with what you went to (the page selects it in the builder, opens its card…). */
  alIr?(donde: { id: string; nombre: string; x: number; z: number }): void;
  /** MIS-240: edit what you picked. `puedeEditar` says whether it is an object you may build on (then the detail shows «Editar»);
   * `alEditar` opens the builder on it and returns whether it did (then the big map closes so you see it). Omitted = no button. */
  puedeEditar?(donde: { id: string; nombre: string; x: number; z: number }): boolean;
  alEditar?(donde: { id: string; nombre: string; x: number; z: number }): boolean;
  /** Map v2: what the world declares for its map (ficha.json `mapa`, served by /status): its points of interest and which characters are decoration. The raw `mapa` object (the server validated it; leerMapa reads it again, never trusting the wire). Omitted = no points: the map shows the doors, people and quests only. */
  mundo?: unknown;
  /** ia-visible S8: the marker picked is an AI in the world; the page opens its card (gente.tarjeta). Omitted = the map only shows its detail. */
  alAgente?(quien: number): void;
};

export type Punto = { id: string; nombre: string; x: number; z: number };
export type Elegido = Punto & { tipo: string; detalle?: string };
export type Destino = Punto & { baliza: number; lejos: boolean };
/** The painted bitmap of the whole zone, placed in the world like the picture it was painted from. */
export type CapaMini = ImagenCenital & { canvas: HTMLCanvasElement };

export type EstadoMapa = {
  yo: Vec | null; yawYo: number;
  /** `todos` = every marker the sources gave; `ultimos` = what the layers let show (all the maps and the list read it). */
  ultimos: Marcador[]; todos: Marcador[];
  /** The world's declared points of interest, named in the person's language. */
  puntos: Marcador[];
  destino: Destino | null; elegido: Elegido | null;
  /** The numbered labels can sit beside a crowded point. Hit the label, travel to its real position. */
  pasos: { m: Marcador; px: number; py: number; ancho: number; alto: number }[];
  /** The point under the pointer or focused in the list. */
  sobre: string;
  huellas: Huella[]; huellasBajas: Huella[]; corte: number;
  imagen: ImagenCenital | null; imagenV: number; imagenT: number; imagenes: number; capaMini: CapaMini | null;
  /** When the list and the minimap's text twin were last written (-Infinity = write at the next look). */
  listaT: number; textoT: number;
  /** Counts by kind at the last draw of each map. */
  dibujado: { mini: Record<string, number>; grande: Record<string, number> };
};

export const estadoInicial = (): EstadoMapa => ({
  yo: null, yawYo: 0, ultimos: [], todos: [], puntos: [], destino: null, elegido: null, pasos: [], sobre: "",
  huellas: [], huellasBajas: [], corte: 0, imagen: null, imagenV: NaN, imagenT: -Infinity, imagenes: 0, capaMini: null,
  listaT: -Infinity, textoT: -Infinity, dibujado: { mini: {}, grande: {} },
});
