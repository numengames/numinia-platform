// canasta — server part (wave mode). The server owns the wave (60 s), where every ball lands and
// what it scores. The page sends what the player chose (throw strength + lateral deviation); the server
// bends it: a throw weaker than FUERZA_IDEAL drops, a harder one climbs a little and scatters more, and
// a hand tremor whose direction comes from a hash of the tick the throw arrived on (and who threw, and
// which ball) moves it inside a small disc. No Math.random: the same throws on the same ticks land on
// the same spots (tests pin it). Clean shot +3, rim/backboard +2, miss 0.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { apagadaEn } from "../interruptor.ts"; // the world's switch
import { instalarColocar } from "../colocar.ts";
import type { Ganchos } from "../ganchos-capsulas.ts";
import { vigilarPermiso } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { canasta, CERCA_M, TURNO_INACTIVO_S, OLEADA_S, zonaDe, LIMPIA, TIROS_MAX, TIROS_TOTAL_MAX, PUNTOS_TOTAL_MAX } from "./feature.ts";
import { HZ, azarDe, aterrizaje, entra, puntuar, textoDe, rumboHaciaElCentro } from "./oleada.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { capsulasPuestas, ganchosDelMundo } from "../ganchos-capsulas.ts";

/** How far past its throwing radius a player may step before the wave closes (m). */
const LEJOS_M = 3;

export type Sitio = {
  id: string;
  nombre: string;
  x: number;
  z: number;
  y?: number;
  radio?: number;
  rumbo?: number;
  remoto?: boolean;
};

/** A world without its own canasta.json has no hoop: updating the engine never drops one into a world that did not ask for it. */
export const SITIOS_DEFECTO: Sitio[] = [];

type Oleada = {
  sitio: string;
  tiros: number;
  puntos: number;
  inicio: number; // tick when the wave started
  ultimo: number; // tick of the last shot
  remoto: boolean;
};
type Marcador = { tiros: number; puntos: number; mejorOleada: number; record: number };

