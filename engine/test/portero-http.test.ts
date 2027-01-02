// H3: the gatekeeper's HTTP door. Real HTTP and real WebSocket over loopback ephemeral ports: a fake world (upstream)
// and the door in front of it. Nothing here touches a fixed port, a process, a file or a service.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { IncomingHttpHeaders, IncomingMessage, Server, ServerResponse } from "node:http";
import { createHash } from "node:crypto";
import { WebSocket, WebSocketServer } from "ws";
import { puerta } from "../packages/server/src/portero-http.ts";
import { sleep } from "./util/base.ts";

const until = async (f: () => boolean, ms = 3000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) assert.fail("timed out waiting for a condition"); await sleep(10); } };
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

type Visto = { reqs: { method: string; url: string; host: string | undefined; len: number; sha: string; headers: IncomingHttpHeaders }[]; ws: string[]; wsCerrados: number; abortados: number };
type Mundo = { port: number; visto: Visto; cerrar: () => Promise<void> };
const limpieza: (() => Promise<void> | void)[] = [];
const escuchar = (s: Server) => new Promise<number>((ok) => s.listen(0, "127.0.0.1", () => ok((s.address() as { port: number }).port)));

// The fake world: records what reached it, streams on /stream, echoes WebSocket frames.
const mundo = async (): Promise<Mundo> => {
  const visto: Visto = { reqs: [], ws: [], wsCerrados: 0, abortados: 0 };
  const srv = http.createServer((req, res) => {
    const trozos: Buffer[] = [];
    req.on("data", (c: Buffer) => trozos.push(c));
    req.on("end", () => {
      const cuerpo = Buffer.concat(trozos);
      visto.reqs.push({ method: req.method!, url: req.url!, host: req.headers.host, len: cuerpo.length, sha: sha(cuerpo), headers: req.headers });
      const url = new URL(req.url!, "http://x");
      if (url.pathname === "/stream") {
        res.writeHead(200, { "content-type": "text/plain" });
        res.write("uno\n");
        const t = setTimeout(() => res.end("dos\n"), 400);
        res.on("close", () => { clearTimeout(t); if (!res.writableFinished) visto.abortados++; });
        return;
      }
      if (url.pathname === "/cookies") { res.writeHead(201, { "set-cookie": ["a=1; Path=/", "b=2; Path=/"], "x-mundo": "si" }); return void res.end("galletas"); }
      if (url.pathname === "/status") { res.writeHead(200, { "content-type": "application/json" }); return void res.end('{"dormido":false,"conectados":3}'); }
      if (url.pathname === "/eco") { res.writeHead(200, { "content-type": "application/json" }); return void res.end(JSON.stringify({ method: req.method, url: req.url, host: req.headers.host, len: cuerpo.length, sha: sha(cuerpo) })); }
      if (url.pathname === "/nada") { res.writeHead(404, { "content-type": "text/plain" }); return void res.end("no hay"); }
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<!doctype html><title>mundo</title>hola");
    });
  });
  const wss = new WebSocketServer({ server: srv });
  wss.on("connection", (s, req) => {
    visto.ws.push(req.url!);
    s.on("message", (d, bin) => { if (!bin && d.toString() === "adios") return void s.terminate(); s.send(d, { binary: bin }); });
    s.on("close", () => { visto.wsCerrados++; });
  });
  const port = await escuchar(srv);
  const m: Mundo = { port, visto, cerrar: async () => { for (const c of wss.clients) c.terminate(); srv.closeAllConnections(); await new Promise<void>((r) => srv.close(() => r())); } };
  limpieza.push(m.cerrar);
  return m;
};

type Op = Parameters<typeof puerta>[0];
const abrir = async (op: Op) => {
  const s = puerta(op);
  const port = await escuchar(s);
  limpieza.push(() => new Promise<void>((r) => { s.close(() => r()); s.closeAllConnections(); }));
  return { s, port };
};
const limpiar = async () => { while (limpieza.length) await limpieza.pop()!(); };

