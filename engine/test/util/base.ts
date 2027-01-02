// Small helpers most test files need. Each one is the copy most repeated across test/*.test.ts.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { GuestKeeper } from "../../packages/client/src/index.ts";

/** A guest token kept in memory. */
export const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const b64 = (b: Buffer | string): string => Buffer.from(b).toString("base64url");

/** SHA-256 in hex. */
export const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

/** Waits until `cond` is truthy; fails the test after `ms`. */
export const hasta = async (cond: () => unknown, ms = 8000) => { const fin = Date.now() + ms; while (!cond() && Date.now() < fin) await sleep(10); assert.ok(cond(), "timed out"); };
