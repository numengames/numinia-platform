// A scripted player (no model) that plays a world's adventures on the real server, headless, and says where each one gets stuck.
//   node packages/cli/src/probar-aventura.ts (in the repository also node tools/probar-aventura.ts) <template | world folder | adventure folder> [--json] [--tope=<s>] [--puerto=<n>]
//   node tools/probar-aventura.ts --plantillas        every template under plantillas/
// The world is copied to a temporary folder (aventura/, entorno/ and what is built: datos/objetos.jsonl with its files), so
// nothing of the original is written and no saved progress of anybody is read.
// The server decides every step: the player only sends what a page sends. It TRAVELS BY TELEPORT (the server's free-spot
// check); a person, thing or place shut inside solid walls is told apart by encierro.ts, any other missing way on foot is
// not. A written answer is «no comprobable». Exit code: 0 all completed · 1 something stuck · 2 nothing stuck but something not checkable.
// How it works: docs/extender/probar-aventura.md
import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { startServer } from "../../server/src/server.ts";
import { lectorAventura } from "../../server/src/aventura.ts";
import { entornoEnIdioma } from "../../server/src/entorno-idioma.ts";
import { idiomaDelMundo } from "../../server/src/idiomas.ts";
import { carpetaMundo, EJEMPLO, plantillaPorNombre, sembrar } from "../../server/src/mundo-carpeta.ts";
import { ClientSession } from "../../client/src/index.ts";
import funciones from "../../../features/servidor.ts";
import { aparicionDelMundo, conMundo, movimientoDelMundo, sueloDelMundo, vueloDelMundo } from "../../../features/mundo.ts";
import { ACCIONES_JUEGO, ACCIONES_MEDIA, ACCIONES_PAGINA, cargarAventura, shaDeBiblioteca } from "../../../features/misiones/formato.ts";
import type { Mision, Opcion, Paso, Pnj } from "../../../features/misiones/formato.ts";
import { crearCliente as clienteMisiones } from "../../../features/misiones/client.ts";
import { crearCliente as clienteObjetos } from "../../../features/objetos/client.ts";
import { crearCliente as clienteDisparadores } from "../../../features/disparadores/client.ts";
import { leerCatalogo } from "../../../features/inventario/objeto.ts";
import { crearEncierro } from "./encierro.ts";

export type Veredicto = "completada" | "atascada" | "no_comprobable";
export type PasoInforme = { n: number; id: string; tipo: string; texto: string; estado: "hecho" | "atascado" | "no_comprobable" | "sin_probar"; porque?: string };
export type MisionInforme = { mision: string; titulo: string; veredicto: Veredicto; porque?: string; atasco?: { paso: number; id: string }; llamadas: number; pasos: PasoInforme[] };
export type Informe = { mundo: string; misiones: MisionInforme[]; avisos: string[]; llamadas: number; ms: number; topeAgotado: boolean; limites: string };

export const LIMITES = "Viaja por teletransporte del servidor: del camino a pie solo mira si está encerrado entre paredes. Con permiso de construir. Una aventura con varias ramas se prueba por una sola.";

/** Stops the whole step: the script cannot do this (never a failure, never a pass). */
class NoComprobable extends Error {}
class Tope extends Error {}

type Punto = { x: number; z: number; y?: number };
type Dialogo = { pnj: string; texto: string; o1: string; o2: string; o3: string; o4: string };
const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Copy what a world needs to play into a fresh folder. */
function preparar(origen: string, destino: string): ReturnType<typeof carpetaMundo> {
  const c = carpetaMundo(destino);
  if (existsSync(origen)) {
    const mundo = existsSync(join(origen, "aventura")) || existsSync(join(origen, "entorno"));
    if (!mundo && !existsSync(join(origen, "misiones"))) throw new Error(`«${origen}» no es un mundo ni una aventura (falta aventura/ o misiones/)`);
    mkdirSync(c.raiz, { recursive: true });
    if (mundo) { for (const d of ["aventura", "entorno"]) if (existsSync(join(origen, d))) cpSync(join(origen, d), join(c.raiz, d), { recursive: true }); }
    else cpSync(origen, c.aventura, { recursive: true });
    return c;
  }
  const p = plantillaPorNombre(origen);
  if (!p.ok) throw new Error(p.error);
  sembrar(c, () => {}, EJEMPLO, p.ruta, p.nombre);
  return c;
}

/** Play one world in a process of its own: the features keep their state in module singletons, so a second world in the same
 *  process would be judged wrong. The process is killed at the time limit (plus a margin) and nothing outlives the call. */
