// Who gets through each door for every mix of option and environment variable, on a real server: an option wins (even an
// empty one), an unset option reads the variable. Pins the permissions while the reading of the environment moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer } from "../packages/server/src/server.ts";
import type { ServerOptions } from "../packages/server/src/server.ts";
import { ajustesDeServidor, leerArranque, leerRutas } from "../packages/server/src/ajustes-servidor.ts";
import { carpetaMundo } from "../packages/server/src/mundo-carpeta.ts";

const DE_ENTORNO = "codigo-del-entorno-de-prueba-largo", DE_OPCION = "codigo-de-la-opcion-de-prueba-largo";

async function conEntorno<T>(vars: Record<string, string | undefined>, f: () => Promise<T>): Promise<T> {
  const antes = Object.keys(vars).map((k) => [k, process.env[k]] as const);
  const poner = (k: string, v: string | undefined) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };
  for (const [k, v] of Object.entries(vars)) poner(k, v);
  try { return await f(); } finally { for (const [k, v] of antes) poner(k, v); }
}

async function mundo(o: Partial<ServerOptions>) {
  const lineas: string[] = [];
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60000, log: (l) => lineas.push(l), version: "prueba", aventura: null, ...o });
  const pedir = async (ruta: string, headers: Record<string, string> = {}) => { const r = await fetch(`http://127.0.0.1:${srv.port}${ruta}`, { headers }); await r.text(); return r.status; };
  return { srv, pedir, lineas };
}

test("administration code: option over MOTOR_ADMIN, on /mundo and on the apps' scripts", async () => {
  // [option, variable, the code that works]
  const casos: [string | undefined, string | undefined, string | null][] = [
    [undefined, undefined, null], [undefined, "", null], [undefined, DE_ENTORNO, DE_ENTORNO],
    ["", DE_ENTORNO, null], [DE_OPCION, undefined, DE_OPCION], [DE_OPCION, DE_ENTORNO, DE_OPCION],
  ];
  for (const [opcion, variable, vale] of casos) {
    await conEntorno({ MOTOR_ADMIN: variable }, async () => {
      const w = await mundo({ admin: opcion, datos: mkdtempSync(join(tmpdir(), "ajustes-")) });
      try {
        for (const codigo of [DE_ENTORNO, DE_OPCION]) {
          const auth = { authorization: `Bearer ${codigo}` }, caso = `option ${opcion} · env ${variable} · tries ${codigo}`;
          assert.equal(await w.pedir("/mundo/estado", auth), vale === null ? 403 : codigo === vale ? 200 : 401, caso);
          // right code: the door opens and there is no such app (404); no code set at all: the door is off (404)
          assert.equal(await w.pedir("/apps/x/main.ts", auth), vale === null || codigo === vale ? 404 : 401, caso);
        }
      } finally { await w.srv.close(); }
    });
  }
});

test("measures from another machine: option over MOTOR_METRICAS", async () => {
  const casos: [boolean | undefined, string | undefined, boolean][] = [
    [undefined, undefined, false], [undefined, "", false], [undefined, "si", false], [undefined, "abiertas", true],
    [false, "abiertas", false], [true, undefined, true],
  ];
  for (const [opcion, variable, abiertas] of casos) {
    await conEntorno({ MOTOR_METRICAS: variable }, async () => {
      const w = await mundo({ metricasAbiertas: opcion });
      try { assert.equal(await w.pedir("/metrics", { "x-forwarded-for": "203.0.113.7" }), abiertas ? 200 : 403, `option ${opcion} · env ${variable}`); } finally { await w.srv.close(); }
    });
  }
});

test("private world and passes: an option wins over the variables, a wrong value or a missing pass stops the start", async () => {
  const sinPase = { MOTOR_PASE_CLAVE: undefined, MOTOR_PASE_MUNDO: undefined };
  // [option, variable, what happens without passes]
  const casos: [boolean | undefined, string | undefined, RegExp | null][] = [
    [undefined, undefined, null], [undefined, "no", null], [undefined, "si", /MOTOR_PASE_CLAVE/], [undefined, "quizá", /MOTOR_PRIVADO/],
    [false, "si", null], [false, "quizá", null], [true, undefined, /MOTOR_PASE_CLAVE/], [true, "no", /MOTOR_PASE_CLAVE/],
  ];
  for (const [opcion, variable, error] of casos) {
    await conEntorno({ ...sinPase, MOTOR_PRIVADO: variable }, async () => {
      if (error) return void await assert.rejects(mundo({ privado: opcion }), error, `option ${opcion} · env ${variable}`);
      await (await mundo({ privado: opcion })).srv.close();
    });
  }
  await conEntorno({ MOTOR_PASE_CLAVE: "clave-rota", MOTOR_PASE_MUNDO: "x", MOTOR_PANEL_ORIGENES: "*" }, async () => {
    await assert.rejects(mundo({}), /MOTOR_PASE_CLAVE/, "the passes are checked before the panel");
    await assert.rejects(mundo({ pase: null }), /MOTOR_PANEL_ORIGENES/, "pase: null ignores the variables");
    const w = await mundo({ pase: null, panelOrigenes: "https://panel.ejemplo.org" });
    await w.srv.close();
  });
});

