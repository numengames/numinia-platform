// A07-M2: one table of every file the engine reads in a world's entorno/ (its version and the keys it knows), checked in one
// place. A name, a `schema` or a key that is not here is SAID (file, path, the nearest known word), never rejected: what loads today
// loads the same. A new file read by a piece goes here too (test/formatos.test.ts fails otherwise).
import { quisisteDecir } from "../packages/core/src/index.ts";
import { FUNCIONES } from "./funciones/feature.ts";

/** `true` = whatever is inside is the reader's business. An object = the known keys; on a list it describes each entry. */
export type Claves = true | { readonly [clave: string]: Claves };
export type Formato = { esquema: string; claves: { readonly [clave: string]: Claves } };
export type AvisoFormato = { fichero: string; ruta: string; motivo: string };

/** Accepted at every level: notes for whoever edits the file. */
const NOTAS = ["schema", "$schema", "notas", "nota", "_doc"];
export const AVISOS_MAX = 20;

const k = (claves: string, dentro: Record<string, Claves> = {}): { [c: string]: Claves } => ({ ...Object.fromEntries(claves.split(" ").filter(Boolean).map((c) => [c, true as const])), ...dentro });
const f = (nombre: string, claves: { [c: string]: Claves }): [string, Formato] => [`${nombre}.json`, { esquema: `numinia-engine/${nombre === "avatares" ? "avatares-mundo" : nombre === "interfaz" ? "interfaz-mundo" : nombre === "sonidos" ? "sonidos-mundo" : nombre}@1`, claves }];
const SITIO = "id x y z";
const RECEPTOR = k("accion objeto lado x y z mision paso enlace sonido sitio tamano aspecto espera");

export const FORMATOS: ReadonlyMap<string, Formato> = new Map([
  f("altavoces", k("activa", { altavoces: k(`${SITIO} nombre pista titulo credito radio ambiente bucle volumen sonando`) })),
  f("ancestros", k("", { hologramas: k(`${SITIO} nombre rumbo radio`), muros: k("id x0 z0 x1 z1 y0 y1") })),
  f("asientos", k("activa", { sitios: k(`${SITIO} mira etiqueta dibujo`) })),
  f("aspectos", k("activa", { aspectos: k("id nombre"), armarios: k(`${SITIO} radio etiqueta aspectos`), zonas: k(`${SITIO} radio etiqueta aspecto segundos`) })),
  f("avatares", k("", { avatares: k("id nombre sha256 licencia credito triangulos miniatura porDefecto") })),
  f("baculos", k("activa cantidad", { sitios: k("x y z") })),
  f("burbujas", k("activa", { burbujas: k(`${SITIO} radio modo etiqueta`) })),
  f("capsulas", k("activa porPersona")),
  f("claves", k("", { claves: k("id pregunta hash") })),
  f("contadores", k("activa", { contadores: k(`${SITIO} nombre tipo radio segundos inicio tope donde evento manda variante`) })),
  f("dados", k("activa", { torres: k(`${SITIO} nombre radio dados`, { bandeja: k("dx dz alto ancho fondo") }) })),
  f("canasta", k("", { sitios: k(`${SITIO} nombre radio rumbo remoto`) })),
  f("dardos", k("", { sitios: k(`${SITIO} nombre radio rumbo remoto duelo equipos rondas`), enlace: k("servidor diana nombre") })),
  f("derribado", k("activa muerteSegura tiempoS", { reaparicion: k("x y z") })),
  f("disparadores", k("activa", { disparadores: k(`${SITIO} nombre tipo senal radio frase cooldown un_solo_uso bloqueada activa invisible`, { receptores: RECEPTOR, al_salir: RECEPTOR }) })),
  f("elementos", k("activa", { elementos: k(`${SITIO} tipo giro alto ancho largo color intensidad tamano nombre quien`) })),
  f("entorno", k("preset hitos rejilla tema vuelo aparicionFoto caminosColor sueloMinimo pvp reactivo", {
    cielo: k("tipo arriba horizonte imagen turbidez nubes"), sol: k("sigueAlReal altura rumbo intensidad color"), luz: k("hdr ambiente cielo suelo ambienteSinHdr relieve"),
    niebla: k("cerca lejos color delCielo"), viento: k("rumbo fuerza"), suelo: k("tipo color escala forma radio"), agua: k("nivel", { zonas: k("x z ancho largo") }), tono: k("curva exposicion"), mapa: k("corte"),
    hora: k("valor mueveElSol cicloMinutos"), aparicion: k("x y z radio giro"), camara: k("inicio distanciaMax"), movimiento: k("andar correr fov"),
    caminos: k("desde hasta"), vuelta: k("x y z siempre"), zonasPvp: k("id x z radio pvp"),
  })),
  f("espacio-base", k("activa semilla objeto agentes")),
  f("espacios", k("activa cosas", { espacios: k(`${SITIO} nombre radio tope`) })),
  f("espejo", k("activa funciones fuente acciones documentos guia embed", { zonas: k("id nombre centro ancho fondo alto tipos luz cartel") })),
  f("fauna", k("especies")),
  f("funciones", k(FUNCIONES.join(" "))), // one switch per function of the Funcionalidades tab
  f("interacciones", k("manos", { puertas: k(`${SITIO} nombre ry ancho alto radio cierraEn abierta`), botones: k(`${SITIO} nombre radio puerta`), cosas: k(`${SITIO} nombre modelo escala radio manos`) })),
  f("interfaz", k("marcos ocultos paneles vr")),
  f("jetpacks", k("activa", { sitios: k(`${SITIO} etiqueta`) })),
  f("lecturas", k("activa", { lecturas: k(`${SITIO} radio titulo senal`, { paginas: k("titulo texto") }) })),
  f("lucha", k("", { criaturas: k(`${SITIO} especie nombre armadura fija`) })),
  f("movedores", k("activa", { movedores: k(`${SITIO} nombre tipo modelo radio px py pz prx pry prz ax ay az bx by bz arx ary arz brx bry brz sx sy sz a b entre ciclo duracion espera empiezaEn evento`) })),
  f("naturaleza", k("activa semilla tamano plaza densidad estanque paleta estacion fauna")),
  f("pesca", k("ar", { sitios: k(`${SITIO} nombre radio`), peces: k("id nombre rareza peso cm color fuerza heft aguante arrancadas") })),
  f("sucesos", k("activa", { sucesos: k(`${SITIO} nombre radio anuncio aviso ayuda ayudaMax duracion empieza final siguiente recompensa peso`) })),
  f("trampolines", k("activa", { plataformas: k(`${SITIO} radio altura empuje dx dz losa etiqueta`) })),
  f("trepar", k("activa")),
  f("videos", k("activa hosts", { pantallas: k(`${SITIO} titulo proveedor ref poster senal ry ancho alto alcance_m`) })),
  f("misiones", k("todas_al_entrar recomendada")),
  f("voltereta", k("activa")),
  f("voz-ia", k("activa")),
  f("web", k("activa dominios", { pantallas: k(`${SITIO} url titulo texto ry ancho alto`) })),
  // Files whose root is a list: the keys describe each entry.
  f("camaras", k("nombre desde hacia fov", { pantallas: k("en ancho giro") })),
  f("conjuntos", k("id desplazar", { piezas: k("id valor"), reglas: k("tipo evento id accion ms espera"), listas: k("id inicio bucle", { pistas: k("archivo duracion") }) })),
  f("experimentos", k("id iniciar pausar reiniciar cerrar duracion", { piezas: k("id base activo"), movedores: k("id base activo") })),
  f("leyes", k("gravedad ritmo hora ciclo exposicion ambiente sueloEscala anomalia iniciar restaurar", { zonas: k("x z ancho fondo gravedad ritmo hora ciclo exposicion ambiente sueloEscala anomalia iniciar restaurar") })),
  f("listas-video", k("id inicio bucle", { pistas: k("archivo duracion") })),
  f("logros", k("id accion es en cual")),
  f("mandos-video", k("tipo evento id accion ms espera")),
  f("sonido-cues", k("", { cues: k("id evento cuando sonido oyen pendiente") })),
  f("sonidos", k("", { sonidos: k("id bus prioridad cooldown_ms texto sha256 bytes duracion_s bucle respaldo_sha256", { procedencia: k("licencia autor fuente") }) })),
]);

