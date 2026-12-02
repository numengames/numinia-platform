/**
 * The servers room (/lap/admin/servers/): the fleet read the other way
 * round — a server first, its worlds inside it. Pure: it takes what the
 * worlds room already reads (GET /api/admin/worlds: the machines and the
 * rows) and groups the rows by the server each one lives on. A server with
 * a door is a machine of the fleet; a server only named by worlds run by
 * hand has none, and the room watches it without changing it.
 */
import { ENGINE_NAMES, type MachineSummary, type WorldRow, type WorldStatus } from './worlds';

export interface ServerWorld {
  readonly id: string;
  readonly title: string;
  readonly domain: string;
  readonly status: WorldStatus;
  /** People inside; null when the world could not be read. */
  readonly people: number | null;
}

/** `open`: its door answers. `closed`: it has a door and it does not. `hand`: it has no door. */
export type ServerState = 'open' | 'closed' | 'hand';

export interface ServerCard {
  readonly id: string;
  readonly state: ServerState;
  /** Why its door could not be read; null otherwise. */
  readonly reason: string | null;
  /** The engines it runs, by name; empty when nothing says which. */
  readonly engines: readonly string[];
  readonly worlds: readonly ServerWorld[];
  /** People inside its worlds, over the ones that answered. */
  readonly people: number;
}

const worldOf = (row: WorldRow, domain: string): ServerWorld => ({
  id: row.id,
  title: row.title,
  domain,
  status: row.status,
  people: row.probe?.ok === true ? row.probe.users : null,
});

const peopleIn = (worlds: readonly ServerWorld[]): number =>
  worlds.reduce((sum, world) => sum + (world.people ?? 0), 0);

/**
 * The fleet's machines in their own order, then the servers run by hand in
 * the order their first world appears. A world whose place is unknown
 * belongs to no server and is left out.
 */
export function serverCards(
  machines: readonly MachineSummary[],
  rows: readonly WorldRow[],
): readonly ServerCard[] {
  const byServer = new Map<string, ServerWorld[]>();
  for (const row of rows) {
    if (row.place === null) continue;
    const list = byServer.get(row.place.server) ?? [];
    list.push(worldOf(row, row.place.domain));
    byServer.set(row.place.server, list);
  }
  const doors = new Set(machines.map((machine) => machine.alias));
  const fleet = machines.map((machine): ServerCard => {
    const worlds = byServer.get(machine.alias) ?? [];
    return {
      id: machine.alias,
      state: machine.open ? 'open' : 'closed',
      reason: machine.reason,
      // A machine whose door names no engine runs Hyperfy alone (machineEngines).
      engines: (machine.engines ?? ['numinia-hyperfy2']).map((engine) => ENGINE_NAMES[engine]),
      worlds,
      people: peopleIn(worlds),
    };
  });
  const hand = [...byServer.entries()]
    .filter(([server]) => !doors.has(server))
    .map(([server, worlds]): ServerCard => ({
      id: server,
      state: 'hand',
      reason: null,
      engines: [],
      worlds,
      people: peopleIn(worlds),
    }));
  return [...fleet, ...hand];
}

/** What the room's search box looks through: the server and every world on it, lower case. */
export function serverSearch(card: ServerCard): string {
  return [card.id, ...card.worlds.flatMap((world) => [world.id, world.title, world.domain])]
    .join(' ')
    .toLowerCase();
}
