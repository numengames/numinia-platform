import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { serverUrl } from "../packages/client/src/index.ts";
import { fillTemplate, serverPackages, NODE } from "../tools/build-deploy.mjs";
import { rutasCaddy } from "../packages/server/src/rutas.ts";
import { carpeta } from "./util/tmp.ts";

// A05-M11: the installer writes its route lines from rutas.ts at install time: here they are put where the template says.
const plantilla = () => readFileSync("deploy/instalar-motor.plantilla.sh", "utf8").replace(/^\$RUTAS$/m, () => rutasCaddy("$PORT"));

const loc = (href: string) => { const u = new URL(href); return { protocol: u.protocol, hostname: u.hostname, host: u.host, search: u.search }; };

test("serverUrl: local dev server, same-origin /ws when deployed", () => {
  assert.equal(serverUrl(loc("http://localhost:5173/")), "ws://localhost:8790");
  assert.equal(serverUrl(loc("http://127.0.0.1:5174/")), "ws://127.0.0.1:8790");
  assert.equal(serverUrl(loc("http://203.0.113.7/")), "ws://203.0.113.7/ws");
  assert.equal(serverUrl(loc("https://motor.ejemplo.com/")), "wss://motor.ejemplo.com/ws");
  assert.equal(serverUrl(loc("https://motor.ejemplo.com:8443/?x=1")), "wss://motor.ejemplo.com:8443/ws");
});

test("serverUrl: ?server= never sends the page (and the credential it keeps) to somebody else's server", () => {
  const own = "wss://motor.ejemplo.com/ws";
  const refused = [
    "wss://ajeno.example/ws", "ws://10.0.0.2:8790", "ws://127.0.0.1:8790",       // another host, a private one, the visitor's own machine
    "wss://motor.ejemplo.com:8443/ws", "ws://motor.ejemplo.com/ws",               // same name, another port or without TLS
    "wss://motor.ejemplo.com@ajeno.example/ws", "wss://motor.ejemplo.com.ajeno.example/ws",
    "https://motor.ejemplo.com/ws", "javascript:alert(1)", "//ajeno.example/ws", "wss://", "no es una url", "%",
  ];
  for (const built of [true, false]) for (const s of refused) {
    assert.equal(serverUrl(loc(`https://motor.ejemplo.com/?server=${encodeURIComponent(s)}`), built), own, s);
  }
  // its own server, said out loud, is fine
  assert.equal(serverUrl(loc("https://motor.ejemplo.com/?server=wss://motor.ejemplo.com/ws"), true), own);
  assert.equal(serverUrl(loc("http://203.0.113.7:8080/?server=ws://203.0.113.7:8080/ws"), true), "ws://203.0.113.7:8080/ws");
});

test("serverUrl: page and server both on this machine may use different ports (development, browser checks)", () => {
  for (const built of [true, false]) {
    assert.equal(serverUrl(loc("http://127.0.0.1:5174/?webgl2&server=ws://127.0.0.1:8792"), built), "ws://127.0.0.1:8792/");
    assert.equal(serverUrl(loc("http://localhost:5174/?server=ws://127.0.0.1:8792"), built), "ws://127.0.0.1:8792/");
    assert.equal(serverUrl(loc("http://[::1]:5174/?server=ws://[::1]:8792"), built), "ws://[::1]:8792/");
    assert.equal(serverUrl(loc("https://127.0.0.1:5175/?server=wss://127.0.0.1:5175/ws"), built), "wss://127.0.0.1:5175/ws");
    // a scheme in capitals or a stray space is read as the browser reads it
    assert.equal(serverUrl(loc("http://127.0.0.1:5174/?server=%20WS://127.0.0.1:8792"), built), "ws://127.0.0.1:8792/");
  }
  // names that only look like this machine
  for (const s of ["ws://127.0.0.1.ajeno.example:8792", "ws://127.ajeno.example", "ws://localhost.ajeno.example", "ws://localhost@ajeno.example", "ws://10.0.0.2:8790"]) {
    assert.equal(serverUrl(loc(`http://localhost:8790/?server=${encodeURIComponent(s)}`), true), "ws://localhost:8790/ws", s);
  }
  // and a page whose own name only looks like this machine gets no exception either
  assert.equal(serverUrl(loc("http://127.ajeno.example/?server=ws://127.0.0.1:8792"), true), "ws://127.ajeno.example/ws");
});