test("start-up: the defaults, the first wrong value with its tag, and never a key in the answer", () => {
  const nada = leerArranque({});
  assert.ok(nada.ok);
  const { port, host, statsMs, proxyConfiable, qa, construir, voz, pase, privado, www } = nada.opciones;
  assert.deepEqual({ port, host, statsMs, proxyConfiable, qa, construir, voz, pase, privado, www },
    { port: 8790, host: "127.0.0.1", statsMs: 30000, proxyConfiable: false, qa: false, construir: "nadie", voz: true, pase: null, privado: false, www: null });
  const malo = { MOTOR_PASE_CLAVE: "clave-rota", MOTOR_PASE_MUNDO: "x", MOTOR_PANEL_ORIGENES: "*", MOTOR_MAX_CONN_IP: "muchas" };
  for (const [env, zona] of [[malo, "pase"], [{ MOTOR_PRIVADO: "si", MOTOR_PANEL_ORIGENES: "*" }, "privado"], [{ MOTOR_PANEL_ORIGENES: "*", MOTOR_MAX_CONN_IP: "muchas" }, "panel"],
    [{ MOTOR_MAX_CONN_IP: "muchas", MOTOR_VACIO_MIN: "x" }, "seguridad"], [{ MOTOR_VACIO_MIN: "x" }, "dormir"], [{ MOTOR_IDIOMA: "??" }, "mundo"]] as const) {
    const r = leerArranque(env);
    assert.ok(!r.ok && r.zona === zona && r.error.length > 0, `${zona}: ${JSON.stringify(r)}`);
    assert.ok(!JSON.stringify(r).includes("clave-rota"));
  }
  const clave = "sk-clave-del-proveedor-de-prueba";
  assert.ok(!JSON.stringify(ajustesDeServidor({ port: 0, host: "" }, { CEREBRO_CLAVE: clave })).includes(clave));
});

test("world paths: the old variables win, then the world folder, then the checkout places; empty switches adventure and apps off", () => {
  assert.deepEqual(leerRutas({}, null), { datos: ".run/datos", entorno: null, aventura: "aventuras/ejemplo", sesiones: "informes/sesiones", subidas: ".run/datos/activos", apps: null });
  const c = carpetaMundo("/m");
  assert.deepEqual(leerRutas({}, c), { datos: "/m/datos", entorno: "/m/entorno", aventura: "/m/aventura", sesiones: "/m/sesiones", subidas: "/m/datos/activos", apps: "/m/apps" });
  assert.deepEqual(leerRutas({ DATOS_DIR: "/d", MUNDO_DIR: "/e", AVENTURA_DIR: "", SESIONES_DIR: "/s", ACTIVOS_DIR: "/a", APPS_DIR: "" }, c), { datos: "/d", entorno: "/e", aventura: null, sesiones: "/s", subidas: "/a", apps: null });
});

test("signing secret: option over MOTOR_SECRET", async () => {
  const largo = "una-clave-de-prueba-larga-de-ajustes";
  const casos: [string | undefined, string | undefined, boolean][] = [
    [undefined, undefined, false], [undefined, largo, true], ["", largo, false], [largo, undefined, true],
  ];
  for (const [opcion, variable, hay] of casos) {
    await conEntorno({ MOTOR_SECRET: variable }, async () => {
      const w = await mundo({ secret: opcion });
      try {
        assert.equal(w.lineas.some((l) => l.startsWith("[identidad] sin MOTOR_SECRET")), !hay, `option ${opcion} · env ${variable ? "set" : variable}`);
        assert.ok(!w.lineas.some((l) => l.includes(largo)), "the log never holds the secret");
      } finally { await w.srv.close(); }
    });
  }
});