export function probarMundo(origen: string, o: { topeMs?: number; puerto?: number } = {}): Promise<Informe> {
  const topeMs = Math.max(1, Math.round(o.topeMs ?? 300_000));
  const args = [import.meta.filename, "--hijo", origen, `--tope=${topeMs / 1000}`, `--puerto=${o.puerto ?? 0}`];
  return new Promise((ok, ko) => {
    execFile(process.execPath, args, { timeout: topeMs + 15_000, killSignal: "SIGKILL", maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      const linea = stdout.split("\n").findLast((l) => l.startsWith(MARCA));
      if (linea) ok(JSON.parse(linea.slice(MARCA.length)) as Informe);
      else ko(new Error(stderr.trim().slice(-600) || `«${origen}»: el guion no ha contestado (${err?.killed ? "tope de tiempo" : err?.message ?? "sin salida"})`));
    });
  });
}

const MARCA = "@@informe ";

async function jugar(origen: string, o: { topeMs: number; puerto: number }): Promise<Informe> {
  const t0 = Date.now(), fin = t0 + o.topeMs;
  const tmp = mkdtempSync(join(tmpdir(), "probar-aventura-"));
  let srv: Awaited<ReturnType<typeof startServer>> | null = null, bomba: ReturnType<typeof setInterval> | null = null;
  try {
    const c = preparar(origen, join(tmp, "mundo"));
    // what the world has built is part of what a person walks on (a walkway made of blocks); nothing else of datos/ is played
    const datos = existsSync(origen) ? join(origen, "datos") : (() => { const p = plantillaPorNombre(origen); return p.ok ? join(p.ruta, "datos") : null; })();
    const construido = join(tmp, "construido");
    mkdirSync(construido);
    for (const f of ["objetos.jsonl", "activos"]) if (datos && existsSync(join(datos, f))) cpSync(join(datos, f), join(construido, f), { recursive: true });
    const aventura = existsSync(c.aventura) ? c.aventura : null;
    const me = existsSync(c.entorno) ? entornoEnIdioma(c.entorno, aventura, () => {}) : null;
    const leer = lectorAventura(aventura, () => {});
    const catalogo = leerCatalogo(leer("objetos"));
    const cargada = cargarAventura({ misiones: leer("misiones"), pnj: leer("pnj"), cosas: leer("cosas"), secuencias: leer("secuencias") }, { objetos: new Set(catalogo.objetos.keys()) });
    const A = cargada.aventura;
    const informe: Informe = { mundo: existsSync(origen) ? basename(resolve(origen)) : origen, misiones: [], avisos: cargada.issues.map((i) => `${i.path}: ${i.message}`), llamadas: 0, ms: 0, topeAgotado: false, limites: LIMITES };
    // a quest file the loader refused is a broken quest, not a missing one
    for (const f of leer("misiones")) {
      let id = basename(f.fichero, ".json");
      try { id = String((JSON.parse(f.texto) as { id?: unknown }).id ?? id); } catch { /* reported below by its file name */ }
      if (A.misiones.has(id)) continue;
      informe.misiones.push({ mision: id, titulo: id, veredicto: "atascada", porque: `el servidor no carga la aventura: ${(informe.avisos.filter((a) => a.includes(basename(f.fichero))).join("; ") || informe.avisos.join("; ")).slice(0, 300) || "fichero rechazado"}`, llamadas: 0, pasos: [] });
    }
    if (!A.misiones.size) { informe.ms = Date.now() - t0; return informe; }

    srv = await startServer({
      port: o.puerto, host: "127.0.0.1", statsMs: 600_000, secret: "probar-aventura-solo-en-local", admin: "probar-aventura", aventura, entorno: existsSync(c.entorno) ? c.entorno : null, mundo: c.raiz, datos: construido, construir: "todos",
      features: me ? conMundo(funciones, me.leer, () => {}, me.escribir, { idioma: idiomaDelMundo(aventura) }) : funciones,
      aparicion: me ? aparicionDelMundo(me.leer, () => {}) : null, movimiento: me ? movimientoDelMundo(me.leer, () => {}) : null,
      suelo: me ? sueloDelMundo(me.leer, () => {}) : null, vuelo: me ? vueloDelMundo(me.leer, () => {}) : null,
    });
    const inst = srv.inst;
    const t = inst.join(0), mis = clienteMisiones(), obj = clienteObjetos(), dis = clienteDisparadores();
    let token: string | null = null, dialogo: Dialogo | null = null, rechazo = "";
    const s = new ClientSession(t, { identity: { load: () => token, save: (x: string) => { token = x; } }, features: [...mis.parts, obj.part, ...dis.parts], view: { label() {}, bounce() {}, tag() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
    s.features.tap((_f, ev, m) => {
      if (ev === "dialogo") dialogo = m as unknown as Dialogo;
      if (ev === "rechazado") rechazo = String(m.motivo ?? "");
    });
    bomba = setInterval(() => t.flush(), 10);

    let llamadas = 0;
    const vivo = () => { if (Date.now() > fin) throw new Tope(); };
    const enviar = async (f: string, intent: string, msg: Record<string, unknown>) => { vivo(); llamadas++; s.features.send(f, intent, msg); await pausa(260); };
    const hasta = async (cond: () => boolean, ms: number) => { const tope = Math.min(Date.now() + ms, fin); while (!cond() && Date.now() < tope) await pausa(40); vivo(); return cond(); };
    if (!await hasta(() => s.entity >= 0 && s.who !== null, 5000)) throw new Error("el jugador no ha podido entrar en el mundo");

    const T = inst.sim.tf.cols;
    const encerrado = crearEncierro(inst.sim, { datos, entorno: c.entorno, inicio: { x: T.x[s.entity], y: T.y[s.entity], z: T.z[s.entity] }, vuelan: !!me && vueloDelMundo(me.leer, () => {}) === "todos" });
    /** True when every place a person or a thing can be at is shut inside walls. */
    const preso = (id: string): boolean => {
      const n = A.pnjs.get(id), cosa = A.cosas.get(id);
      if (!encerrado || (!n && !cosa)) return false;
      if (cosa) return encerrado(cosa.posicion.x, cosa.posicion.z, cosa.radio + 1, cosa.sinY ? undefined : cosa.posicion.y);
      return [{ ...n!.posicion, sinY: n!.sinY }, ...n!.posiciones.map((l) => ({ ...l.posicion, sinY: false }))].every((q) => encerrado(q.x, q.z, n!.radio + 1, q.sinY ? undefined : q.y));
    };
    const MUROS = "está encerrado entre paredes: no se sale ni se entra a pie";
    const abrirHueco = "arreglo: abre una puerta o un hueco en el recinto, o ponlo fuera de él";

    const vista = (id: string) => mis.misiones.libro().find((x) => x.id === id);
    const firma = (id: string) => JSON.stringify(vista(id) ?? null);
    const avanzo = (id: string, antes: string, ms = 1500) => hasta(() => firma(id) !== antes, ms);

    /** Stand at (or `lejos` metres around) a point; false when the server finds no free spot there. */
    const ir = async (p: Punto, radios: number[] = [0, 0.5, 1]): Promise<boolean> => {
      vivo(); llamadas++;
      for (const alto of p.y === undefined ? [0, 3, 10, 30] : [p.y]) {
        if (inst.teletransportar(s.entity, { x: p.x, y: alto + 0.5, z: p.z }, { radios, caida: alto + 30 })) { await pausa(200); return true; }
      }
      return false;
    };

    const sitios = (n: Pnj): Punto[] => {
      const v = s.features.stateOf("pnj").get(n.id) as { x?: number; z?: number } | undefined;
      return [...(v?.x !== undefined && v.z !== undefined ? [{ x: v.x, z: v.z, y: n.sinY ? undefined : n.posicion.y }] : []), ...[n.posicion, ...n.posiciones.map((l) => l.posicion)].map((q) => ({ x: q.x, z: q.z, y: q.y || undefined }))];
    };

    /** Open the conversation of a person or a thing; returns why not, or "". */
    const abrir = async (id: string): Promise<string> => {
      const n = A.pnjs.get(id), cosa = A.cosas.get(id);
      if (!n && !cosa) return `no existe la persona ni la cosa «${id}»`;
      let motivo = "no hay sitio libre a su lado";
      for (const p of n ? sitios(n) : [{ x: cosa!.posicion.x, z: cosa!.posicion.z }]) {
        if (!await ir(p, [0.8, 1.2, 0])) continue;
        dialogo = null; rechazo = "";
        if (n) await enviar("pnj", "hablar", { pnj: id }); else await enviar("misiones", "usar", { cosa: id });
        if (await hasta(() => dialogo !== null || rechazo !== "", 1500) && dialogo) return "";
        motivo = rechazo || "no contesta";
      }
      return motivo;
    };

    /** Walk the conversation to a reply that does what is asked. Returns "" once chosen, else why it cannot be. */
    const conversar = async (id: string, quiero: (op: Opcion) => boolean, que: string): Promise<string> => {
      const no = await abrir(id);
      if (no) return `no se puede hablar con «${id}»: ${no}`;
      const nodos = (A.pnjs.get(id)?.dialogo ?? A.cosas.get(id)!.dialogo!).nodos, vetadas = new Set<string>();
      let porque = `ninguna respuesta de «${id}» sirve para ${que}`;
      for (let vuelta = 0; vuelta < 24 && dialogo; vuelta++) {
        const d: Dialogo = dialogo, vistas = [d.o1, d.o2, d.o3, d.o4];
        const aqui = Object.keys(nodos).find((k) => nodos[k].texto === d.texto);
        if (aqui === undefined) { porque = `no reconozco lo que dice «${id}»`; break; }
        // breadth first over the written graph: the first reply of the shortest way to a wanted one
        const cola: { nodo: string; primera?: Opcion }[] = [{ nodo: aqui }], visto = new Set([aqui]);
        let elegida: Opcion | undefined;
        while (cola.length && !elegida) {
          const x = cola.shift()!;
          for (const op of nodos[x.nodo]?.opciones ?? []) {
            if (vetadas.has(`${x.nodo}\n${op.texto}`)) continue;
            const primera = x.primera ?? op;
            if (quiero(op)) { elegida = primera; break; }
            for (const sig of [op.ir]) if (sig && !visto.has(sig)) { visto.add(sig); cola.push({ nodo: sig, primera }); }
          }
        }
        if (!elegida) break;
        const i = vistas.indexOf(elegida.texto);
        if (i < 0) { vetadas.add(`${aqui}\n${elegida.texto}`); porque = `la respuesta «${elegida.texto}» no aparece (sus condiciones no se cumplen)`; continue; }
        if (elegida.responde) { await enviar("pnj", "adios", { pnj: id }); throw new NoComprobable(`hay que escribir una respuesta a «${id}»`); }
        const listo = quiero(elegida);
        dialogo = null; rechazo = "";
        await enviar("pnj", "elegir", { pnj: id, opcion: i + 1 });
        if (listo) { await enviar("pnj", "adios", { pnj: id }); return ""; }
        if (!await hasta(() => dialogo !== null || rechazo !== "", 1500) || !dialogo) { porque = rechazo || `la conversación con «${id}» se corta antes de llegar a ${que}`; break; }
      }
      await enviar("pnj", "adios", { pnj: id });
      return porque;
    };

    const objetos = () => s.features.stateOf("objetos");
    const colocar = async (modelo: string): Promise<string> => {
      await ir({ x: 3, z: 3 }, [0, 2, 5]);
      const antes = new Set(objetos().keys());
      await enviar("objetos", "colocar", { modelo, x: 4, y: 0, z: 4, ry: 0, nombre: "", decorado: true, tipo: "modelo", ext: "glb" });
      await hasta(() => [...objetos().keys()].some((k) => !antes.has(k)), 1500);
      return String([...objetos().keys()].find((k) => !antes.has(k)) ?? "");
    };

    /** A builder's action, as the page would do it. */
    const hacer = async (paso: Paso & { tipo: "hace" }): Promise<void> => {
      const a = paso.accion;
      if ((ACCIONES_PAGINA as readonly string[]).includes(a)) return enviar("misiones", "hace", { accion: a });
      const bloque = shaDeBiblioteca(paso.modelo || "bloque");
      if (a === "coloca") { await colocar(bloque); return; }
      if (a === "mueve" || a === "gira" || a === "escala" || a === "oculta" || a === "borra") {
        const id = await colocar(bloque), v = objetos().get(id) as Record<string, number> | undefined;
        if (!v) return;
        if (a === "oculta") return enviar("objetos", "ajustar", { id, oculto: true, volumen: 1, solido: false, colision: "ninguna", bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0, alcance: "todos", radio: 5, grupo: "auto", enlace: "" });
        if (a === "borra") return enviar("objetos", "borrar", { id, lote: "" });
        if (a === "gira") return enviar("objetos", "girar", { id, grados: 45 });
        return enviar("objetos", "mover", { id, lote: "", x: v.x + (a === "mueve" ? 1 : 0), y: v.y, z: v.z, rx: v.rx ?? 0, ry: v.ry ?? 0, rz: v.rz ?? 0, sx: a === "escala" ? 2 : v.sx ?? 1, sy: v.sy ?? 1, sz: v.sz ?? 1 });
      }
      const cables = s.features.stateOf("disparadores") as ReadonlyMap<string, Record<string, unknown>>;
      if (a === "dispara_cable") return pulsar(paso.disparador ?? "", cables, true);
      const nuevo = `prueba-${Math.floor(Math.random() * 1e6)}`;
      await ir({ x: 3, z: 3 }, [0, 2, 5]);
      const datos = { disparador: nuevo, nombre: "Prueba", tipo: "boton", x: 4, y: 0, z: 4, radio: 3, frase: "", senal: "", cooldown: 0, unSoloUso: false, receptores: JSON.stringify([{ accion: "suena", sonido: "campana" }]), invisible: false };
      if (a === "crea_cable") return enviar("disparadores", "crearDisparador", datos);
      // without a named cable, the player makes one of its own and works on that, never on someone else's
      const id = paso.disparador ?? nuevo;
      if (!paso.disparador) await enviar("disparadores", "crearDisparador", datos);
      else await ver(id, cables);
      const v = cables.get(id);
      if (!v) return; // the server will not count the step, and says why if it refused something
      if (v.bloqueada) await enviar("disparadores", "bloquear", { disparador: id, si: false });
      if (a === "borra_cable") return enviar("disparadores", "borrarDisparador", { disparador: id });
      await enviar("disparadores", "editarDisparador", { disparador: id, nombre: `${String(v.nombre).slice(0, 30)} (probado)`, tipo: v.tipo, x: v.x, y: v.y, z: v.z, radio: v.radio, frase: v.frase, senal: v.senal, cooldown: v.cooldown, unSoloUso: v.unSoloUso, receptores: v.receptores, invisible: v.invisible, mover: false });
    };

    const enElMundo = (id: string) => (me?.leer("disparadores.json") as { disparadores?: (Punto & { id: string; tipo: string; receptores?: { accion: string; mision?: string; espera?: number }[] })[] } | undefined)?.disparadores?.find((x) => x.id === id);

    /** Stand next to a cable so that the server tells the player about it. */
    async function ver(id: string, cables: ReadonlyMap<string, Record<string, unknown>>): Promise<void> {
      const d = (cables.get(id) as (Punto & { tipo: string }) | undefined) ?? enElMundo(id);
      if (d && await ir(d, [0.8, 1.2, 0])) await hasta(() => cables.has(id), 1500);
    }

    const pulsado = new Map<string, number>(); // cable → when this player last pressed it
    async function pulsar(id: string, cables: ReadonlyMap<string, Record<string, unknown>>, construyendo = false): Promise<void> {
      const lista = id ? [id] : [...cables.keys()];
      const elegido = lista.find((k) => cables.get(k)?.tipo === "boton") ?? lista[0] ?? "";
      await ver(elegido, cables);
      const v = (cables.get(elegido) ?? enElMundo(elegido)) as (Punto & { tipo?: string; activa?: boolean }) | undefined;
      if (!v) return;
      // only a step that asks the player to build may switch a cable on; the one that offers a quest is left as it is
      if (construyendo && v.activa === false) await enviar("disparadores", "activar", { disparador: elegido, si: true });
      if (v.tipo === "zona") { await ir({ x: v.x + 20, z: v.z }, [0, 3]); await ir(v); return; }
      await ir(v, [0.8, 1.2, 0]);
      // a person waits out the button's rest before pressing again, and so does this player
      const descanso = (v as { cooldown?: number }).cooldown ?? 0, antes = pulsado.get(elegido);
      if (descanso && antes !== undefined) await pausa(Math.max(0, Math.min(antes + descanso * 1000 + 300, fin) - Date.now()));
      await enviar("disparadores", "pulsar", { disparador: elegido });
      pulsado.set(elegido, Date.now());
    }

    /** The file that carries an id (else the one its name would have). */
    const ficheroDe = (dir: string, id: string): string => leer(dir).find((f) => { try { return (JSON.parse(f.texto) as { id?: unknown }).id === id; } catch { return false; } })?.fichero ?? `${dir}/${id}.json`;
    /** Where the step is written and how to mend a person or a thing nobody can stand next to. */
    const inalcanzable = (m: Mision, paso: Paso, dir: "pnj" | "cosas", id: string): string =>
      `aventura/${ficheroDe("misiones", m.id)}: pasos[${m.pasos.indexOf(paso)}] · arreglo: en aventura/${ficheroDe(dir, id)} pon «posicion» («x», «z») en suelo libre, fuera de sólidos, y quita «y» (o pon la altura del suelo en ese punto)`;

    /** Why a step cannot be done on foot: a person or a thing it names is walled in. */
    const tapiado = (m: Mision, paso: Paso): string => {
      const ids = paso.tipo === "habla_con" || paso.tipo === "recibe" || paso.tipo === "entrega" ? [paso.pnj] : paso.tipo === "usa" || paso.tipo === "coge" ? [paso.cosa] : paso.tipo === "marca" ? paso.cosas : [];
      const id = ids.find(preso);
      if (id === undefined) return "";
      const dir = A.pnjs.has(id) ? "pnj" : "cosas";
      return `«${id}» ${MUROS}. aventura/${ficheroDe("misiones", m.id)}: pasos[${m.pasos.indexOf(paso)}] · ${abrirHueco} (su «posicion» está en aventura/${ficheroDe(dir, id)})`;
    };

    /** Try one step; returns "" when the server counted it, else why not. */
    const intentar = async (m: Mision, paso: Paso): Promise<string> => {
      if (paso.espera) await pausa(Math.min(paso.espera * 1000 + 300, Math.max(0, fin - Date.now())));
      vivo(); rechazo = "";
      let antes = firma(m.id);
      const hecho = async (): Promise<string> => (await avanzo(m.id, antes) ? "" : rechazo || "el servidor no da el paso por hecho");
      if (paso.tipo === "llega_a") {
        const p = { x: paso.x, z: paso.z, y: paso.y };
        const fichero = ficheroDe("misiones", m.id);
        const arreglo = `aventura/${fichero}: pasos[${m.pasos.indexOf(paso)}] · arreglo: pon «x» y «z» en suelo libre, fuera de sólidos, y quita «y» (o pon la altura del suelo en ese punto)`;
        await ir({ x: p.x + paso.radio + 8, z: p.z }, [0, 3, 8]); // away first: arriving counts, standing there already must too
        antes = firma(m.id);
        if (!await ir(p, [0, paso.radio * 0.5, paso.radio * 0.9])) return `no hay sitio libre donde ponerse dentro de «${paso.lugar}» (${p.x}, ${p.z}; radio ${paso.radio}): está dentro de un sólido o fuera del mundo. ${arreglo}`;
        const porque = await hecho();
        if (!porque && encerrado?.(p.x, p.z, paso.radio, p.y)) return `«${paso.lugar}» (${p.x}, ${p.z}) ${MUROS}. aventura/${fichero}: pasos[${m.pasos.indexOf(paso)}] · ${abrirHueco}`;
        return porque && `no se llega a «${paso.lugar}» (${p.x}, ${p.z}${p.y ? `, altura ${p.y}` : ""}): ${porque}. ${arreglo}`;
      }
      if (paso.tipo === "habla_con" || paso.tipo === "recibe" || paso.tipo === "entrega") {
        const no = await abrir(paso.pnj);
        if (no) return `no se puede hablar con «${paso.pnj}»: ${no}${A.pnjs.has(paso.pnj) ? `. ${inalcanzable(m, paso, "pnj", paso.pnj)}` : ""}`;
        if (await avanzo(m.id, antes, 500)) { await enviar("pnj", "adios", { pnj: paso.pnj }); return ""; }
        await enviar("pnj", "adios", { pnj: paso.pnj });
        const tipos = paso.tipo === "entrega" ? ["entregar", "avanzar_paso"] : ["avanzar_paso", "entregar"];
        const porque = await conversar(paso.pnj, (op) => !!op.accion && op.accion.tipo !== "despedir" && op.accion.mision === m.id && tipos.includes(op.accion.tipo), "dar este paso");
        if (firma(m.id) !== antes || await avanzo(m.id, antes, 800)) return "";
        return porque || rechazo || "el servidor no da el paso por hecho";
      }
      if (paso.tipo === "usa" || paso.tipo === "coge") {
        const cosa = A.cosas.get(paso.cosa);
        if (!cosa) return `no existe la cosa «${paso.cosa}»`;
        if (!await ir({ x: cosa.posicion.x, z: cosa.posicion.z }, [0.6, 1, 0])) return `no hay sitio libre junto a «${cosa.nombre}». ${inalcanzable(m, paso, "cosas", paso.cosa)}`;
        dialogo = null;
        await enviar("misiones", "usar", { cosa: paso.cosa });
        if (await avanzo(m.id, antes)) return "";
        // a thing too high is found by x, z but the server does not let it be used from the floor
        if (!dialogo && cosa.posicion.y) return `${rechazo || "el servidor no da el paso por hecho"}. ${inalcanzable(m, paso, "cosas", paso.cosa)}`;
        if (dialogo) return await conversar(paso.cosa, (op) => !!op.accion && op.accion.tipo !== "despedir" && op.accion.mision === m.id, "dar este paso") || hecho();
        return rechazo || "el servidor no da el paso por hecho";
      }
      if (paso.tipo === "marca") {
        for (const id of paso.cosas) {
          const cosa = A.cosas.get(id);
          if (!cosa?.marcable) return `«${id}» no se puede marcar`;
          const no = await abrir(id);
          if (no) return `no se puede abrir «${cosa.nombre}»: ${no}. ${inalcanzable(m, paso, "cosas", id)}`;
          const d = dialogo as Dialogo | null, i = d ? [d.o1, d.o2, d.o3, d.o4].indexOf(cosa.marcable.marcar) : -1;
          if (i < 0) return `la ficha de «${cosa.nombre}» no ofrece marcarla`;
          await enviar("pnj", "elegir", { pnj: id, opcion: i + 1 });
        }
        return hecho();
      }
      if (paso.tipo === "foto") {
        const ob = paso.objetivo, lejos = Math.min(paso.distancia ?? 4, 4) * 0.8;
        for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          if (!await ir({ x: ob.x + dx * lejos, z: ob.z + dz * lejos }, [0])) continue;
          const yo = s.selfPosition(1), ojo = { x: yo.x, y: yo.y + 1.6, z: yo.z };
          const d = Math.hypot(ob.x - ojo.x, ob.y - ojo.y, ob.z - ojo.z) || 1;
          rechazo = "";
          await enviar("misiones", "foto", { ...ojo, fx: (ob.x - ojo.x) / d, fy: (ob.y - ojo.y) / d, fz: (ob.z - ojo.z) / d, fov: 60, aspecto: 1 });
          if (await avanzo(m.id, antes)) return "";
          await pausa(1100);
        }
        return rechazo || "ninguna foto desde cuatro lados cuenta";
      }
      if (paso.tipo === "hace") {
        if ((ACCIONES_MEDIA as readonly string[]).includes(paso.accion) || (ACCIONES_JUEGO as readonly string[]).includes(paso.accion) || (paso.veces ?? 1) > 1) throw new NoComprobable(`el guion no sabe hacer «${paso.accion}»${(paso.veces ?? 1) > 1 ? ` ${paso.veces} veces` : ""}: pruébelo una persona`);
        if (paso.disparador && !enElMundo(paso.disparador) && !s.features.stateOf("disparadores").has(paso.disparador)) return `no existe el cable «${paso.disparador}» en el mundo`;
        await hacer(paso); return hecho();
      }
      throw new NoComprobable(`el guion no sabe hacer un paso «${(paso as { tipo: string }).tipo}»`);
    };

    /** Accept the quest the way the world offers it. */
    const tomar = async (m: Mision): Promise<string> => {
      const da = (op: Opcion) => op.accion?.tipo === "dar_mision" && op.accion.mision === m.id;
      let porque = "nadie en el mundo ofrece esta aventura (ni una persona, ni una cosa, ni un cable)";
      for (const q of [...A.pnjs.values(), ...A.cosas.values()]) {
        if (!q.dialogo || !Object.values(q.dialogo.nodos).some((n) => n.opciones.some(da))) continue;
        if (preso(q.id)) {
          const paso = Math.max(0, m.pasos.findIndex((p) => Object.values(p).includes(q.id)));
          porque = `«${q.id}», que la ofrece, ${MUROS}. aventura/${ficheroDe("misiones", m.id)}: pasos[${paso}] · ${abrirHueco} (su «posicion» está en aventura/${ficheroDe(A.pnjs.has(q.id) ? "pnj" : "cosas", q.id)})`;
          continue;
        }
        const no = await conversar(q.id, da, "aceptarla");
        if (await hasta(() => !!vista(m.id), no ? 100 : 1500)) return "";
        porque = no || rechazo || "el servidor no la da";
        if (no.startsWith("no se puede hablar con")) {
          const dir = A.pnjs.has(q.id) ? "pnj" : "cosas", paso = m.pasos.find((p) => Object.values(p).includes(q.id));
          porque = `${no}. ${paso ? inalcanzable(m, paso, dir, q.id) : `arreglo: en aventura/${ficheroDe(dir, q.id)} pon «posicion» en suelo libre`}`;
        }
      }
      const cable = (me?.leer("disparadores.json") as { disparadores?: { id: string; receptores?: { accion: string; mision?: string }[] }[] } | undefined)?.disparadores
        ?.find((d) => d.receptores?.some((r) => r.accion === "da_paso" && r.mision === m.id));
      if (cable) {
        await pulsar(cable.id, s.features.stateOf("disparadores") as ReadonlyMap<string, Record<string, unknown>>);
        const espera = Math.max(0, ...(cable.receptores ?? []).map((r) => r.mision === m.id ? (r as { espera?: number }).espera ?? 0 : 0));
        if (await hasta(() => !!vista(m.id), espera * 1000 + 1500)) return "";
        porque = rechazo || `el cable «${cable.id}» no la da`;
      }
      return porque;
    };

    // quests in the order their requirements allow; the ones in a requirement loop (or needing an unknown quest) stay last
    const orden: Mision[] = [], puestas = new Set<string>(), quedan = [...A.misiones.values()];
    for (let cambio = true; cambio;) {
      cambio = false;
      for (const m of [...quedan]) if (m.requisitos.misiones.every((r) => puestas.has(r))) { orden.push(m); puestas.add(m.id); quedan.splice(quedan.indexOf(m), 1); cambio = true; }
    }
    const completas = new Set<string>();
    for (const m of [...orden, ...quedan]) {
      const r: MisionInforme = { mision: m.id, titulo: m.titulo, veredicto: "no_comprobable", llamadas: 0, pasos: m.pasos.map((p, i) => ({ n: i + 1, id: p.id, tipo: p.tipo, texto: p.texto, estado: "sin_probar" })) };
      informe.misiones.push(r);
      const antes = llamadas;
      let en = -1;
      try {
        vivo();
        const falta = m.requisitos.misiones.find((x) => !completas.has(x));
        if (falta) {
          if (!A.misiones.has(falta) || quedan.includes(m)) { r.veredicto = "atascada"; r.porque = `requiere «${falta}», que no se puede completar nunca (no existe o hay un círculo de requisitos)`; }
          else r.porque = `requiere «${falta}», que no se ha completado`;
          continue;
        }
        if (vista(m.id)?.estado !== "activa" && vista(m.id)?.estado !== "hecha") {
          const no = await tomar(m);
          if (no) { r.veredicto = "atascada"; r.porque = `no se puede empezar: ${no}`; continue; }
        }
        for (en = 0; en < m.pasos.length; en++) {
          const v = vista(m.id)!;
          if (v.estado === "hecha" || v.paso > en) { r.pasos[en].estado = "hecho"; continue; }
          const no = await intentar(m, m.pasos[en]) || tapiado(m, m.pasos[en]);
          if (no) { r.pasos[en].estado = "atascado"; r.pasos[en].porque = no; r.veredicto = "atascada"; r.porque = no; r.atasco = { paso: en + 1, id: m.pasos[en].id }; break; }
          r.pasos[en].estado = "hecho";
        }
        // the server's book decides, not the script's count
        if (!r.atasco && await hasta(() => vista(m.id)?.estado === "hecha", 6000)) { r.veredicto = "completada"; completas.add(m.id); }
        else if (!r.atasco) { r.veredicto = "atascada"; r.porque = "todos los pasos dados y el servidor no la da por terminada"; r.atasco = { paso: m.pasos.length, id: m.pasos[m.pasos.length - 1].id }; }
      } catch (e) {
        if (e instanceof Tope) { informe.topeAgotado = true; r.porque = "tope de tiempo agotado"; }
        else if (e instanceof NoComprobable) { r.porque = e.message; if (r.pasos[en]) { r.pasos[en].estado = "no_comprobable"; r.pasos[en].porque = e.message; } }
        else r.porque = `fallo del guion: ${(e as Error).message}`;
      } finally {
        r.llamadas = llamadas - antes;
        if (r.veredicto !== "completada" && !informe.topeAgotado && vista(m.id)?.estado === "activa") { s.features.send("misiones", "abandonar", { mision: m.id }); await pausa(200); }
      }
    }
    informe.llamadas = llamadas; informe.ms = Date.now() - t0;
    return informe;
  } finally {
    if (bomba) clearInterval(bomba);
    await srv?.close();
    rmSync(tmp, { recursive: true, force: true });
  }
}

export function texto(i: Informe): string {
  const out = [`Mundo «${i.mundo}»: ${i.misiones.length ? `${i.misiones.length} aventuras, ${i.llamadas} llamadas, ${(i.ms / 1000).toFixed(1)} s` : "sin aventuras"}${i.topeAgotado ? " (TOPE DE TIEMPO AGOTADO)" : ""}`];
  for (const m of i.misiones) {
    const hechos = m.pasos.filter((p) => p.estado === "hecho").length;
    out.push(`  ${m.veredicto === "no_comprobable" ? "NO COMPROBABLE" : m.veredicto.toUpperCase()}  ${m.mision}  ${hechos}/${m.pasos.length} pasos, ${m.llamadas} llamadas`);
    if (m.porque) out.push(`      ${m.atasco ? `paso ${m.atasco.paso} «${m.atasco.id}»: ` : ""}${m.porque}`);
  }
  for (const a of i.avisos) out.push(`  aviso del cargador: ${a}`);
  return out.join("\n");
}

export const codigo = (is: Informe[]): number => {
  const v = is.flatMap((i) => i.misiones.map((m) => m.veredicto));
  return v.includes("atascada") ? 1 : v.includes("no_comprobable") ? 2 : 0;
};

export async function principal(): Promise<void> {
  const args = process.argv.slice(2);
  const valor = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
  const raiz = join(import.meta.dirname, "..", "..", "..", "plantillas");
  const mundos = args.includes("--plantillas") ? readdirSync(raiz).filter((n) => existsSync(join(raiz, n, "aventura", "ficha.json"))).sort() : args.filter((a) => !a.startsWith("--"));
  const salir = (n: number, m: string) => { process.stderr.write(`${m}\n`, () => process.exit(n)); };
  if (!mundos.length) return salir(64, "uso: node tools/probar-aventura.ts <plantilla|carpeta> [--plantillas] [--json] [--tope=<s>] [--puerto=<n>]");
  const topeS = Number(valor("tope") ?? 300), puerto = Number(valor("puerto") ?? 0);
  if (!(topeS > 0) || !Number.isInteger(puerto)) return salir(64, "--tope va en segundos (> 0) y --puerto es un número");
  if (args.includes("--hijo")) {
    console.log = () => {}; // the server's own lines stay out of the report
    try {
      const i = await jugar(mundos[0], { topeMs: topeS * 1000, puerto });
      process.stdout.write(`\n${MARCA}${JSON.stringify(i)}\n`, () => process.exit(0));
    } catch (e) { salir(64, (e as Error).message); }
    return;
  }
  const fin = Date.now() + topeS * 1000, informes: Informe[] = [];
  for (const m of mundos) {
    try { informes.push(await probarMundo(m, { topeMs: fin - Date.now(), puerto })); }
    catch (e) { return salir(64, (e as Error).message); }
  }
  const i = args.includes("--json") ? JSON.stringify(informes, null, 2) : [...informes.map(texto), `Límites: ${LIMITES}`].join("\n");
  process.stdout.write(`${i}\n`, () => process.exit(codigo(informes)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) void principal();
