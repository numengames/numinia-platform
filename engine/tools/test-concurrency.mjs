// How many test files run at once: one per 4 GB of the machine, never more than its cores minus one.
// Node's default is by cores alone, which on a many-core PC multiplies memory until it swaps.
import { availableParallelism, totalmem } from "node:os";

export const testConcurrency = () => Number(process.env.MOTOR_TEST_CONCURRENCY)
  || Math.max(1, Math.min(availableParallelism() - 1, Math.floor(totalmem() / 2 ** 32)));
