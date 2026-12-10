/**
 * The servers room (/lap/admin/servers/): the fleet read the other way
 * round — a server first, its worlds inside it. Pure: it takes what the
 * worlds room already reads (GET /api/admin/worlds: the machines and the
 * rows) and groups the rows by the server each one lives on. A server with
 * a door is a machine of the fleet; a server only named by worlds run by
 * hand has none, and the room watches it without changing it.
 */
import { MACHINE_SELF } from './prices-data';
import {
  ENGINE_NAMES,
  type MachineDisk,
  type MachineSummary,
  type WorldRow,
  type WorldStatus,
} from './worlds';

/**
 * What no machine says of itself: who rents it out, where it stands, which
 * model it is and what it costs a month (euros, net of VAT). Written by
 * hand from the provider's own panel; null is «not written yet», and the
 * room says so instead of guessing.
 */
export interface ServerFacts {
  readonly provider: string | null;
  /** The provider's own site. */
  readonly providerUrl?: string;
  /** ISO 3166-1 alpha-2. */
  readonly country: string | null;
  readonly model: string | null;
  readonly vcores: number | null;
  readonly ramGb: number | null;
  readonly eurMonth: number | null;
  /** The day its rent renews, `YYYY-MM-DD`. */
  readonly renewsOn: string | null;
  /** Its rent renews every month; the day of the month is `renewsOn`'s to say. */
  readonly monthly?: true;
  /** Its model is a guess still waiting for a yes. */
  readonly unconfirmed?: true;
}

const UNKNOWN: ServerFacts = {
  provider: null,
  country: null,
  model: null,
  vcores: null,
  ramGb: null,
  eurMonth: null,
  renewsOn: null,
};

const OVH = 'https://www.ovhcloud.com/';

/** The smallest machine of the provider's 2027 range, as its public page says. */
const VPS_1 = { model: 'VPS-1', vcores: 2, ramGb: 4, eurMonth: 3.81, monthly: true } as const;

/**
 * The house's servers, as the Oracle says: the two of the fleet are VPS-1;
 * the old one is thought to be a VPS-2 and waits for his word. What each
 * costs a month is the provider's public price for its model, net of VAT,
 * as the Oracle gave it; all three renew monthly, the day not written yet.
 */
export const SERVER_FACTS: Readonly<Record<string, ServerFacts>> = {
  'open-1': { ...UNKNOWN, ...VPS_1, provider: 'OVH', providerUrl: OVH, country: 'FR' },
  'bronte-xs-ca-003': { ...UNKNOWN, ...VPS_1, provider: 'OVH', providerUrl: OVH, country: 'CA' },
  'vps-76aa7afe': {
    ...UNKNOWN,
    provider: 'OVH',
    providerUrl: OVH,
    model: 'VPS-2',
    vcores: 4,
    ramGb: 8,
    eurMonth: 7.21,
    monthly: true,
    unconfirmed: true,
  },
};

/** The memory every world's order reserves today (`limits.memory: 2g`). */
export const WORLD_RAM_GB = 2;

/**
 * Worlds that fit running on a machine by memory alone: what it has, less
 * what it keeps for itself, over what one world reserves. Null while its
 * memory is not written.
 */
export function worldsThatFit(facts: ServerFacts): number | null {
  return facts.ramGb === null
    ? null
    : Math.max(0, Math.floor((facts.ramGb - MACHINE_SELF.ramGb) / WORLD_RAM_GB));
}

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
  readonly facts: ServerFacts;
  /** Worlds that fit running (worldsThatFit); null while its memory is not written. */
  readonly fits: number | null;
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

const peopleIn = (worlds: readonly ServerWorld[]): number =>
  worlds.reduce((sum, world) => sum + (world.people ?? 0), 0);

/** What is counted over a server's worlds and written by hand of it. */
function about(
  id: string,
  worlds: readonly ServerWorld[],
  facts: Readonly<Record<string, ServerFacts>>,
): Pick<
  ServerCard,
  'people' | 'running' | 'ais' | 'reservedGb' | 'reservedCpus' | 'facts' | 'fits'
> {
  const own = facts[id] ?? UNKNOWN;
  const running = worlds.filter((world) => world.status === 'running');
  return {
    people: peopleIn(worlds),
    running: running.length,
    ais: worlds.reduce((sum, world) => sum + (world.ais ?? 0), 0),
    reservedGb: running.reduce((sum, world) => sum + world.memoryGb, 0),
    reservedCpus: running.reduce((sum, world) => sum + world.cpus, 0),
    facts: own,
    fits: worldsThatFit(own),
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
  facts: Readonly<Record<string, ServerFacts>> = SERVER_FACTS,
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
      disk: machine.disk ?? null,
      ...about(machine.alias, worlds, facts),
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
      disk: null,
      ...about(server, worlds, facts),
    }));
  return [...fleet, ...hand];
}

/** What the room's search box looks through: the server and every world on it, lower case. */
export function serverSearch(card: ServerCard): string {
  return [card.id, ...card.worlds.flatMap((world) => [world.id, world.title, world.domain])]
    .join(' ')
    .toLowerCase();
}

/** What the list of servers can be put in order by. */
export const SERVER_SORTS = [
  'id',
  'state',
  'running',
  'people',
  'disk',
  'provider',
  'model',
  'cost',
] as const;
export type ServerSort = (typeof SERVER_SORTS)[number];

const STATE_ORDER: Readonly<Record<ServerState, number>> = { open: 0, hand: 1, closed: 2 };

function sortValue(card: ServerCard, key: ServerSort): string | number | null {
  switch (key) {
    case 'id':
      return card.id;
    case 'state':
      return STATE_ORDER[card.state];
    case 'running':
      return card.running;
    case 'people':
      return card.people;
    case 'disk':
      return card.disk === null ? null : card.disk.freeBytes;
    case 'provider':
      return card.facts.provider;
    case 'model':
      return card.facts.model;
    case 'cost':
      return card.facts.eurMonth;
  }
}

/**
 * The servers in order by one of their columns, upwards or downwards. A
 * server that does not say goes last either way; a tie keeps the order of
 * their names.
 */
export function sortServers(
  cards: readonly ServerCard[],
  key: ServerSort,
  down = false,
): readonly ServerCard[] {
  const turn = down ? -1 : 1;
  return [...cards].sort((a, b) => {
    const [x, y] = [sortValue(a, key), sortValue(b, key)];
    if (x === null || y === null) {
      if (x !== y) return x === null ? 1 : -1;
    } else if (x !== y) {
      return turn * (typeof x === 'number' ? x - Number(y) : x.localeCompare(String(y)));
    }
    return a.id.localeCompare(b.id);
  });
}
