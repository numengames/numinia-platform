/**
 * The servers room (/lap/admin/servers/): the fleet read the other way
 * round — a server first, its worlds inside it. Pure: it takes what the
 * worlds room already reads (GET /api/admin/worlds: the machines and the
 * rows) and groups the rows by the server each one lives on. A server with
 * a door is a machine of the fleet; a server only named by worlds run by
 * hand has none, and the room watches it without changing it.
 *
 * Nothing here is written by hand: a figure the fleet does not say (a
 * machine's size, its price, its measured load) is not drawn at all.
 */
import {
  ENGINE_NAMES,
  machineHost,
  type MachineDisk,
  type MachineSummary,
  type WorldRow,
  type WorldStatus,
} from './worlds';

export interface ServerWorld {
  readonly id: string;
  readonly title: string;
  readonly domain: string;
  readonly status: WorldStatus;
  /** People inside; null when the world could not be read. */
  readonly people: number | null;
  /** AIs inside, as its own status says; null when it says nothing. */
  readonly ais: number | null;
  /** What its order reserves; 0 for a world with no order (run by hand, or leaving). */
  readonly memoryGb: number;
  readonly cpus: number;
}

/** `open`: its door answers. `closed`: it has a door and it does not. `hand`: it has no door. */
export type ServerState = 'open' | 'closed' | 'hand';

export interface ServerCard {
  readonly id: string;
  readonly state: ServerState;
  /** Why its door could not be read; null otherwise. */
  readonly reason: string | null;
  /** Who rents the machine out, read from its public host name; null when the host says none. */
  readonly provider: string | null;
  /** The engines it runs, by name; empty when nothing says which. */
  readonly engines: readonly string[];
  readonly worlds: readonly ServerWorld[];
  /** People inside its worlds, over the ones that answered. */
  readonly people: number;
  /** How many of its worlds are running. */
  readonly running: number;
  /** AIs inside its worlds, over the ones that say. */
  readonly ais: number;
  /** Memory its running worlds reserve by their orders, in GB. */
  readonly reservedGb: number;
  /** Processor its running worlds reserve by their orders, in cores. */
  readonly reservedCpus: number;
  /** Its disk as its door measures it; null when nothing says. */
  readonly disk: MachineDisk | null;
}

/** Hosts of a provider the house rents machines from, by the end of their public name. */
const PROVIDERS: ReadonlyArray<readonly [suffix: string, name: string]> = [
  ['.ovh.net', 'OVH'],
  ['.ovh.ca', 'OVH'],
];

/** Who rents out a machine, from the public host name the fleet lists it by; null when unknown. */
export function providerOf(host: string | null): string | null {
  return PROVIDERS.find(([suffix]) => host?.endsWith(suffix) === true)?.[1] ?? null;
}

/** An order's memory (`2g`, `512m`) in GB. */
const gigabytes = (memory: string): number =>
  Number.parseFloat(memory) / (memory.endsWith('m') ? 1024 : 1);

const worldOf = (row: WorldRow, domain: string): ServerWorld => ({
  id: row.id,
  title: row.title,
  domain,
  status: row.status,
  people: row.probe?.ok === true ? row.probe.users : null,
  ais: row.probe?.ok === true ? row.probe.ais : null,
  memoryGb: row.order === null ? 0 : gigabytes(row.order.limits.memory),
  cpus: row.order === null ? 0 : Number(row.order.limits.cpus),
});

/** What is counted over a server's worlds. */
function about(
  worlds: readonly ServerWorld[],
): Pick<ServerCard, 'people' | 'running' | 'ais' | 'reservedGb' | 'reservedCpus'> {
  const running = worlds.filter((world) => world.status === 'running');
  return {
    people: worlds.reduce((sum, world) => sum + (world.people ?? 0), 0),
    running: running.length,
    ais: worlds.reduce((sum, world) => sum + (world.ais ?? 0), 0),
    reservedGb: running.reduce((sum, world) => sum + world.memoryGb, 0),
    reservedCpus: running.reduce((sum, world) => sum + world.cpus, 0),
  };
}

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
      provider: providerOf(machineHost(machine.alias)),
      // A machine whose door names no engine runs Hyperfy alone (machineEngines).
      engines: (machine.engines ?? ['numinia-hyperfy2']).map((engine) => ENGINE_NAMES[engine]),
      worlds,
      disk: machine.disk ?? null,
      ...about(worlds),
    };
  });
  const hand = [...byServer.entries()]
    .filter(([server]) => !doors.has(server))
    .map(([server, worlds]): ServerCard => ({
      id: server,
      state: 'hand',
      reason: null,
      provider: null,
      engines: [],
      worlds,
      disk: null,
      ...about(worlds),
    }));
  return [...fleet, ...hand];
}

/** The biggest of each count over the servers: what the charts compare a server's bar with. */
export interface ServerScale {
  readonly people: number;
  readonly ais: number;
  readonly reservedGb: number;
  readonly reservedCpus: number;
}

export function serverScale(cards: readonly ServerCard[]): ServerScale {
  const most = (pick: (card: ServerCard) => number): number =>
    cards.reduce((biggest, card) => Math.max(biggest, pick(card)), 0);
  return {
    people: most((card) => card.people),
    ais: most((card) => card.ais),
    reservedGb: most((card) => card.reservedGb),
    reservedCpus: most((card) => card.reservedCpus),
  };
}

/** How full a bar is: a part of a whole, between 0 and 1; null when there is no whole to compare with. */
export function share(part: number, whole: number): number | null {
  return whole > 0 ? Math.min(1, Math.max(0, part / whole)) : null;
}

/** Less than 15 % of the disk free: the room says so in words and with weight. */
export function diskLow(disk: MachineDisk): boolean {
  return disk.freeBytes / disk.totalBytes < 0.15;
}

/** What the room's search box looks through: the server and every world on it, lower case. */
export function serverSearch(card: ServerCard): string {
  return [card.id, ...card.worlds.flatMap((world) => [world.id, world.title, world.domain])]
    .join(' ')
    .toLowerCase();
}