type R = { status: number; headers: IncomingHttpHeaders; body: string };
const pedir = (port: number, o: { method?: string; path: string; headers?: Record<string, string>; body?: Buffer | string }) => new Promise<R>((ok, ko) => {
  const cl = o.body === undefined ? {} : { "content-length": String(Buffer.byteLength(o.body)) }; // a DELETE body gets no framing from the client otherwise
  const req = http.request({ host: "127.0.0.1", port, method: o.method ?? "GET", path: o.path, headers: { ...cl, ...o.headers }, agent: false }, (res) => {
    const t: Buffer[] = []; res.on("data", (c: Buffer) => t.push(c)); res.on("end", () => ok({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(t).toString() })); res.on("error", ko);
  });
  req.on("error", ko); req.end(o.body);
});
const NAV = { accept: "text/html,application/xhtml+xml,*/*;q=0.8", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "user-agent": "Mozilla/5.0 (test)" };
const diferido = <T>() => { let ok!: (v: T) => void, ko!: (e: unknown) => void; const p = new Promise<T>((a, b) => { ok = a; ko = b; }); return { p, ok, ko }; };

// A door whose world can be asleep (puerto undefined) or awake; counts how many times it is woken.
const banco = (m: Mundo | null, extra: Partial<Op> & { despertar?: Op["despertar"] } = {}) => {
  const e = { puerto: undefined as number | undefined, despertares: 0, fichas: 0 };
  const op: Op = {
    actual: () => e.puerto,
    despertar: extra.despertar ?? (async () => { e.despertares++; e.puerto = m!.port; return m!.port; }),
    ...(extra.ficha ? { ficha: extra.ficha } : {}),
    esperaMs: extra.esperaMs ?? 50, memoriaMs: extra.memoriaMs ?? 0,
  } as Op;
  if (extra.despertar) { const d = extra.despertar; op.despertar = () => { e.despertares++; return d(); }; }
  return { e, op };
};

test("H3 cold + passive reads never wake: /status, /health, /metrics*, HEAD, cover/thumbnails, prefetch, the worlds web", async () => {
  try {
    const m = await mundo(); const { e, op } = banco(m); const { port } = await abrir(op);
    for (const p of ["/status", "/health"]) {
      const r = await pedir(port, { path: p });
      assert.equal(r.status, 200, p); assert.match(String(r.headers["content-type"]), /application\/json/);
      const j = JSON.parse(r.body); assert.equal(j.dormido, true); assert.equal(j.conectados, 0);
    }
    const h = await pedir(port, { method: "HEAD", path: "/status" }); assert.equal(h.status, 200); assert.equal(h.body, "");
    const pasivas: [string, string, Record<string, string>][] = [
      ["GET", "/metrics", {}], ["GET", "/metrics.prom", {}], ["GET", "/metrics/x", {}], ["HEAD", "/", NAV], ["HEAD", "/index.html", NAV],
      ["GET", "/portada.png", {}], ["GET", "/miniaturas/a.jpg", {}], ["GET", "/miniatura", {}],
      ["GET", "/", { ...NAV, purpose: "prefetch" }], ["GET", "/", { ...NAV, "sec-purpose": "prefetch;prerender" }], ["GET", "/", { ...NAV, "x-moz": "prefetch" }],
      ["GET", "/", { accept: "text/html", "user-agent": "numinia-worlds-room" }],
      ["GET", "/__portero/estado", {}], ["POST", "/eco", {}], ["GET", "/assets/app.js", {}],
    ];
    for (const [method, path, headers] of pasivas) {
      const r = await pedir(port, { method, path, headers, ...(method === "POST" ? { body: "x" } : {}) });
      assert.ok(r.status === 503 || r.status === 200, `${method} ${path} -> ${r.status}`);
      if (path.startsWith("/__portero")) assert.equal(JSON.parse(r.body).estado, "dormido");
    }
    assert.equal(e.despertares, 0, "nothing woke the world");
    assert.equal(m.visto.reqs.length, 0, "nothing reached the world");
  } finally { await limpiar(); }
});

