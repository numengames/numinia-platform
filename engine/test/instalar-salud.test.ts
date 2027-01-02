// The installer calls a version installed only when the service answers /health and stays up; otherwise the previous one
// comes back. The real template runs inside a temporary folder: its system paths are rewritten there, the service manager
// and the root-only tools are stand-ins on PATH, and the "engine" is a ten-line server. Never root, never the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer, type Server } from "node:http";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fillTemplate, NODE } from "../tools/build-deploy.mjs";
import { carpeta } from "./util/tmp.ts";

const WAIT_S = 10, HOLD_S = 4; // the template's two constants, shortened

// The stand-in service manager: `restart` of the engine runs it under a loop that does what Restart=always does.
const SYSTEMCTL = `#!/usr/bin/env bash
S=$FAKE/state
stop() { [ -f $S/loop ] || return 0; local g; g=$(cat $S/loop); kill -- -$g 2> /dev/null; while kill -0 -- -$g 2> /dev/null; do sleep 0.05; done; rm -f $S/loop; }
case "$1 \${2:-}" in
  "restart numinia-motor") stop; echo 0 > $S/restarts; rm -f $S/child; setsid bash $FAKE/bin/loop > /dev/null 2>&1 < /dev/null & echo $! > $S/loop
    while [ ! -s $S/child ]; do sleep 0.05; done ;;
  "stop-all ") stop ;;
  "disable --now") [ "$3" != numinia-motor.service ] || stop ;;
  "is-active --quiet") [ "$3" != numinia-motor ] || kill -0 "$(cat $S/child)" 2> /dev/null ;;
  "show -p") cat $S/restarts ;;
esac
`;
const LOOP = `#!/usr/bin/env bash
n=0
while :; do
  "$REAL_NODE" "$FAKE/opt/app/main.mjs" & echo $! > $FAKE/state/child
  wait $!
  sleep 0.5; n=$((n + 1)); echo $n > $FAKE/state/restarts
done
`;
const ENGINE = `import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const [mode, build] = readFileSync(new URL("./mode", import.meta.url), "utf8").trim().split(" ");
if (mode === "silent") setInterval(() => {}, 1000);
else createServer((q, r) => r.end(JSON.stringify({ ok: true, build }))).listen(Number(process.env.FAKE_PORT), "127.0.0.1",
  () => { if (mode === "falls") setTimeout(() => process.exit(1), 1500); });
`;

const listen = (srv: Server) => new Promise<number>((ok, fail) => {
  srv.once("error", fail);
  srv.on("listening", () => ok((srv.address() as { port: number }).port));
  srv.listen(0, "127.0.0.1");
});