test("installer: every package that the installed code or a feature imports is installed too", () => {
  const installed: string[] = serverPackages();
  const roots = [...installed.map((p) => `packages/${p}/src`), "features"];
  const missing = roots.flatMap((root) => readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".ts"))
    .flatMap((f) => [...readFileSync(join(root, f), "utf8").matchAll(/(?:\bfrom|\bimport\s*\(|^import)\s*["'](\.[^"']+)["']/gm)]
      .map((m) => relative(".", resolve(root, f, "..", m[1])).split("/"))
      .filter(([top, id]) => top === "packages" && !installed.includes(id))
      .map(([, id]) => `${root}/${f} imports '${id}': add it to "_installed" in tools/layers.json`)));
  assert.deepEqual(missing, []);
});

test("installer: template parses, placeholders are filled, the payload round-trips", () => {
  const dir = carpeta("deploy-test-");
  const tpl = readFileSync("deploy/instalar-motor.plantilla.sh", "utf8");
  assert.equal(spawnSync("bash", ["-n", "deploy/instalar-motor.plantilla.sh"]).status, 0);
  // tiny payload: app/hola.txt + www/index.html
  mkdirSync(join(dir, "src/app"), { recursive: true }); mkdirSync(join(dir, "src/www"), { recursive: true });
  writeFileSync(join(dir, "src/app/hola.txt"), "hola\n"); writeFileSync(join(dir, "src/www/index.html"), "<p>hola</p>\n");
  assert.equal(spawnSync("tar", ["-czf", join(dir, "p.tgz"), "-C", join(dir, "src"), "app", "www"]).status, 0);
  const script = fillTemplate(tpl, { build: "test 2026-01-01", payloadB64: readFileSync(join(dir, "p.tgz")).toString("base64") });
  assert.ok(script.includes(`NODE_VERSION="${NODE.version}"`) && script.includes(NODE.sha256.x64));
  writeFileSync(join(dir, "i.sh"), script);
  assert.equal(spawnSync("bash", ["-n", join(dir, "i.sh")]).status, 0);
  const v = spawnSync("bash", [join(dir, "i.sh"), "--version"], { encoding: "utf8" });
  assert.match(v.stdout, /test 2026-01-01 · Node 24\./);
  assert.equal(spawnSync("bash", [join(dir, "i.sh"), "--solo-extraer", join(dir, "out")]).status, 0);
  assert.equal(readFileSync(join(dir, "out/app/hola.txt"), "utf8"), "hola\n");
  assert.ok(existsSync(join(dir, "out/www/index.html")));
  const bad = spawnSync("bash", [join(dir, "i.sh"), "--no-existe"], { encoding: "utf8" });
  assert.notEqual(bad.status, 0); assert.match(bad.stderr, /--help/);
  assert.throws(() => fillTemplate(tpl.replace("__BUILD__", "__OTRO__"), { build: "x", payloadB64: "" }), /__OTRO__/);
});

test("installer (H9): uploads live next to the saved world, and Caddy passes /a/ (GET, HEAD, PUT) to the server", () => {
  const tpl = plantilla();
  const state = tpl.match(/^STATE=(\S+)/m)?.[1] ?? "";
  const env = (tpl.split("\n").find((l) => l.startsWith("Environment=")) ?? "").replaceAll("$STATE", state);
  assert.match(env, /\bDATOS_DIR=\/var\/lib\/numinia-motor\/datos\b/);
  assert.match(env, /\bACTIVOS_DIR=\/var\/lib\/numinia-motor\/datos\/activos\b/, "the server writes uploads only inside its StateDirectory (ProtectSystem=strict)");
  assert.match(tpl, /StateDirectory=numinia-motor/);
  assert.match(tpl, /handle \/a\/\* \{\n\t\treverse_proxy 127\.0\.0\.1:\$PORT\n\t\}/, "no method or size filter in front of /a/: the server decides");
});

test("installer: what the built page asks on its own origin reaches the server (/status, /sonidos.json), not the file server", () => {
  const tpl = plantilla();
  // the page (apps/plaza/main.ts) fetches `${activos}/status` and `${activos}/sonidos.json`; built, `activos` is its origin
  for (const ruta of ["/status", "/sonidos.json"]) {
    assert.ok(tpl.includes(`\thandle ${ruta} {\n\t\treverse_proxy 127.0.0.1:$PORT\n\t}`), `Caddy passes ${ruta} to the server`);
  }
});

