/**
 * A home's own data (local trial «Tessera», 2026-12-03): one JSON per home under
 * src/data/casa/, read at build time. Those files stay on the machine that runs the
 * home and never reach a repository (they name machines, addresses and where keys
 * live); with no file, no community is a home and the menu is the city's usual one.
 */
import type { Papel } from './inventario';
import type { Planos } from './planos';

export interface HouseRow {
  readonly [field: string]: unknown;
}

export interface HouseReading {
  readonly titulo: string;
  readonly entrada: string;
  readonly html: string;
}

export interface HouseDoc extends HouseReading {
  readonly t: string;
  readonly que: string;
}

export interface HouseIcon {
  readonly viewBox: string;
  readonly d: readonly string[];
}

export interface HouseData {
  readonly meta: Readonly<Record<string, string>>;
  readonly valores: readonly { n: string; d: string }[];
  readonly principios: readonly string[];
  readonly paleta: readonly { n: string; hex: string; uso: string }[];
  readonly panteon: readonly HouseRow[];
  readonly compras: readonly HouseRow[];
  readonly servicios: readonly HouseRow[];
  readonly licencias: Readonly<
    Record<string, { n: string; tipo: string; nota: string; url: string }>
  >;
  readonly software: readonly HouseRow[];
  readonly secretos: readonly HouseRow[];
  readonly misiones: readonly HouseRow[];
  readonly decisiones: readonly HouseRow[];
  readonly inventario: readonly HouseRow[];
  readonly biblioteca: readonly HouseRow[];
  readonly lecturas: Readonly<Record<string, HouseReading>>;
  readonly documentos: Readonly<Record<string, HouseDoc>>;
  readonly iconos: Readonly<Record<string, HouseIcon>>;
  /** The home's people as the fixture desk seeds them: its team, their names, their sign-ins. */
  readonly equipo?: HouseTeam;
  /** The home's calendar: birthdays (every year) and its own encounters. */
  readonly calendario?: HouseCalendar;
  /** Who opened the home (its owner): the cover says it instead of the city's house. */
  readonly abiertaPor?: string;
  /** The papers of its things (manuals, invoices, warranties, certificates): the archive keeps them. */
  readonly papeles?: readonly Papel[];
  /** How it is built and how its information moves (lib/planos.ts). */
  readonly planos?: Planos;
  /** The animals that live with it (lib/mascotas.ts). */
  readonly mascotas?: readonly HouseRow[];
  /** Its vehicles (lib/vehiculos.ts). */
  readonly vehiculos?: readonly HouseRow[];
}

export interface HouseCalendar {
  readonly cumpleanos: readonly { readonly quien: string; readonly fecha: string }[];
  readonly encuentros: readonly {
    readonly fecha: string;
    readonly hora?: string;
    readonly titulo: string;
    readonly donde?: string;
    readonly mision?: string;
    readonly nota?: string;
  }[];
}

export interface HouseTeam {
  readonly team: { readonly id: string; readonly name: string } & Readonly<Record<string, unknown>>;
  readonly profiles: readonly unknown[];
  readonly signIns: readonly unknown[];
}

const files = import.meta.glob<{ default: HouseData }>('../data/casa/*.json', { eager: true });

const HOUSES: Readonly<Record<string, HouseData>> = Object.fromEntries(
  Object.entries(files).map(([path, module]) => [
    path
      .split('/')
      .pop()!
      .replace(/\.json$/, ''),
    module.default,
  ]),
);

/** The homes' teams, for the fixture desk. */
export const HOUSE_TEAMS: readonly HouseTeam[] = Object.values(HOUSES).flatMap((house) =>
  house.equipo ? [house.equipo] : [],
);

/** The till account of each home, for the panel's pages: account id → community id. */
export const HOUSE_ACCOUNTS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(HOUSES).flatMap(([id, house]) =>
    house.equipo ? [[house.equipo.team.id, id]] : [],
  ),
);

/** The same, of the given communities only: a page anyone reads names no home that is not public. */
export function houseAccountsOf(
  communities: readonly { readonly id: string }[],
): Readonly<Record<string, string>> {
  const shown = new Set(communities.map(({ id }) => id));
  return Object.fromEntries(Object.entries(HOUSE_ACCOUNTS).filter(([, id]) => shown.has(id)));
}

/** Who opened a home and its till account: the one a door without sign-in lets in. */
export function houseOwner(
  id: string,
): { readonly wallet: string; readonly account: string } | null {
  const team = HOUSES[id]?.equipo;
  if (!team) return null;
  const named = (team.profiles as readonly { wallet?: unknown; name?: unknown }[]).find(
    (profile) => profile.name === HOUSES[id]?.abiertaPor,
  );
  const members = (team.team['members'] ?? []) as readonly { wallet?: unknown }[];
  const wallet = named?.wallet ?? members[0]?.wallet;
  return typeof wallet === 'string'
    ? { wallet: wallet.toLowerCase(), account: team.team.id }
    : null;
}

/** The communities that are a home on this machine. */
export const HOUSE_IDS: readonly string[] = Object.keys(HOUSES);

export function isHouse(id: string): boolean {
  return Object.hasOwn(HOUSES, id);
}

/**
 * Can its members write to it from the pages (add a thing, its care, its papers)?
 * Only a home with its own file, and only where the home runs: the local server.
 * A published build is read-only.
 */
export function writableHome(id: string): boolean {
  return import.meta.env.DEV && isHouse(id);
}

export function houseOf(id: string): HouseData | null {
  return HOUSES[id] ?? null;
}

/**
 * Software, Hardware and Keys are pieces every community has: one without its own
 * file on this machine reads an empty inventory, and its rooms say so.
 */
export const EMPTY_HOUSE: HouseData = {
  meta: {},
  valores: [],
  principios: [],
  paleta: [],
  panteon: [],
  compras: [],
  servicios: [],
  licencias: {},
  software: [],
  secretos: [],
  misiones: [],
  decisiones: [],
  inventario: [],
  biblioteca: [],
  lecturas: {},
  documentos: {},
  iconos: {},
};

/** A community's inventory: its home file's, or an empty one. */
export function inventoryOf(id: string): HouseData {
  return HOUSES[id] ?? EMPTY_HOUSE;
}

/** A field as text: the JSON is the home's own, so a missing field reads as empty. */
export function txt(row: HouseRow, field: string): string {
  const value = row[field];
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
}
