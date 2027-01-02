// Pair the two server parts during world setup, before the first snapshot, in either order.
// A prepared change is synchronous and silent: no simulated trip, arrival or cable replay. The exception is a platform
// once the world runs: it rides to its side under its own safety check, still without an arrival.
import type { WorldData } from "../packages/feature/src/index.ts";

/** No `side` = the side the switch starts at (restore the world); only that one is also accepted while movers are off. */
export type PrepareSwitch = (id: string, side?: "a" | "b") => { changed: boolean; commit(): void } | undefined;
type Connect = (prepare: PrepareSwitch) => void;
export type ScenarioSwitches = { connect(fn: Connect): void; register(fn: PrepareSwitch): void };

export function scenarioSwitches(world: WorldData): ScenarioSwitches {
  return world.shared("scenario.switches", () => {
    let connect: Connect | undefined, prepare: PrepareSwitch | undefined;
    function pair() {
      if (!connect || !prepare) return;
      const bind = connect, switches = prepare;
      connect = prepare = undefined;
      bind(switches);
    }
    return {
      connect(fn: Connect) { connect = fn; pair(); },
      register(fn: PrepareSwitch) { prepare = fn; pair(); },
    };
  });
}