test("installer (ADR-080): MOTOR_DOMINIO is fixed from --dominio, so no world can forge another's ticket by faking Host", () => {
  const tpl = readFileSync("deploy/instalar-motor.plantilla.sh", "utf8");
  const env = tpl.split("\n").find((l) => l.startsWith("Environment=")) ?? "";
  assert.match(env, /\bMOTOR_DOMINIO=\$DOMAIN\b/, "the service's own domain, not whatever Host a connection claims");
});

test("installer: /mundo reaches the server with the administration code; options survive a run without them", () => {
  const tpl = plantilla();
  assert.match(tpl, /handle \/mundo\* \{\n\t\treverse_proxy 127\.0\.0\.1:\$PORT\n\t\}/, "no size limit in front of the world upload: the server caps it");
  assert.match(tpl, /EnvironmentFile=\$PREFIX\/admin\.env\nExecStart=\$PREFIX\/node\/bin\/node packages\/server\/src\/main\.ts/, "only the engine reads the administration code");
  assert.match(tpl, /umask 077; echo "MOTOR_ADMIN=/);
  assert.doesNotMatch(tpl, /cat "\$PREFIX\/admin\.env"|echo "\$MOTOR_ADMIN/, "the code is never printed");
  assert.match(tpl, /ExecStart=\/usr\/bin\/bash \$PREFIX\/actualizar\.sh/);
  assert.match(tpl, /printf 'DOMAIN=%s\\nMEMORY=%s\\nFIREWALL=%s\\nHABITANTES=%s\\nAUTO=%s\\nCONSTRUIR=%s\\n'/);
  // the help is the header, and every option it lists is parsed
  const help = spawnSync("bash", ["deploy/instalar-motor.plantilla.sh", "--help"], { encoding: "utf8" }).stdout;
  for (const o of ["--dominio", "--sin-dominio", "--memoria", "--sin-cortafuegos", "--sin-habitantes", "--auto-actualizar", "--sin-auto-actualizar", "--construir", "--clave-ia", "--modelo-ia", "--quitar-clave-ia", "--solo-extraer", "--version"]) {
    assert.ok(help.includes(o), `--help names ${o}`);
    assert.ok(tpl.includes(`    ${o})`), `${o} is parsed`);
  }
  assert.doesNotMatch(help, /set -euo/);
});

test("installer (P5a): the brain's key is asked without echo, kept for the inhabitants only, and opens only Anthropic; building is a saved option", () => {
  const tpl = readFileSync("deploy/instalar-motor.plantilla.sh", "utf8");
  const motor = tpl.slice(tpl.indexOf('cat > "/etc/systemd/system/$SERVICE.service"'), tpl.indexOf("systemctl restart \"$SERVICE\""));
  const hab = tpl.slice(tpl.indexOf('cat > "/etc/systemd/system/$HAB_SERVICE.service"'), tpl.indexOf("systemctl restart \"$HAB_SERVICE\""));
  assert.match(tpl, /IFS= read -rs CLAVE < \/dev\/tty/, "asked without echo, from the terminal");
  assert.doesNotMatch(tpl, /echo[^\n]*\$CLAVE|say[^\n]*\$CLAVE|set -x/, "the key is never printed");
  assert.match(tpl, /chown root:"\$HAB_USER" "\$PREFIX\/cerebro\.env"; chmod 0640/);
  assert.match(hab, /EnvironmentFile=-\$PREFIX\/cerebro\.env/); assert.doesNotMatch(motor, /cerebro\.env/, "the engine never reads the key");
  assert.match(tpl, /HAB_IPS="localhost 160\.79\.104\.0\/23 2607:6bc0::\/48"/); assert.match(hab, /IPAddressDeny=any\nIPAddressAllow=\$HAB_IPS/);
  assert.match(motor, /MOTOR_CONSTRUIR=\$CONSTRUIR/);
  assert.match(tpl, /^DOMAIN="";.*; CONSTRUIR=nadie;/m, "a new world is born closed to building");
});

test("installer ships exactly the packages the server may import (P4: and the inhabitants' service: agent, client)", () => {
  assert.deepEqual(serverPackages().sort(), ["agent", "cli", "client", "core", "ecs", "feature", "instance", "net", "relieve", "schema", "server", "sim"]);
});
