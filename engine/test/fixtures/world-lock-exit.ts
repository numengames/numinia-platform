import { lockWorld } from "../../packages/server/src/world-lock.ts";

await lockWorld(process.argv[2]);
process.exit(73); // Deliberately skip release.
