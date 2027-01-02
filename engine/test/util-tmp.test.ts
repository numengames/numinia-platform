import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { carpeta } from "./util/tmp.ts";

test("carpeta makes a new folder with the prefix each time", () => {
  const a = carpeta("util-tmp-"), b = carpeta("util-tmp-");
  assert.notEqual(a, b);
  assert.ok(basename(a).startsWith("util-tmp-"));
  assert.ok(statSync(a).isDirectory());
});

test("the folders outlive the file's own after hooks and are gone when the file finishes", () => {
  const script = join(carpeta("util-tmp-child-"), "child.mjs");
  writeFileSync(script, `
    import { after, test } from "node:test";
    import { writeFileSync } from "node:fs";
    import { carpeta } from ${JSON.stringify(new URL("./util/tmp.ts", import.meta.url).href)};
    let dir;
    after(() => { writeFileSync(dir + "/late", "x"); console.log("DIR=" + dir); });
    test("t", () => { dir = carpeta("util-tmp-inner-"); writeFileSync(dir + "/file", "x"); });
  `);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // otherwise the child reports to this runner instead of running on its own
  const out = execFileSync(process.execPath, [script], { env, encoding: "utf8" });
  const dir = /DIR=(.+)/.exec(out)?.[1];
  assert.ok(dir, out);
  assert.equal(existsSync(dir), false);
});
