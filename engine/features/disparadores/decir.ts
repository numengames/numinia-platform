// disparadores — «Decirlo» (historia D): a sentence becomes a PROPOSED cable, and the same person confirms it.
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { unaLinea } from "../../packages/feature/src/plano.ts";
import { DECIR_DIA_MAX, DECIR_MINUTO_PERSONA, DECIR_TEXTO_MAX, DISPARADORES_MAX, PROPUESTA_VIDA_S, RECEPTORES_JSON_MAX_BYTES } from "./feature.ts";
import { SISTEMA, herramientaDe, leerSalida, referenciasMalas, turnoDeUsuario } from "./cable-decir.ts";
import type { LineaCable, MundoCable, OpcionesDecir } from "./cable-decir.ts";
import { fraseDeCable, idiomaDe } from "./cable-frase.ts";
import { textoDisparadores } from "./textos.ts";
import { MISION_RE, leerDisparador } from "./esquema.ts";
import type { Disparador } from "./esquema.ts";
import type { Autoria } from "./autoria.ts";
import { cortar } from "../valores.ts";

/** Why «Decirlo» is not there when the world has no AI plugged in (shown in place of the text box). */
export const MOTIVO_SIN_IA = textoDisparadores("es", "sin_ia");
const CAIDA_MS = 60_000;

/** What «Decirlo» takes from the running cable (server.ts) and from its editing verbs. */
export type ContextoDecir = {
  api: ServerApi; lang: string; candado: string; autoria: Autoria;
  tx: (clave: string, vars?: Record<string, string | number>) => string;
  opts: { decir?: OpcionesDecir };
  lista: Map<string, Disparador>; montar: (d: Disparador) => boolean;
  guardar: (id: string) => void; nombreDe: (e: number) => string;
  conPaso: (idDe: (m: Msg) => string, verbo: (e: number, m: Msg) => unknown) => (e: number, m: Msg) => void;
};

