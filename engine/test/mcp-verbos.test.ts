// A07-M5: `verbos` and `hacer`, the two generic tools of the MCP bridge. The whole catalog is listed; a real server on a free port decides what is done.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startServer } from "../packages/server/src/server.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { webSocketClient } from "../packages/net/src/index.ts";
import { buildCatalog } from "../packages/feature/src/index.ts";
import type { Msg } from "../packages/feature/src/index.ts";
import { ANOTACIONES, PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { herramientasVerbos } from "../packages/agent/src/verbos-mcp.ts";
import { espera as queEspera, listarVerbos, revisarCampos } from "../packages/agent/src/catalogo-ia.ts";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import { clavePrivada, firmarBillete } from "../packages/agent/src/llave.ts";
import { CLAVE_ERROR } from "../packages/agent/src/errores.ts";
import funciones from "../features/servidor.ts";
import chatServer from "../features/chat/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearDisparadores } from "../features/disparadores/server.ts";
import { crearDados } from "../features/dados/server.ts";
import dardos from "../features/dardos/server.ts";
import { crearFunciones } from "../features/funciones/server.ts";
import { crearEntorno } from "../features/entorno/server.ts";
import { hasta } from "./util/base.ts";
import { ESPERA, numeroPedido } from "./util/confirma.ts";
import { carpeta } from "./util/tmp.ts";

const catalogo = buildCatalog(funciones.map((f) => f.feature)).catalog;

/** A real server and one bridge per agent: «jefa» may build and direct, «visita» may not. */
async function mundo() {
  const aventura = join(carpeta("mcp-verbos-"), "aventura");
  mkdirSync(join(aventura, "agentes"), { recursive: true });
  const claves = new Map<string, ReturnType<typeof clavePrivada>>();
  for (const [id, rol] of [["jefa", "administracion"], ["visita", "visitante"]] as const) {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    claves.set(id, clavePrivada(privateKey.export({ type: "pkcs8", format: "pem" }) as string));
    writeFileSync(join(aventura, "agentes", `${id}.json`), JSON.stringify({ formato: "agente@1", id, nombre: id, responsable: "Prueba", rol,
      clave: `ed25519:${publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("base64url")}` }));
  }
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, features: [chatServer, crearObjetos(), crearDisparadores(), crearDados({ torres: [{ id: "mesa", nombre: "Mesa", x: 1, z: 1 }], activa: false }), dardos, crearFunciones(), crearEntorno()],
    aventura, admin: "codigo-de-prueba", secret: "una-clave-de-prueba-larga", log: () => {}, version: "prueba" });
  const entrar = async (id: string) => {
    const puente = new PuenteMundo({ url: `ws://127.0.0.1:${srv.port}/ws`, id, firmar: (b) => firmarBillete({ ...b, privada: claves.get(id)! }), mas: herramientasVerbos, log: () => {} });
    puente.arrancar();
    await hasta(() => puente.cuerpo?.nombre && puente.cuerpo.dentro());
    const mcp = new ServidorMcp({ nombre: "t", version: "0", herramientas: () => puente.herramientas(), log: () => {} });
    const enviados: string[] = [], c = puente.cuerpo!, real = c.hacer.bind(c);
    c.hacer = (f, v, m) => { enviados.push(`${f}.${v}`); return real(f, v, m); };
    const usar = async (name: string, args: Record<string, unknown> = {}) => {
      const r = ((await mcp.atender({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })) as any).result;
      return { texto: r.content[0].text as string, codigo: r._meta?.[CLAVE_ERROR]?.codigo as string | undefined };
    };
    return { puente, usar, enviados };
  };
  return { srv, entrar, estado: (k: `${string}:${string}`) => new Map<string, Msg>(srv.inst.features.allState()).get(k) };
}
const cable = { disparador: "cartel", tipo: "boton", x: 2, y: 0, z: 2, receptores: JSON.stringify([{ accion: "suena", sonido: "campana" }]) };