test("H3 cold: the parent's ficha answers passive reads first; when it declines, the door answers", async () => {
  try {
    const m = await mundo(); const vistos: string[] = [];
    const { e, op } = banco(m, { ficha: (req: IncomingMessage, res: ServerResponse) => { vistos.push(`${req.method} ${req.url}`); if (req.url === "/portada.png") { res.writeHead(200, { "content-type": "image/png" }); res.end("png"); return true; } return false; } });
    const { port } = await abrir(op);
    const a = await pedir(port, { path: "/portada.png" }); assert.equal(a.status, 200); assert.equal(a.body, "png");
    const b = await pedir(port, { path: "/status" }); assert.equal(JSON.parse(b.body).dormido, true);
    assert.deepEqual(vistos, ["GET /portada.png", "GET /status"]);
    assert.equal(e.despertares, 0);
  } finally { await limpiar(); }
});

test("H3 cold navigation, slow world: accessible ES/EN screen, state, one wake for many tabs, then the same URL loads; query never shown, nothing third-party", async () => {
  try {
    const m = await mundo(); const d = diferido<number | null>();
    const { e, op } = banco(m, { despertar: () => d.p });
    const { port } = await abrir(op);
    const SECRETO = "pase=SECRETO-12345";
    const rs = await Promise.all([1, 2, 3].map(() => pedir(port, { path: `/?${SECRETO}`, headers: { ...NAV, "accept-language": "es-ES,es;q=0.9" } })));
    for (const r of rs) {
      assert.equal(r.status, 200); assert.match(String(r.headers["content-type"]), /text\/html/);
      assert.match(String(r.headers["cache-control"]), /no-store/); assert.match(String(r.headers["referrer-policy"]), /no-referrer/);
      assert.match(String(r.headers["content-security-policy"]), /default-src 'none'/); assert.match(String(r.headers["content-security-policy"]), /connect-src 'self'/);
      assert.ok(!r.body.includes("SECRETO"), "the query is never echoed");
      assert.match(r.body, /<html lang="es"/); assert.match(r.body, /Despertando/); assert.match(r.body, /Waking/);
      assert.match(r.body, /role="status"/); assert.match(r.body, /aria-live="polite"/); assert.match(r.body, /<button/); assert.match(r.body, /Reintentar/); assert.match(r.body, /Retry/);
      assert.match(r.body, /lang="en"/);
      assert.ok(!/https?:\/\//i.test(r.body) && !/\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(r.body), "no external URL in the page");
      assert.ok(!/<(link|img|iframe)\b/i.test(r.body) && !/<script[^>]*\ssrc=/i.test(r.body));
      assert.match(r.body, /location\.reload\(\)/, "reload keeps query and fragment");
      assert.ok(!/location\.(search|hash|href)\b.*(fetch|XMLHttpRequest)/.test(r.body), "the pass never leaves");
    }
    const en = await pedir(port, { path: "/", headers: { ...NAV, "accept-language": "en-GB" } });
    assert.match(en.body, /<html lang="en"/);
    assert.equal(e.despertares, 1, "four tabs, one wake");
    assert.equal(m.visto.reqs.length, 0);
    const est1 = await pedir(port, { path: "/__portero/estado" }); assert.equal(JSON.parse(est1.body).estado, "despertando"); assert.match(String(est1.headers["cache-control"]), /no-store/);
    assert.equal(e.despertares, 1, "polling the state does not wake");
    d.ok(m.port); e.puerto = m.port;
    await until(() => true);
    const est2 = await pedir(port, { path: "/__portero/estado" }); assert.equal(JSON.parse(est2.body).estado, "listo");
    const real = await pedir(port, { path: `/?${SECRETO}`, headers: { ...NAV, host: "mundo.ejemplo:8443" } });
    assert.equal(real.status, 200); assert.match(real.body, /hola/);
    const ult = m.visto.reqs.at(-1)!; assert.equal(ult.url, `/?${SECRETO}`, "query reaches the world intact"); assert.equal(ult.host, "mundo.ejemplo:8443", "Host kept");
  } finally { await limpiar(); }
});

test("H3 cold navigation, fast world: no screen, the first request is already the world (/ and /index.html)", async () => {
  try {
    const m = await mundo(); const { e, op } = banco(m, { esperaMs: 1000 }); const { port } = await abrir(op);
    const r = await pedir(port, { path: "/?a=1&b=%C3%B1", headers: NAV });
    assert.equal(r.status, 200); assert.match(r.body, /hola/); assert.equal(m.visto.reqs[0].url, "/?a=1&b=%C3%B1");
    assert.equal(e.despertares, 1);
    const r2 = await pedir(port, { path: "/index.html?x=2", headers: NAV }); assert.match(r2.body, /hola/); assert.equal(m.visto.reqs.at(-1)!.url, "/index.html?x=2");
  } finally { await limpiar(); }
});

test("H3 cold + full: 503 «Lleno, vuelve en un rato» (page, state, WebSocket); a repeat inside the memory does not ask again", async () => {
  try {
    const m = await mundo(); const { e, op } = banco(m, { despertar: async () => null, memoriaMs: 400, esperaMs: 500 });
    const { port } = await abrir(op);
    const r = await pedir(port, { path: "/?pase=zz", headers: { ...NAV, "accept-language": "es" } });
    assert.equal(r.status, 503); assert.match(r.body, /Lleno, vuelve en un rato/); assert.match(r.body, /Full, come back in a while/); assert.ok(r.headers["retry-after"]);
    assert.ok(!r.body.includes("zz"));
    assert.match(r.body, /<button/);
    assert.ok(!/<meta[^>]+refresh/i.test(r.body), "no automatic loop on a full world");
    const r2 = await pedir(port, { path: "/", headers: NAV }); assert.equal(r2.status, 503);
    assert.equal(e.despertares, 1, "inside the memory: no second ask");
    const est = await pedir(port, { path: "/__portero/estado" }); assert.equal(JSON.parse(est.body).estado, "lleno");
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const st = await new Promise<number>((ok) => { ws.on("unexpected-response", (_q, res) => { res.resume(); ok(res.statusCode!); }); ws.on("error", () => {}); });
    assert.equal(st, 503);
    await sleep(450);
    await pedir(port, { path: "/", headers: NAV });
    assert.equal(e.despertares >= 2, true, "after the memory a user's new entry asks again");
  } finally { await limpiar(); }
});

test("H3 failure: 502 without internals, retry only by the user's new entry (no loop), and then it works", async () => {
  try {
    const m = await mundo(); let n = 0;
    const { e, op } = banco(m, { despertar: async () => { n++; if (n === 1) throw new Error("SECRETO boom /home/x clave=abc"); e0.puerto = m.port; return m.port; }, memoriaMs: 300 });
    const e0 = e; const { port } = await abrir(op);
    const r = await pedir(port, { path: "/?pase=1", headers: { ...NAV, "accept-language": "en" } });
    assert.equal(r.status, 502); assert.match(r.body, /could not be woken/i); assert.match(r.body, /No se pudo despertar/); assert.match(r.body, /<button/);
    assert.ok(!/SECRETO|boom|clave|\/home/.test(r.body), "the error text never reaches the page");
    assert.ok(!/<meta[^>]+refresh/i.test(r.body), "no automatic loop on failure");
    await sleep(100);
    assert.equal(n, 1, "the door itself never retries");
    const est = await pedir(port, { path: "/__portero/estado" }); assert.equal(JSON.parse(est.body).estado, "fallo"); assert.ok(!/SECRETO|boom/.test(est.body));
    const r2 = await pedir(port, { path: "/", headers: NAV }); assert.equal(r2.status, 502); assert.equal(n, 1, "inside the memory: still no new try");
    await sleep(350);
    const r3 = await pedir(port, { path: "/", headers: NAV }); assert.equal(r3.status, 200); assert.match(r3.body, /hola/); assert.equal(n, 2);
  } finally { await limpiar(); }
});

test("H3 slow failure: the waiting page's state becomes «fallo» and the page script has no automatic retry", async () => {
  try {
    const m = await mundo(); const d = diferido<number | null>(); const { e, op } = banco(m, { despertar: () => d.p, esperaMs: 20, memoriaMs: 1000 });
    const { port } = await abrir(op);
    const r = await pedir(port, { path: "/", headers: NAV }); assert.equal(r.status, 200);
    assert.match(r.body, /sessionStorage/, "the page counts its own reloads so it cannot loop");
    d.ko(new Error("x")); await d.p.catch(() => {}); // the door hung its own handler first
    assert.equal(JSON.parse((await pedir(port, { path: "/__portero/estado" })).body).estado, "fallo");
    assert.equal(e.despertares, 1);
  } finally { await limpiar(); }
});

test("H3 hot HTTP proxy: method, path, query, Host, body once, status, headers and cookies; POST is never duplicated", async () => {
  try {
    const m = await mundo(); const { e, op } = banco(m); e.puerto = m.port; const { port } = await abrir(op);
    const cuerpo = Buffer.alloc(3 * 1024 * 1024); for (let i = 0; i < cuerpo.length; i++) cuerpo[i] = (i * 31 + 7) & 255;
    const r = await pedir(port, { method: "POST", path: "/eco?x=1&y=%20z", headers: { host: "hacia.fuera:9999", "content-type": "application/octet-stream", "x-raro": "v" }, body: cuerpo });
    assert.equal(r.status, 200); const j = JSON.parse(r.body);
    assert.deepEqual([j.method, j.url, j.host, j.len, j.sha], ["POST", "/eco?x=1&y=%20z", "hacia.fuera:9999", cuerpo.length, sha(cuerpo)]);
    assert.equal(m.visto.reqs.length, 1, "the POST reached the world exactly once"); assert.equal(m.visto.reqs[0].headers["x-raro"], "v");
    for (const method of ["PUT", "DELETE", "PATCH", "OPTIONS"]) { const q = await pedir(port, { method, path: "/eco", body: method === "OPTIONS" ? undefined : "abc" }); assert.equal(q.status, 200, method); assert.equal(JSON.parse(q.body).method, method); }
    const c = await pedir(port, { path: "/cookies" }); assert.equal(c.status, 201); assert.equal(c.body, "galletas"); assert.equal(c.headers["x-mundo"], "si"); assert.equal((c.headers["set-cookie"] ?? []).length, 2);
    assert.equal((await pedir(port, { path: "/nada" })).status, 404);
    const s = await pedir(port, { path: "/status" }); assert.equal(JSON.parse(s.body).conectados, 3, "hot /status is the world's own");
    const hd = await pedir(port, { method: "HEAD", path: "/" }); assert.equal(hd.status, 200); assert.equal(hd.body, "");
    assert.equal(e.despertares, 0, "none of that is a navigation");
  } finally { await limpiar(); }
});

test("H3 hot HTTP streaming: the first chunk arrives before the world finishes; a client abort closes the world's side", async () => {
  try {
    const m = await mundo(); const { e, op } = banco(m); e.puerto = m.port; const { port } = await abrir(op);
    const t0 = Date.now();
    const primero = await new Promise<{ ms: number; resto: string }>((ok, ko) => {
      http.get({ host: "127.0.0.1", port, path: "/stream", agent: false }, (res) => {
        let ms = -1, txt = ""; res.on("data", (c: Buffer) => { if (ms < 0) ms = Date.now() - t0; txt += c; }); res.on("end", () => ok({ ms, resto: txt })); res.on("error", ko);
      }).on("error", ko);
    });
    assert.ok(primero.ms < 300, `first chunk after ${primero.ms} ms: streamed, not buffered`); assert.equal(primero.resto, "uno\ndos\n");
    const req = http.get({ host: "127.0.0.1", port, path: "/stream", agent: false }, (res) => { res.once("data", () => req.destroy()); });
    req.on("error", () => {});
    await until(() => m.visto.abortados >= 1);
  } finally { await limpiar(); }
});

test("H3 hot navigation goes through despertar() (protects the start while the avatar loads); non-navigations do not", async () => {
  try {
    const m = await mundo(); const { e, op } = banco(m); e.puerto = m.port; const { port } = await abrir(op);
    await pedir(port, { path: "/?a=1", headers: NAV }); await pedir(port, { path: "/index.html", headers: NAV });
    assert.equal(e.despertares, 2);
    await pedir(port, { path: "/assets/a.js", headers: { accept: "*/*" } });
    await pedir(port, { path: "/", headers: { ...NAV, purpose: "prefetch" } });
    await pedir(port, { path: "/", headers: { accept: "text/html", "user-agent": "numinia-worlds-room" } });
    await pedir(port, { method: "HEAD", path: "/", headers: NAV });
    await pedir(port, { method: "POST", path: "/", headers: NAV, body: "x" });
    assert.equal(e.despertares, 2, "still two");
    assert.equal(m.visto.reqs.length, 7, "all of them were proxied to the live world");
  } finally { await limpiar(); }
});

test("H3 hot navigation: despertar() null → 503 full; despertar() rejects → the live world still serves; the port it returns is the one used", async () => {
  try {
    const a = await mundo(); const b = await mundo();
    let modo: "null" | "rechaza" | "otro" = "null";
    const { e, op } = banco(a, { despertar: async () => { if (modo === "rechaza") throw new Error("x"); return modo === "null" ? null : b.port; }, memoriaMs: 0 });
    e.puerto = a.port; const { port } = await abrir(op);
    const r = await pedir(port, { path: "/", headers: NAV }); assert.equal(r.status, 503); assert.match(r.body, /Lleno, vuelve en un rato/); assert.equal(a.visto.reqs.length, 0);
    modo = "rechaza"; const r2 = await pedir(port, { path: "/", headers: NAV }); assert.equal(r2.status, 200); assert.equal(a.visto.reqs.length, 1);
    modo = "otro"; await pedir(port, { path: "/", headers: NAV }); assert.equal(b.visto.reqs.length, 1);
  } finally { await limpiar(); }
});

test("H3 a dead upstream gives 502 and a POST is not sent twice", async () => {
  try {
    const m = await mundo(); const muerto = m.port; await m.cerrar(); limpieza.pop();
    const { e, op } = banco(null); e.puerto = muerto; const { port } = await abrir(op);
    const r = await pedir(port, { method: "POST", path: "/eco", body: "x" }); assert.equal(r.status, 502);
    assert.equal(JSON.parse(r.body).error, "fallo"); assert.ok(!r.body.includes(String(muerto)), "no port or address in the error");
  } finally { await limpiar(); }
});

test("H3 WebSocket cold: wakes once, upgrades to 127.0.0.1, keeps path+query and Host, echoes text and binary; closes propagate both ways", async () => {
  try {
    const m = await mundo(); const { e, op } = banco(m); const { port } = await abrir(op);
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/sala?token=abc&n=1`, { headers: { host: "arriba.ejemplo" }, perMessageDeflate: false });
    await new Promise<void>((ok, ko) => { ws.on("open", () => ok()); ws.on("error", ko); });
    assert.equal(e.despertares, 1); assert.deepEqual(m.visto.ws, ["/ws/sala?token=abc&n=1"]);
    const txt = new Promise<string>((ok) => ws.once("message", (d) => ok(d.toString()))); ws.send("hola"); assert.equal(await txt, "hola");
    const bin = Buffer.from([0, 1, 2, 250, 255]); const rb = new Promise<Buffer>((ok) => ws.once("message", (d) => ok(d as Buffer))); ws.send(bin); assert.deepEqual(await rb, bin);
    ws.close(1000, "fin"); await until(() => m.visto.wsCerrados === 1);
    // world side goes away → the client's side closes
    const ws2 = new WebSocket(`ws://127.0.0.1:${port}/`); await new Promise<void>((ok) => ws2.on("open", () => ok()));
    const cerrado = new Promise<void>((ok) => ws2.on("close", () => ok())); ws2.send("adios"); await cerrado;
    assert.equal(e.despertares, 1, "the second socket found the world already awake");
    assert.equal(m.visto.reqs.length, 0);
  } finally { await limpiar(); }
});

test("H3 WebSocket waits for a slow wake; a client that leaves meanwhile never reaches the world; a failure answers 502", async () => {
  try {
    const m = await mundo(); const d = diferido<number | null>(); const { e, op } = banco(m, { despertar: () => d.p });
    const { s, port } = await abrir(op);
    let subidas = 0;
    s.on("upgrade", () => { subidas++; });
    const ws = new WebSocket(`ws://127.0.0.1:${port}/a`); ws.on("error", () => {});
    const gone = new WebSocket(`ws://127.0.0.1:${port}/b`); gone.on("error", () => {});
    await until(() => e.despertares >= 1 && subidas === 2); gone.terminate(); await sleep(30); // the door does not read a waiting socket: nothing to watch
    d.ok(m.port); e.puerto = m.port;
    await new Promise<void>((ok) => ws.on("open", () => ok()));
    assert.equal(e.despertares, 1); await sleep(80);
    assert.deepEqual(m.visto.ws, ["/a"], "the client that left is not forwarded");
    ws.close();
    const m2 = await mundo(); const { op: op2 } = banco(m2, { despertar: async () => { throw new Error("SECRETO"); } });
    const { port: p2 } = await abrir(op2);
    const w2 = new WebSocket(`ws://127.0.0.1:${p2}/`); w2.on("error", () => {});
    const st = await new Promise<{ s: number; b: string }>((ok) => w2.on("unexpected-response", (_q, res) => { let b = ""; res.on("data", (c) => (b += c)); res.on("end", () => ok({ s: res.statusCode!, b })); }));
    assert.equal(st.s, 502); assert.ok(!st.b.includes("SECRETO"));
  } finally { await limpiar(); }
});

test("H3 WebSocket upstream refusing the upgrade: its HTTP answer reaches the client unchanged", async () => {
  try {
    const srv = http.createServer(); srv.on("upgrade", (_q, socket) => { socket.end("HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"); });
    const p = await escuchar(srv); limpieza.push(() => new Promise<void>((r) => { srv.closeAllConnections(); srv.close(() => r()); }));
    const { e, op } = banco(null); e.puerto = p; const { port } = await abrir(op);
    const ws = new WebSocket(`ws://127.0.0.1:${port}/`); ws.on("error", () => {});
    assert.equal(await new Promise<number>((ok) => ws.on("unexpected-response", (_q, res) => { res.resume(); ok(res.statusCode!); })), 401);
  } finally { await limpiar(); }
});

test("H3 server.close() drops live sockets (WebSocket and streams) instead of hanging", async () => {
  try {
    const m = await mundo(); const { e, op } = banco(m); e.puerto = m.port;
    const s = puerta(op); const port = await escuchar(s);
    const ws = new WebSocket(`ws://127.0.0.1:${port}/`); await new Promise<void>((ok) => ws.on("open", () => ok()));
    const cerrado = new Promise<void>((ok) => ws.on("close", () => ok()));
    let fluye = false;
    const stream = new Promise<void>((ok) => { http.get({ host: "127.0.0.1", port, path: "/stream", agent: false }, (res) => { res.on("data", () => { fluye = true; }); res.on("close", () => ok()); res.on("error", () => ok()); }).on("error", () => ok()); });
    await until(() => fluye);
    const t0 = Date.now(); await new Promise<void>((ok) => s.close(() => ok()));
    await Promise.all([cerrado, stream]);
    assert.ok(Date.now() - t0 < 1500, "closed promptly");
    await until(() => m.visto.wsCerrados === 1);
  } finally { await limpiar(); }
});