async function machine() {
  const root = carpeta("instalar-salud-");
  for (const d of ["bin", "state", "systemd", "caddy", "opt/node/bin"]) mkdirSync(join(root, d), { recursive: true });
  const probe = createServer(); const port = await listen(probe); await new Promise((ok) => probe.close(ok));
  const exe = (path: string, body: string) => { writeFileSync(join(root, path), body); chmodSync(join(root, path), 0o755); };
  exe("bin/systemctl", SYSTEMCTL); exe("bin/loop", LOOP);
  for (const c of ["apt-get", "useradd", "chown", "caddy", "ufw", "ss", "hostname"]) exe(`bin/${c}`, "#!/bin/sh\nexit 0\n");
  exe("bin/id", "#!/bin/sh\n[ \"$1\" != -u ] || echo 0\n");
  exe("bin/curl", "#!/bin/sh\ncase \"$*\" in *127.0.0.1:*) exec /usr/bin/curl \"$@\" ;; esac\nexit 0\n"); // loopback with a port, nothing else
  exe("opt/node/bin/node", `#!/bin/sh\n[ "$1" != --version ] || { echo v${NODE.version}; exit 0; }\ncase "$1" in *.ts) exit 0 ;; esac\nexec "${process.execPath}" "$@"\n`);
  const env = { ...process.env, PATH: `${join(root, "bin")}:${process.env.PATH}`, FAKE: root, FAKE_PORT: String(port), REAL_NODE: process.execPath };

  /** An installer whose engine is `mode`: "ok" answers, "falls" answers and dies, "silent" stays up and never answers. */
  const installer = (build: string, mode: "ok" | "falls" | "silent") => {
    const src = join(root, "src", build);
    for (const d of ["app/plantillas/taller/aventura", "app/plantillas/taller/entorno", "www"]) mkdirSync(join(src, d), { recursive: true });
    writeFileSync(join(src, "app/main.mjs"), ENGINE); writeFileSync(join(src, "app/mode"), `${mode} ${build}\n`);
    writeFileSync(join(src, "www/index.html"), `<p>${build}</p>\n`);
    cpSync("deploy/actualizar.sh", join(src, "actualizar.sh"));
    assert.equal(spawnSync("tar", ["-czf", join(src, "p.tgz"), "-C", src, "app", "www", "actualizar.sh"]).status, 0);
    let text = fillTemplate(readFileSync("deploy/instalar-motor.plantilla.sh", "utf8"), { build: `${build} 2026-01-01`, payloadB64: readFileSync(join(src, "p.tgz")).toString("base64") });
    for (const [from, to] of [["/opt/numinia-engine", `${root}/opt`], ["/var/lib/numinia-motor", `${root}/world`], ["/etc/systemd/system", `${root}/systemd`], ["/etc/caddy", `${root}/caddy`],
      ["PORT=8790", `PORT=${port}`], ["HEALTH_WAIT_S=90", `HEALTH_WAIT_S=${WAIT_S}`], ["HEALTH_HOLD_S=20", `HEALTH_HOLD_S=${HOLD_S}`]] as const) {
      assert.ok(text.includes(from), from); text = text.replaceAll(from, to);
    }
    return text;
  };
  const run = (script: string, args: string[] = [], extra: Record<string, string> = {}) => new Promise<{ code: number; out: string }>((ok) =>
    execFile("bash", [script, ...args], { env: { ...env, ...extra }, timeout: 90_000 }, (err, stdout, stderr) => ok({ code: err ? Number((err as { code?: number }).code ?? 1) : 0, out: stdout + stderr })));
  const install = (build: string, mode: "ok" | "falls" | "silent") => {
    const file = join(root, `${build}.sh`); writeFileSync(file, installer(build, mode));
    return run(file);
  };
  const read = (path: string) => readFileSync(join(root, path), "utf8");
  const stop = () => spawnSync("bash", [join(root, "bin/systemctl"), "stop-all"], { env });
  /** The previous version `build` is the one in place, running and answering; nothing half done is left. */
  const assertInPlace = async (build: string) => {
    assert.equal(read("opt/VERSION").trim(), `${build} 2026-01-01`);
    assert.equal(read("opt/app/mode").trim(), `ok ${build}`);
    assert.equal(read("opt/www/index.html"), `<p>${build}</p>\n`);
    assert.match(read("systemd/numinia-motor.service"), new RegExp(`instance server \\(${build} `));
    const health = await (await fetch(`http://127.0.0.1:${port}/health`)).json() as { build: string };
    assert.equal(health.build, build, "the service that answers is that version");
    for (const left of ["app.old", "www.old", "node.old", "unidad.old", "new", "sin-confirmar"]) assert.ok(!existsSync(join(root, "opt", left)), left);
  };
  return { root, port, installer, install, run, read, stop, assertInPlace };
}