test("«verbos» shows every intent of the catalog with its fields, limits and meaning; none is missing", () => {
  const permisos = new Map<string, Msg>(), indice = listarVerbos(catalogo, { permisos, construir: false });
  let n = 0;
  for (const f of catalogo.features.filter((x) => x.intents.length)) {
    const t = listarVerbos(catalogo, { pieza: f, permisos, construir: false }), lineas = t.split("\n");
    assert.match(indice, new RegExp(`- ${f.id}: `));
    for (const e of f.intents) {
      n++;
      const i = lineas.findIndex((l) => l.startsWith(`- ${f.id}.${e.name}`));
      assert.ok(i >= 0, `${f.id}.${e.name} is missing`);
      const resto = lineas.slice(i + 1), fin = resto.findIndex((l) => !l.startsWith("    ")), suyas = resto.slice(0, fin < 0 ? undefined : fin);
      for (const [k, d] of Object.entries(e.fields)) {
        const l = suyas.find((x) => x.startsWith(`    · ${k}: `));
        assert.ok(l?.includes(queEspera(d)), `${f.id}.${e.name}.${k}: ${l}`);
        if (d.describe) assert.ok(l!.includes(" — "), `${f.id}.${e.name}.${k} is not explained`);
      }
    }
  }
  assert.equal(n, catalogo.features.reduce((s, f) => s + f.intents.length, 0));
  assert.ok(n >= 183);
  assert.match(indice, new RegExp(`sabe hacer ${n} cosas`));
  assert.match(listarVerbos(catalogo, { texto: "cable", permisos, construir: false }), /disparadores\.crearDisparador/);
});

test("«verbos» leaves out the verbs of a piece the world switched off, and says how to switch it on", () => {
  const o = { permisos: new Map<string, Msg>(), construir: false, interruptores: new Map<string, Msg>([["dardos", { activa: false, fija: false }], ["pesca", { activa: true, fija: false }]]) };
  const indice = listarVerbos(catalogo, o), pieza = catalogo.features.find((f) => f.id === "dardos")!;
  assert.doesNotMatch(indice, /^- dardos: /m);
  assert.match(indice, /^- pesca: /m);
  assert.match(indice, /Apagadas en este mundo[^\n]*: dardos\./);
  assert.doesNotMatch(listarVerbos(catalogo, { ...o, texto: "dardo" }), /- dardos\./);
  const sola = listarVerbos(catalogo, { ...o, pieza });
  assert.match(sola, /«dardos» está apagada[^\n]*funcion: "dardos", activa: true/);
  assert.doesNotMatch(sola, /dardos\./);
});

test("the declared tools exist, and a verb that replaces a whole entry keeps what is not said", () => {
  const todos = new Map<string, (typeof catalogo.features)[number]["intents"][number]>(catalogo.features.flatMap((f) => f.intents.map((e) => [`${f.id}.${e.name}`, e] as const)));
  for (const e of todos.values()) if (e.reserved?.tool) assert.ok(Object.hasOwn(ANOTACIONES, e.reserved.tool), e.reserved.tool);
  const e = todos.get("elementos.cambiar")!, actual: Msg = {};
  for (const [k, f] of Object.entries(e.fields)) actual[k] = f.kind === "enum" ? f.values[0]! : f.kind === "text" ? "a" : f.kind === "bool" ? true : f.min;
  const r = revisarCampos(e, { id: "a" }, actual);
  assert.ok(r.ok);
  assert.deepEqual(r.msg, actual);
  assert.deepEqual(r.defecto, []);
});

