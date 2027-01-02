// misiones — the people (the `pnj` feature): putting them in the world, talking to them and what the cable may do to them.
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { contarFallos, juzgar, nodoInicial, registrar, relevo } from "./maquina.ts";
import { esperando, bloqueados } from "./maquina.ts"; // U14 (5): steps that wait; P3: steps that come later
import { sumarFallo } from "./clase.ts";
import { sobreSuelo, sueloAhora } from "./sitios.ts";
import type { Estado, Hablante, Vista } from "./estado.ts";
import type { Dialogo } from "./dialogo.ts";
import type { Premios } from "./premios.ts";
import type { Libro } from "./libro.ts";
import type { Sitios } from "./sitios.ts";
import type { Progresos } from "./progreso.ts";

export function montarPnj(est: Estado, de: Progresos & Sitios & Libro & Premios & Dialogo, api: ServerApi): void {
  const { tx, ahora, abiertos, escribiendo, enviadoSitio, cifradas } = est;
  const { prog, guardar, todaviaNo, avisarAntes, rechazarP, esPersona, soltarRonda, oculta, cerca, enviarSitios, enviarLibro, asentarYa, tras, hablante, alAlcance, abrir, cerrar, apuntarClase, hacer, alternar, kx } = de;
  /** A person's words in the state, for whoever reads another language. */
  const textosDe = (id: string) => (idioma: string) => { const n = est.enIdioma(idioma).pnjs.get(id); return n && { nombre: n.nombre, descripcion: n.descripcion, oficio: n.oficio }; };
  est.ponerPnjs = (suelo, solo) => {
    for (const n of est.A.pnjs.values()) {
      if (solo && !solo.has(n.id)) continue;
      api.state.set(n.id, { nombre: n.nombre, descripcion: n.descripcion, x: n.posicion.x, z: n.posicion.z, y: sobreSuelo(suelo, n), giro: n.giro, radio: n.radio, modelo: n.apariencia.modelo, escala: n.apariencia.escala, oficio: n.oficio, voz: n.voz, reposo: n.reposo, mira: n.mira, oculto: oculta(n.id) || (api.state.get(n.id) === undefined && (api.store.get(`v:${n.id}`) !== undefined ? api.store.get(`v:${n.id}`) === false : n.oculto)) }, { at: { x: n.posicion.x, z: n.posicion.z }, textos: textosDe(n.id) });
    }
  };
  let claveP = sueloAhora(api).clave;
  est.ponerPnjs(sueloAhora(api));
  api.onTick(() => { const su = sueloAhora(api); if (su.clave === claveP) return; claveP = su.clave; cifradas.clear(); est.ponerPnjs(su); enviadoSitio.clear(); for (const x of est.M?.players() ?? []) enviarSitios(x, prog(x)); }); // the ground changed: the ones standing on it stand on the new one
  api.on("hablar", (e, msg) => {
    let n = est.A.pnjs.get(String(msg.pnj));
    if (!n || oculta(n.id)) return rechazarP(e, tx(e, "nadie")); // a hidden person says the same as one that does not exist
    if (!cerca(api, e, n)) return rechazarP(e, tx(e, "acercate_hablar", { nombre: est.nombreDe(e, n) }));
    const p = prog(e), x = { tipo: "habla" as const, pnj: n.id, ahora: ahora() };
    asentarYa(e, p, true); // a finished grupo moves on before this talk (its dialogue reads the next block)
    const otra = relevo(n, p, est.A);
    if (otra && !oculta(otra.id) && cerca(api, e, otra)) { n = otra; x.pnj = otra.id; }
    const nodo = nodoInicial(n, p, est.A);
    if (nodo === null) return rechazarP(e, tx(e, "nada_que_decir", { nombre: est.nombreDe(e, n) })); // P3: outside its phase it says nothing, and talking to it counts for nothing
    const h = registrar(p, est.A, x); // steps that complete just by talking
    if (h.length) tras(e, p, h);
    else { const w = esperando(p, est.A, x); if (w) est.M?.emit("aviso", { texto: todaviaNo(e, w) }, { to: e }); else avisarAntes(e, bloqueados(p, est.para(e), x)); } // U14 (5): it still waits; P3: or it comes later
    abrir(e, n, nodoInicial(n, p, est.A) ?? nodo); // what it says may have changed with the step just done
  });
  /** What choosing an option does once it is settled: count the answer, do its action, tell QA, go on to its node. Also run when a written answer comes back right. */
  const completar = (e: number, n: Hablante, op: Vista, vistas: Vista[]) => {
    let pregunta = false, juicio: string | undefined; // the server's verdict, when the node was a question
    const dicho = abiertos.get(e)?.texto ?? "";
    if (!op.accion || op.accion.tipo === "avanzar_paso") { // P17: is this node a question of some quest, and was the answer wrong (counted now) or right (counted when its step completes)?
      const p = prog(e);
      asentarYa(e, p, true); // a finished grupo moves on first: the question is read against the step pending now
      const juicios = juzgar(p, est.A, esPersona(n) ? { pnj: n.id } : { cosa: n.id }, vistas, op);
      if (contarFallos(p, juicios, (r) => apuntarClase(r.mision, (t) => sumarFallo(t, r.paso)))) { guardar(e, p); enviarLibro(e); }
      pregunta = juicios.some((j) => j.veredicto === "acierto");
      for (const j of juicios) { const m = est.A.misiones.get(j.mision), k = m?.pasos.findIndex((s) => s.id === j.paso) ?? -1; est.informes.intento(kx(e), est.M?.who(e)?.nombre ?? `Robot ${e}`, j.mision, k, j.veredicto === "fallo"); }
      juicio = juicios.length ? (pregunta ? "acierto" : "fallo") : undefined;
    }
    const suyas = new Set(vistas.flatMap((o) => (o.accion && o.accion.tipo !== "despedir" ? [o.accion.mision] : []))); // the adventures this node acts on: only a single one is unambiguous
    est.informes.respuesta(kx(e), est.M?.who(e)?.nombre ?? `Robot ${e}`, { utc: new Date(ahora()).toISOString(), persona: n.nombre, pregunta: dicho, respuesta: op.texto, ...(juicio && { veredicto: juicio }), ...(op.qa && { prueba: op.qa.prueba, veredicto: op.qa.veredicto }) }, suyas.size === 1 ? [...suyas][0] : undefined);
    if (op.accion && op.accion.tipo !== "despedir") {
      const r = hacer(e, n, op.accion, pregunta);
      if (!r.ok) return rechazarP(e, r.motivo); // the conversation stays where it was
    }
    if (op.qa) est.P?.emit("prueba", { prueba: op.qa.prueba, veredicto: op.qa.veredicto }, { to: e }); // QA in the world: the page reports this verdict (kept only by a server in QA mode)
    if (op.accion?.tipo === "despedir" || !op.ir) return cerrar(e, n);
    abrir(e, n, op.ir);
  };
  api.on("elegir", (e, msg) => {
    const d = abiertos.get(e), n = hablante(String(msg.pnj));
    if (!d || !n || d.pnj !== n.id) return rechazarP(e, tx(e, "no_hablas"));
    if (esPersona(n) && oculta(n.id)) { abiertos.delete(e); soltarRonda(e, n.id); return rechazarP(e, tx(e, "nadie")); }
    if (!alAlcance(e, n)) { cerrar(e, n); return rechazarP(e, tx(e, "te_alejaste", { nombre: est.nombreDe(e, n) })); }
    const op = d.vistas[Number(msg.opcion) - 1];
    if (!op) return rechazarP(e, tx(e, "respuesta_no"));
    if (op.marca) { // P4: mark / unmark / just close; whatever it was, the card closes
      if (op.marca !== "cerrar") { const r = alternar(e, n, op.marca); if (!r.ok) { cerrar(e, n); return rechazarP(e, r.motivo); } }
      return cerrar(e, n);
    }
    escribiendo.delete(e); // another choice cancels a written answer still pending
    if (op.responde) { escribiendo.set(e, { pnj: n.id, op }); return void est.P?.emit("escribe", { pnj: n.id, clave: op.responde }, { to: e }); } // written answer: features/clave decides; its verdict comes back below
    completar(e, n, op, d.vistas);
  });
  // The cable's receivers `muestra` / `oculta` name a person by id or by exact name (as features/objetos does for a thing). Hiding one
  // closes the conversations open with it. Kept over a restart (store `v:<id>`, B02); a person the cable never touched starts as the file's `oculto` says.
  api.listen("disparadores", "accion", (m) => {
    if (m.accion !== "muestra" && m.accion !== "oculta") return false;
    const ref = String(m.objeto ?? ""), n = est.A.pnjs.get(ref) ?? [...est.A.pnjs.values()].find((x) => x.nombre === ref);
    if (!n) return false; // not ours: the things (features/objetos) answer, and say so when nobody has that name
    const ocultar = m.accion === "oculta", v = api.state.get(n.id);
    if (!v) return true;
    api.store.set(`v:${n.id}`, !ocultar); // B02: the cable's last word on this person survives a restart (true = shown)
    if ((v.oculto === true) !== ocultar) api.state.set(n.id, { ...v, oculto: ocultar }, { at: { x: n.posicion.x, z: n.posicion.z }, textos: textosDe(n.id) });
    if (ocultar) for (const [e, d] of [...abiertos]) if (d.pnj === n.id) { abiertos.delete(e); soltarRonda(e, n.id); est.P?.emit("fin", { pnj: n.id, nombre: est.nombreDe(e, n) }, { to: e }); }
    return true;
  });
  // Written answer (features/clave): its server-only verdict says who answered and whether it was right. Only the option this person chose counts.
  const veredicto = (acierto: boolean) => (m: Record<string, unknown>): boolean => {
    const e = Number(m.quien), w = escribiendo.get(e), d = abiertos.get(e), n = w ? hablante(w.pnj) : undefined;
    if (!w || !d || !n || d.pnj !== n.id || w.op.responde !== String(m.id)) return false;
    if (acierto) { escribiendo.delete(e); completar(e, n, w.op, d.vistas); return true; }
    if (w.op.irFallo) { escribiendo.delete(e); abrir(e, n, w.op.irFallo); }
    return true;
  };
  api.listen("clave", "acertado", veredicto(true));
  api.listen("clave", "fallado", veredicto(false));
  api.on("adios", (e, msg) => { if (abiertos.get(e)?.pnj === String(msg.pnj)) { abiertos.delete(e); soltarRonda(e, String(msg.pnj)); } });
  api.onLeave((e) => { const d = abiertos.get(e); abiertos.delete(e); escribiendo.delete(e); if (d) soltarRonda(e, d.pnj, false); });
}
