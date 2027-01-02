// Where you are and the built-in marker sources (you, the people, the cards, the world's points, quests, destination).
import { yawDePaso } from "../../packages/client/src/mapa.ts";
import type { Marcador, Fuente, crearRegistro } from "../../packages/client/src/mapa.ts";
import { esDecorativo, marcadorDePunto, type leerMapa } from "../../packages/client/src/mapa-interes.ts";
import { tx, idiomaActivo } from "../../packages/feature/src/idioma.ts";
import type { HostMapa, Vec, EstadoMapa } from "./mapa-contexto.ts";

const FICHAS_MS = 1000;            // the features' cards are re-read once a second (things rarely move)

export function crearFuentes(c: {
  h: HostMapa; reg: ReturnType<typeof crearRegistro>; est: EstadoMapa; fuentes: Map<string, Fuente>;
  mundo: ReturnType<typeof leerMapa>["mapa"];
  /** Whether a name carries the server's AI mark. */
  esIA(nombre: string): boolean;
}) {
  const { h, reg, est, fuentes, mundo, esIA } = c;

  // ---------- where you are and where you face (the camera's yaw when the camera branch gives it; else your steps) ----------
  let pasoAntes: Vec | null = null;
  function mirar(): void {
    if (h.session.entity < 0) { est.yo = null; return; }
    const p = h.session.selfPosition(1);
    est.yo = p;
    const cam = h.view.cam?.yaw?.();
    if (typeof cam === "number" && Number.isFinite(cam)) { est.yawYo = cam; return; }
    if (!pasoAntes) { pasoAntes = p; return; }
    const dx = p.x - pasoAntes.x, dz = p.z - pasoAntes.z;
    if (dx * dx + dz * dz > 0.04) { est.yawYo = yawDePaso(dx, dz); pasoAntes = p; }
  }

  // ---------- the built-in sources ----------
  let fichas: Marcador[] = [], fichasT = -Infinity, marcasAntes: unknown = null;
  const nombreDe = (id: number): string => { const n = h.otros().chat?.nombres?.get?.(id); return typeof n === "string" && n ? n : tx(`Person ${id}`, `Persona ${id}`); };
  // AGW-007/J5: the server is the one that ever adds the IA marker to a name — a client that sees it may
  // trust it. Groups AI inhabitants and organization agents apart from people on the map and its list.
  fuentes.set("tu", () => (est.yo ? [{ id: "tu", tipo: "tu", nombre: h.session.who?.nombre ?? tx("You", "Tú"), x: est.yo.x, z: est.yo.z, yaw: est.yawYo }] : []));
  fuentes.set("gente", () => h.session.remotePositions().map((r) => { const nombre = nombreDe(r.id); const ia = esIA(nombre), ficha = ia ? h.otros().ia?.ficha?.(r.id) : null, texto = ficha ? tx(ficha.en, ficha.es) : ""; return { id: `p${r.id}`, tipo: ia ? (h.otros().ia?.de?.(r.id)?.estado === "dormida" ? "agente-dormida" : "agente") : "persona", nombre, x: r.x, z: r.z, ...(texto ? { detalle: texto } : {}) }; })); // P4b: an AI's marker carries the words of its own card (what it is, its model, what it can do): the list and the detail say them // ia-visible S5: a sleeping AI is drawn hollow (features/ia says its state)
  // U14 (4): a person or a quest thing the server marks for you is drawn as «!» or «✓» (misiones.marcaDe), and a
  // person's trade goes next to the name in the list (misiones.oficioDe); re-read at once when the marks change.
  // E4: the cards are rebuilt only when something they come from changed — the shared state (`stateVersion`), the
  // catalog, the misiones contract or its marks — at most once a second; before, every second (3,6 MB / 10 s in a
  // template with 226 things, and nothing had moved). A page without `stateVersion` keeps the old once-a-second.
  let fichasV: unknown = NaN, fichasCat: unknown = null, fichasMis: unknown = null;
  fuentes.set("fichas", () => {
    const ahora = performance.now(), mis = h.otros().misiones, mk = mis?.marcas?.(), fs = h.session.features;
    const v = fs.stateVersion ?? ahora, cambio = v !== fichasV || fs.catalog !== fichasCat || mis !== fichasMis;
    if ((cambio && ahora - fichasT >= FICHAS_MS) || mk !== marcasAntes) {
      fichasT = ahora; marcasAntes = mk; fichasV = v; fichasCat = fs.catalog; fichasMis = mis;
      fichas = [];
      for (const c of h.session.features.cards()) {
        if (!c.at) continue;
        const marca = mis?.marcaDe?.(c.feature, c.key), oficio = c.feature === "pnj" ? mis?.oficioDe?.(c.key) : "";
        // Map v2: what is only furniture or decoration goes to its own (quiet) layer: seats; characters the world declares as background (unless they have something for you)
        const capa = c.feature === "asiento" ? "asientos" : c.feature === "pnj" && !marca && esDecorativo(mundo?.ocultar.pnj, c.key) ? "decorativos" : undefined;
        fichas.push({ id: `c:${c.feature}:${c.key}`, ...(capa ? { capa } : {}), tipo: marca === "?" ? "entrega" : marca === "!" ? "para-ti" : marca === "✓" ? "hecho" : reg.tipoDeRol(c.role), nombre: oficio ? `${c.name} (${oficio})` : c.name, x: c.at.x, z: c.at.z, ...(c.description ? { detalle: c.description } : {}) });
      }
    }
    return fichas;
  });
  // Map v2: the world's declared points of interest (not inferred from objects)
  const nombrarPuntos = (): Marcador[] => (mundo?.puntos ?? []).map((p) => marcadorDePunto(p, idiomaActivo())); // MAP2: each point in the person's language (fallback: the text it has)
  est.puntos = nombrarPuntos();
  fuentes.set("interes", () => est.puntos);
  // misiones (another branch): `objetivos()` → [{ mision, paso, nombre, x, z }]; absent = no objectives
  fuentes.set("misiones", () => {
    const o = (h.otros().misiones?.senalados ?? h.otros().misiones?.objetivos)?.(); // P3: a quest with pistas:false is not on the map
    if (!Array.isArray(o)) return [];
    return o.map((m: { mision?: unknown; paso?: unknown; nombre?: string; texto?: string; x?: unknown; z?: unknown }) => ({
      id: `m:${String(m.mision)}:${String(m.paso)}`, tipo: "objetivo", x: Number(m.x), z: Number(m.z),
      nombre: m.nombre || tx("Objective", "Objetivo"),
      detalle: m.texto && m.texto !== m.nombre ? m.texto : undefined,
    }));
  });
  fuentes.set("destino", () => (est.destino ? [{ id: "destino", tipo: "destino", nombre: est.destino.nombre, x: est.destino.x, z: est.destino.z }] : []));

  return { mirar, nombrarPuntos, /** The cards are built again at the next read. */ releerFichas(): void { fichasV = NaN; } };
}
