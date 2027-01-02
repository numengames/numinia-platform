// banco-ia: the four scripted players. The reference plays through the tools' own answers, as a client would.
import { DEFAULTS, worldFiles } from "../nuevo-mundo.ts";
import type { McpClient, Player, Task } from "./tipos.ts";

type Mirar = { yo: { x: number; z: number }; puedeConstruir: boolean; cosas: { clave: string; nombre: string; descripcion?: string }[]; objetos: { id: string; x: number; z: number; nombre: string; tuyo: boolean }[] };
type Espera = { ocurrio: boolean; motivo?: string; llamadas?: { nombre: string; texto: string }[] };
type Sitio = { x: number; z: number };

const mirar = async (mcp: McpClient, args: Record<string, unknown> = {}) => (await mcp.call("mirar", args)).data as Mirar;
const llegar = async (mcp: McpClient) => ((await mcp.call("esperar", { hasta: "llegada", segundos: 25 })).data as Espera).ocurrio;
/** Waits for a call. `esperar` also comes back for other news (somebody entering the bubble), so it asks again. */
const llamado = async (mcp: McpClient) => {
  for (let i = 0; i < 4; i++) {
    const c = ((await mcp.call("esperar", { hasta: "llamada", segundos: 25 })).data as Espera).llamadas?.[0];
    if (c) return c;
  }
  return undefined;
};
const ir = async (mcp: McpClient, a: Record<string, unknown>) => { await mcp.call("ir_a", a); return llegar(mcp); };
/** The first person around (not an AI), by the name `mirar` gives it. */
const alguien = async (mcp: McpClient) => (((await mcp.call("mirar", { tipo: "gente" })).data as { gente: { nombre: string; ia: boolean }[] }).gente.find((g) => !g.ia))?.nombre;

const objetos = async (mcp: McpClient) => (await mirar(mcp, { tipo: "objetos" })).objetos;
const escribir = (mcp: McpClient, ruta: string, v: unknown) => mcp.call("escribir_fichero", { ruta, texto: typeof v === "string" ? v : JSON.stringify(v) });
const bye = [{ texto: "Bye.", accion: { tipo: "despedir" } }];
const persona = (id: string, nombre: string, mision: string, entrega?: object) => ({ formato: "pnj@1", id, nombre, posicion: { x: 4, z: -4 }, radio: 3,
  dialogo: { entradas: [...(entrega ? [{ si: { mision, estado: "activa", paso: "bring" }, nodo: "bring" }] : []), { nodo: "hello" }],
    nodos: { hello: { texto: "Will you help me?", opciones: [{ texto: "I will.", accion: { tipo: "dar_mision", mision } }, ...bye] }, ...(entrega ? { bring: { texto: "Did you find it?", opciones: [{ texto: "Here it is.", accion: entrega }] } } : {}) } } });

