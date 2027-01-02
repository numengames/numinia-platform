// objetos — IA4, the request (`encargo`): for whom an inhabitant AI is building, what that lets it do, and the daily cap.
import { ENCARGO_TICKS, ENCARGO_DISTANCIA_M, ENCARGO_TOPE_MAX, OPS_VISTAS } from "./feature.ts";
import type { Base } from "./obra.ts";

/** IA4: an inhabitant AI acting on a person's request (intent `encargo`): whose request, until when, and the most it may place for that person today. */
type Encargo = { n: number; por: number; persona: string; hasta: number; tope: number; ausente?: boolean }; // `n`: which request (a renewal keeps it); `ausente`: it was closed because the person left

export function crearEncargos({ api, tx, rechazar }: Base) {
  // IA4 (build by talking): while an inhabitant AI holds an `encargo`, everything it does is checked with the PERSON's permission (and its own),
  // signed by the person and put on the person's undo stack (the AI's own identity only goes in `via`, so the AI can undo what it placed
  // for them and nothing else). Fail closed: an encargo that ran out refuses, it never falls back to the AI acting on its own.
  const encargos = new Map<number, Encargo>();
  let ultimoEncargo = 0;
  const escalonDe = new Map<number, number>(); // AI entity → its habitante@1 escalón (roles' event «ia»; an outside agent has none)
  const efectivo = (from: number) => encargos.get(from)?.por ?? from;
  const quien = (from: number) => api.who(efectivo(from))?.id ?? `e${efectivo(from)}`;
  const viaDe = (from: number): string | undefined => (encargos.has(from) ? api.clavePersona(from) : undefined);
  const dia = () => new Date().toISOString().slice(0, 10);
  const cupoUsado = (persona: string): number => { const c = api.store.get(`e:${persona}`) as { dia: string; n: number } | undefined; return c && c.dia === dia() ? c.n : 0; };
  const personaValida = (ia: number, por: number): boolean => {
    const w = api.who(por), a = api.position(ia), b = api.position(por);
    return !!w && !w.id.startsWith("ia-") && !!a && !!b && Math.hypot(a.x - b.x, a.z - b.z) <= ENCARGO_DISTANCIA_M;
  };
  /** A07-M11C: why the request this AI is bound to does not let it do `accion` (null = no request, or it does). Until it is expressly closed, an
   * expired request, or one whose person left, is far or is somebody else now, refuses. It only reads: asking never closes a request. */
  const impide = (from: number, accion: string): string | null => {
    const e = encargos.get(from);
    if (!e || accion === "construir-ajeno") return null; // «construir-ajeno» is the owner's setting about AIs (A06-M8), not something the person holds
    if (e.ausente) return tx("persona_ausente");
    if (api.tick() > e.hasta) return tx("encargo_caducado");
    if (api.who(e.por)?.id !== e.persona || !personaValida(from, e.por)) return tx("persona_ausente");
    return propio(e.por, accion) ? null : tx(accion === "construir" ? "persona_no_puede" : "persona_sin_permiso");
  };
  // The one point: every piece's `api.puede` (cables, switches, whatever comes) goes through `impide`. `propio` = without it.
  // A07-M11E: what is left for later (a cable's waiting step) stays tied to the request open now: closed, or another one in its place, is over.
  const propio = api.limitar(impide, (from) => {
    const n = encargos.get(from)?.n;
    return n === undefined ? null : (accion) => (encargos.get(from)?.n !== n ? tx("encargo_caducado") : impide(from, accion) ?? (propio(from, accion) ? null : tx("cerrado")));
  });
  const puede = (from: number) => {
    const no = impide(from, "construir");
    if (no === null) return api.puede(from, "construir") || rechazar(from, tx("cerrado"));
    const e = encargos.get(from);
    if (e && no === tx("persona_ausente")) { e.hasta = -1; e.ausente = true; }
    return rechazar(from, no);
  };
  /** IA4: a thing added for a person counts against that person's daily cap (checked before, counted after). */
  const cupoLibre = (from: number): boolean => {
    const e = encargos.get(from);
    return !e || cupoUsado(quien(from)) < e.tope || rechazar(from, tx("tope_dia", { max: e.tope }));
  };
  const cupoGastado = (from: number) => { const e = encargos.get(from); if (e) api.store.set(`e:${quien(from)}`, { dia: dia(), n: cupoUsado(quien(from)) + 1 }); };

  const opsVistas = new Map<number, { op: number; por: number; cierra: boolean }[]>(); // AI entity → its last ops (a short window; forgotten when it leaves)
  /** The `encargo` verb. */
  const escuchar = () => {
    // IA4: start or renew (por ≥ 0) or end (por = -1) an inhabitant AI's request to build for a person. Only an explicit close releases the binding.
    // The AI must be an inhabitant that builds (escalón 4, said by roles' event «ia»; an outside agent or a person never is), both it and
    // the person must be allowed to build, the person must be a connected person with an identity within ENCARGO_DISTANCIA_M, and their daily cap not spent.
    // The reply says the state that results (`abierto`) and echoes the caller's `op` (0 = none), so a lost or late receipt never leaves the AI guessing.
    // A repeated `op` (a resend) is answered with the state as it is now and does nothing else: it never renews, reopens or counts again.
    // It only counts as a resend when the earlier operation with that number was the same kind (open or close) for the same person `por`;
    // otherwise it is a new operation (another body that picked the same number never gets the answer meant for someone else).
    const responder = (from: number, op: number) => { const e = encargos.get(from); api.emit("hecho", { id: "", accion: "encargo", op, abierto: e !== undefined && e.hasta >= 0 && api.tick() <= e.hasta }, { to: from }); };
    const rechazarEncargo = (from: number, op: number, motivo: string) => { api.emit("rechazado", { motivo, op }, { to: from }); };
    api.on("encargo", (from, m) => {
      const por = Number(m.por), op = Number(m.op ?? 0) || 0;
      if (op !== 0) {
        const vistas = opsVistas.get(from) ?? [], cierra = por < 0, antes = vistas.findIndex((v) => v.op === op);
        if (antes >= 0 && vistas[antes].cierra === cierra && vistas[antes].por === por) return void responder(from, op);
        if (antes >= 0) vistas.splice(antes, 1);
        vistas.push({ op, por, cierra }); if (vistas.length > OPS_VISTAS) vistas.shift();
        opsVistas.set(from, vistas);
      }
      const no = (motivo: string) => { if (op === 0) return void rechazar(from, motivo); rechazarEncargo(from, op, motivo); };
      if (por < 0) {
        encargos.delete(from);
        return void responder(from, op);
      }
      const previo = encargos.get(from);
      if (previo) {
        const mismo = previo.hasta >= 0 && previo.por === por && previo.persona === api.who(por)?.id;
        previo.hasta = -1; // keep the request closed if any renewal check fails, even if the entity is reused
        if (!mismo) return void no(tx("persona_ausente"));
      }
      if ((escalonDe.get(from) ?? -1) < 4) return void no(tx("encargo_no_habitante"));
      const tope = Math.min(ENCARGO_TOPE_MAX, Math.max(0, Math.floor(Number(m.tope))));
      if (tope < 1 || por === from) return void no(tx("encargo_no_habitante"));
      if (!personaValida(from, por)) return void no(tx("persona_ausente"));
      if (!propio(from, "construir")) return void no(tx("cerrado")); // its own: the request being renewed is closed right now
      if (!propio(por, "construir")) return void no(tx("persona_no_puede"));
      const persona = previo?.persona ?? api.who(por)!.id;
      if (cupoUsado(persona) >= tope) return void no(tx("tope_dia", { max: tope }));
      encargos.set(from, { n: previo?.n ?? ++ultimoEncargo, por, persona, hasta: api.tick() + ENCARGO_TICKS, tope });
      responder(from, op);
    });
  };
  /** The rung an AI was given (roles' event «ia»). */
  const escalon = (entity: number, n: number) => { escalonDe.set(entity, n); };
  /** Somebody left: their own request goes, and every request made for them closes. */
  const alSalir = (entity: number) => { escalonDe.delete(entity); encargos.delete(entity); opsVistas.delete(entity); for (const e of encargos.values()) if (e.por === entity) { e.hasta = -1; e.ausente = true; } }; // the person left: their request is over (it stays closed, never falls back to the AI alone)
  return { efectivo, quien, viaDe, propio, puede, cupoLibre, cupoGastado, escuchar, escalon, alSalir };
}