export const montarDecir = ({ api, lang, candado, autoria, tx, opts, lista, montar, guardar, nombreDe, conPaso }: ContextoDecir): void => {
  const { ajeno, firmar } = autoria;
  const MOTIVO_CAIDA = tx("caida"), MOTIVO_NO_CONSTRUYE = tx("no_construye_decir");
  const MOTIVO_SIN_IA_MUNDO = tx("sin_ia");

  // ---- Historia D («Decirlo»): a sentence becomes a PROPOSED cable; nothing is applied until the same person confirms ----
  // The server asks the world's AI (opts.decir.pensar, plugged in by the composition root: the key lives there, never
  // here and never in a message). The model sees only closed lists; its answer is data that goes through the SAME reader
  // as disparadores.json (leerDisparador) plus a check of the world's real names, and then waits in memory (not in the
  // page) for `confirmarCable`. The call is async and off-tick: the tick runs no code of this.
  const D = opts.decir;
  const reloj = () => (D?.reloj ? D.reloj() : Date.now());
  const topeDia = D?.alDia ?? DECIR_DIA_MAX, topeMinuto = D?.porPersonaMinuto ?? DECIR_MINUTO_PERSONA;
  let diaDe = "", hoy = 0, caidaHasta = 0;
  const ventanas = new Map<string, number[]>();           // person → ask times in the last minute
  const enVuelo = new Set<number>();                       // entities waiting for the AI
  type Propuesta = { e: number; quien: string; linea: LineaCable; x: number; y: number; z: number; vence: number };
  const propuestas = new Map<string, Propuesta>();
  let contadorPropuestas = 0;
  const hoyUTC = () => { const d = new Date(reloj()).toISOString().slice(0, 10); if (d !== diaDe) { diaDe = d; hoy = 0; } return hoy; };
  /** "" = this person can say a cable now; else the Spanish reason (also what the page shows in place of the box). */
  const motivoNoDecir = (): string => {
    if (!D?.pensar) return MOTIVO_SIN_IA_MUNDO;
    if (hoyUTC() >= topeDia) return tx("tope_dia", { tope: topeDia });
    if (reloj() < caidaHasta) return MOTIVO_CAIDA;
    return "";
  };
  const avisarPuede = (e: number) => {
    if (!api.puede(e, "construir")) { api.emit("puedeDecir", { puede: false, motivo: "" }, { to: e }); return; }
    const motivo = motivoNoDecir();
    api.emit("puedeDecir", { puede: motivo === "", motivo }, { to: e });
  };
  api.onJoin(avisarPuede);
  api.onIdentify((e) => avisarPuede(e));
  api.listen("roles", "cambio", (m) => { avisarPuede(Number(m.quien)); return true; });
  const noDecir = (e: number, motivo: string) => { api.emit("decirRechazado", { motivo: cortar(motivo, 200) }, { to: e }); };
  const limpiarVencidas = () => { const t = reloj(); for (const [id, p] of propuestas) if (t > p.vence) propuestas.delete(id); };

  /** What this world really holds, read now from the server's own tables (the page is not asked). */
  const mundoDe = (e: number): { m: MundoCable; k: { objetos: Set<string>; movedores: Set<string>; misiones: Set<string>; sonidos: Set<string> } } => {
    const ob = api.estadoDe("objetos"), mov = api.estadoDe("movedores");
    const nombres: string[] = [], validos = new Set<string>();
    for (const id of ob.keys()) {
      const n = cortar(String(ob.get(id)?.nombre ?? ""), 60);
      validos.add(id); if (n) validos.add(n);
      nombres.push(n || id);
    }
    nombres.sort((a, b) => a.localeCompare(b));
    const movedores = mov.keys().sort();
    const misiones: string[] = [];
    for (const f of api.aventura("misiones")) { try { const id = String((JSON.parse(f.texto) as { id?: unknown }).id ?? ""); if (MISION_RE.test(id)) misiones.push(id); } catch { /* a bad quest file is not offered */ } }
    const sonidos = [...(D?.sonidos ?? [])].filter((x) => /^[a-z0-9_-]{1,32}$/.test(x));
    return { m: { objetos: nombres, movedores, misiones, sonidos, aqui: api.position(e) }, k: { objetos: validos, movedores: new Set(movedores), misiones: new Set(misiones), sonidos: new Set(sonidos) } };
  };
  const idLibre = (): string => { for (let n = 1; ; n++) if (!lista.has(`cable-${n}`)) return `cable-${n}`; };
  /** The proposal as the file's own reader sees it, or why not. `lugar` = where the builder stood (a boton/zona goes there). */
  const leerLinea = (e: number, linea: LineaCable, lugar: { x: number; y: number; z: number }): { d: Disparador } | { motivo: string } => {
    const tipo = linea.tipo;
    const leido = leerDisparador({
      id: idLibre(), nombre: linea.nombre, tipo, x: tipo === "senal" ? 0 : lugar.x, y: tipo === "senal" ? 0 : lugar.y, z: tipo === "senal" ? 0 : lugar.z,
      radio: tipo === "zona" ? 3 : 2, frase: "E: pulsar", senal: linea.senal, cooldown: linea.cooldown, un_solo_uso: linea.un_solo_uso, receptores: linea.receptores,
    }, lang);
    if (typeof leido === "string") return { motivo: tx("ia_no_acepta", { motivo: leido }) };
    if (new TextEncoder().encode(JSON.stringify(leido.receptores)).length > RECEPTORES_JSON_MAX_BYTES) return { motivo: tx("propuesta_grande", { max: RECEPTORES_JSON_MAX_BYTES }) };
    const mala = referenciasMalas(leido.receptores as { accion: string; objeto?: string; mision?: string; sonido?: string }[], mundoDe(e).k, lang);
    if (mala) return { motivo: tx("ia_no_existe", { motivo: mala }) };
    return { d: leido };
  };

  api.on("decirCable", (e, m) => {
    if (!api.puede(e, "construir")) return noDecir(e, MOTIVO_NO_CONSTRUYE);
    if (!D?.pensar) { avisarPuede(e); return noDecir(e, MOTIVO_SIN_IA_MUNDO); }
    const texto = unaLinea(m.texto);
    if (!texto) return noDecir(e, tx("escribe_primero"));
    const largo = Array.from(texto).length;
    if (largo > DECIR_TEXTO_MAX) return noDecir(e, tx("demasiado_largo", { max: DECIR_TEXTO_MAX, largo }));
    if (lista.size >= DISPARADORES_MAX) return noDecir(e, tx("cables_tope", { max: DISPARADORES_MAX }));
    if (enVuelo.has(e)) return noDecir(e, tx("ya_pensando"));
    if (enVuelo.size >= 4) return noDecir(e, tx("ia_ocupada"));
    const razon = motivoNoDecir();
    if (razon) { avisarPuede(e); return noDecir(e, razon); }
    const quien = api.clavePersona(e), ahora = reloj();
    const v = (ventanas.get(quien) ?? []).filter((t) => ahora - t < 60_000);
    if (v.length >= topeMinuto) { ventanas.set(quien, v); return noDecir(e, tx("muy_deprisa", { tope: topeMinuto })); }
    v.push(ahora); ventanas.set(quien, v); hoy++;
    const idioma = idiomaDe(m.idioma);
    const { m: mundo } = mundoDe(e);
    const lugar = mundo.aqui ?? { x: 0, y: 0, z: 0 };
    enVuelo.add(e);
    void (async () => {
      try {
        const salida = await D.pensar!({ sistema: SISTEMA, usuario: turnoDeUsuario(mundo, texto), herramienta: herramientaDe(mundo) }, AbortSignal.timeout(D.esperaMs ?? 20_000));
        if (api.clavePersona(e) !== quien || !api.puede(e, "construir")) return;   // the person left, or the seat changed hands
        // Creation only: even an out-of-schema attempt to target a locked rule gets the same refusal.
        const objetivo = salida?.id ?? salida?.disparador;
        if (typeof objetivo === "string" && lista.get(objetivo)?.bloqueada) return noDecir(e, candado);
        const l = leerSalida(salida, lang);
        if (!l.ok) return noDecir(e, l.motivo);
        const r = leerLinea(e, l.linea, lugar);
        if ("motivo" in r) return noDecir(e, r.motivo);
        limpiarVencidas();
        for (const [id, p] of propuestas) if (p.quien === quien) propuestas.delete(id);   // one waiting proposal per person
        const id = `p${++contadorPropuestas}`;
        propuestas.set(id, { e, quien, linea: l.linea, x: lugar.x, y: lugar.y, z: lugar.z, vence: reloj() + PROPUESTA_VIDA_S * 1000 });
        api.emit("cablePropuesto", { propuesta: id, frase: cortar(fraseDeCable(r.d, idioma), 500) }, { to: e });
        api.log(`${nombreDe(e)} le dice un cable al mundo (propuesta ${id}, ${hoy}/${topeDia} hoy)`);
      } catch (err) {
        // never the provider's text: it may echo what we sent. The cause (timeout, HTTP code…) goes to the log only.
        caidaHasta = reloj() + CAIDA_MS;
        api.log(`la IA no ha podido con «Decirlo»: ${cortar((err as Error)?.message ?? "error", 120)}`);
        if (api.clavePersona(e) === quien) { noDecir(e, tx("ia_no_contesta")); avisarPuede(e); }
        const volver = setTimeout(() => { for (const p of api.players()) avisarPuede(p); }, CAIDA_MS + 50);
        (volver as { unref?: () => void }).unref?.();
      } finally { enVuelo.delete(e); }
    })();
  });

  api.on("confirmarCable", conPaso(() => idLibre(), (e, m) => {
    if (!api.puede(e, "construir")) return noDecir(e, MOTIVO_NO_CONSTRUYE);
    const id = String(m.propuesta ?? ""), p = propuestas.get(id);
    if (!p) return noDecir(e, tx("propuesta_no_existe"));
    if (p.quien !== api.clavePersona(e)) return noDecir(e, tx("propuesta_ajena"));
    if (reloj() > p.vence) { propuestas.delete(id); return noDecir(e, tx("propuesta_caducada", { min: PROPUESTA_VIDA_S / 60 })); }
    if (lista.size >= DISPARADORES_MAX) return noDecir(e, tx("cables_tope", { max: DISPARADORES_MAX }));
    const r = leerLinea(e, p.linea, { x: p.x, y: p.y, z: p.z });
    if ("motivo" in r) { propuestas.delete(id); return noDecir(e, r.motivo); }
    if (ajeno(e, r.d.receptores, r.d.alSalir)) return noDecir(e, tx("cable_ajeno"));
    if (!montar(r.d)) return noDecir(e, tx("no_pude_dicho", { id: r.d.id }));
    firmar(e, r.d.id);
    propuestas.delete(id);
    api.emit("creado", { disparador: r.d.id }, { to: e }); api.emit("hizo", { quien: e, disparador: r.d.id, accion: "creado" }, "server");
    api.log(`«${r.d.id}»: ${nombreDe(e)} aplica un cable dicho en palabras (${lista.size}/${DISPARADORES_MAX})`);
    guardar(r.d.id);
  }));
};