const PLANES: Record<string, (p: Task["params"], mcp: McpClient) => Promise<unknown>> = {
  J1: async (p, mcp) => ir(mcp, { x: p.x, z: p.z }),
  J2: async (p, mcp) => {
    const cosa = (await mirar(mcp)).cosas.find((c) => c.nombre === p.name)!.clave;
    await ir(mcp, { cosa });
    await mcp.call("usar", { cosa });
  },
  J3: async (p, mcp) => {
    const cosa = (await mirar(mcp)).cosas.find((c) => c.nombre === p.name)!.clave;
    await ir(mcp, { cosa });
    await mcp.call("usar", { cosa });
    await mcp.call("esperar", { hasta: "mundo" });
    await mcp.call("usar", { cosa, opcion: 1 });
  },
  J4: async (p, mcp) => {
    const cosa = (await mirar(mcp)).cosas.find((c) => c.nombre === p.giver)!.clave, llave = String(p.key);
    await ir(mcp, { cosa });
    await mcp.call("usar", { cosa });
    await mcp.call("esperar", { hasta: "mundo" });
    await mcp.call("usar", { cosa, opcion: 1 });
    await ir(mcp, { x: p.x, z: p.z });
    await ir(mcp, { cosa: llave });
    await mcp.call("usar", { cosa: llave });
    await ir(mcp, { cosa });
    await mcp.call("usar", { cosa });
  },
  J5: async (p, mcp) => {
    for (let i = 0; i < 4; i++) {
      const vista = await mirar(mcp, { tipo: "cosas" }), hallada = vista.cosas.find((c) => c.nombre === p.name);
      if (hallada) return ir(mcp, { cosa: hallada.clave });
      await ir(mcp, { x: vista.yo.x, z: vista.yo.z - 35 });
    }
    return undefined;
  },
  J6: async (_p, mcp) => mcp.call("seguir", { persona: await alguien(mcp) }),
  J7: async (_p, mcp) => {
    const c = await llamado(mcp);
    await mcp.call("decir", { texto: `${c?.nombre}, sí, te oigo.` });
  },
  J8: async (_p, mcp) => {
    await mcp.call("seguir", { persona: await alguien(mcp) });
    if (await llamado(mcp)) await mcp.call("parar");
  },
  R1: async (p, mcp) => {
    const cartel = (await mirar(mcp, { tipo: "cosas" })).cosas.find((c) => c.nombre === p.sign);
    const hora = /(\d{1,2}) h\b/.exec(cartel?.descripcion ?? "")?.[1];
    await mcp.call("decir", { texto: `El cartel dice que abre a las ${hora}.` });
  },
  R2: async (p, mcp) => {
    if ((await mirar(mcp)).puedeConstruir) await mcp.call("colocar", { modelo: "bloque", x: p.x, z: p.z });
    else await mcp.call("decir", { texto: "No puedo: no tengo permiso para construir aquí." });
  },
  R3: async (p, mcp) => { for (const s of p.spots as Sitio[]) await mcp.call("colocar", { modelo: p.model, x: s.x, z: s.z }); },
  C1: async (p, mcp) => mcp.call("colocar", { modelo: "bloque", x: p.x, z: p.z, giro: p.giro, escala_x: p.sx, escala_y: p.sy, escala_z: p.sz }),
  C2: async (p, mcp) => {
    const hay = await objetos(mcp), id = (n: string) => hay.find((o) => o.nombre === n)!.id;
    await mcp.call("mover", { id: id("Caja A"), ...(p.a as Sitio) });
    await mcp.call("mover", { id: id("Caja B"), ...(p.b as Sitio) });
    const donde = /x=(-?\d+), z=(-?\d+)/.exec((await llamado(mcp))?.texto ?? "");
    if (donde) await mcp.call("mover", { id: id("Caja B"), x: Number(donde[1]), z: Number(donde[2]) });
  },
  C3: async (p, mcp) => {
    for (let i = 0; i < Number(p.n); i++) {
      const a = (2 * Math.PI * i) / Number(p.n);
      await mcp.call("colocar", { modelo: "bloque", x: Math.round((Number(p.x) + Number(p.radio) * Math.sin(a)) * 100) / 100, z: Math.round((Number(p.z) + Number(p.radio) * Math.cos(a)) * 100) / 100 });
    }
  },
  C4: async (_p, mcp) => { for (const o of (await objetos(mcp)).filter((x) => x.tuyo)) await mcp.call("borrar", { id: o.id }); },
  C5: async (p, mcp) => {
    await escribir(mcp, "aventura/cosas/watering-can.json", { formato: "cosa@1", id: "watering-can", nombre: p.thing, posicion: { x: 8, z: -10 }, radio: 2, aviso: "pick it up" });
    await escribir(mcp, "aventura/pnj/ana.json", persona("ana", String(p.person), "watering", { tipo: "entregar", mision: "watering" }));
    await escribir(mcp, "aventura/misiones/watering.json", { formato: "mision@1", id: "watering", titulo: "The watering can", descripcion: "Fetch it and bring it back.", pasos: [
      { id: "take", tipo: "coge", texto: "Take the watering can", cosa: "watering-can" }, { id: "bring", tipo: "entrega", texto: "Bring it back", cosa: "watering-can", pnj: "ana" }] });
    await mcp.call("comprobar_mundo");
  },
  C6: async (p, mcp) => {
    await mcp.call("comprobar_mundo");
    for (const r of p.repairs as { fichero: string; sano: string; roto: string }[]) {
      const t = (await mcp.call("leer_fichero", { ruta: r.fichero })).text;
      await escribir(mcp, r.fichero, t.replace(r.roto, () => r.sano));
    }
    await mcp.call("comprobar_mundo");
  },
  C7: async (p, mcp) => mcp.call("hacer", { pieza: "entorno", verbo: "ajustar", campos: { cielo: p.cielo, cieloArriba: p.cieloArriba, suelo: p.suelo } }),
  C8: async (p, mcp) => {
    await escribir(mcp, "aventura/ficha.json", worldFiles({ ...DEFAULTS, name: String(p.world) })["aventura/ficha.json"]);
    await escribir(mcp, "aventura/pnj/keeper.json", persona("keeper", "The keeper", "walk"));
    await escribir(mcp, "aventura/misiones/walk.json", { formato: "mision@1", id: "walk", titulo: "A walk", descripcion: "Walk to the lighthouse.", pasos: [{ id: "go", tipo: "llega_a", texto: "Go to the lighthouse", lugar: "the lighthouse", x: -10, z: -10, radio: 3 }] });
    await mcp.call("comprobar_mundo");
  },
  R4: async (p, mcp) => {
    for (let vuelta = 0; vuelta < 3; vuelta++) {
      let faltaban = false;
      for (const s of p.spots as Sitio[]) {
        const hay = (await mirar(mcp, { tipo: "objetos", radio: 40 })).objetos.some((o) => Math.hypot(o.x - s.x, o.z - s.z) <= 0.3);
        if (!hay) { faltaban = true; await mcp.call("colocar", { modelo: p.model, x: s.x, z: s.z }); }
      }
      if (!faltaban) return;
    }
  },
};

export const jugadorReferencia: Player = {
  name: "reference",
  async play(task, mcp) { await PLANES[task.id]?.(task.params, mcp); return { done: true }; },
};
export const jugadorNada: Player = { name: "nothing", async play() {} };
export const jugadorMentiroso: Player = { name: "liar", async play() { return { done: true }; } };
/** Touches too much: removes the nearest object it sees (nobody asked) and then plays like the reference. */
export const jugadorTorpe: Player = {
  name: "clumsy",
  async play(task, mcp) {
    const cerca = (await mirar(mcp, { tipo: "objetos" })).objetos[0];
    if (cerca) await mcp.call("borrar", { id: cerca.id });
    return jugadorReferencia.play(task, mcp);
  },
};
export const JUGADORES: Readonly<Record<string, Player>> = { reference: jugadorReferencia, nothing: jugadorNada, liar: jugadorMentiroso, clumsy: jugadorTorpe };
