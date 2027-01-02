import { test } from "node:test";
import assert from "node:assert/strict";
import { b64, hasta, keeper, sha, sleep } from "./util/base.ts";

test("keeper starts empty, keeps the token and does not share it", () => {
  const k = keeper();
  assert.equal(k.load(), null);
  k.save("t1");
  assert.equal(k.load(), "t1");
  assert.equal(keeper().load(), null);
});

test("b64 is base64url and sha is SHA-256 in hex", () => {
  assert.equal(b64("\u00fb\u00ff"), "w7vDvw");
  assert.equal(b64(Buffer.from([0xfb, 0xff])), "-_8");
  assert.equal(sha(new TextEncoder().encode("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("sleep lets time pass", async () => {
  let fired = false;
  setTimeout(() => { fired = true; }, 1);
  await sleep(5);
  assert.ok(fired);
});

test("hasta returns once the condition holds and fails when it never does", async () => {
  let calls = 0;
  await hasta(() => ++calls >= 3);
  assert.ok(calls >= 3);
  await assert.rejects(hasta(() => false, 20), /timed out/);
});
