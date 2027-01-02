// roles-datos-persona (A05-M5): a person's data in one world — what the roles keep about them, handing it over, erasing it
// — and who may ask about whom. A sanction outlives an erase as a one-way mark.
import { createHash, randomBytes } from "node:crypto";
import type { ServerApi } from "../../feature/src/index.ts";
import type { Who } from "../../instance/src/index.ts";
import { ACCION_TEXTO, tiene } from "./roles.ts";
import type { Acceso, Accion } from "./roles.ts";
import type { Denuncia, OpcionesRoles, Veto } from "./roles-mundo.ts";

/** What is left of an erased person when a sanction must outlive their data: a one-way mark, not their id. */
export const marcaDe = (id: string): string => `#${createHash("sha256").update(`persona\n${id}`).digest("hex").slice(0, 24)}`;
const ES_PERSONA = /^([a-z2-7]{12}|p_[0-9a-f]{32})$/;     // a guest id (identidad.ts nuevoId) or a numinia.com person
export const DATOS_ENLACE_MIN = 10;                          // how long the download address works
export const DATOS_CONFIRMAR_MIN = 2;                        // and how long an erase waits for its «sí»

/** What the roles of the world share with this piece: the same maps and sets, not copies. */
export type ContextoDatosPersona = {
  a: ServerApi;
  o: Pick<OpcionesRoles, "personas">;
  ahora: () => number;
  log: (line: string) => void;
  huella: string | null;                                // of the administration code the owners used
  duenos: Set<string>;
  miembros: Map<string, string[]>;
  vetos: Map<string, Veto>;
  silencios: Map<string, number>;
  bloqueos: Map<string, Set<string>>;
  nombres: Map<string, string>;
  apariciones: Map<string, { x: number; y: number; z: number }>;
  ultimaDenuncia: Map<string, number>;
  escenario: Set<string>;
  concedidos: Set<string>;
  borrando: Map<string, { pide: string | null; en: boolean; desde?: number }>;
  denuncias: Denuncia[];                                // changed in place
  esIA: (id: string) => boolean;
  accesoDe: (id: string | undefined) => Acceso;
  persona: (from: number, resto: string) => { id: string } | null;
  sobre: (from: number, accion: Accion, p: { id: string }) => Acceso | null;
  avisar: (e: number, texto: string) => void;
  conectadoComo: (id: string) => number[];
  sacar: (e: number, motivo: string) => void;
  guardarSilencios: () => void;
};

