// The dependency audit lives in CI (it needs the network). Here it runs against a local stand-in for the
// registry's advisory endpoint, so the command the workflow runs is proven to fail on a vulnerable lock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { carpeta } from "./util/tmp.ts";
import type { AddressInfo } from "node:net";
import { codigo } from "./util/fuente.ts";

const read = (p: string): string => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const command = /run: (npm audit .*)$/m.exec(read(".github/workflows/gates.yml"))?.[1] ?? "";

test("the lock holds a vite with the dev-server advisory fixed (GHSA-p4f5-76q4-ffq7)", () => {
  const [major, minor, patch] = JSON.parse(read("package-lock.json")).packages["node_modules/vite"].version.split(".").map(Number);
  assert.ok(major > 8 || (major === 8 && (minor > 3 || (minor === 3 && patch >= 7))), `${major}.${minor}.${patch}`);
});

test("the audit runs in the CI workflow and not in the local gate", () => {
  assert.equal(command, "npm audit --package-lock-only --audit-level=high");
  assert.doesNotMatch(codigo("tools/gates.mjs"), /npm audit|"audit"/);
});

test("the workflow's audit command fails on a vulnerable test lock", async () => {
  let severity = "critical";
  const registry = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      if (req.url?.endsWith("/advisories/bulk")) {
        res.end(JSON.stringify({ vite: [{ id: 1, url: "https://example.invalid/a", title: "test advisory", severity, vulnerable_versions: "<8.3.7" }] }));
      } else res.end(JSON.stringify({ name: "vite", "dist-tags": { latest: "8.3.5" }, versions: { "8.3.5": { name: "vite", version: "8.3.5" } } }));
    });
  });
  await new Promise<void>((ok, no) => registry.once("error", no).listen(0, "127.0.0.1", ok));
  const { port } = registry.address() as AddressInfo;
  const dir = carpeta("audit-lock-");
  const root = { name: "t", version: "1.0.0", devDependencies: { vite: "8.3.5" } };
  writeFileSync(join(dir, "package.json"), JSON.stringify(root));
  writeFileSync(join(dir, "package-lock.json"), JSON.stringify({ name: "t", version: "1.0.0", lockfileVersion: 3, packages: { "": root, "node_modules/vite": { version: "8.3.5", dev: true } } }));
  const run = (): Promise<{ status: number | null; out: string }> => new Promise((ok) => {
    const [bin = "", ...args] = command.split(" ");
    const child = spawn(bin, [...args, `--registry=http://127.0.0.1:${port}/`, `--cache=${join(dir, severity)}`], { cwd: dir });
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    child.on("close", (status) => ok({ status, out }));
  });
  try {
    const bad = await run();
    assert.equal(bad.status, 1, bad.out);
    assert.match(bad.out, /1 critical severity/);
    severity = "low";
    const mild = await run();
    assert.equal(mild.status, 0, mild.out);
  } finally {
    registry.closeAllConnections();
    registry.close();
  }
});