const enMundo: WorldPart = {
  files: ["canasta.json", "capsulas.json"],
  load: (w) => {
    const crudo = w.read("canasta.json") as { sitios?: unknown } | null | undefined, sitios = crudo?.sitios;
    if (crudo !== undefined && !Array.isArray(sitios)) w.log(`[mundo] canasta.json no tiene una lista "sitios" (no hay canastas): ${JSON.stringify(crudo).slice(0, 160)}`);
    const conCapsulas = capsulasPuestas(w.read("capsulas.json")); // the box hands this piece its kit, so it is rebuilt whenever the box can be on
    return Array.isArray(sitios) || w.io.escribir || conCapsulas ? crearCanasta({ sitios: Array.isArray(sitios) ? sitios as Sitio[] : undefined, io: w.io, ganchos: ganchosDelMundo(w), idioma: w.language }) : w.language !== undefined && w.language !== "es" ? crearCanasta({ idioma: w.language }) : undefined;
  },
};
export const crearCanasta = (opts: {
  sitios?: Sitio[];
  io?: EntornoMundo;
  alturaSuelo?: (x: number, z: number) => number | undefined;
  /** The world's box of capsules: the hoop is a capsule kit («canasta») */
  ganchos?: Ganchos;
  /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma?: string;
} = {}) => serverPart(canasta, (api: ServerApi) => {
  const tx = (es: string, en: string): string => (opts.idioma === undefined || opts.idioma === "es" ? es : en); // refusals follow the WORLD's language (omitted = Spanish, unknown = English)
  const oleadas = new Map<number, Oleada>();
  const sitios = new Map<string, Sitio>();

  // A `remoto` hoop is known to EVERYBODY (the state entry has no `at`);
  // the others only to who is near (ALCANCE_M).
  const donde = (s: Sitio): { at: { x: number; z: number } } | undefined =>
    s.remoto === true ? undefined : { at: { x: s.x, z: s.z } };

  // Load hoops: a world's canasta.json or the house default
  const lista = (opts.sitios ?? SITIOS_DEFECTO).filter((s) => {
    const vale = /^[a-z0-9-]{1,16}$/.test(String(s?.id)) && Number.isFinite(s?.x) && Number.isFinite(s?.z);
    if (!vale) api.log(`canasta: una canasta no vale (id de 1 a 16 de a-z, 0-9 y guion; x y z en metros) y no se pone: ${JSON.stringify(s).slice(0, 120)}`);
    return vale;
  });
  for (const s of lista) {
    const rumbo = Number.isFinite(s.rumbo)
      ? Math.max(-180, Math.min(180, Number(s.rumbo)))
      : rumboHaciaElCentro(s.x, s.z);
    const v: Msg = {
      nombre: String(s.nombre || "Canasta arcade").slice(0, 60),
      x: s.x,
      y: s.y ?? 0,
      z: s.z,
      radio: s.radio ?? 3.5,
      rumbo,
      ocupado: false,
      remoto: s.remoto === true,
    };
    if (api.state.set(s.id, v, donde(s))) sitios.set(s.id, s);
    else api.log(`canasta: la canasta «${s.id}» no cabe en el esquema y no se pone`);
  }
  api.log(`canasta: ${sitios.size} canasta(s)`);
  vigilarPermiso(api);

  const rechazar = (e: number, motivo: string) => {
    api.emit("rechazado", { motivo }, { to: e });
  };

  // The world's switch
  const apagada = () => apagadaEn(api, "canasta");
  const SI_APAGADA = tx("La canasta está apagada en este mundo.", "The hoop is switched off in this world.");
  const encendido = (f: (e: number, m: Msg) => void) => (e: number, m: Msg): void => {
    if (apagada()) rechazar(e, SI_APAGADA);
    else f(e, m);
  };

  // When the switch goes off, close all waves
  const cerrarTodo = (): void => {
    for (const e of [...oleadas.keys()]) terminar(e, "inactivo");
  };
  api.listen("funciones", "cambiada", (m) => { if (m.funcion === "canasta" && apagada()) cerrarTodo(); });

  // colocar: whoever may switch pieces on says where the hoop goes (a new one, or moving one); the server checks the spot and saves canasta.json
  instalarColocar<Sitio>(api, {
    pieza: "canasta", idioma: opts.idioma, cosaEn: "the hoop", cosa: "la canasta", nombreNuevo: "Canasta arcade", idBase: "canasta", fichero: "canasta.json", esquema: "numinia-engine/canasta@1", io: opts.io, sitios, conCara: true, alturaSuelo: opts.alturaSuelo,
    crear: (id, x, z, y, rumbo) => ({ id, nombre: "Canasta arcade", x, z, y, radio: 4.5, ...(rumbo !== undefined ? { rumbo } : {}) }),
    publicar: (s) => {
      const rumbo = Number.isFinite(s.rumbo) ? Math.max(-180, Math.min(180, Number(s.rumbo))) : rumboHaciaElCentro(s.x, s.z);
      const antes = api.state.get(s.id), v: Msg = { nombre: String(s.nombre || "Canasta arcade").slice(0, 60), x: s.x, y: s.y ?? 0, z: s.z, radio: s.radio ?? 4.5, rumbo, ocupado: false, remoto: s.remoto === true, ...(antes ? { ocupado: antes.ocupado === true } : {}) };
      return api.state.set(s.id, v, donde(s));
    },
    apagada, textoApagada: SI_APAGADA,
    ganchos: opts.ganchos, kit: "canasta",
    // folding a capsule hoop ends the wave on THIS hoop
    alPlegar: (s) => { for (const [e, o] of [...oleadas]) if (o.sitio === s.id) terminar(e, "inactivo"); },
  }, lista);

  const poner = (id: string, cambio: Msg) => {
    const v = api.state.get(id);
    const s = sitios.get(id);
    if (v && s) api.state.set(id, { ...v, ...cambio }, donde(s));
  };
  const ocupar = (id: string, si: boolean) => poner(id, { ocupado: si });

  /** Send an event to whoever is near the hoop and, directly, to each of `quienes` that is farther. */
  const difundir = (ev: string, msg: Msg, s: Sitio, quienes: number[] = []): void => {
    api.emit(ev, msg, { near: { x: s.x, z: s.z }, radius: CERCA_M });
    for (const q of quienes) {
      const p = api.position(q);
      if (p && Math.hypot(p.x - s.x, p.z - s.z) > CERCA_M) api.emit(ev, msg, { to: q });
    }
  };

  const leerMarcador = (e: number): Marcador => {
    const w = api.who(e);
    const d = w ? (api.store.get(`c:${w.id}`) as Partial<Marcador> | undefined) : undefined;
    return {
      tiros: Math.min(d?.tiros ?? 0, TIROS_TOTAL_MAX),
      puntos: Math.min(d?.puntos ?? 0, PUNTOS_TOTAL_MAX),
      mejorOleada: Math.min(d?.mejorOleada ?? 0, TIROS_MAX * LIMPIA),
      record: Math.min(d?.record ?? 0, TIROS_MAX * LIMPIA),
    };
  };
  const marcador = (e: number) => {
    api.emit("marcador", leerMarcador(e), { to: e });
  };
  const guardar = (e: number, f: (m: Marcador) => void): void => {
    const w = api.who(e);
    if (!w) return;
    const m = leerMarcador(e);
    f(m);
    api.store.set(`c:${w.id}`, m);
  };

  /** Close e's wave: the wave's total is kept, `fin` goes out. */
  const terminar = (e: number, razon: "tiempo" | "salir" | "inactivo" | "alejar"): void => {
    const o = oleadas.get(e);
    if (!o) return;
    oleadas.delete(e);
    ocupar(o.sitio, false);

    const prevRecord = leerMarcador(e).record;
    const esRecord = o.puntos > prevRecord;

    guardar(e, (m) => {
      m.mejorOleada = Math.max(m.mejorOleada, o.puntos);
      if (esRecord) m.record = o.puntos;
    });

    const s = sitios.get(o.sitio)!;
    const textoFin = esRecord
      ? `¡FIN · ${o.puntos} PUNTOS · RÉCORD!`
      : `FIN · ${o.puntos} PUNTOS`;
    const fin = { quien: e, sitio: o.sitio, tiros: o.tiros, puntos: o.puntos, record: esRecord, texto: textoFin };
    difundir("fin", fin, s, [e]);
    marcador(e);
  };

  // Tick handler: check wave timeouts
  const tick = (): void => {
    const ahora = api.tick();
    for (const [e, o] of oleadas) {
      const transcurrido = (ahora - o.inicio) / HZ;
      const sinActividad = (ahora - o.ultimo) / HZ;

      // Walked away from the machine (a wave started at the hoop; a remote one has no place to leave)
      const s = sitios.get(o.sitio), p = api.position(e);
      if (!o.remoto && s && p && Math.hypot(p.x - s.x, p.z - s.z) > (s.radio ?? 3.5) + LEJOS_M) { terminar(e, "alejar"); continue; }

      // Wave time is up
      if (transcurrido >= OLEADA_S) {
        terminar(e, "tiempo");
        continue;
      }

      // Inactivity timeout
      if (sinActividad >= TURNO_INACTIVO_S) {
        terminar(e, "inactivo");
        continue;
      }

      // Send time updates (every 10 s, and every second in the last 10)
      const segundos = Math.ceil(OLEADA_S - transcurrido);
      const segundosAntes = Math.ceil(OLEADA_S - (ahora - 1 - o.inicio) / HZ);
      if (segundos !== segundosAntes && (segundos % 10 === 0 || segundos <= 10)) {
        api.emit("tiempo", { sitio: o.sitio, segundos }, { to: e });
      }
    }
  };

  // Intent handlers
  api.on("jugar", encendido((e, m) => {
    const sitioId = String(m.sitio ?? "");
    const s = sitios.get(sitioId);
    if (!s) {
      rechazar(e, tx("Esa canasta no existe.", "There is no such hoop."));
      return;
    }

    // Check if already playing
    if (oleadas.has(e)) {
      rechazar(e, tx("Ya estás jugando una oleada.", "You are already playing a wave."));
      return;
    }

    // Check if hoop is occupied
    const v = api.state.get(sitioId);
    if (v?.ocupado) {
      rechazar(e, tx("La canasta está ocupada.", "The hoop is taken."));
      return;
    }

    // Check distance (unless remote)
    const desde = m.desde ?? "sitio";
    if (desde === "sitio") {
      const p = api.position(e);
      if (!p || Math.hypot(p.x - s.x, p.z - s.z) > (s.radio ?? 3.5) + 1.5) {
        rechazar(e, tx("Estás demasiado lejos de la canasta.", "You are too far from the hoop."));
        return;
      }
    } else if (!s.remoto) {
      rechazar(e, tx("Esta canasta no admite jugar desde lejos.", "This hoop cannot be played from far away."));
      return;
    }

    // Start the wave
    const ahora = api.tick();
    ocupar(sitioId, true);
    oleadas.set(e, {
      sitio: sitioId,
      tiros: 0,
      puntos: 0,
      inicio: ahora,
      ultimo: ahora,
      remoto: desde !== "sitio",
    });

    api.emit("oleada", { sitio: sitioId, tiempo: OLEADA_S }, { to: e });
    marcador(e);
  }));

  api.on("lanzar", encendido((e, m) => {
    let o = oleadas.get(e);
    if (!o) {
      // Start a wave implicitly if standing near the hoop
      const sitioId = String(m.sitio ?? "");
      const s = sitios.get(sitioId);
      if (!s) {
        rechazar(e, tx("Esa canasta no existe.", "There is no such hoop."));
        return;
      }
      const p = api.position(e);
      if (!p || Math.hypot(p.x - s.x, p.z - s.z) > (s.radio ?? 3.5) + 1.5) {
        rechazar(e, tx("Empieza una oleada primero (jugar).", "Start a wave first (jugar)."));
        return;
      }
      // Auto-start
      const ahora = api.tick();
      if (api.state.get(sitioId)?.ocupado) {
        rechazar(e, tx("La canasta está ocupada.", "The hoop is taken."));
        return;
      }
      ocupar(sitioId, true);
      o = {
        sitio: sitioId,
        tiros: 0,
        puntos: 0,
        inicio: ahora,
        ultimo: ahora,
        remoto: false,
      };
      oleadas.set(e, o);
      api.emit("oleada", { sitio: sitioId, tiempo: OLEADA_S }, { to: e });
      marcador(e);
    }

    procesarTiro(e, m);
  }));

  function procesarTiro(e: number, m: Msg): void {
    const o = oleadas.get(e);
    if (!o) return;

    const s = sitios.get(o.sitio);
    if (!s) return;

    if (o.tiros >= TIROS_MAX) return; // the rate limit already stops a wave here: the declared cap holds on its own
    const ahora = api.tick();
    o.ultimo = ahora;
    o.tiros++;

    // Get throw parameters
    const fuerza = Math.max(0, Math.min(1, Number(m.fuerza) || 0));
    const giro = Math.max(-0.5, Math.min(0.5, Number(m.giro) || 0));
    const via = String(m.via ?? "raton");
    const zona = zonaDe(via);

    // Calculate where the ball lands (deterministic from tick, entity, shot number)
    const u = azarDe(ahora, e, o.tiros, hashTexto(o.sitio));
    const { dx, dy } = aterrizaje(fuerza, giro, u, zona);

    // Check if it enters and how
    const resultado = entra(dx, dy);
    const pts = puntuar(resultado.canasta, resultado.limpia);
    o.puntos += pts;

    // Update scoreboard
    guardar(e, (m) => {
      m.tiros++;
      m.puntos += pts;
    });

    // Send the shot event
    const texto = textoDe(resultado.canasta, resultado.limpia, pts, o.puntos);
    const tiro = {
      quien: e,
      sitio: o.sitio,
      numero: o.tiros,
      canasta: resultado.canasta,
      limpia: resultado.limpia,
      puntos: pts,
      oleada: o.puntos,
      texto,
      sx: s.x,
      sz: s.z,
      dx,
      dy,
    };
    difundir("tiro", tiro, s, [e]);
  }

  api.on("salir", encendido((e) => {
    const o = oleadas.get(e);
    if (!o) {
      rechazar(e, tx("No estás jugando una oleada.", "You are not playing a wave."));
      return;
    }
    terminar(e, "salir");
  }));

  // When a player leaves, end their wave
  api.onLeave((e) => {
    if (oleadas.has(e)) terminar(e, "alejar");
  });

  // When identity is known, send the scoreboard
  api.onIdentify((e) => {
    marcador(e);
  });

  api.onTick(tick);

  // Helper to hash a string to an integer
  function hashTexto(s: string): number {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
    return h;
  }
}, enMundo);

export default crearCanasta();