const corto = (s: string) => s.slice(0, 40);

/** What the table says about one parsed file of entorno/. Never throws, never changes what is read. */
export function revisarFormato(fichero: string, json: unknown): AvisoFormato[] {
  const formato = FORMATOS.get(fichero);
  if (!formato) return [{ fichero, ruta: "", motivo: `the engine reads no file of this name (ignored)${quisisteDecir(fichero, [...FORMATOS.keys()], true) || ": check the name"}` }];
  const out: AvisoFormato[] = [];
  const mira = (v: unknown, claves: Claves, ruta: string): void => {
    if (claves === true || out.length > AVISOS_MAX) return;
    if (Array.isArray(v)) { v.forEach((e, i) => mira(e, claves, `${ruta}[${i}]`)); return; }
    if (!v || typeof v !== "object") return;
    for (const [c, dentro] of Object.entries(v)) {
      const en = ruta ? `${ruta}.${corto(c)}` : corto(c);
      if (Object.hasOwn(claves, c)) mira(dentro, claves[c], en);
      else if (!NOTAS.includes(c)) out.push({ fichero, ruta: en, motivo: `the engine reads no such key (ignored)${quisisteDecir(c, Object.keys(claves), true) || ": check the name"}` });
    }
  };
  const esquema = (json as { schema?: unknown } | null | undefined)?.schema;
  if (esquema !== undefined && esquema !== formato.esquema) out.push({ fichero, ruta: "schema", motivo: `the engine knows "${formato.esquema}", got ${corto(JSON.stringify(esquema))}` });
  mira(json, formato.claves, "");
  return out;
}

/** The start's lines, at most AVISOS_MAX. `leer` gives the parsed file, or undefined when it cannot (its reader says why). */
export function lineasDeFormato(ficheros: readonly string[], leer: (fichero: string) => unknown): string[] {
  const avisos = ficheros.filter((n) => n.endsWith(".json")).sort().flatMap((n) => revisarFormato(n, leer(n)));
  const lineas = avisos.slice(0, AVISOS_MAX).map((a) => `[formato] entorno/${a.fichero}${a.ruta ? `: ${a.ruta}` : ""}: ${a.motivo}`);
  if (avisos.length > AVISOS_MAX) lineas.push(`[formato] … and ${avisos.length - AVISOS_MAX} more (npx numinia check <world folder> checks the whole world)`);
  return lineas;
}