test("in a real world: with permission a wire is made and a piece switched on; without it, the server's reason; nothing wrong or careless leaves", { timeout: 60_000 }, async () => {
  const m = await mundo(), jefa = await m.entrar("jefa"), visita = await m.entrar("visita");
  try {
    await hasta(() => jefa.puente.puedeConstruir);
    assert.deepEqual(jefa.puente.herramientas().map((h) => h.name).slice(-2), ["verbos", "hacer"]);
    // what is wrong is said before it leaves: which field, what it takes, what it looks like
    const mal = async (args: Record<string, unknown>, codigo: string, ...dice: RegExp[]) => {
      const antes = jefa.enviados.length, r = await jefa.usar("hacer", args);
      assert.equal(r.codigo, codigo, r.texto);
      for (const d of dice) assert.match(r.texto, d);
      assert.equal(jefa.enviados.length, antes, "it was sent");
    };
    await mal({ pieza: "disparadores", verbo: "crearDisparador", campos: { ...cable, x: "dos" } }, "CAMPO_MAL_PUESTO", /«x».*número de -?\d+ a \d+/);
    await mal({ pieza: "disparadores", verbo: "crearDisparador", campos: { ...cable, radios: 3 } }, "CAMPO_MAL_PUESTO", /«radios» no es un campo/, /radio\b/);
    await mal({ pieza: "disparadores", verbo: "crearDisparador", campos: { disparador: "a" } }, "CAMPO_MAL_PUESTO", /falta «tipo»: uno de: zona/);
    await mal({ pieza: "disparador", verbo: "crearDisparador" }, "VERBO_DESCONOCIDO", /Se parecen: «disparadores»/);
    await mal({ pieza: "disparadores", verbo: "crearDisparado" }, "VERBO_DESCONOCIDO", /«crearDisparador»/);
    // the cares of today are kept
    await mal({ pieza: "objetos", verbo: "colocar", campos: { modelo: "a", x: 0, z: 0 } }, "OTRA_HERRAMIENTA", /«colocar»/);
    await mal({ pieza: "chat", verbo: "decir", campos: { texto: "/dueño" } }, "OTRA_HERRAMIENTA", /«decir»/);
    await mal({ pieza: "objetos", verbo: "encargo", campos: {} }, "RESERVADO");
    await mal({ pieza: "objetos", verbo: "reiniciar" }, "FALTA_CONFIRMAR", /TODOS los objetos/);
    // with permission
    const creado = await jefa.usar("hacer", { pieza: "disparadores", verbo: "crearDisparador", campos: cable });
    assert.equal(creado.codigo, undefined, creado.texto);
    assert.match(creado.texto, /creado/);
    assert.ok(m.estado("disparadores:cartel"), "the wire is in the world");
    const poner = (activa: boolean) => jefa.usar("hacer", { pieza: "funciones", verbo: "poner", campos: { funcion: "dardos", activa } });
    assert.equal((await poner(false)).codigo, undefined);
    assert.equal(m.estado("funciones:dardos")?.activa, false);
    const encendida = await poner(true);
    assert.equal(encendida.codigo, undefined, encendida.texto);
    assert.match(encendida.texto, /cambiada[\s\S]*encendida/);
    assert.equal(m.estado("funciones:dardos")?.activa, true, "the piece is on");
    // the dice ask for somebody who directs: an AI never does (roles-mundo.ts PERMISOS_IA), whatever its role, and is told so
    const dados = await jefa.usar("hacer", { pieza: "dados", verbo: "encender", campos: { activa: true } });
    assert.equal(dados.codigo, "RECHAZADO_POR_EL_MUNDO", dados.texto);
    assert.match(dados.texto, /quien dirige aquí/);
    // without it: the server's own words, inside the fence
    const no = await visita.usar("hacer", { pieza: "disparadores", verbo: "crearDisparador", campos: { ...cable, disparador: "otro" } });
    assert.equal(no.codigo, "RECHAZADO_POR_EL_MUNDO", no.texto);
    assert.match(no.texto, /<material[^>]*>[\s\S]*constru[\s\S]*<\/material>/);
    assert.deepEqual(visita.enviados.filter((x) => x.startsWith("disparadores")), ["disparadores.crearDisparador"], "the server decided, not the bridge");
    assert.equal(m.estado("disparadores:otro"), undefined);
    assert.equal((await visita.usar("hacer", { pieza: "dados", verbo: "encender", campos: { activa: false } })).codigo, "RECHAZADO_POR_EL_MUNDO");
    // confirmed, it is sent; D-186: the AI's own «confirmar» is not a person's yes, which the server waits for
    const borrar = () => jefa.usar("hacer", { pieza: "disparadores", verbo: "borrarDisparador", campos: { disparador: "cartel" }, confirmar: true });
    const nadie = await borrar();
    assert.equal(nadie.codigo, "RECHAZADO_POR_EL_MUNDO", nadie.texto);
    assert.match(nadie.texto, /none is connected now/);
    assert.ok(m.estado("disparadores:cartel"), "nobody to say yes: the wire stays");
    const ws = webSocketClient(`ws://127.0.0.1:${m.srv.port}`), persona = new ClientSession(ws, { identity: { load: () => null, save: () => {} } }), avisos: string[] = [];
    persona.features.tap((f, e, msg) => { if (f === "chat" && e === "aviso") avisos.push(String(msg.texto)); });
    const orden = (texto: string) => assert.ok(persona.features.send("chat", "decir", { texto }).ok, texto);
    try {
      await hasta(() => persona.who);
      orden("/dueño codigo-de-prueba");
      await hasta(() => avisos.length);
      const pedido = await borrar();
      assert.equal(pedido.codigo, "RECHAZADO_POR_EL_MUNDO", pedido.texto);
      assert.ok(pedido.texto.includes(ESPERA.en), pedido.texto);
      assert.ok(m.estado("disparadores:cartel"), "held until the person answers");
      await hasta(() => numeroPedido(avisos));
      orden(`/confirmar ${numeroPedido(avisos)}`);
      await hasta(() => m.estado("disparadores:cartel") === undefined);
    } finally { ws.close(); }
    // silence is told as silence
    const c = jefa.puente.cuerpo!;
    c.hacer = () => ({ ok: true });
    const t0 = performance.now(), nada = await jefa.usar("hacer", { pieza: "dados", verbo: "tirar", campos: { sitio: "mesa", dados: "1d6" } });
    assert.equal(nada.codigo, "SIN_CONFIRMAR", nada.texto);
    assert.match(nada.texto, /no ha contestado/);
    assert.ok(performance.now() - t0 < 6000);
  } finally { jefa.puente.parar(); visita.puente.parar(); await m.srv.close(); }
});