/** Registers the export, the download address and the erase with the server; returns what the chat orders call. */
export function montarDatosPersona(c: ContextoDatosPersona) {
  const { a, o, ahora, log, huella, duenos, miembros, vetos, silencios, bloqueos, nombres, apariciones, ultimaDenuncia, escenario, concedidos, borrando, denuncias,
    esIA, accesoDe, persona, sobre, avisar, conectadoComo, sacar, guardarSilencios } = c;
  // ---- a person's data: take it, erase it ----
  a.onPersona({
    reunir: (id) => {
      const veto = vetos.get(id), callado = silencios.get(id), roles = miembros.get(id), hechas = denuncias.filter((d) => d.de === id), sobreMi = denuncias.filter((d) => d.a === id);
      return {
        ...(duenos.has(id) ? { dueno: true } : {}), ...(roles ? { roles } : {}), ...(nombres.has(id) ? { nombre: nombres.get(id) } : {}), ...(apariciones.has(id) ? { aparicion: apariciones.get(id) } : {}),
        ...(bloqueos.has(id) ? { bloqueados: [...bloqueos.get(id)!] } : {}), ...(callado ? { silenciadoHasta: new Date(callado).toISOString() } : {}),
        ...(veto ? { veto: { nombre: veto.nombre, motivo: veto.motivo, cuando: veto.cuando } } : {}),
        ...(hechas.length ? { denunciasHechas: hechas } : {}),
        ...(sobreMi.length ? { denunciasRecibidas: sobreMi.map(({ motivo, cuando }) => ({ motivo, cuando })) } : {}), // never who reported them
      };
    },
    // A sanction is not lifted by erasing: a ban, a silence that still runs and other people's blocks keep a mark in place of the id
    olvidar: (id) => {
      const marca = marcaDe(id), veto = vetos.get(id);
      if (veto) { const v: Veto = { nombre: marca.slice(0, 9), motivo: "veto anterior / earlier ban", por: "", cuando: veto.cuando }; vetos.delete(id); vetos.set(marca, v); a.store.set(`veto:${marca}`, v); }
      for (const [k, v] of vetos) if (v.por === id) { const x = { ...v, por: "" }; vetos.set(k, x); a.store.set(`veto:${k}`, x); }
      const hasta = silencios.get(id);
      if (hasta !== undefined) { silencios.delete(id); if (hasta > ahora()) silencios.set(marca, hasta); guardarSilencios(); }
      for (const [k, b] of bloqueos) if (k !== id && b.delete(id)) { b.add(marca); a.store.set(`b:${k}`, [...b]); }
      for (const m of [miembros, bloqueos, nombres, apariciones, ultimaDenuncia]) m.delete(id);
      escenario.delete(id); concedidos.delete(id);
      if (duenos.delete(id)) a.store.set("duenos", [...duenos].map((x) => ({ id: x, codigo: huella })));
      const quedan = denuncias.filter((d) => d.a !== id).map((d) => (d.de === id ? { ...d, de: "", deNombre: "" } : d)); // what they reported stays for moderation, unsigned
      if (JSON.stringify(quedan) !== JSON.stringify(denuncias)) { denuncias.splice(0, denuncias.length, ...quedan); a.store.set("denuncias", denuncias); }
    },
  });
  const enlaces = new Map<string, { id: string; hasta: number }>(); // download token -> whose; memory only
  const porConfirmar = new Map<string, { id: string; hasta: number }>(); // who asked -> whose data
  const listos = new Map<string, unknown>();
  a.route("GET", "/mis-datos/:token", (req) => {
    const x = enlaces.get(req.params.token);
    if (!x || x.hasta <= ahora()) return { status: 404, body: { error: "Este enlace ya no vale: pide otro con /mis-datos. / This link has expired: ask for another with /mis-datos." } };
    return { body: listos.get(req.params.token) };
  });
  const entregar = (from: number, id: string) => {
    const quienPide = a.who(from)?.id;
    o.personas!().reunir(id).then((d) => {
      for (const [k, x] of enlaces) if (x.hasta <= ahora() || x.id === id) { enlaces.delete(k); listos.delete(k); }
      const token = randomBytes(24).toString("base64url");
      enlaces.set(token, { id, hasta: ahora() + DATOS_ENLACE_MIN * 60000 }); listos.set(token, d);
      if (a.who(from)?.id !== quienPide) return; // they left meanwhile
      avisar(from, `Los datos están listos ${DATOS_ENLACE_MIN} min en la dirección de este mundo + /mis-datos/${token} (no la compartas). / Data ready for ${DATOS_ENLACE_MIN} min at this world's address + that path (keep it private).`);
      log(`[personas] ${quienPide} pide los datos de ${id === quienPide ? "su persona" : id}`);
    }).catch((e) => { log(`[personas] no he podido reunir los datos: ${String((e as Error)?.message ?? e)}`); if (a.who(from)?.id === quienPide) avisar(from, "No he podido reunir los datos. / The data could not be gathered."); });
  };
  /** Who is asking, if they may ask about anybody at all: a known person, never an AI. */
  const pideDatos = (from: number): Who | null => {
    const w = a.who(from);
    if (!w) { avisar(from, "Primero hace falta que el mundo sepa quién eres (recarga la página)."); return null; }
    if (esIA(w.id)) { avisar(from, "Una IA no pide ni borra datos de nadie. / An AI cannot take or erase anybody's data."); return null; }
    if (!o.personas) { avisar(from, "Este servidor no puede reunir ni borrar datos. / This server cannot gather or erase data."); return null; }
    return w;
  };
  /** `resto` = the name of somebody connected, or the id of anybody. Only below whoever rules the world. */
  const otraPersona = (from: number, resto: string): string | null => {
    if (!tiene(accesoDe(a.who(from)?.id), "mandar")) { avisar(from, `No tienes permiso para ${ACCION_TEXTO.mandar}. / Only who runs this world may do that.`); return null; }
    const id = ES_PERSONA.test(resto) ? resto : persona(from, resto)?.id;
    if (!id) return null;
    if (esIA(id)) { avisar(from, "Una IA no es una persona: se quita con /agente quitar. / An AI is not a person."); return null; }
    return sobre(from, "mandar", { id }) ? id : null;
  };
  const pedirBorrado = (from: number, w: Who, id: string, si: boolean, orden: string) => {
    const p = porConfirmar.get(w.id);
    if (!si || !p || p.id !== id || p.hasta <= ahora()) {
      porConfirmar.set(w.id, { id, hasta: ahora() + DATOS_CONFIRMAR_MIN * 60000 });
      avisar(from, `Se borra para siempre lo ${id === w.id ? "tuyo" : "suyo"} en este mundo; lo construido queda sin autor. Para seguir, antes de ${DATOS_CONFIRMAR_MIN} min: ${orden} sí / This erases it for good. To confirm: ${orden} sí`);
      return;
    }
    porConfirmar.delete(w.id);
    if (borrando.has(id)) { avisar(from, "Ya se está borrando. / Already being erased."); return; }
    a.store.set(`borrar:${id}`, new Date(ahora()).toISOString()); borrando.set(id, { pide: w.id, en: false });
    log(`[personas] ${id === w.id ? "una persona borra lo suyo" : `${w.id} borra lo de otra persona`}`);
    if (id !== w.id) avisar(from, "Borrando… te aviso al terminar. / Erasing… I will tell you when it is done.");
    for (const e of conectadoComo(id)) sacar(e, "Tus datos de este mundo se están borrando y sales de él. Si vuelves, empiezas de cero. / Your data here is being erased and you leave. If you come back, you start afresh.");
  };
  /** The mark goes to disk first and leaves last: a cut anywhere in between is finished at the next start. */
  const borrar = async (id: string, pide: string | null): Promise<void> => {
    const P = o.personas!();
    await P.guardar();
    await P.olvidar(id);
    await P.olvidar(id); // once more, now that it is on disk: whoever knocked meanwhile left nothing
    a.store.delete(`borrar:${id}`); a.store.purge?.();
    try { await P.guardar(); } catch (e) { a.store.set(`borrar:${id}`, new Date(ahora()).toISOString()); throw e; }
    borrando.delete(id);
    for (const [k, x] of enlaces) if (x.id === id) { enlaces.delete(k); listos.delete(k); }
    const quedan = await P.quedan(id), sancion = vetos.has(marcaDe(id)) || silencios.has(marcaDe(id));
    log(`[personas] borrado terminado${sancion ? ` (queda la marca ${marcaDe(id).slice(0, 9)} de su sanción)` : ""}${quedan.length ? `; aún aparece en ${quedan.join(", ")}: revísalo a mano` : ""}`);
    if (pide && pide !== id) for (const e of conectadoComo(pide)) avisar(e, `Borrado. / Erased.${sancion ? ` Su sanción sigue con la marca ${marcaDe(id).slice(0, 9)}, sin su identidad. / The sanction stays under that mark.` : ""}${quedan.length ? ` Aún aparece en / Still in: ${quedan.join(", ")}` : ""}`);
  };
  a.onTick(() => { // it starts when they are out: what is written on leaving must go too
    if (o.personas) for (const [id, b] of borrando) {
      if (b.en || (b.desde ?? 0) > ahora() || conectadoComo(id).length) continue;
      b.en = true;
      borrar(id, b.pide).catch((e) => { const primera = b.desde === undefined; b.en = false; b.desde = ahora() + 60000; log(`[personas] borrado a medias, lo intento otra vez en 1 min y al reiniciar el mundo: ${String((e as Error)?.message ?? e)}`); for (const q of b.pide && primera ? conectadoComo(b.pide) : []) avisar(q, "No he podido terminar el borrado: lo intento cada minuto. / Not finished: I try again every minute."); });
    }
  });

  return { entregar, pideDatos, otraPersona, pedirBorrado };
}