test("installer: a healthy version exits 0; one that falls or never answers exits with error and the previous one is back", async () => {
  const m = await machine();
  try {
    const first = await m.install("aaaaaaa", "ok");
    assert.equal(first.code, 0, first.out); assert.match(first.out, /listo\. Servicio numinia-motor activo/);
    await m.assertInPlace("aaaaaaa");
    const files = ["mundo.json", "aventura/notes.txt", "entorno/notes.txt", "datos/progress.json", "sesiones/sample.jsonl"];
    for (const file of files) {
      const path = join(m.root, "world", file);
      mkdirSync(join(path, ".."), { recursive: true });
      writeFileSync(path, JSON.stringify({ fixture: file }) + "\n");
    }
    const assertWorld = () => {
      for (const file of files) assert.equal(m.read(`world/${file}`), JSON.stringify({ fixture: file }) + "\n", file);
    };
    const second = await m.install("bbbbbbb", "ok");
    assert.equal(second.code, 0, second.out); await m.assertInPlace("bbbbbbb");
    assertWorld();

    for (const [mode, why] of [["falls", /el servicio se paró antes de 4 s/], ["silent", /no respondió en \/health en 10 s/]] as const) {
      const r = await m.install("ccccccc", mode);
      assert.notEqual(r.code, 0, r.out); assert.doesNotMatch(r.out, /listo\./);
      assert.match(r.out, why);
      assert.match(r.out, /la versión anterior \(bbbbbbb 2026-01-01\) está de vuelta y en marcha\. Cómo seguir: .*journalctl/);
      await m.assertInPlace("bbbbbbb");
      assertWorld();
    }

    // a run killed half way left the confirmed version in .old: the next one does not overwrite it
    for (const part of ["app", "www"]) { renameSync(join(m.root, "opt", part), join(m.root, "opt", `${part}.old`)); mkdirSync(join(m.root, "opt", part)); }
    writeFileSync(join(m.root, "opt/sin-confirmar"), "");
    const after = await m.install("ddddddd", "falls");
    assert.notEqual(after.code, 0, after.out); await m.assertInPlace("bbbbbbb");
    assertWorld();
    const uninstall = await m.run(join(m.root, "bbbbbbb.sh"), ["--desinstalar"]);
    assert.equal(uninstall.code, 0, uninstall.out);
    for (const path of ["opt", "systemd/numinia-motor.service", "systemd/numinia-habitantes.service", "state/loop"]) {
      assert.ok(!existsSync(join(m.root, path)), path);
    }
    assertWorld();
  } finally { m.stop(); }
});

test("installer: a first install that does not hold exits with error and says there is nothing to go back to", async () => {
  const m = await machine();
  try {
    const r = await m.install("aaaaaaa", "falls");
    assert.notEqual(r.code, 0, r.out); assert.doesNotMatch(r.out, /listo\./);
    assert.match(r.out, /no había versión anterior a la que volver\. Cómo seguir: .*journalctl/);
    assert.ok(!existsSync(join(m.root, "opt/VERSION")) && !existsSync(join(m.root, "opt/instalacion.env")));
  } finally { m.stop(); }
});

test("updater: a version whose installer does not hold is not recorded as installed", async () => {
  const m = await machine();
  const bad = m.installer("bbbbbbb", "falls"), sum = createHash("sha256").update(bad).digest("hex");
  const releases = createServer((req, res) => {
    const base = `http://${req.headers.host}`;
    if (req.url?.endsWith("/releases/latest")) return res.end(JSON.stringify({ tag_name: "motor-bbbbbbb", published_at: new Date().toISOString(), assets: [
      { name: "instalar-motor.sh", browser_download_url: `${base}/i` }, { name: "SHA256SUMS", browser_download_url: `${base}/s` }] }));
    return res.end(req.url === "/i" ? bad : `${sum}  instalar-motor.sh\n`);
  });
  try {
    const port = await listen(releases);
    const first = await m.install("aaaaaaa", "ok");
    assert.equal(first.code, 0, first.out);
    const r = await m.run(join(m.root, "opt/actualizar.sh"), ["--ahora"], { NUMINIA_PREFIX: join(m.root, "opt"), NUMINIA_API: `http://127.0.0.1:${port}`, NUMINIA_NODE: process.execPath });
    assert.notEqual(r.code, 0, r.out);
    assert.doesNotMatch(r.out, /instalado motor-bbbbbbb/);
    assert.match(r.out, /el instalador de motor-bbbbbbb falló/); assert.match(r.out, /sigo en aaaaaaa/);
    assert.equal(m.read("opt/FALLO").trim(), "motor-bbbbbbb");
    await m.assertInPlace("aaaaaaa");
  } finally { releases.close(); m.stop(); }
});
