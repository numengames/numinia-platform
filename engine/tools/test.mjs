// npm test: the whole suite with the memory-aware concurrency (tools/test-concurrency.mjs).
import { spawnSync } from "node:child_process";
import { testConcurrency } from "./test-concurrency.mjs";

const files = process.argv.slice(2);
const r = spawnSync(process.execPath, ["--test", `--test-concurrency=${testConcurrency()}`, ...(files.length ? files : ["test/*.test.ts"])], { stdio: "inherit" });
process.exit(r.status ?? 1);
