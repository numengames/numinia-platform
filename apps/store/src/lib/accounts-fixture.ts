/**
 * The fixture desk («Saldo»): a small, documented fake of the till's
 * `AccountDesk`, for CI, the acceptance run and screenshots
 * (DATA_SOURCE=fixture). Never reached in a real build: the bound till
 * answers there, or nothing does.
 *
 * Each wallet that asks gets its own copy of the seed (fixtures/accounts/
 * desk.json): a personal account at 4,20 € and three organizations — «Numen
 * Games» at 0,88 € with three members, whose `self` member is the wallet
 * asking, and «Active Inference Institute» and «La Tarugo», which the
 * wallet is NOT in (QA 2026-10-15, «la casa entra»). Lines are dated in days
 * before today, so the chart always has thirty days to draw: about 35 days
 * of worlds' days per account, over two or three worlds of different sizes,
 * each day's minutes running and stopped and what they cost at the seed's
 * tariff (cut 2026-10-16 «el dinero»), a top-up and an adjustment. The
 * statement answers as a till of that cut does — each bucket split between
 * running and stopped with the till's arithmetic, each world over the range,
 * the pace of the last 7 complete days and of the month, the tariff in force
 * for the sizes in use. A top-up never
 * leaves this process: it answers the site's own way back with
 * `session_id=cs_test_fixture_<n>`, and confirming it credits the account —
 * the shape of a Stripe Checkout, no Stripe at all.
 *
 * The house (STD-051 ORG-007): with the flag `house` the desk lets the wallet
 * into the organizations it is not in, as `house`, and lists them all in its
 * `directory`; without it, or false, the wallet gets the till's own refusals.
 * What the house reads and does is written down in the organization's log
 * (ORG-009), as the till does. It is a fake: the till holds the real rules
 * (apps/till).
 */

import { houseCommunity } from './house-community';
import { joinedToday } from './communities';
import {
  BASE_ROLE_POSITION,
  MAX_ORGANIZATION_ROLES,
  ORGANIZATION_PERMISSIONS,
  OWNER_ACTS,
  accessOf,
  canActOnMember,
  canAssignRole,
  canCreateRole,
  canDeleteRole,
  canEditRole,
  canMoveRole,
  currentCommunityTerms,
  isStoredPersonId,
  placeForNewRole,
  publishCommunityTerms,
  rolesFromTemplate,
  type OrganizationAccess,
  type OrganizationMember,
  type OrganizationRefusal,
  type OrganizationRole,
  type OrganizationState,
  type PublishedCommunityTerms,
} from '@numinia/domain';
import {
  ALPHA,
  BASE_ROLE as BASE_ROLE_SENTENCE,
  GRANT_EXCEEDS,
  HOUSE_BOOLEAN,
  LAST_OWNER,
  NOT_BELOW,
  NOT_HOUSE,
  NOT_HOUSE_CENSUS,
  NOT_MEMBER,
  NO_ADMIN_ROLE,
  OWNERS_ONLY,
  OWNER_ONLY,
  OWN_ROLES,
  isCheckoutId,
  isSpendRange,
  isTopupKey,
  teamName,
  walletOf,
  type AccountDesk,
  type DeskAccess,
  type DeskAccount,
  type DeskCitizen,
  type DeskCitizensAnswer,
  type DeskHome,
  type DeskHomeOfAnswer,
  type DeskPlaceAnswer,
  type DeskPlacementsAnswer,
  type DeskPrivacyAnswer,
  type DeskWorldsOfAnswer,
  type DeskRenameAnswer,
  type DeskNamesAnswer,
  type DeskConfirmAnswer,
  type DeskCommunityRequest,
  type DeskMyRequestsAnswer,
  type DeskRequestAnswer,
  type DeskRequestsAnswer,
  type DeskDirectoryAnswer,
  type DeskEnsureAnswer,
  type DeskOpenAllAnswer,
  type DeskDirectoryEntry,
  type DeskLine,
  type DeskLogAct,
  type DeskInvitation,
  type DeskInvitationState,
  type DeskInviteAnswer,
  type DeskInvitationsAnswer,
  type DeskRevokeInvitationAnswer,
  type DeskReadInvitationAnswer,
  type DeskAcceptInvitationAnswer,
  type DeskStandInAnswer,
  type DeskRitual,
  type DeskRitualAnswer,
  type DeskRitualOneAnswer,
  type DeskRitualsAnswer,
  type DeskLogAnswer,
  type DeskHeadcountAnswer,
  type DeskLogLine,
  type DeskLot,
  type DeskMember,
  type DeskMemberDetail,
  type DeskMembersAnswer,
  type DeskRoleChange,
  type DeskRoleDraft,
  type DeskRoles,
  type DeskRolesAnswer,
  type DeskSettings,
  type DeskSettingsAnswer,
  type DeskCommunityCard,
  type DeskCommunityCardAnswer,
  type DeskCommunityCardsAnswer,
  type DeskClosure,
  type DeskClosureAnswer,
  type DeskClosuresAnswer,
  type DeskLogoAnswer,
  type DeskLogoPutAnswer,
  type DeskCommunityFieldsAnswer,
  type DeskHappeningsAnswer,
  type DeskOverview,
  type DeskPace,
  type DeskProfile,
  type DeskProfileAnswer,
  type DeskRefusal,
  type DeskSignedInAnswer,
  type DeskSizePrice,
  type DeskSpend,
  type DeskStatement,
  type DeskTariff,
  type DeskTeamAnswer,
  type DeskTerms,
  type DeskPublicTermsAnswer,
  type DeskRepository,
  type DeskRepositoryAnswer,
  type DeskRepositoryLink,
  type DeskTermsAnswer,
  type DeskTopupAnswer,
  type DeskWorld,
  type LineKind,
  type MemberRole,
  type SpendRange,
  type TopupKey,
} from './accounts';
import { createAgentsFixture, type HostEntry } from './agents-fixture';
import { COMMUNITY_CARD_PROBLEMS, readCardInput } from './community-cards';
import {
  COMMUNITY_FIELDS_PROBLEMS,
  communityFieldName,
  communityFieldSummary,
} from './community-fields';
import { communityAccountId, readCommunityId } from './community-teams';
import {
  BOOKS_KEPT_YEARS,
  TRASH_DAYS,
  closingOfEntry,
  plusYears,
  type ClosedEntry,
} from './community-closure';
import {
  REQUEST_PROBLEMS,
  readRequestId,
  readRequestKind,
  readRequestNote,
} from './community-requests';
import {
  INVITATION_PROBLEMS,
  hashInvitationToken,
  invitationExpiresAt,
  invitationIdOf,
  newInvitationToken,
  readInvitationEmail,
  readInvitationId,
  readInvitationToken,
} from './community-invitations';
import { RITUAL_PROBLEMS, readRitualDraft, readRitualEdit, readTillRitualId } from './rituals-till';
import {
  DEFAULT_AI_MODEL,
  DEFAULT_AI_TRIAL_CAP_CENTS,
  DEFAULT_VOCABULARY,
  HAPPENINGS_PAGE,
  SWITCHABLE_PIECES,
  isSwitchable,
  isVocabulary,
  type SwitchablePiece,
  type Vocabulary,
} from './panel-settings';
import { readProfileChange } from './profile-name';
import {
  PLACEMENT_PROBLEMS,
  NAME_PROBLEMS,
  readAccountId,
  readWorldId,
  readWorldIds,
  readWorldName,
} from './worlds-homes';

/** One line of the seed, dated in days before today. */
/**
 * The seed's team account of a community: `acc_team_<community>`, except Numen Games, whose
 * register `team` is its real till account (MIS-266), so the seed carries that id instead.
 */
const SEEDED_TEAM_OVERRIDES: Readonly<Record<string, string>> = {
  'numen-games': 'acc_t_2e2dd18c880ba974da1512dc7cde2431',
  // Seeded under the till's derived account too: its manager runs what /api/saldo says.
  trgcon: 'acc_t_5e256854e4bd0fe5f8820971f9d8a888',
};
function seededTeamOf(community: string): string {
  return SEEDED_TEAM_OVERRIDES[community] ?? `acc_team_${community.replace(/-/g, '_')}`;
}

export interface SeedLine {
  readonly kind: LineKind;
  readonly daysAgo: number;
  readonly amountCents: number;
  readonly vatCents?: number;
  readonly worldId?: string;
  readonly size?: string;
  /** A world's day: its minutes running and stopped (the amount is what they cost at the seed's tariff). */
  readonly minutesRunning?: number;
  readonly minutesStopped?: number;
  readonly reason?: string;
}

/** The seed's tariff: its prices per size, the two rules a person reads, and since when (in days before today). */
interface SeedTariff {
  readonly startsDaysAgo: number;
  readonly sizes: Readonly<Record<string, DeskSizePrice>>;
  readonly rules: DeskTariff['rules'];
}

export interface SeedMember {
  /** `self` is the wallet asking. */
  readonly wallet: string;
  readonly role: MemberRole;
  /** The Team template's roles held, counted from the top (1 = Administración); a plain member holds the third. */
  readonly roles?: readonly number[];
  readonly addedDaysAgo: number;
}

export interface SeedTeam {
  readonly id: string;
  readonly name: string;
  readonly createdDaysAgo: number;
  readonly members: readonly SeedMember[];
  readonly lines: readonly SeedLine[];
}

/** A name and a Bazar avatar a seeded person has published (cut «Tu nombre y tu cara»). */
interface SeedProfile {
  readonly wallet: string;
  readonly name: string;
  readonly avatar: string | null;
}

/** Someone who has signed in (cut «El censo»): the first and the last time, in days before today. */
interface SeedSignIn {
  readonly wallet: string;
  readonly firstDaysAgo: number;
  readonly lastDaysAgo: number;
}

/** A world placed already (cut «Mundos ↔ organizaciones»): its organization, and how many days ago. */
interface SeedHome {
  readonly worldId: string;
  /** The organization's account, or a person's wallet: that world is theirs. */
  readonly accountId: string;
  readonly placedDaysAgo: number;
  /** Only its community's people enter it (2026-12-16); public when absent. */
  readonly private?: boolean;
}

/** What the fixture desk starts with, for every wallet. */
export interface AccountsSeed {
  /** Absent: the desk answers as a till before the cut «el dinero» would, with no tariff to show. */
  readonly tariff?: SeedTariff;
  readonly personal: { readonly id: string; readonly lines: readonly SeedLine[] };
  readonly teams: readonly SeedTeam[];
  /** Who has published a name already: the members screens and the people lists show them. */
  readonly profiles?: readonly SeedProfile[];
  /** Who has signed in already: the Census page's list shows them to the house. */
  readonly signIns?: readonly SeedSignIn[];
  /** Which organization each placed world belongs to (fixtures/worlds/homes.json). */
  readonly homes?: readonly SeedHome[] | undefined;
}

const DAY_MS = 86_400_000;
/** The till's daily run charges a world's day at 00:30 UTC; top-ups land mid-morning. */
const CHARGE_AT_MS = 30 * 60_000;
const TOPUP_AT_MS = 10 * 3_600_000;
const VAT_RATE = 0.21;
const LAST_LINES = 100;

/** Default role name in legacy refusal messages. */
const ADMIN_ROLE = 'Administration';

/** The till's refusals about a repository's link, as it words them (apps/till `REPOSITORY_PROBLEMS`). */
const REPOSITORY_LINK_SHAPE =
  'repository must be an object with a name, a state and, on an error, a problem';
const REPOSITORY_TRANSFERRED =
  'the repository was transferred: it is the organization’s own and its link is final';
const REPOSITORY_RENAMED = 'the repository is linked already: its name changes only after an error';

/** The link numinia.com sends (`{name, state, problem?}`), or null for one out of shape. */
function readRepositoryLink(value: unknown): Omit<DeskRepositoryLink, 'updatedAt'> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const { name, state, problem } = value as Readonly<Record<string, unknown>>;
  if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9-]{0,99}$/.test(name)) return null;
  if (state !== 'creating' && state !== 'ready' && state !== 'error' && state !== 'transferred') {
    return null;
  }
  const words = typeof problem === 'string' ? problem.trim() : null;
  const worded = words !== null && words.length >= 1 && words.length <= 200;
  if (state === 'error' ? !worded : problem !== undefined && problem !== null) return null;
  return { name, state, problem: state === 'error' ? words : null };
}

/** The till's refusal for want of a permission, as it words it. */
const needs = (act: OrganizationAccess): string =>
  `this needs ${act}, which the owners hold, and the role ${ADMIN_ROLE}`;

/** The way back must be this site: production, or a local server. */
const RETURN_BASES = ['https://numinia.com/', 'http://localhost', 'http://127.0.0.1'];

/** The balance screen's role is a projection, never proof of ownership. */
interface BookMember extends Omit<DeskMember, 'role'> {
  owner: boolean;
}

interface Book {
  id: string;
  kind: 'personal' | 'team';
  name: string | null;
  lines: DeskLine[];
  members: BookMember[];
  /** An organization's roles, the base role included (the Team template); none for a personal account. */
  roles: OrganizationRole[];
  /** The roles each member holds besides the base role. */
  held: Map<string, string[]>;
  /** The last changes, oldest first. */
  changes: DeskLogLine[];
}

/** The till's words for each refusal of the domain (apps/till lib/organizations.ts REFUSALS). */
const REFUSALS: Readonly<Record<Exclude<OrganizationRefusal, 'missing-permission'>, string>> = {
  'not-below': NOT_BELOW,
  'own-roles': OWN_ROLES,
  self: OWN_ROLES,
  owner: OWNER_ONLY,
  'base-role': BASE_ROLE_SENTENCE,
  'grant-exceeds': GRANT_EXCEEDS,
  'role-limit': `an organization holds at most ${MAX_ORGANIZATION_ROLES} roles besides the base role`,
  'owners-only': OWNERS_ONLY,
  'last-owner': LAST_OWNER,
  alpha: ALPHA,
};

const BASE_FIXED = 'the base role keeps its name and its place: only what it carries changes';
const NO_SUCH_ROLE = 'the organization has no such role';
const NO_SUCH_MEMBER = 'that wallet is not a member of the organization';
const hex16 = (n: number): string => `role_${n.toString(16).padStart(16, '0')}`;

/**
 * The Team template's default colours, top-down: Administration orange,
 * Finance blue, Member green; the base role keeps none. The hex values are
 * the Roles editor's own swatches (i18n/panel-people.ts), as the till's.
 */
const BIRTH_COLORS: readonly (string | null)[] = ['#d98324', '#2f7fa8', '#3d8b5f', null];

/**
 * The communities whose administrator role is named otherwise: Numen Games'
 * administrators are the Oracles. Castilian here, like the rest of the fixture.
 */
const ADMIN_ROLE_NAMES: Readonly<Record<string, string>> = { 'numen-games': 'Oráculos' };

/**
 * An organization's roles at birth: the Team template, in Castilian, ids
 * counted from 1, the default colours, and — for a community that has its
 * own word for it — the administrator role under that name.
 */
function birthRoles(community?: string): OrganizationRole[] {
  const adminName = community === undefined ? undefined : ADMIN_ROLE_NAMES[community];
  return rolesFromTemplate('team', 'es', (index) => hex16(index + 1)).map((role, index) => ({
    ...role,
    color: BIRTH_COLORS[index] ?? null,
    name: index === 0 && adminName !== undefined ? adminName : role.name,
  }));
}

/**
 * The terms Numen Games and the Institute have published in the fixture («Normas de vuestros
 * espacios»): a first version, so the screen has a history to show. Made-up
 * example text, Castilian like the rest of the fixture; any other
 * community starts with none.
 */
const SEEDED_TERMS: Readonly<Record<string, readonly PublishedCommunityTerms[]>> = {
  acc_t_2e2dd18c880ba974da1512dc7cde2431: [
    {
      terms: {
        capa: 'comunidad',
        version: '1.0',
        puntos: [
          {
            id: 'turno',
            titulo: 'Turno de palabra',
            texto: 'En los encuentros, respeta el turno de palabra.',
            obligatorio: true,
            tipo: 'norma',
          },
          {
            id: 'grabar',
            titulo: 'Sin grabar',
            texto: 'No grabes ni retransmitas a otros sin pedírselo.',
            obligatorio: true,
            tipo: 'norma',
          },
          {
            id: 'avisos',
            titulo: 'Avisos',
            texto: 'Recibir avisos de nuestros encuentros.',
            obligatorio: false,
            tipo: 'datos',
          },
        ],
      },
      publishedAt: '2026-10-20T09:00:00.000Z',
      publishedBy: `0x${'ab'.repeat(20)}`,
    },
  ],
  acc_team_active_inference: [
    {
      terms: {
        capa: 'comunidad',
        version: '1.0',
        puntos: [
          {
            id: 'fuentes',
            titulo: 'Citar las fuentes',
            texto: 'Cuando compartas un resultado, di de dónde sale.',
            obligatorio: true,
            tipo: 'norma',
          },
          {
            id: 'informe',
            titulo: 'Informe de la sesión',
            texto: 'Enviar un informe anónimo de rendimiento.',
            obligatorio: false,
            tipo: 'datos',
          },
        ],
      },
      publishedAt: '2026-10-19T16:30:00.000Z',
      publishedBy: `0x${'0'.repeat(38)}c3`,
    },
  ],
};

interface Checkout {
  readonly wallet: string;
  readonly accountId: string;
  readonly key: TopupKey;
  state: 'open' | 'paid';
}

/** On whose behalf a wallet is in an organization: the till's `ActingAs`. */
type Standing = 'owner' | 'house' | 'member';

/** An organization as one wallet entered it, and on whose behalf. */
interface Entry {
  readonly who: string;
  readonly book: Book;
  readonly as: Standing;
}

const BAD_WALLET = 'wallet must be a lowercase 0x address';
const refuse = (...problems: string[]): DeskRefusal => ({ ok: false, problems });
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

type LogoType = 'image/png' | 'image/jpeg' | 'image/webp';
const NO_SUCH_LOGO = 'this community has no such logo';
const BAD_LOGO = 'a logo must be a PNG, JPEG or WebP picture of at most 200 KB, sent as base64';
const LOGO_BYTES_MAX = 204_800;

/** The type a picture's first bytes say it is: a type the browser claims is never taken on trust. */
function typeOfBytes(bytes: Uint8Array): LogoType | undefined {
  const starts = (...values: number[]): boolean => values.every((value, at) => bytes[at] === value);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45) return 'image/webp';
  return undefined;
}

/** A logo as the till would keep it — its type by its own bytes, its size, its key — or undefined. */
async function readPicture(
  contentType: unknown,
  data: unknown,
): Promise<{ type: LogoType; size: number; data: string; key: string } | undefined> {
  if (typeof data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(data) || data.length % 4 !== 0) {
    return undefined;
  }
  const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
  const type = typeOfBytes(bytes);
  if (type === undefined || type !== contentType || bytes.length > LOGO_BYTES_MAX) return undefined;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const key = [...digest.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return { type, size: bytes.length, data, key };
}

/** An organization's name: only a personal account has none. */
/** The most communities one call to `openAllCommunities` opens (the till's own cap). */
const OPEN_ALL_MAX = 50;
const ONLY_HOUSE_OPENS = 'only the house opens the organization of a community';

/** The words of the fixture's closures: a fake of the till's, which holds the real rules. */
const CLOSURE_PROBLEMS = {
  founder: 'the community that founded the city cannot be closed',
  notAllowed: 'only the house or an owner of the community closes it',
  already: 'the community is already closed',
  none: 'the community has nothing in the trash',
  late: 'the trash has run out: the community is erased',
  closed: 'a closed community takes no top-ups',
} as const;

/** A closure as the fixture keeps it; its state is read off the clock, never stored. */
interface FixtureClosing {
  readonly communityId: string;
  readonly accountId: string | null;
  readonly requestedAt: string;
  restoreUntil: string;
  restoredAt: string | null;
  readonly refundCents: number;
}

/** A desk's way to make a closure run out at once, for the local twin's walk-through. */
const closureControls = new WeakMap<AccountDesk, (communityId: string) => Promise<boolean>>();

const nameOf = (book: Book): string => book.name as string;

/** The flag as the till reads it: absent is false, anything but a boolean is a problem. */
const isFlag = (house: unknown): house is boolean | undefined =>
  house === undefined || typeof house === 'boolean';

function dayStart(now: Date, daysAgo: number): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - daysAgo * DAY_MS;
}

// ---- «El censo»: the list's rules, as the till's src/lib/census.ts reads them ----

const CENSUS_PAGE = 200;
const CENSUS_QUERY_MAX = 100;
const CENSUS_QUERY = `query must be text of ${CENSUS_QUERY_MAX} characters at most, none of them a control character`;
const CENSUS_CURSOR = 'cursor must be one this list gave';
/** `<instant>~<person number>`; the number is checked apart. */
const CURSOR = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)~(.+)$/;

/** The instant `days` before `now`, to the millisecond. */
function daysBefore(now: Date, days: number): string {
  return new Date(now.getTime() - days * DAY_MS).toISOString();
}

/** A search, trimmed and lowercased ('' for everyone), or undefined when it is not one. */
function readSearch(value: unknown): string | undefined {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return undefined;
  const query = value.trim();
  return query.length <= CENSUS_QUERY_MAX ? query.toLowerCase() : undefined;
}

/** A cursor the list gave, null for the first page, undefined otherwise. */
function readCursor(value: unknown): { last: string; wallet: string } | null | undefined {
  if (value === undefined || value === null) return null;
  const match = typeof value === 'string' ? CURSOR.exec(value) : null;
  return match === null || !isStoredPersonId(match[2] as string)
    ? undefined
    : { last: match[1] as string, wallet: match[2] as string };
}

function lineOf(seed: SeedLine, now: Date): DeskLine {
  const start = dayStart(now, seed.daysAgo);
  const line: DeskLine = {
    kind: seed.kind,
    at: new Date(start + (seed.kind === 'topup' ? TOPUP_AT_MS : CHARGE_AT_MS)).toISOString(),
    amountCents: seed.amountCents,
  };
  if (seed.vatCents !== undefined) line.vatCents = seed.vatCents;
  if (seed.kind === 'world_day') line.day = new Date(start).toISOString().slice(0, 10);
  if (seed.worldId !== undefined) line.worldId = seed.worldId;
  if (seed.size !== undefined) line.size = seed.size;
  if (seed.minutesRunning !== undefined) line.minutesRunning = seed.minutesRunning;
  if (seed.minutesStopped !== undefined) line.minutesStopped = seed.minutesStopped;
  if (seed.reason !== undefined) line.reason = seed.reason;
  return line;
}

/** Oldest first: the order the ledger was written in. */
const byTime = (a: DeskLine, b: DeskLine): number => a.at.localeCompare(b.at);

const balanceOf = (book: Book): number =>
  book.lines.reduce((sum, line) => sum + line.amountCents, 0);

/** The top-ups still holding money, spent oldest first (first in, first out). */
export function lotsOf(lines: readonly DeskLine[]): DeskLot[] {
  const ordered = lines
    .map((line, index) => ({ line, index }))
    .sort((a, b) => byTime(a.line, b.line));
  let spent = ordered
    .filter(({ line }) => line.amountCents < 0)
    .reduce((sum, { line }) => sum - line.amountCents, 0);
  return ordered
    .filter(({ line }) => line.kind === 'topup')
    .map(({ line, index }) => {
      const used = Math.min(spent, line.amountCents);
      spent -= used;
      return {
        lineId: `l${index + 1}`,
        at: line.at,
        amountCents: line.amountCents,
        remainderCents: line.amountCents - used,
      };
    });
}

/** The till's `worldDayCostCents`: per minute of a 1440-minute day, rounded half up once. */
function dayCost(price: DeskSizePrice, running: number, stopped: number): number {
  const total = running * price.runningCentsPerDay + stopped * price.stoppedCentsPerDay;
  const remainder = total % 1440;
  return (total - remainder) / 1440 + (remainder * 2 >= 1440 ? 1 : 0);
}

/**
 * A world's day split as the till splits it (apps/till lib/tariff.ts
 * `splitWorldDayCents`): the stopped minutes get what they alone cost, running
 * the rest; nothing stopped on a day charged with stopped minutes free; a day
 * with no price or no minutes counts as running whole.
 */
function splitOf(
  line: DeskLine,
  prices: Readonly<Record<string, DeskSizePrice>>,
): { runningCents: number; stoppedCents: number } {
  const spent = -line.amountCents;
  const price = prices[String(line.size)];
  const running = line.minutesRunning;
  const stopped = line.minutesStopped;
  if (price === undefined || typeof running !== 'number' || typeof stopped !== 'number') {
    return { runningCents: spent, stoppedCents: 0 };
  }
  const free =
    spent !== dayCost(price, running, stopped) &&
    spent === dayCost({ ...price, stoppedCentsPerDay: 0 }, running, stopped);
  const stoppedCents = free ? 0 : Math.min(spent, dayCost(price, 0, stopped));
  return { runningCents: spent - stoppedCents, stoppedCents };
}

/** A world's day with the UTC day it charges. */
type WorldDay = DeskLine & { readonly day: string };

/** The worlds' days among the lines, in ledger order (oldest first). */
function worldDays(lines: readonly DeskLine[]): WorldDay[] {
  return lines.filter(
    (line): line is WorldDay => line.kind === 'world_day' && typeof line.day === 'string',
  );
}

/** The first bucket of a range ending today: a day, or a month for 12 months. */
function firstBucket(range: SpendRange, now: Date): string {
  return range === '12m'
    ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1)).toISOString().slice(0, 7)
    : new Date(dayStart(now, range === '7d' ? 6 : 29)).toISOString().slice(0, 10);
}

/** The worlds' days of a range, each with the bucket it falls in. */
function daysIn(
  lines: readonly DeskLine[],
  range: SpendRange,
  now: Date,
): { line: WorldDay; bucket: string }[] {
  const first = firstBucket(range, now);
  return worldDays(lines)
    .map((line) => ({ line, bucket: range === '12m' ? line.day.slice(0, 7) : line.day }))
    .filter(({ bucket }) => bucket >= first);
}

/**
 * What the worlds cost in each bucket of the range — a day, or a month for 12
 * months — split between running and stopped at the seed's prices.
 */
export function spendOf(
  lines: readonly DeskLine[],
  range: SpendRange,
  now: Date,
  prices: Readonly<Record<string, DeskSizePrice>> = {},
): { spend: DeskSpend[]; total: number } {
  const buckets = new Map<string, { cents: number; runningCents: number; stoppedCents: number }>();
  for (const { line, bucket } of daysIn(lines, range, now)) {
    const split = splitOf(line, prices);
    const before = buckets.get(bucket) ?? { cents: 0, runningCents: 0, stoppedCents: 0 };
    buckets.set(bucket, {
      cents: before.cents - line.amountCents,
      runningCents: before.runningCents + split.runningCents,
      stoppedCents: before.stoppedCents + split.stoppedCents,
    });
  }
  const spend = [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucket, figures]) => ({ bucket, ...figures }));
  return { spend, total: spend.reduce((sum, entry) => sum + entry.cents, 0) };
}

/**
 * Each world of the range: the size of its latest day (the lines are in
 * ledger order, so the last one seen), the days it ran at all (a day with no
 * minutes counts as running), what it cost; the most expensive first, then by id.
 */
function worldsOf(lines: readonly DeskLine[], range: SpendRange, now: Date): DeskWorld[] {
  const worlds = new Map<string, DeskWorld>();
  for (const { line } of daysIn(lines, range, now)) {
    const id = String(line.worldId);
    const world = worlds.get(id) ?? { worldId: id, size: '', daysRunning: 0, cents: 0 };
    world.size = String(line.size);
    world.daysRunning += (line.minutesRunning ?? 1) > 0 ? 1 : 0;
    world.cents -= line.amountCents;
    worlds.set(id, world);
  }
  // Array sort is stable: by id first, then by cost.
  return [...worlds.values()]
    .sort((a, b) => a.worldId.localeCompare(b.worldId))
    .sort((a, b) => b.cents - a.cents);
}

/** The 7 complete UTC days before today, and the month so far with how many worlds it charged. */
function paceOf(lines: readonly DeskLine[], now: Date): DeskPace {
  const today = new Date(dayStart(now, 0)).toISOString().slice(0, 10);
  const weekStart = new Date(dayStart(now, 7)).toISOString().slice(0, 10);
  const days = worldDays(lines);
  const week = days.filter((line) => line.day >= weekStart && line.day < today);
  const month = days.filter((line) => line.day.slice(0, 7) === today.slice(0, 7));
  const spent = (some: readonly WorldDay[]): number =>
    some.reduce((sum, line) => sum - line.amountCents, 0);
  return {
    sevenDaysCents: spent(week),
    monthCents: spent(month),
    monthWorlds: new Set(
      month.filter((line) => line.amountCents < 0).map((line) => String(line.worldId)),
    ).size,
  };
}

/** The seed's tariff as the statement shows it: the sizes the account's worlds reserve (all, when none). */
function tariffOf(tariff: SeedTariff, lines: readonly DeskLine[], now: Date): DeskTariff {
  const inUse = new Set(worldDays(lines).map((line) => String(line.size)));
  const priced = Object.entries(tariff.sizes).filter(([size]) => inUse.has(size));
  return {
    startsOn: new Date(dayStart(now, tariff.startsDaysAgo)).toISOString().slice(0, 10),
    sizes: Object.fromEntries(priced.length > 0 ? priced : Object.entries(tariff.sizes)),
    rules: { ...tariff.rules },
  };
}

function booksFor(seed: AccountsSeed, wallet: string, now: Date): Book[] {
  const personal: Book = {
    id: seed.personal.id,
    kind: 'personal',
    name: null,
    lines: seed.personal.lines.map((line) => lineOf(line, now)).sort(byTime),
    members: [],
    roles: [],
    held: new Map(),
    changes: [],
  };
  const teams = seed.teams.map((team): Book => ({
    id: team.id,
    kind: 'team',
    name: team.name,
    lines: team.lines.map((line) => lineOf(line, now)).sort(byTime),
    members: team.members.map((member) => ({
      wallet: member.wallet === 'self' ? wallet : member.wallet,
      // Only the original seed uses this spelling for its founding owners.
      owner: member.role === 'admin',
      addedAt: new Date(dayStart(now, member.addedDaysAgo)).toISOString(),
    })),
    roles: birthRoles(Object.entries(SEEDED_TEAM_OVERRIDES).find(([, id]) => id === team.id)?.[0]),
    // A plain member holds the Team template's third role («Miembro») unless the seed says otherwise.
    held: new Map(
      team.members.map((member) => [
        member.wallet === 'self' ? wallet : member.wallet,
        (member.roles ?? (member.role === 'member' ? [3] : [])).map(hex16),
      ]),
    ),
    changes: [],
  }));
  return [personal, ...teams];
}

/**
 * A desk in memory, seeded as given, on the clock given (the real one by default). `trashMs` is
 * how long a closed community stays in the trash; `closed` reads, once and when a closure is
 * first asked about, the closures the local twin kept on disk (`closed.json`), so that a restart
 * does not bring a closed community back.
 */
export function createAccountsFixtureDesk(
  seed: AccountsSeed,
  now: () => Date = () => new Date(),
  options: {
    readonly trashMs?: number;
    readonly closed?: () => Promise<Readonly<Record<string, ClosedEntry>>>;
  } = {},
): AccountDesk {
  const trashMs = options.trashMs ?? TRASH_DAYS * DAY_MS;
  const wallets = new Map<string, Book[]>();
  const checkouts = new Map<string, Checkout>();
  /**
   * «Una comunidad ES una organización»: the accounts the house opened for
   * communities, as the till's rows — shared by every wallet's copy of the
   * seed, with no member (the house reaches them as the house).
   */
  const communityBooks = new Map<string, Book>();
  let teamsMade = 0;
  /**
   * «Tu nombre y tu cara»: one entry per wallet that published, as the till's
   * `wallet_profiles` — shared by every wallet's copy of the seed, replaced
   * on change and deleted on removal.
   */
  const profiles = new Map<string, DeskProfile>(
    (seed.profiles ?? []).map(({ wallet, name, avatar }) => [
      wallet,
      { name, avatar, updatedAt: now().toISOString() },
    ]),
  );
  /**
   * «El censo»: who has signed in, as the till's `wallet_sign_ins` — the
   * first and the last time per wallet, shared by every wallet's copy.
   */
  const signIns = new Map<string, { first: string; last: string }>(
    (seed.signIns ?? []).map(({ wallet, firstDaysAgo, lastDaysAgo }) => [
      wallet,
      { first: daysBefore(now(), firstDaysAgo), last: daysBefore(now(), lastDaysAgo) },
    ]),
  );
  /**
   * «Mundos ↔ organizaciones»: which organization each world belongs to, as the
   * till's `world_placements` — one per world, shared by every wallet's copy.
   */
  interface FixtureHome {
    accountId: string;
    accountName: string;
    placedAt: string;
    private: boolean;
    /** A person's wallet: never answered to anyone. */
    owner?: string;
  }
  const personHome = (owner: string, placedAt: string, closed: boolean): FixtureHome => ({
    accountId: `acc_p_${owner.slice(2, 26)}`,
    accountName: '',
    placedAt,
    private: closed,
    owner,
  });
  /** A home as the till answers it: a person by their public name, never by their wallet. */
  const answered = ({
    owner,
    ...home
  }: FixtureHome): Omit<DeskHome, 'worldId'> & { private: boolean } =>
    owner === undefined
      ? home
      : { ...home, accountName: profiles.get(owner)?.name ?? '', person: true };
  const homes = new Map<string, FixtureHome>(
    (seed.homes ?? []).flatMap(({ worldId, accountId, placedDaysAgo, private: closed }) => {
      const owner = walletOf(accountId);
      if (owner !== null) {
        const at = daysBefore(now(), placedDaysAgo);
        return [[worldId, personHome(owner, at, closed === true)] as const];
      }
      const team = seed.teams.find((candidate) => candidate.id === accountId);
      // A seeded home whose organization the seed lacks is not kept.
      return team === undefined
        ? []
        : [
            [
              worldId,
              {
                accountId,
                accountName: team.name,
                placedAt: daysBefore(now(), placedDaysAgo),
                private: closed === true,
              },
            ] as const,
          ];
    }),
  );
  /**
   * Card t_a856c570 (2026-10-18): a world's own name, overriding its title,
   * as the till's `world_names` — one per world, shared by every wallet's copy.
   */
  const names = new Map<string, { name: string; renamedAt: string }>();
  /**
   * Card t_371c917d (2026-10-18): a community's house override, as the
   * till's `community_fields` — one per community, shared by every wallet's
   * copy. Written only while the community has no titular yet.
   */
  const communityFieldOverrides = new Map<
    string,
    { name: string | null; summary: string | null; editedBy: string | null; editedAt: string }
  >();
  /**
   * House community cards (2026-12-01), as the till's `community_cards`: one
   * per community, shared by every wallet's copy; a put replaces the row.
   */
  const communityCards = new Map<string, DeskCommunityCard>();
  /** A community's uploaded logos, as the till's `community_logos`: by community, then key. */
  const communityLogos = new Map<string, Map<string, { type: LogoType; data: string }>>();
  /** What a member published, as the till's roles view adds it: absent when nothing. */
  const publishedBy = (wallet: string): Pick<DeskMemberDetail, 'name' | 'avatar'> => {
    const profile = profiles.get(wallet);
    return profile === undefined ? {} : { name: profile.name, avatar: profile.avatar };
  };

  /** The wallet's books, created on first sight like the till's personal account. */
  const booksOf = (wallet: string): Book[] => {
    let books = wallets.get(wallet);
    if (books === undefined) {
      books = [...booksFor(seed, wallet, now()), ...communityBooks.values()];
      wallets.set(wallet, books);
    }
    return books;
  };

  const balanceRole = (book: Book, wallet: string): MemberRole =>
    accessIn(book, wallet).permissions.has('administrator') ? 'admin' : 'member';

  const roleIn = (book: Book, wallet: string): DeskAccount['role'] | null => {
    if (book.kind === 'personal') return 'owner';
    return book.members.some((member) => member.wallet === wallet)
      ? balanceRole(book, wallet)
      : null;
  };

  /**
   * On whose behalf the wallet is in the book — the till's `actingIn`: as an
   * owner first; then as the house's staff, when numinia.com vouches for it
   * (the organization lets the house in during the alpha, ORG-007); then as a
   * member. Null: a stranger to it. A personal account is always its own.
   */
  const standing = (book: Book, wallet: string, house: boolean): Standing | null => {
    if (book.kind === 'personal') return 'owner';
    const member = book.members.find((entry) => entry.wallet === wallet);
    if (member?.owner) return 'owner';
    if (house) return 'house';
    return member === undefined ? null : 'member';
  };

  /** The account as the one who entered it sees it: the house is an admin, as the till answers. */
  const accountOf = (book: Book, wallet: string, as?: Standing): DeskAccount => ({
    id: book.id,
    kind: book.kind,
    name: book.name,
    role: as === 'house' ? 'admin' : (roleIn(book, wallet) as DeskAccount['role']),
    balanceCents: balanceOf(book),
  });

  /** The wallet and the house's flag as the till reads them, or the refusal of what it cannot read. */
  const asker = (
    wallet: unknown,
    house: unknown,
  ): { who: string; house: boolean } | DeskRefusal => {
    const who = typeof wallet === 'string' ? walletOf(wallet) : null;
    if (who !== null && isFlag(house)) return { who, house: house === true };
    return refuse(...(who === null ? [BAD_WALLET] : []), ...(isFlag(house) ? [] : [HOUSE_BOOLEAN]));
  };

  /** The book a member — or the house — sees, or why not. */
  const find = (wallet: unknown, accountId: unknown, house: unknown): Entry | DeskRefusal => {
    const asking = asker(wallet, house);
    if ('ok' in asking) return asking;
    const { who } = asking;
    const book = booksOf(who).find((candidate) => candidate.id === accountId);
    const as = book === undefined ? null : standing(book, who, asking.house);
    return book === undefined || as === null ? refuse(NOT_MEMBER) : { who, book, as };
  };

  /** The team where the wallet may do `act`, or why not. */
  const managed = (
    wallet: unknown,
    accountId: unknown,
    act: OrganizationAccess,
    house: unknown,
  ): Entry | DeskRefusal => {
    const found = find(wallet, accountId, house);
    if ('ok' in found) return found;
    if (found.book.kind !== 'team') return refuse('not an organization');
    if (!accessIn(found.book, found.who, found.as).permissions.has(act)) return refuse(needs(act));
    return found;
  };

  /**
   * Who may write a community's face: the house, with or without a team behind
   * the community, or whoever holds `manage-organization` in `accountId`.
   */
  const faceDoor = (
    wallet: unknown,
    house: unknown,
    accountId: unknown,
  ): { who: string } | DeskRefusal => {
    const asking = asker(wallet, house);
    if ('ok' in asking) return asking;
    if (asking.house) return { who: asking.who };
    const found = managed(wallet, accountId, 'manage-organization', false);
    return 'ok' in found ? found : { who: asking.who };
  };

  // ---- Roles: the domain's own rules (STD-051, STD-052), the till's words -------

  let rolesMade = 100;
  let changeSeq = 0;

  const stateOf = (book: Book): OrganizationState => ({
    roles: book.roles,
    houseAccess: 'alpha',
    houseLeaveOpen: false,
  });

  /** The roles a member holds besides the base role: none until they are given one. */
  const heldBy = (book: Book, wallet: string): string[] => book.held.get(wallet) ?? [];

  const memberOf = (book: Book, wallet: string): OrganizationMember => ({
    personId: wallet,
    kind: 'human',
    isOwner: book.members.some((member) => member.wallet === wallet && member.owner),
    roleIds: heldBy(book, wallet),
  });

  const accessIn = (book: Book, wallet: string, as: Standing = 'member') =>
    accessOf(
      stateOf(book),
      as === 'house'
        ? { kind: 'house', personId: wallet }
        : { kind: 'member', member: memberOf(book, wallet) },
    );

  const topDown = (roles: readonly OrganizationRole[]): OrganizationRole[] =>
    [...roles].sort((a, b) => b.position - a.position);

  /** The till's words for a refusal; a missing permission names who holds it. */
  const refusalOf = (
    refusal: OrganizationRefusal,
    act: OrganizationAccess,
    book: { readonly roles: readonly OrganizationRole[] },
  ): DeskRefusal => {
    if (refusal !== 'missing-permission') return refuse(REFUSALS[refusal]);
    // The fake names the highest role that holds the act (the Team template has one for each).
    const holder = topDown(book.roles).find((role) =>
      role.permissions.some((held) => held === act || held === 'administrator'),
    ) as OrganizationRole;
    return refuse(`this needs ${act}, which the owners hold, and the role ${holder.name}`);
  };

  /** The organization as the one asking — an owner, the house or a member — may handle its roles. */
  const viewOf = ({ book, who, as }: Entry): DeskRoles => {
    const access = accessIn(book, who, as);
    return {
      ok: true,
      accountId: book.id,
      as,
      roles: topDown(book.roles).map((role) => {
        const base = role.position === BASE_ROLE_POSITION;
        return {
          id: role.id,
          name: role.name,
          color: role.color,
          position: role.position,
          hoist: role.hoist,
          permissions: [...role.permissions],
          members: base
            ? book.members.length
            : book.members.filter((member) => heldBy(book, member.wallet).includes(role.id)).length,
          mayEdit: !base && canEditRole(access, role).ok,
        };
      }),
      members: [...book.members]
        .sort((a, b) => Number(b.owner) - Number(a.owner))
        .map((member): DeskMemberDetail => {
          const target = accessIn(book, member.wallet);
          return {
            wallet: member.wallet,
            owner: member.owner,
            addedAt: member.addedAt,
            roleIds: [...heldBy(book, member.wallet)],
            assignable: book.roles
              .filter((role) => canAssignRole(access, target, role).ok)
              .map((role) => role.id),
            ...publishedBy(member.wallet),
          };
        }),
    };
  };

  /** Writes a line in the organization's log: the house's are marked as such (ORG-009). */
  const record = (
    { book, who, as }: Entry,
    act: DeskLogAct,
    subject: string | null,
    detail: Record<string, string> | null,
  ): void => {
    changeSeq += 1;
    book.changes.push({
      seq: changeSeq,
      at: now().toISOString(),
      actor: who,
      asHouse: as === 'house',
      act,
      subject,
      detail,
    });
  };

  /** The role that carries the administrator permission, the template's first. */
  const administratorOf = (book: Book): OrganizationRole | undefined =>
    book.roles.find((role) => role.permissions.includes('administrator'));

  /**
   * The wallet becomes a member of the organization holding the administrator
   * role (not an owner): a no-op when it is a member already. On a first
   * opening, validate the grant before recording even the creation line.
   */
  const joinAsAdministrator = (
    book: Book,
    wallet: string,
    openingCommunity?: string,
  ): DeskRefusal | null => {
    if (book.members.some((member) => member.wallet === wallet)) return null;
    const role = aboveBase(book).find((candidate) =>
      candidate.permissions.includes('administrator'),
    );
    if (role === undefined) return refuse(NO_ADMIN_ROLE);
    const entry: Entry = { book, who: wallet, as: 'house' };
    if (openingCommunity !== undefined)
      record(entry, 'organization-created', null, {
        name: nameOf(book),
        template: 'team',
        community: openingCommunity,
      });
    book.members.push({ wallet, owner: false, addedAt: now().toISOString() });
    book.held.set(wallet, [role.id]);
    record(entry, 'member-added', wallet, null);
    record(entry, 'role-given', wallet, { role: role.id });
    return null;
  };

  /**
   * Opens a community's account once, under the id derived from the
   * community's, and makes the house's wallet an administrator of it — also
   * when the account was already open and the house was not in it. Creation
   * is recorded once per account, membership and grant once per join.
   */
  const ensureOne = async (
    who: string,
    community: string,
    name: string,
  ): Promise<DeskEnsureAnswer> => {
    const id = await communityAccountId(community);
    const found = communityBooks.get(id);
    const book: Book = found ?? {
      id,
      kind: 'team',
      name,
      lines: [],
      members: [],
      roles: birthRoles(community),
      held: new Map(),
      changes: [],
    };
    const created = found === undefined;
    const refused = joinAsAdministrator(book, who, created ? community : undefined);
    if (refused !== null) return refused;
    if (created) {
      communityBooks.set(id, book);
      for (const books of wallets.values()) books.push(book);
    }
    return { ok: true, account: { id, name: nameOf(book), created } };
  };

  /** Writes down what the house reads (ORG-009); an owner's or a member's own reads leave no line. */
  const houseRead = (entry: Entry, what: string): void => {
    if (entry.as === 'house') record(entry, 'house-read', null, { what });
  };

  // ---- «Hazla tuya» for real (cut G): the requests, in memory ----

  const requests: DeskCommunityRequest[] = [];
  let requestSeq = 0;

  const newestFirst = (list: DeskCommunityRequest[]): DeskCommunityRequest[] =>
    [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));

  /**
   * Who decides on a community's requests: the house, an owner or a holder
   * of the administrator permission in its organization. With
   * the organization not open yet, the house alone; `book` is null then.
   */
  const deciderFor = async (
    who: string,
    house: boolean,
    community: string,
  ): Promise<{ book: Book | null; as: Standing } | DeskRefusal> => {
    const book = communityBooks.get(await communityAccountId(community));
    if (book === undefined) {
      return house ? { book: null, as: 'house' } : refuse(REQUEST_PROBLEMS.notAllowed);
    }
    const as = standing(book, who, house);
    if (as === null || !accessIn(book, who, as).permissions.has('administrator')) {
      return refuse(REQUEST_PROBLEMS.notAllowed);
    }
    return { book, as };
  };

  // ---- Creating a community (2026-12-09): invitations and stand-in owners, in memory ----

  interface FixtureInvitation extends Omit<DeskInvitation, 'state'> {
    readonly communityName: string;
    readonly tokenHash: string;
  }
  const invitations: FixtureInvitation[] = [];
  let invitationSeq = 0;
  /** The owners the house named for the time being, as the till's `team_members.stand_in`: `book id|wallet`. */
  const standIns = new Set<string>();

  const isStandIn = (book: Book, wallet: string): boolean => standIns.has(`${book.id}|${wallet}`);
  const ownersOf = (book: Book): BookMember[] => book.members.filter((member) => member.owner);
  /** Whether the community's organization has an owner: what publishing its card asks. */
  const isOwned = async (community: string): Promise<boolean> => {
    const book = communityBooks.get(await communityAccountId(community));
    return book !== undefined && ownersOf(book).length > 0;
  };
  /** An owner that is not a stand-in: the community is run already. */
  const hasRealOwner = (book: Book | undefined): boolean =>
    book !== undefined && ownersOf(book).some((member) => !isStandIn(book, member.wallet));
  /** Every owner is a stand-in (and there is one): a claim is open to the person who runs it. */
  const heldByStandIn = (book: Book): boolean => {
    const owners = ownersOf(book);
    return owners.length > 0 && owners.every((member) => isStandIn(book, member.wallet));
  };

  /**
   * The till's `ownerStatements`: the wallet becomes an owner holding the
   * administrator role — a stand-in the house named, or the person who will
   * run the community. A member already in keeps their place and is marked; a
   * real owner also takes the stand-ins' place: each steps down to
   * administrator (still holding the role).
   */
  const makeOwner = (entry: Entry, wallet: string, standIn: boolean): void => {
    const { book } = entry;
    const existing = book.members.find((member) => member.wallet === wallet);
    if (existing === undefined) {
      book.members.push({ wallet, owner: true, addedAt: now().toISOString() });
      record(entry, 'member-added', wallet, { owner: 'yes' });
    } else {
      existing.owner = true;
    }
    if (standIn) standIns.add(`${book.id}|${wallet}`);
    else standIns.delete(`${book.id}|${wallet}`);
    const role = administratorOf(book);
    const held = book.held.get(wallet) ?? [];
    if (role !== undefined && !held.includes(role.id)) {
      book.held.set(wallet, [...held, role.id]);
      record(entry, 'role-given', wallet, { role: role.id });
    }
    if (standIn) return;
    for (const member of ownersOf(book)) {
      if (member.wallet !== wallet && isStandIn(book, member.wallet)) {
        member.owner = false;
        standIns.delete(`${book.id}|${member.wallet}`);
      }
    }
  };

  const stateOfInvitation = (invitation: FixtureInvitation): DeskInvitationState => {
    if (invitation.acceptedAt !== null) return 'accepted';
    if (invitation.revokedAt !== null) return 'revoked';
    return invitation.expiresAt > now().toISOString() ? 'open' : 'expired';
  };

  /** An invitation as the till answers it: never the token's hash, nor the name kept for opening. */
  const invitationView = (invitation: FixtureInvitation): DeskInvitation => {
    const { communityName: _name, tokenHash: _hash, ...shown } = invitation;
    return { ...copy(shown), state: stateOfInvitation(invitation) };
  };

  // ---- «Crear → Un encuentro» for real (cut M): the encounters, in memory ----

  const rituals: DeskRitual[] = [];
  let ritualSeq = 0;

  /**
   * Who runs a community's encounters: an owner, an administrator or the
   * house, according to their current permissions in the organization. The
   * organization is the one the house opened under the derived id or, in
   * the seed, the team named `acc_team_<community>` (the register's `team`).
   */
  const runnerFor = async (
    who: string,
    house: boolean,
    community: string,
  ): Promise<Entry | DeskRefusal> => {
    const seeded = seededTeamOf(community);
    const book =
      communityBooks.get(await communityAccountId(community)) ??
      booksOf(who).find((candidate) => candidate.kind === 'team' && candidate.id === seeded);
    if (book === undefined) return refuse(RITUAL_PROBLEMS.noOrganization);
    const as = standing(book, who, house);
    if (as === null || !accessIn(book, who, as).permissions.has('administrator')) {
      return refuse(RITUAL_PROBLEMS.notAllowed);
    }
    return { who, book, as };
  };

  /** An organization the wallet belongs to — or, for the house, any — or why not. */
  const entering = (wallet: unknown, accountId: unknown, house: unknown): Entry | DeskRefusal => {
    const found = find(wallet, accountId, house);
    if ('ok' in found) return found;
    return found.book.kind === 'team' ? found : refuse('not an organization');
  };

  const nameProblems = (value: DeskRoleDraft | DeskRoleChange): string[] =>
    value.name !== undefined && (value.name.trim().length < 1 || value.name.trim().length > 100)
      ? ['name must be 1 to 100 characters, none of them a control character']
      : [];

  /** Puts the non-base roles at positions n..1 in the order given, the base role at 0. */
  const place = (book: Book, ordered: readonly OrganizationRole[]): void => {
    const base = book.roles.filter((role) => role.position === BASE_ROLE_POSITION);
    book.roles = [
      ...ordered.map((role, index) => ({ ...role, position: ordered.length - index })),
      ...base,
    ];
  };

  const aboveBase = (book: Book): OrganizationRole[] =>
    topDown(book.roles).filter((role) => role.position !== BASE_ROLE_POSITION);

  /** Gives or takes one role of a member, below the asker's highest role. */
  const assign = (
    give: boolean,
    wallet: unknown,
    accountId: unknown,
    memberWallet: unknown,
    roleId: unknown,
    house: unknown,
  ): DeskRolesAnswer => {
    const found = entering(wallet, accountId, house);
    if ('ok' in found) return found;
    const { book, who, as } = found;
    const member = typeof memberWallet === 'string' ? walletOf(memberWallet) : null;
    const target = book.members.find((entry) => entry.wallet === member);
    if (target === undefined) return refuse(NO_SUCH_MEMBER);
    const role = book.roles.find((entry) => entry.id === roleId);
    if (role === undefined) return refuse(NO_SUCH_ROLE);
    const allowed = canAssignRole(accessIn(book, who, as), accessIn(book, target.wallet), role);
    if (!allowed.ok) return refusalOf(allowed.refusal, 'manage-roles', book);
    const ids = heldBy(book, target.wallet);
    if (ids.includes(role.id) === give) return viewOf(found);
    book.held.set(target.wallet, give ? [...ids, role.id] : ids.filter((id) => id !== role.id));
    record(found, give ? 'role-given' : 'role-taken', target.wallet, { role: role.id });
    return viewOf(found);
  };

  const balanceMembers = (book: Book): DeskMember[] =>
    book.members.map(({ wallet, addedAt }) => ({
      wallet,
      addedAt,
      role: balanceRole(book, wallet),
    }));

  const membersAnswer = (book: Book): DeskMembersAnswer => ({
    ok: true,
    members: balanceMembers(book),
  });

  // ---- «Ajustes de la comunidad»: shared by every wallet's copy, as the till's organization_settings ----
  const settings = new WeakMap<Book, { off: SwitchablePiece[]; vocabulary: Vocabulary }>();
  const aiAgentEnabled = new WeakMap<Book, boolean>();
  const settingsOf = (book: Book): { off: SwitchablePiece[]; vocabulary: Vocabulary } =>
    settings.get(book) ?? { off: [], vocabulary: DEFAULT_VOCABULARY };
  const settingsView = ({ book, who, as }: Entry): DeskSettings => ({
    ok: true,
    accountId: book.id,
    ...copy(settingsOf(book)),
    mayEdit: accessIn(book, who, as).permissions.has('manage-organization'),
    aiAgent: {
      enabled: aiAgentEnabled.get(book) ?? true,
      model: DEFAULT_AI_MODEL,
      trialCapCents: DEFAULT_AI_TRIAL_CAP_CENTS,
      // Historia 2 (spend metering) lives in the till only; the fixture
      // desk has no engine calls to meter, so the trial always reads
      // unspent here — never a lie, since the fixture never spends it.
      spentCents: 0,
    },
  });
  /** The till's reading of a change: `off`, `vocabulary` and/or `aiAgentEnabled`. */
  const readSettingsChange = (
    change: unknown,
  ):
    | { off?: SwitchablePiece[]; vocabulary?: Vocabulary; aiAgentEnabled?: boolean }
    | { problems: string[] } => {
    const sent =
      typeof change === 'object' && change !== null ? (change as Record<string, unknown>) : {};
    const keys = Object.keys(sent);
    const off = sent['off'];
    const vocabulary = sent['vocabulary'];
    const aiAgent = sent['aiAgentEnabled'];
    const offOk =
      off === undefined ||
      (Array.isArray(off) &&
        off.every((piece) => typeof piece === 'string' && isSwitchable(piece)) &&
        new Set(off).size === off.length);
    const vocabularyOk = vocabulary === undefined || isVocabulary(vocabulary);
    const aiAgentOk = aiAgent === undefined || typeof aiAgent === 'boolean';
    if (
      keys.length === 0 ||
      keys.some((key) => key !== 'off' && key !== 'vocabulary' && key !== 'aiAgentEnabled')
    ) {
      return {
        problems: [
          'change must be an object with off, vocabulary and/or aiAgentEnabled, nothing else',
        ],
      };
    }
    if (!offOk || !vocabularyOk || !aiAgentOk) {
      return {
        problems: [
          ...(offOk ? [] : ['off must be a list of pieces, each once']),
          ...(vocabularyOk ? [] : ['vocabulary must be one of: simple, mixed, numinia']),
          ...(aiAgentOk ? [] : ['aiAgentEnabled must be a boolean']),
        ],
      };
    }
    return {
      ...(off === undefined
        ? {}
        : { off: SWITCHABLE_PIECES.filter((piece) => (off as string[]).includes(piece)) }),
      ...(vocabulary === undefined ? {} : { vocabulary: vocabulary as Vocabulary }),
      ...(typeof aiAgent === 'boolean' ? { aiAgentEnabled: aiAgent } : {}),
    };
  };

  // ---- «Normas de vuestros espacios»: shared by every wallet's copy, as the till's community_terms ----
  const termsKept = new WeakMap<Book, readonly PublishedCommunityTerms[]>();
  const termsOf = (book: Book): readonly PublishedCommunityTerms[] =>
    termsKept.get(book) ?? SEEDED_TERMS[book.id] ?? [];
  const mayPublish = ({ book, who, as }: Entry): boolean =>
    accessIn(book, who, as).permissions.has('administrator');
  const termsView = (entry: Entry): DeskTerms => {
    const history = termsOf(entry.book);
    return {
      ok: true,
      accountId: entry.book.id,
      current: copy(currentCommunityTerms(history) ?? null),
      history: copy(history),
      mayEdit: mayPublish(entry),
    };
  };

  // ---- «Each organization's repository»: shared by every wallet's copy, as the till's organization_repositories ----
  const repositoryKept = new WeakMap<Book, DeskRepositoryLink>();
  const repositoryView = (entry: Entry): DeskRepository => ({
    ok: true,
    accountId: entry.book.id,
    repository: copy(repositoryKept.get(entry.book) ?? null),
    mayEdit: mayPublish(entry),
  });

  // ---- «IAs de organización»: kept apart (agents-fixture.ts), told what this desk knows ----
  const hostEntries = new WeakMap<HostEntry, Entry>();
  const agents = createAgentsFixture(
    {
      enter: (wallet, accountId, house) => {
        const found = entering(wallet, accountId, house);
        if ('ok' in found) return found;
        const entry: HostEntry = {
          accountId: found.book.id,
          who: found.who,
          as: found.as,
          state: stateOf(found.book),
          access: accessIn(found.book, found.who, found.as),
        };
        hostEntries.set(entry, found);
        return entry;
      },
      responsible: (accountId, wallet) => {
        const book = booksOf(wallet).find(
          (candidate) => candidate.id === accountId && candidate.kind === 'team',
        );
        return book === undefined
          ? null
          : {
              state: stateOf(book),
              access: book.members.some((held) => held.wallet === wallet)
                ? accessIn(book, wallet)
                : null,
            };
      },
      record: (entry, act, subject, detail) =>
        record(hostEntries.get(entry) as Entry, act, subject, detail),
      houseRead: (entry, what) => houseRead(hostEntries.get(entry) as Entry, what),
      published: (wallet) => profiles.get(wallet)?.name,
      placedIn: (accountId) =>
        [...homes.entries()]
          .filter(([, home]) => home.accountId === accountId)
          .map(([worldId]) => worldId),
      refusalOf: (refusal, act, state) => refusalOf(refusal, act, state),
    },
    now,
  );

  // ---- Closing a community (D-131): the trash, in memory ----

  const closings: FixtureClosing[] = [];

  /** The closures kept on disk, taken up once before the first call that reads or writes one. */
  let seeding: Promise<void> | undefined;
  const seeded = (): Promise<void> =>
    (seeding ??= (async () => {
      const kept = (await options.closed?.()) ?? {};
      for (const [community, entry] of Object.entries(kept)) {
        const closing = closingOfEntry(community, entry, trashMs);
        if (closing !== null) closings.push({ ...closing, restoredAt: null });
      }
    })());

  /** The book of a community's account — the one the house opened, or the seed's team — or null. */
  const accountBookOf = async (who: string, community: string): Promise<Book | null> =>
    communityBooks.get(await communityAccountId(community)) ??
    booksOf(who).find(
      (candidate) => candidate.kind === 'team' && candidate.id === seededTeamOf(community),
    ) ??
    null;

  /** Who may close or restore: the house, or an owner of the community's account. */
  const closureDoor = async (
    wallet: unknown,
    communityId: unknown,
    house: unknown,
  ): Promise<{ community: string; book: Book | null; who: string } | DeskRefusal> => {
    const asking = asker(wallet, house);
    const community = readCommunityId(communityId);
    if ('ok' in asking || community === undefined) {
      return refuse(
        ...('ok' in asking ? asking.problems : []),
        ...(community === undefined ? ['communityId must be a community id'] : []),
      );
    }
    if (community === houseCommunity()) return refuse(CLOSURE_PROBLEMS.founder);
    const book = await accountBookOf(asking.who, community);
    const as =
      book === null ? (asking.house ? 'house' : null) : standing(book, asking.who, asking.house);
    if (as === null || as === 'member') return refuse(CLOSURE_PROBLEMS.notAllowed);
    return { community, book, who: asking.who };
  };

  /** The closure as the till shows it now: in the trash, or — its term run out — erased. */
  const closureView = (closing: FixtureClosing): DeskClosure => {
    const state =
      closing.restoredAt !== null
        ? 'restored'
        : now().getTime() >= Date.parse(closing.restoreUntil)
          ? 'purged'
          : 'trash';
    return {
      communityId: closing.communityId,
      accountId: closing.accountId,
      state,
      requestedAt: closing.requestedAt,
      restoreUntil: closing.restoreUntil,
      booksLockedUntil:
        state === 'purged' ? plusYears(new Date(closing.restoreUntil), BOOKS_KEPT_YEARS) : null,
      refunds:
        state === 'purged' && closing.refundCents > 0
          ? [{ amountCents: closing.refundCents, state: 'due' }]
          : [],
    };
  };

  /** The community's closure that was not taken back, if any. */
  const standingClosing = (community: string): FixtureClosing | undefined =>
    closings.find((closing) => closing.communityId === community && closing.restoredAt === null);

  const expire = async (community: string): Promise<boolean> => {
    await seeded();
    const closing = standingClosing(community);
    if (closing === undefined || closureView(closing).state !== 'trash') return false;
    closing.restoreUntil = new Date(now().getTime() - 1).toISOString();
    return true;
  };

  const desk: AccountDesk = {
    overview: async (wallet): Promise<DeskOverview | DeskRefusal> => {
      const who = typeof wallet === 'string' ? walletOf(wallet) : null;
      if (who === null) return refuse(BAD_WALLET);
      const books = booksOf(who).filter((book) => roleIn(book, who) !== null);
      const [personal, ...teams] = books.map((book) => accountOf(book, who));
      teams.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
      return { accounts: [personal as DeskAccount, ...teams] };
    },

    directory: async (wallet, house): Promise<DeskDirectoryAnswer> => {
      const asking = asker(wallet, house);
      if ('ok' in asking) return asking;
      if (!asking.house) return refuse(NOT_HOUSE);
      // Every organization of the desk, the wallet's own among them: ids and names, no money.
      const accounts = booksOf(asking.who)
        .filter((book) => book.kind === 'team')
        .map((book): DeskDirectoryEntry => ({ id: book.id, kind: 'team', name: nameOf(book) }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return { ok: true, accounts };
    },

    createTeam: async (wallet, name): Promise<DeskTeamAnswer> => {
      const who = typeof wallet === 'string' ? walletOf(wallet) : null;
      if (who === null) return refuse(BAD_WALLET);
      const clean = typeof name === 'string' ? teamName(name) : null;
      if (clean === null) return refuse('name must be 1 to 60 characters');
      teamsMade += 1;
      const book: Book = {
        id: `acc_team_fixture_${teamsMade}`,
        kind: 'team',
        name: clean,
        lines: [],
        members: [{ wallet: who, owner: true, addedAt: now().toISOString() }],
        roles: birthRoles(),
        held: new Map(),
        changes: [],
      };
      booksOf(who).push(book);
      return { ok: true, account: accountOf(book, who) };
    },

    renameTeam: async (wallet, accountId, name, house): Promise<DeskTeamAnswer> => {
      const found = managed(wallet, accountId, 'manage-organization', house);
      if ('ok' in found) return found;
      const clean = typeof name === 'string' ? teamName(name) : null;
      if (clean === null) return refuse('name must be 1 to 60 characters');
      record(found, 'organization-renamed', null, { from: nameOf(found.book), to: clean });
      found.book.name = clean;
      return { ok: true, account: accountOf(found.book, found.who, found.as) };
    },

    statement: async (wallet, accountId, range, house): Promise<DeskStatement | DeskRefusal> => {
      const found = find(wallet, accountId, house);
      if ('ok' in found) return found;
      if (!isSpendRange(range)) return refuse('range must be 7d, 30d or 12m');
      houseRead(found, 'statement');
      const { book, who, as } = found;
      const balanceCents = balanceOf(book);
      const { spend, total } = spendOf(book.lines, range, now(), seed.tariff?.sizes);
      const statement: DeskStatement = {
        account: accountOf(book, who, as),
        balanceCents,
        lowBalance: balanceCents < 1000,
        hasCosts: book.lines.some((line) => line.kind === 'world_day'),
        lots: lotsOf(book.lines),
        spend,
        spendTotalCents: total,
        lines: copy([...book.lines].reverse().slice(0, LAST_LINES)),
        worlds: worldsOf(book.lines, range, now()),
        pace: paceOf(book.lines, now()),
      };
      if (seed.tariff !== undefined) statement.tariff = tariffOf(seed.tariff, book.lines, now());
      if (book.kind === 'team') statement.members = balanceMembers(book);
      return statement;
    },

    members: async (wallet, accountId, house): Promise<DeskMembersAnswer> => {
      const found = find(wallet, accountId, house);
      if ('ok' in found) return found;
      if (found.book.kind !== 'team') return refuse('not an organization');
      houseRead(found, 'members');
      return membersAnswer(found.book);
    },

    access: async (wallet, accountId, house) => {
      const found = find(wallet, accountId, house);
      if ('ok' in found) return found;
      if (found.book.kind !== 'team') return refuse('not an organization');
      houseRead(found, 'access');
      const acts = [...ORGANIZATION_PERMISSIONS, ...OWNER_ACTS];
      const { permissions } = accessIn(found.book, found.who, found.as);
      const roles = topDown(found.book.roles);
      const access: DeskAccess = {
        as: found.as,
        permissions: acts.filter((act) => permissions.has(act)),
        holders: Object.fromEntries(
          acts.map((act) => [
            act,
            (OWNER_ACTS as readonly string[]).includes(act)
              ? []
              : roles
                  .filter((role) =>
                    role.permissions.some((p) => p === act || p === 'administrator'),
                  )
                  .map((role) => role.name),
          ]),
        ),
      };
      return { ok: true, accountId: found.book.id, ...access };
    },

    setMember: async (wallet, accountId, memberWallet, role, house): Promise<DeskMembersAnswer> => {
      const found = find(wallet, accountId, house);
      if ('ok' in found) return found;
      if (found.book.kind !== 'team') return refuse('not an organization');
      const member = typeof memberWallet === 'string' ? walletOf(memberWallet) : null;
      if (member === null) return refuse('member must be a 0x address');
      if (role !== 'admin' && role !== 'member') return refuse('role must be admin or member');
      const { members } = found.book;
      const current = members.find((entry) => entry.wallet === member);
      // Adding needs «invite-members»; a role needs «manage-roles» (STD-052).
      const allowed = managed(
        wallet,
        accountId,
        current === undefined ? 'invite-members' : 'manage-roles',
        house,
      );
      if ('ok' in allowed) return allowed;
      // The house adding ITSELF to an organization it is not in is the one own-act allowed: it
      // joins as an administrator whatever role was asked. Already an administrator there it is
      // a no-op; changing its own roles as any other member stays refused.
      if (member === found.who) {
        if (found.as !== 'house') return refuse(OWN_ROLES);
        if (current === undefined) {
          return joinAsAdministrator(found.book, member) ?? membersAnswer(found.book);
        }
        return balanceRole(found.book, member) === 'admin'
          ? membersAnswer(found.book)
          : refuse(OWN_ROLES);
      }
      // No balance-screen role change may make or demote an owner.
      if (current?.owner) {
        return role === 'admin' ? membersAnswer(found.book) : refuse(OWNER_ONLY);
      }
      const { book } = found;
      const actor = accessIn(book, found.who, found.as);
      const target = accessIn(book, member);
      const ids = heldBy(book, member);
      const changed: OrganizationRole[] = [];
      if (balanceRole(book, member) !== role) {
        const admins = topDown(book.roles).filter((r) => r.permissions.includes('administrator'));
        if (role === 'admin') {
          const eligible = admins.filter((r) => r.position > BASE_ROLE_POSITION);
          if (!eligible.length) return refuse('no role of the organization carries administrator');
          const grant = eligible.find((r) => r.position < actor.height);
          if (!grant) return refuse(NOT_BELOW);
          changed.push(grant);
        } else {
          changed.push(
            ...admins.filter((r) => r.position === BASE_ROLE_POSITION || ids.includes(r.id)),
          );
        }
      }
      // Check every assignment before adding a member or changing the log.
      for (const change of changed) {
        const verdict = canAssignRole(actor, target, change);
        if (!verdict.ok) return refusalOf(verdict.refusal, 'manage-roles', book);
      }
      if (current === undefined) {
        members.push({ wallet: member, owner: false, addedAt: now().toISOString() });
        record(found, 'member-added', member, null);
      }
      for (const { id } of changed) {
        const held = heldBy(book, member);
        book.held.set(member, role === 'admin' ? [...held, id] : held.filter((key) => key !== id));
        record(found, role === 'admin' ? 'role-given' : 'role-taken', member, { role: id });
      }
      return membersAnswer(found.book);
    },

    removeMember: async (wallet, accountId, memberWallet, house): Promise<DeskMembersAnswer> => {
      const found = find(wallet, accountId, house);
      if ('ok' in found) return found;
      if (found.book.kind !== 'team') return refuse('not an organization');
      const member = typeof memberWallet === 'string' ? walletOf(memberWallet) : null;
      const { members } = found.book;
      const target = members.find((entry) => entry.wallet === member);
      if (!target) return refuse(NO_SUCH_MEMBER);
      const leaving = member === found.who;
      if (!leaving) {
        const allowed = managed(wallet, accountId, 'remove-members', house);
        if ('ok' in allowed) return allowed;
        if (target.owner) {
          if (found.as !== 'owner') return refuse(OWNER_ONLY);
        } else {
          const verdict = canActOnMember(
            accessIn(found.book, found.who, found.as),
            accessIn(found.book, target.wallet),
            'remove',
          );
          if (!verdict.ok) return refusalOf(verdict.refusal, 'remove-members', found.book);
        }
      }
      if (target.owner && ownersOf(found.book).length === 1) return refuse(LAST_OWNER);
      members.splice(members.indexOf(target), 1);
      found.book.held.delete(target.wallet);
      standIns.delete(`${found.book.id}|${target.wallet}`);
      record(found, leaving ? 'member-left' : 'member-removed', member, null);
      return membersAnswer(found.book);
    },

    roles: async (wallet, accountId, house): Promise<DeskRolesAnswer> => {
      const found = entering(wallet, accountId, house);
      if ('ok' in found) return found;
      houseRead(found, 'roles');
      return viewOf(found);
    },

    headcount: async (accountId): Promise<DeskHeadcountAnswer> => {
      // No wallet is asking: the organization as some wallet last left it, else as seeded.
      const live = [...wallets.values()]
        .flat()
        .find((book) => book.kind === 'team' && book.id === accountId);
      const seeded = seed.teams.find((team) => team.id === accountId);
      const found = live ?? seeded;
      if (found === undefined) return refuse('not an organization');
      return { ok: true, accountId: found.id, members: found.members.length };
    },

    createRole: async (wallet, accountId, role, house): Promise<DeskRolesAnswer> => {
      const found = entering(wallet, accountId, house);
      if ('ok' in found) return found;
      const { book, who, as } = found;
      const problems = nameProblems(role);
      if (problems.length > 0) return refuse(...problems);
      const access = accessIn(book, who, as);
      const allowed = canCreateRole(access, stateOf(book));
      if (!allowed.ok) return refusalOf(allowed.refusal, 'manage-roles', book);
      // Nobody here holds less than every permission, so «only what you hold» never bites in the fake.
      const spot = placeForNewRole(access, book.roles);
      rolesMade += 1;
      const id = hex16(rolesMade);
      book.roles = [
        ...book.roles.map((entry) =>
          spot.raised.includes(entry.id) ? { ...entry, position: entry.position + 1 } : entry,
        ),
        {
          id,
          name: role.name.trim(),
          color: role.color,
          position: spot.position,
          hoist: role.hoist,
          permissions: [...role.permissions],
        },
      ];
      record(found, 'role-created', null, { role: id, name: role.name.trim() });
      return viewOf(found);
    },

    editRole: async (wallet, accountId, roleId, change, house): Promise<DeskRolesAnswer> => {
      const found = entering(wallet, accountId, house);
      if ('ok' in found) return found;
      const { book, who, as } = found;
      const role = book.roles.find((entry) => entry.id === roleId);
      if (role === undefined) return refuse(NO_SUCH_ROLE);
      const problems = nameProblems(change);
      if (problems.length > 0) return refuse(...problems);
      if (role.position === BASE_ROLE_POSITION && change.name !== undefined) {
        return refuse(BASE_FIXED);
      }
      const next = change.permissions ?? role.permissions;
      const allowed = canEditRole(accessIn(book, who, as), role, next);
      if (!allowed.ok) return refusalOf(allowed.refusal, 'manage-roles', book);
      book.roles = book.roles.map((entry) =>
        entry.id === roleId
          ? {
              ...entry,
              name: change.name === undefined ? entry.name : change.name.trim(),
              color: change.color === undefined ? entry.color : change.color,
              hoist: change.hoist ?? entry.hoist,
              permissions: [...next],
            }
          : entry,
      );
      record(found, 'role-edited', null, { role: roleId, name: role.name });
      return viewOf(found);
    },

    moveRole: async (wallet, accountId, roleId, position, house): Promise<DeskRolesAnswer> => {
      const found = entering(wallet, accountId, house);
      if ('ok' in found) return found;
      const { book, who, as } = found;
      const role = book.roles.find((entry) => entry.id === roleId);
      if (role === undefined) return refuse(NO_SUCH_ROLE);
      const allowed = canMoveRole(accessIn(book, who, as), role, position);
      if (!allowed.ok) return refusalOf(allowed.refusal, 'manage-roles', book);
      const others = aboveBase(book).filter((entry) => entry.id !== roleId);
      const to = Math.min(position, others.length + 1);
      const at = others.length + 1 - to;
      place(book, [...others.slice(0, at), role, ...others.slice(at)]);
      record(found, 'role-moved', null, {
        role: roleId,
        name: role.name,
        position: String(to),
      });
      return viewOf(found);
    },

    deleteRole: async (wallet, accountId, roleId, house): Promise<DeskRolesAnswer> => {
      const found = entering(wallet, accountId, house);
      if ('ok' in found) return found;
      const { book, who, as } = found;
      const role = book.roles.find((entry) => entry.id === roleId);
      if (role === undefined) return refuse(NO_SUCH_ROLE);
      const allowed = canDeleteRole(accessIn(book, who, as), role);
      if (!allowed.ok) return refusalOf(allowed.refusal, 'manage-roles', book);
      place(
        book,
        aboveBase(book).filter((entry) => entry.id !== roleId),
      );
      for (const [member, ids] of book.held) {
        book.held.set(
          member,
          ids.filter((id) => id !== roleId),
        );
      }
      record(found, 'role-deleted', null, { role: roleId, name: role.name });
      return viewOf(found);
    },

    giveRole: async (wallet, accountId, memberWallet, roleId, house): Promise<DeskRolesAnswer> =>
      assign(true, wallet, accountId, memberWallet, roleId, house),

    takeRole: async (wallet, accountId, memberWallet, roleId, house): Promise<DeskRolesAnswer> =>
      assign(false, wallet, accountId, memberWallet, roleId, house),

    log: async (wallet, accountId, house): Promise<DeskLogAnswer> => {
      const found = entering(wallet, accountId, house);
      if ('ok' in found) return found;
      const { book, who, as } = found;
      if (!accessIn(book, who, as).permissions.has('view-organization-log')) {
        return refusalOf('missing-permission', 'view-organization-log', book);
      }
      // The till writes the read down before it answers: the house sees its own read first.
      houseRead(found, 'log');
      return {
        ok: true,
        accountId: book.id,
        lines: copy([...book.changes].reverse().slice(0, LAST_LINES)),
      };
    },

    startTopup: async (
      wallet,
      accountId,
      amountKey,
      returnBase,
      house,
    ): Promise<DeskTopupAnswer> => {
      const found = find(wallet, accountId, house);
      if ('ok' in found) return found;
      if (!isTopupKey(amountKey)) return refuse('amount must be 10, 50 or 100');
      await seeded();
      if (closings.some((c) => c.accountId === found.book.id && c.restoredAt === null)) {
        return refuse(CLOSURE_PROBLEMS.closed);
      }
      if (typeof returnBase !== 'string' || !RETURN_BASES.some((b) => returnBase.startsWith(b))) {
        return refuse('returnBase is not this site');
      }
      const id = `cs_test_fixture_${checkouts.size + 1}`;
      checkouts.set(id, {
        wallet: found.who,
        accountId: found.book.id,
        key: amountKey,
        state: 'open',
      });
      if (found.book.kind === 'team') record(found, 'topup-started', null, { amount: amountKey });
      return { ok: true, url: `${returnBase}?session_id=${id}` };
    },

    confirmTopup: async (wallet, sessionId): Promise<DeskConfirmAnswer> => {
      const who = typeof wallet === 'string' ? walletOf(wallet) : null;
      const checkout =
        typeof sessionId === 'string' && isCheckoutId(sessionId)
          ? checkouts.get(sessionId)
          : undefined;
      if (who === null || checkout === undefined || checkout.wallet !== who) {
        return refuse('unknown checkout');
      }
      const book = booksOf(who).find((candidate) => candidate.id === checkout.accountId) as Book;
      if (checkout.state === 'open') {
        const net = Number(checkout.key) * 100;
        book.lines.push({
          kind: 'topup',
          at: now().toISOString(),
          amountCents: net,
          vatCents: Math.round(net * VAT_RATE),
        });
        checkout.state = 'paid';
      }
      return { ok: true, state: 'paid', accountId: book.id, balanceCents: balanceOf(book) };
    },

    // ---- «Tu nombre y tu cara» (2026-10-16): the till's `profile` and `setProfile` ----

    profile: async (wallet): Promise<DeskProfileAnswer> => {
      const who = typeof wallet === 'string' ? walletOf(wallet) : null;
      if (who === null || who !== wallet) return refuse(BAD_WALLET);
      return { ok: true, profile: copy(profiles.get(who) ?? null) };
    },

    setProfile: async (wallet, change): Promise<DeskProfileAnswer> => {
      const who = typeof wallet === 'string' ? walletOf(wallet) : null;
      const read = readProfileChange(change);
      const lowercase = who !== null && who === wallet;
      if (!lowercase || Array.isArray(read)) {
        return refuse(...(lowercase ? [] : [BAD_WALLET]), ...(Array.isArray(read) ? read : []));
      }
      if (read === null) {
        profiles.delete(who);
        return { ok: true, profile: null };
      }
      const profile: DeskProfile = { ...read, updatedAt: now().toISOString() };
      profiles.set(who, profile);
      return { ok: true, profile: copy(profile) };
    },

    // ---- «El censo» (2026-10-16): the till's `signedIn` and `citizens` ----

    signedIn: async (wallet): Promise<DeskSignedInAnswer> => {
      const who = typeof wallet === 'string' ? walletOf(wallet) : null;
      if (who === null || who !== wallet) return refuse(BAD_WALLET);
      const at = now().toISOString();
      const known = signIns.get(who);
      signIns.set(who, {
        first: known?.first ?? at,
        last: known === undefined || at > known.last ? at : known.last,
      });
      return { ok: true };
    },

    citizens: async (wallet, house, query, cursor): Promise<DeskCitizensAnswer> => {
      const asking = asker(wallet, house);
      if ('ok' in asking) return asking;
      const search = readSearch(query);
      const after = readCursor(cursor);
      if (search === undefined || after === undefined) {
        return refuse(
          ...(search === undefined ? [CENSUS_QUERY] : []),
          ...(after === undefined ? [CENSUS_CURSOR] : []),
        );
      }
      if (!asking.house) return refuse(NOT_HOUSE_CENSUS);
      const teams = booksOf(asking.who).filter((book) => book.kind === 'team');
      const matching = [...signIns.entries()]
        .map(([who, seen]): DeskCitizen => {
          const profile = profiles.get(who);
          return {
            wallet: who,
            firstSeenAt: seen.first,
            lastSeenAt: seen.last,
            ...(profile === undefined ? {} : { name: profile.name, avatar: profile.avatar }),
            organizations: teams.filter((book) =>
              book.members.some((member) => member.wallet === who),
            ).length,
            organizationIds: teams
              .filter((book) => book.members.some((member) => member.wallet === who))
              .map((book) => book.id),
          };
        })
        .filter(
          (person) =>
            person.wallet.includes(search) || (person.name ?? '').toLowerCase().includes(search),
        )
        .sort((a, b) =>
          a.lastSeenAt === b.lastSeenAt
            ? a.wallet.localeCompare(b.wallet)
            : b.lastSeenAt.localeCompare(a.lastSeenAt),
        );
      const rest =
        after === null
          ? matching
          : matching.filter(
              (person) =>
                person.lastSeenAt < after.last ||
                (person.lastSeenAt === after.last && person.wallet > after.wallet),
            );
      const people = rest.slice(0, CENSUS_PAGE);
      const last = people.at(-1);
      return {
        ok: true,
        people: copy(people),
        total: matching.length,
        next:
          rest.length > CENSUS_PAGE && last !== undefined
            ? `${last.lastSeenAt}~${last.wallet}`
            : null,
      };
    },

    // ---- «Mundos ↔ organizaciones» (2026-10-16): the till's placements ----

    placeWorld: async (wallet, house, worldIds, accountId, asPrivate): Promise<DeskPlaceAnswer> => {
      const asking = asker(wallet, house);
      const ids = readWorldIds(worldIds);
      const account = readAccountId(accountId);
      if ('ok' in asking || ids === undefined || account === undefined) {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(ids === undefined ? [PLACEMENT_PROBLEMS.worlds] : []),
          ...(account === undefined ? [PLACEMENT_PROBLEMS.account] : []),
        );
      }
      if (!asking.house) return refuse(PLACEMENT_PROBLEMS.notHouse);
      const person = walletOf(account);
      if (person !== null) {
        if (!signIns.has(person)) return refuse(PLACEMENT_PROBLEMS.noAccount);
        for (const worldId of ids) {
          if (homes.get(worldId)?.owner === person) continue;
          homes.set(worldId, personHome(person, now().toISOString(), true));
        }
        return { ok: true, placed: ids.length };
      }
      const team = booksOf(asking.who).find((book) => book.kind === 'team' && book.id === account);
      if (team === undefined) return refuse(PLACEMENT_PROBLEMS.noAccount);
      for (const worldId of ids) {
        if (homes.get(worldId)?.accountId !== account) {
          homes.set(worldId, {
            accountId: account,
            accountName: nameOf(team),
            placedAt: now().toISOString(),
            // A world moved to another organization keeps its setting, as the till does.
            private: homes.has(worldId) ? homes.get(worldId)!.private : asPrivate === true,
          });
        }
      }
      return { ok: true, placed: ids.length };
    },

    placements: async (wallet, house): Promise<DeskPlacementsAnswer> => {
      const asking = asker(wallet, house);
      if ('ok' in asking) return asking;
      if (!asking.house) return refuse(PLACEMENT_PROBLEMS.notHouse);
      const list = [...homes.entries()]
        .map(([worldId, home]): DeskHome => ({ worldId, ...answered(home) }))
        .sort((a, b) => a.worldId.localeCompare(b.worldId));
      return { ok: true, homes: list };
    },

    worldsOf: async (wallet, house, accountId): Promise<DeskWorldsOfAnswer> => {
      const asking = asker(wallet, house);
      const account = readAccountId(accountId);
      if ('ok' in asking || account === undefined) {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(account === undefined ? [PLACEMENT_PROBLEMS.account] : []),
        );
      }
      // A person's own worlds, by their personal account: theirs and the house's to read.
      const personal = booksOf(asking.who).some((b) => b.kind === 'personal' && b.id === account);
      const ofPerson = [...homes.values()].find((home) => home.accountId === account)?.owner;
      if (personal || ofPerson !== undefined) {
        if (!asking.house && !personal && ofPerson !== asking.who) {
          return refuse(PLACEMENT_PROBLEMS.notMember);
        }
        const worlds = [...homes.entries()]
          .filter(([, home]) => (personal ? home.owner === asking.who : home.accountId === account))
          .map(([worldId]) => ({ worldId, accountId: account }))
          .sort((a, b) => a.worldId.localeCompare(b.worldId));
        return { ok: true, worlds };
      }
      // A wallet's seeded books may carry the same account twice: the one it belongs to wins.
      const same = booksOf(asking.who).filter(
        (candidate) => candidate.kind === 'team' && candidate.id === account,
      );
      const book = same.find((candidate) => roleIn(candidate, asking.who) !== null) ?? same[0];
      if (asking.house) {
        if (book === undefined) return refuse(PLACEMENT_PROBLEMS.noAccount);
      } else if (book === undefined || roleIn(book, asking.who) === null) {
        return refuse(PLACEMENT_PROBLEMS.notMember);
      }
      const worlds = [...homes.entries()]
        .filter(([, home]) => home.accountId === account)
        .map(([worldId]) => ({ worldId, accountId: account }))
        .sort((a, b) => a.worldId.localeCompare(b.worldId));
      return { ok: true, worlds };
    },

    homeOf: async (worldId, wallet, house): Promise<DeskHomeOfAnswer> => {
      const id = readWorldId(worldId);
      const anonymous = wallet === undefined || wallet === null;
      const who = anonymous
        ? null
        : ((typeof wallet === 'string' ? walletOf(wallet) : null) ?? undefined);
      const flag = house === null ? false : isFlag(house) ? house === true : undefined;
      if (id === undefined || who === undefined || flag === undefined) {
        return refuse(
          ...(id === undefined ? [PLACEMENT_PROBLEMS.world] : []),
          ...(who === undefined ? [BAD_WALLET] : []),
          ...(flag === undefined ? [HOUSE_BOOLEAN] : []),
        );
      }
      const home = homes.get(id);
      if (home === undefined) return { ok: true, home: null, manage: flag };
      const book = who === null ? undefined : booksOf(who).find((c) => c.id === home.accountId);
      const member =
        who !== null && (home.owner === who || (book !== undefined && roleIn(book, who) !== null));
      return { ok: true, home: answered(home), manage: flag || member };
    },

    setWorldPrivacy: async (wallet, house, worldId, isPrivate): Promise<DeskPrivacyAnswer> => {
      const asking = asker(wallet, house);
      const id = readWorldId(worldId);
      if ('ok' in asking || id === undefined || typeof isPrivate !== 'boolean') {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(id === undefined ? [PLACEMENT_PROBLEMS.world] : []),
          ...(typeof isPrivate !== 'boolean' ? [PLACEMENT_PROBLEMS.private] : []),
        );
      }
      const home = homes.get(id);
      if (home === undefined) return refuse(PLACEMENT_PROBLEMS.unplaced);
      if (!asking.house && home.owner !== asking.who) {
        const found = managed(wallet, home.accountId, 'manage-organization', false);
        if ('ok' in found) return found;
      }
      home.private = isPrivate;
      return { ok: true, worldId: id, private: isPrivate };
    },

    // ---- A world's own name (card t_a856c570, 2026-10-18) ----

    renameWorld: async (wallet, house, worldId, name): Promise<DeskRenameAnswer> => {
      const asking = asker(wallet, house);
      const id = readWorldId(worldId);
      const clean = readWorldName(name);
      if ('ok' in asking || id === undefined || clean === undefined) {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(id === undefined ? [NAME_PROBLEMS.world] : []),
          ...(clean === undefined ? [NAME_PROBLEMS.name] : []),
        );
      }
      if (!asking.house) return refuse(NAME_PROBLEMS.notHouse);
      names.set(id, { name: clean, renamedAt: now().toISOString() });
      return { ok: true, worldId: id, name: clean };
    },

    worldNames: async (wallet, house): Promise<DeskNamesAnswer> => {
      const asking = asker(wallet, house);
      if ('ok' in asking) return asking;
      if (!asking.house) return refuse(NAME_PROBLEMS.notHouse);
      const list = [...names.entries()]
        .map(([worldId, named]) => ({ worldId, ...named }))
        .sort((a, b) => a.worldId.localeCompare(b.worldId));
      return { ok: true, names: list };
    },

    givenNames: async () => ({
      ok: true,
      names: [...names].map(([worldId, { name }]) => ({ worldId, name })),
    }),

    // ---- «Una comunidad ES una organización» (cut 6): the house opens a community's account ----

    ensureCommunityTeam: async (wallet, house, communityId, name): Promise<DeskEnsureAnswer> => {
      const asking = asker(wallet, house);
      const community = readCommunityId(communityId);
      const clean = typeof name === 'string' ? teamName(name) : null;
      if ('ok' in asking || community === undefined || clean === null) {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(community === undefined ? ['communityId must be a community id'] : []),
          ...(clean === null ? ['name must be 1 to 60 characters'] : []),
        );
      }
      if (!asking.house) return refuse(ONLY_HOUSE_OPENS);
      return ensureOne(asking.who, community, clean);
    },

    // ---- Cut 7: the house opens every community at once, and becomes an administrator of each ----

    openAllCommunities: async (wallet, house, communities): Promise<DeskOpenAllAnswer> => {
      const asking = asker(wallet, house);
      if ('ok' in asking) return asking;
      if (!asking.house) return refuse(ONLY_HOUSE_OPENS);
      if (
        !Array.isArray(communities) ||
        communities.length < 1 ||
        communities.length > OPEN_ALL_MAX
      ) {
        return refuse(`communities must be 1 to ${OPEN_ALL_MAX} communities`);
      }
      const asked = communities.map((entry) => ({
        community: readCommunityId(entry?.id),
        name: typeof entry?.name === 'string' ? teamName(entry.name) : null,
      }));
      if (asked.some(({ community, name }) => community === undefined || name === null)) {
        return refuse('each community needs a community id and a name of 1 to 60 characters');
      }
      const accounts: { id: string; name: string; created: boolean }[] = [];
      for (const { community, name } of asked) {
        const opened = await ensureOne(asking.who, community as string, name as string);
        if (!opened.ok) return opened;
        accounts.push(opened.account);
      }
      return { ok: true, accounts };
    },

    // ---- «Ajustes de la comunidad» (cut 8): pieces, words and «Qué ha pasado» ----

    settings: async (wallet, accountId, house): Promise<DeskSettingsAnswer> => {
      const found = entering(wallet, accountId, house);
      if ('ok' in found) return found;
      houseRead(found, 'settings');
      return settingsView(found);
    },

    piecesOff: async (accountId) => {
      // A community the house opened is one shared book; a seeded one, a copy per wallet.
      const copies = [...wallets.values()].flat().filter((book) => book.id === accountId);
      const book =
        communityBooks.get(accountId) ?? copies.find((entry) => settings.has(entry)) ?? copies[0];
      return { ok: true, off: book === undefined ? [] : copy(settingsOf(book).off) };
    },

    changeSettings: async (wallet, accountId, change, house): Promise<DeskSettingsAnswer> => {
      const read = readSettingsChange(change);
      const found = managed(wallet, accountId, 'manage-organization', house);
      if ('ok' in found) return found;
      if ('problems' in read) return refuse(...read.problems);
      const before = settingsOf(found.book);
      const off = read.off ?? before.off;
      const vocabulary = read.vocabulary ?? before.vocabulary;
      const beforeAiAgent = aiAgentEnabled.get(found.book) ?? true;
      const nextAiAgent = read.aiAgentEnabled ?? beforeAiAgent;
      const piecesChanged = off.join() !== before.off.join();
      const wordsChanged = vocabulary !== before.vocabulary;
      const aiAgentChanged = nextAiAgent !== beforeAiAgent;
      if (piecesChanged || wordsChanged) {
        settings.set(found.book, { off, vocabulary });
        record(found, 'settings-changed', null, {
          ...(piecesChanged ? { off: off.join(',') } : {}),
          ...(wordsChanged ? { vocabulary } : {}),
        });
      }
      if (aiAgentChanged) {
        aiAgentEnabled.set(found.book, nextAiAgent);
        record(found, 'settings-changed', null, {
          aiAgentEnabled: nextAiAgent ? 'true' : 'false',
        });
      }
      return settingsView(found);
    },

    communityTerms: async (wallet, accountId, house): Promise<DeskTermsAnswer> => {
      const found = entering(wallet, accountId, house);
      if ('ok' in found) return found;
      houseRead(found, 'community-terms');
      return termsView(found);
    },

    publishTerms: async (wallet, accountId, draft, house): Promise<DeskTermsAnswer> => {
      const found = entering(wallet, accountId, house);
      if ('ok' in found) return found;
      if (!mayPublish(found)) return refuse(needs('administrator'));
      const published = publishCommunityTerms(termsOf(found.book), draft, found.who, now());
      if (!published.ok) {
        return refuse(...published.issues.map((issue) => `${issue.path}: ${issue.message}`));
      }
      termsKept.set(found.book, published.history);
      return termsView(found);
    },

    // ---- «Each organization's repository»: the link and its state, with the till's rules ----

    organizationRepository: async (wallet, accountId, house): Promise<DeskRepositoryAnswer> => {
      const found = entering(wallet, accountId, house);
      if ('ok' in found) return found;
      houseRead(found, 'organization-repository');
      return repositoryView(found);
    },

    linkRepository: async (wallet, accountId, link, house): Promise<DeskRepositoryAnswer> => {
      const found = entering(wallet, accountId, house);
      if ('ok' in found) return found;
      const next = readRepositoryLink(link);
      if (next === null) return refuse(REPOSITORY_LINK_SHAPE);
      if (!mayPublish(found)) return refuse(needs('administrator'));
      const current = repositoryKept.get(found.book);
      if (current?.state === 'transferred') return refuse(REPOSITORY_TRANSFERRED);
      if (current !== undefined && current.state !== 'error' && current.name !== next.name) {
        return refuse(REPOSITORY_RENAMED);
      }
      repositoryKept.set(found.book, { ...next, updatedAt: now().toISOString() });
      return repositoryView(found);
    },

    // condiciones/w3: anybody, no session — the version in force and each version's number and date.
    publicTerms: async (communityId): Promise<DeskPublicTermsAnswer> => {
      const community = readCommunityId(communityId);
      if (community === undefined) return refuse('communityId must be a community id');
      const seeded = seededTeamOf(community);
      // The organization the house opened for the community, else the seed's own (the seed's
      // per-wallet copies keep their drafts apart: nobody's draft is public).
      const book = communityBooks.get(await communityAccountId(community));
      const history = book === undefined ? (SEEDED_TERMS[seeded] ?? []) : termsOf(book);
      const current = currentCommunityTerms(history);
      return {
        ok: true,
        communityId: community,
        current:
          current === undefined
            ? null
            : copy({ terms: current.terms, publishedAt: current.publishedAt }),
        history: history.map(({ terms, publishedAt }) => ({ version: terms.version, publishedAt })),
      };
    },

    happenings: async (wallet, accountId, before, house): Promise<DeskHappeningsAnswer> => {
      const after = before === undefined || before === null ? null : before;
      const found = entering(wallet, accountId, house);
      if ('ok' in found) return found;
      if (after !== null && !(Number.isSafeInteger(after) && after > 0)) {
        return refuse('before must be the number of a line of the log, or null');
      }
      if (after === null) houseRead(found, 'happenings');
      const older = [...found.book.changes]
        .reverse()
        .filter((line) => after === null || line.seq < after);
      return {
        ok: true,
        accountId: found.book.id,
        lines: copy(
          older.slice(0, HAPPENINGS_PAGE).map((line) => ({
            ...line,
            actorName: profiles.get(line.actor)?.name ?? null,
          })),
        ),
        more: older.length > HAPPENINGS_PAGE,
      };
    },

    // ---- «Hazla tuya» for real (cut G, 2026-10-17): claiming a community and asking to join it ----

    requestCommunity: async (wallet, communityId, kind, note): Promise<DeskRequestAnswer> => {
      const who = typeof wallet === 'string' ? walletOf(wallet) : null;
      const community = readCommunityId(communityId);
      const what = readRequestKind(kind);
      const clean = readRequestNote(note);
      if (who === null || community === undefined || what === undefined || clean === undefined) {
        return refuse(
          ...(who === null ? [BAD_WALLET] : []),
          ...(community === undefined ? [REQUEST_PROBLEMS.community] : []),
          ...(what === undefined ? [REQUEST_PROBLEMS.kind] : []),
          ...(clean === undefined ? [REQUEST_PROBLEMS.note] : []),
        );
      }
      const book = communityBooks.get(await communityAccountId(community));
      if (book !== undefined) {
        if (roleIn(book, who) !== null) return refuse(REQUEST_PROBLEMS.member);
        if (what === 'claim' && hasRealOwner(book)) {
          return refuse(REQUEST_PROBLEMS.hasOwner);
        }
      }
      const open = requests.find(
        (request) =>
          request.state === 'open' &&
          request.communityId === community &&
          request.wallet === who &&
          request.kind === what,
      );
      if (open !== undefined) return { ok: true, request: copy(open) };
      requestSeq += 1;
      const request: DeskCommunityRequest = {
        id: `req_${requestSeq.toString(16).padStart(32, '0')}`,
        communityId: community,
        wallet: who,
        kind: what,
        note: clean,
        state: 'open',
        createdAt: now().toISOString(),
        decidedAt: null,
        decidedBy: null,
      };
      requests.push(request);
      return { ok: true, request: copy(request) };
    },

    myCommunityRequests: async (wallet, communityId): Promise<DeskMyRequestsAnswer> => {
      const who = typeof wallet === 'string' ? walletOf(wallet) : null;
      const community =
        communityId === undefined || communityId === null ? null : readCommunityId(communityId);
      if (who === null || community === undefined) {
        return refuse(
          ...(who === null ? [BAD_WALLET] : []),
          ...(community === undefined ? [REQUEST_PROBLEMS.community] : []),
        );
      }
      const mine = copy(
        newestFirst(
          requests.filter(
            (request) =>
              request.wallet === who && (community === null || request.communityId === community),
          ),
        ),
      );
      if (community === null) return { ok: true, requests: mine };
      const book = communityBooks.get(await communityAccountId(community));
      const standing =
        book === undefined
          ? { member: false, hasOwner: false, heldByStandIn: false }
          : {
              member: roleIn(book, who) !== null,
              hasOwner: ownersOf(book).length > 0,
              heldByStandIn: heldByStandIn(book),
            };
      return { ok: true, requests: mine, standing };
    },

    communityRequests: async (wallet, house, communityId): Promise<DeskRequestsAnswer> => {
      const asking = asker(wallet, house);
      const community =
        communityId === undefined || communityId === null ? null : readCommunityId(communityId);
      if ('ok' in asking || community === undefined) {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(community === undefined ? [REQUEST_PROBLEMS.community] : []),
        );
      }
      if (community === null) {
        if (!asking.house) return refuse(REQUEST_PROBLEMS.notAllowed);
      } else {
        const decider = await deciderFor(asking.who, asking.house, community);
        if ('ok' in decider) return decider;
      }
      return {
        ok: true,
        requests: copy(
          newestFirst(
            requests.filter(
              (request) =>
                request.state === 'open' &&
                (community === null || request.communityId === community),
            ),
          ).map((request) => ({
            ...request,
            name: profiles.get(request.wallet)?.name ?? null,
            avatar: profiles.get(request.wallet)?.avatar ?? null,
          })),
        ),
      };
    },

    decideCommunityRequest: async (
      wallet,
      requestId,
      accept,
      house,
      name,
    ): Promise<DeskRequestAnswer> => {
      const asking = asker(wallet, house ?? false);
      const id = readRequestId(requestId);
      if ('ok' in asking || id === undefined || typeof accept !== 'boolean') {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(id === undefined ? [REQUEST_PROBLEMS.requestId] : []),
          ...(typeof accept === 'boolean' ? [] : [REQUEST_PROBLEMS.accept]),
        );
      }
      const request = requests.find((candidate) => candidate.id === id);
      if (request === undefined) return refuse(REQUEST_PROBLEMS.noSuchRequest);
      if (request.state !== 'open') return refuse(REQUEST_PROBLEMS.decided);
      let decider = await deciderFor(asking.who, asking.house, request.communityId);
      if ('ok' in decider) return decider;
      if (accept && decider.book === null) {
        const clean = typeof name === 'string' ? teamName(name) : null;
        if (clean === null) {
          return refuse(REQUEST_PROBLEMS.noOrganization, 'name must be 1 to 60 characters');
        }
        const opened = await ensureOne(asking.who, request.communityId, clean);
        if (!opened.ok) return opened;
        decider = { book: communityBooks.get(opened.account.id) as Book, as: 'house' };
      }
      request.state = accept ? 'accepted' : 'declined';
      request.decidedAt = now().toISOString();
      request.decidedBy = asking.who;
      const { book } = decider;
      if (book === null) return { ok: true, request: copy(request) };
      const entry: Entry = { who: asking.who, book, as: decider.as };
      if (accept) {
        const already = book.members.find((member) => member.wallet === request.wallet);
        if (request.kind === 'join') {
          if (already === undefined) {
            book.members.push({
              wallet: request.wallet,
              owner: false,
              addedAt: request.decidedAt,
            });
            book.held.set(request.wallet, []);
            record(entry, 'member-added', request.wallet, null);
          }
        } else {
          makeOwner(entry, request.wallet, false);
        }
      }
      record(entry, accept ? 'request-accepted' : 'request-declined', request.wallet, {
        kind: request.kind,
        request: request.id,
      });
      return { ok: true, request: copy(request) };
    },

    // ---- Creating a community (2026-12-09): who runs it — a stand-in Oracle or an invited person ----

    inviteOwner: async (
      wallet,
      house,
      communityId,
      communityName,
      email,
    ): Promise<DeskInviteAnswer> => {
      const asking = asker(wallet, house);
      const community = readCommunityId(communityId);
      const name = typeof communityName === 'string' ? teamName(communityName) : null;
      const note = readInvitationEmail(email);
      if ('ok' in asking || community === undefined || name === null || note === undefined) {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(community === undefined ? ['communityId must be a community id'] : []),
          ...(name === null ? ['name must be 1 to 60 characters'] : []),
          ...(note === undefined ? [INVITATION_PROBLEMS.email] : []),
        );
      }
      if (!asking.house) return refuse(INVITATION_PROBLEMS.notHouse);
      if (hasRealOwner(communityBooks.get(await communityAccountId(community)))) {
        return refuse(INVITATION_PROBLEMS.hasOwner);
      }
      const at = now();
      const open = invitations.some(
        (invitation) =>
          invitation.communityId === community && stateOfInvitation(invitation) === 'open',
      );
      if (open) return refuse(INVITATION_PROBLEMS.openInvitation);
      invitationSeq += 1;
      const token = newInvitationToken();
      const invitation: FixtureInvitation = {
        id: invitationIdOf(invitationSeq),
        communityId: community,
        communityName: name,
        tokenHash: await hashInvitationToken(token),
        email: note,
        createdBy: asking.who,
        createdAt: at.toISOString(),
        expiresAt: invitationExpiresAt(at),
        acceptedBy: null,
        acceptedAt: null,
        revokedAt: null,
      };
      invitations.push(invitation);
      return { ok: true, invitation: invitationView(invitation), token };
    },

    communityInvitations: async (wallet, house, communityId): Promise<DeskInvitationsAnswer> => {
      const asking = asker(wallet, house);
      const community = readCommunityId(communityId);
      if ('ok' in asking || community === undefined) {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(community === undefined ? ['communityId must be a community id'] : []),
        );
      }
      if (!asking.house) return refuse(INVITATION_PROBLEMS.notHouse);
      return {
        ok: true,
        invitations: invitations
          .filter((invitation) => invitation.communityId === community)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
          .map(invitationView),
      };
    },

    revokeInvitation: async (wallet, house, invitationId): Promise<DeskRevokeInvitationAnswer> => {
      const asking = asker(wallet, house);
      const id = readInvitationId(invitationId);
      if ('ok' in asking || id === undefined) {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(id === undefined ? [INVITATION_PROBLEMS.invitationId] : []),
        );
      }
      if (!asking.house) return refuse(INVITATION_PROBLEMS.notHouse);
      const invitation = invitations.find((candidate) => candidate.id === id);
      if (invitation === undefined) return refuse(INVITATION_PROBLEMS.noSuchInvitation);
      if (stateOfInvitation(invitation) !== 'open') return refuse(INVITATION_PROBLEMS.notOpen);
      invitation.revokedAt = now().toISOString();
      return { ok: true, invitation: invitationView(invitation) };
    },

    readInvitation: async (token): Promise<DeskReadInvitationAnswer> => {
      const read = readInvitationToken(token);
      if (read === undefined) return refuse(INVITATION_PROBLEMS.token);
      const hash = await hashInvitationToken(read);
      const invitation = invitations.find((candidate) => candidate.tokenHash === hash);
      if (invitation === undefined) return refuse(INVITATION_PROBLEMS.noSuchInvitation);
      return {
        ok: true,
        invitation: {
          communityId: invitation.communityId,
          communityName: invitation.communityName,
          expiresAt: invitation.expiresAt,
          state: stateOfInvitation(invitation),
        },
      };
    },

    // No `house`: an Oracle's session carries the flag, and accepting never runs as the house.
    acceptInvitation: async (wallet, token): Promise<DeskAcceptInvitationAnswer> => {
      const who = typeof wallet === 'string' ? walletOf(wallet) : null;
      const read = readInvitationToken(token);
      if (who === null || read === undefined) {
        return refuse(
          ...(who === null ? [BAD_WALLET] : []),
          ...(read === undefined ? [INVITATION_PROBLEMS.token] : []),
        );
      }
      const hash = await hashInvitationToken(read);
      const invitation = invitations.find((candidate) => candidate.tokenHash === hash);
      if (invitation === undefined) return refuse(INVITATION_PROBLEMS.noSuchInvitation);
      if (stateOfInvitation(invitation) !== 'open') return refuse(INVITATION_PROBLEMS.notOpen);
      const id = await communityAccountId(invitation.communityId);
      // Opened as an accepted claim opens it: by the house, the Oracle who invited.
      if (!communityBooks.has(id)) {
        const opened = await ensureOne(
          invitation.createdBy,
          invitation.communityId,
          invitation.communityName,
        );
        if (!opened.ok) return opened;
      }
      const book = communityBooks.get(id) as Book;
      if (hasRealOwner(book)) return refuse(INVITATION_PROBLEMS.hasOwner);
      const replaced = ownersOf(book)
        .filter((member) => member.wallet !== who && isStandIn(book, member.wallet))
        .map((member) => member.wallet)
        .sort();
      makeOwner({ who: invitation.createdBy, book, as: 'house' }, who, false);
      invitation.acceptedBy = who;
      invitation.acceptedAt = now().toISOString();
      record({ who, book, as: 'member' }, 'invitation-accepted', who, {
        invitation: invitation.id,
        ...(replaced.length === 0 ? {} : { standIns: replaced.join(',') }),
      });
      return { ok: true, invitation: invitationView(invitation), accountId: id };
    },

    appointStandIn: async (
      wallet,
      house,
      communityId,
      oracleWallet,
      communityName,
    ): Promise<DeskStandInAnswer> => {
      const asking = asker(wallet, house);
      const community = readCommunityId(communityId);
      const oracle = typeof oracleWallet === 'string' ? walletOf(oracleWallet) : null;
      if ('ok' in asking || community === undefined || oracle === null) {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(community === undefined ? ['communityId must be a community id'] : []),
          ...(oracle === null ? [BAD_WALLET] : []),
        );
      }
      if (!asking.house) return refuse(INVITATION_PROBLEMS.notHouse);
      const id = await communityAccountId(community);
      if (!communityBooks.has(id)) {
        const clean = typeof communityName === 'string' ? teamName(communityName) : null;
        if (clean === null) {
          return refuse(INVITATION_PROBLEMS.noOrganization, 'name must be 1 to 60 characters');
        }
        const opened = await ensureOne(asking.who, community, clean);
        if (!opened.ok) return opened;
      }
      const book = communityBooks.get(id) as Book;
      if (hasRealOwner(book)) return refuse(INVITATION_PROBLEMS.hasOwner);
      if (!isStandIn(book, oracle)) {
        const entry: Entry = { who: asking.who, book, as: 'house' };
        makeOwner(entry, oracle, true);
        record(entry, 'stand-in-appointed', oracle, null);
      }
      return { ok: true, communityId: community, accountId: id, wallet: oracle };
    },

    // ---- «Crear → Un encuentro» for real (cut M, 2026-10-17): encounters published from the site ----

    createRitual: async (wallet, draft, house): Promise<DeskRitualAnswer> => {
      const asking = asker(wallet, house ?? false);
      const read = readRitualDraft(draft);
      if ('ok' in asking || read === null) {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(read === null ? [RITUAL_PROBLEMS.draft] : []),
        );
      }
      const runner = await runnerFor(asking.who, asking.house, read.communityId);
      if ('ok' in runner) return runner;
      ritualSeq += 1;
      const ritual: DeskRitual = {
        id: `rit_${ritualSeq.toString(16).padStart(16, '0')}`,
        ...read,
        end: read.end ?? read.start,
        allDay: !read.start.includes('T'),
        createdBy: asking.who,
        createdAt: now().toISOString(),
        cancelledAt: null,
      };
      rituals.push(ritual);
      record(runner, 'ritual-created', ritual.id, { title: ritual.title });
      return { ok: true, ritual: copy(ritual) };
    },

    editRitual: async (wallet, change, house): Promise<DeskRitualAnswer> => {
      const asking = asker(wallet, house ?? false);
      if ('ok' in asking) return asking;
      const edit = readRitualEdit(change);
      if (edit === null) return refuse(RITUAL_PROBLEMS.edit);
      const { communityId, ritualId, title, start, end } = edit;
      const runner = await runnerFor(asking.who, asking.house, communityId);
      if ('ok' in runner) return runner;
      const ritual = rituals.find((candidate) => candidate.id === ritualId);
      if (ritual === undefined || ritual.communityId !== communityId) {
        return refuse(RITUAL_PROBLEMS.noSuchRitual);
      }
      if (ritual.cancelledAt !== null) return refuse(RITUAL_PROBLEMS.cancelled);
      if (ritual.title !== title || ritual.start !== start || ritual.end !== end) {
        Object.assign(ritual, { title, start, end, allDay: !start.includes('T') });
        record(runner, 'settings-changed', ritualId, { ritual: 'edited', title, start, end });
      }
      return { ok: true, ritual: copy(ritual) };
    },

    cancelRitual: async (wallet, ritualId, house): Promise<DeskRitualAnswer> => {
      const asking = asker(wallet, house ?? false);
      const id = readTillRitualId(ritualId);
      if ('ok' in asking || id === undefined) {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(id === undefined ? [RITUAL_PROBLEMS.ritualId] : []),
        );
      }
      const ritual = rituals.find((candidate) => candidate.id === id);
      if (ritual === undefined) return refuse(RITUAL_PROBLEMS.noSuchRitual);
      if (ritual.cancelledAt !== null) return refuse(RITUAL_PROBLEMS.cancelled);
      const runner = await runnerFor(asking.who, asking.house, ritual.communityId);
      if ('ok' in runner) return runner;
      ritual.cancelledAt = now().toISOString();
      record(runner, 'ritual-cancelled', ritual.id, { title: ritual.title });
      return { ok: true, ritual: copy(ritual) };
    },

    ritualsOf: async (communityIds, upcoming): Promise<DeskRitualsAnswer> => {
      const today = now().toISOString().slice(0, 10);
      const list = rituals.filter(
        (ritual) =>
          ritual.cancelledAt === null &&
          (communityIds === null || communityIds.includes(ritual.communityId)) &&
          (!upcoming || ritual.end.slice(0, 10) >= today),
      );
      list.sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
      return { ok: true, rituals: copy(list) };
    },

    ritual: async (ritualId): Promise<DeskRitualOneAnswer> => {
      const id = readTillRitualId(ritualId);
      if (id === undefined) return refuse(RITUAL_PROBLEMS.ritualId);
      const ritual = rituals.find((candidate) => candidate.id === id);
      return { ok: true, ritual: ritual === undefined ? null : copy(ritual) };
    },

    // ---- Card t_371c917d (2026-10-18): a community's house override, while it has no titular ----

    editCommunityFields: async (
      wallet,
      house,
      communityId,
      fields,
    ): Promise<DeskCommunityFieldsAnswer> => {
      const asking = asker(wallet, house);
      const community = readCommunityId(communityId);
      const name = fields.name === undefined ? undefined : communityFieldName(fields.name);
      const summary =
        fields.summary === undefined ? undefined : communityFieldSummary(fields.summary);
      if (
        'ok' in asking ||
        community === undefined ||
        (fields.name !== undefined && name === undefined) ||
        (fields.summary !== undefined && summary === undefined)
      ) {
        return refuse(
          ...('ok' in asking ? asking.problems : []),
          ...(community === undefined ? [COMMUNITY_FIELDS_PROBLEMS.community] : []),
          ...(fields.name !== undefined && name === undefined
            ? [COMMUNITY_FIELDS_PROBLEMS.name]
            : []),
          ...(fields.summary !== undefined && summary === undefined
            ? [COMMUNITY_FIELDS_PROBLEMS.summary]
            : []),
        );
      }
      if (!asking.house) return refuse(COMMUNITY_FIELDS_PROBLEMS.notHouse);
      if (name === undefined && summary === undefined) {
        return refuse(COMMUNITY_FIELDS_PROBLEMS.nothing);
      }
      const book = communityBooks.get(await communityAccountId(community));
      if (book !== undefined && ownersOf(book).length > 0) {
        return refuse(COMMUNITY_FIELDS_PROBLEMS.hasOwner);
      }
      const previous = communityFieldOverrides.get(community);
      const written = {
        name: name ?? previous?.name ?? null,
        summary: summary ?? previous?.summary ?? null,
        editedBy: asking.who,
        editedAt: now().toISOString(),
      };
      communityFieldOverrides.set(community, written);
      return { ok: true, fields: { communityId: community, ...written } };
    },

    communityFields: async (communityId): Promise<DeskCommunityFieldsAnswer> => {
      const community = readCommunityId(communityId);
      if (community === undefined) return refuse(COMMUNITY_FIELDS_PROBLEMS.community);
      const written = communityFieldOverrides.get(community);
      if (written === undefined) return { ok: true, fields: null };
      return { ok: true, fields: { communityId: community, ...written } };
    },

    // ---- House community cards (2026-12-01): the till's cards over the register ----

    communityCards: async (house): Promise<DeskCommunityCardsAnswer> => {
      await seeded();
      return {
        ok: true,
        cards: copy(
          [...communityCards.values()]
            .filter(
              (card) => house === true || (card.published && !standingClosing(card.communityId)),
            )
            .sort((a, b) => a.communityId.localeCompare(b.communityId)),
        ),
      };
    },

    putCommunityCard: async (wallet, house, card): Promise<DeskCommunityCardAnswer> => {
      const asking = asker(wallet, house);
      if ('ok' in asking) return refuse(...asking.problems);
      if (!asking.house) return refuse(COMMUNITY_CARD_PROBLEMS.notHouse);
      const read = readCardInput(card);
      if (!read.ok) return refuse(...read.problems);
      if (read.card.published && !(await isOwned(read.card.communityId))) return refuse('owner');
      // A card the house saves whole leaves the face its community wrote alone,
      // and the day it joined: written on the first save, never moved (D-142).
      const before = communityCards.get(read.card.communityId);
      const written: DeskCommunityCard = {
        ...copy(read.card),
        editedBy: asking.who,
        editedAt: now().toISOString(),
        joined: before?.joined ?? joinedToday(now()),
      };
      const kept = { ...written, does: before?.does, logo: before?.logo };
      communityCards.set(written.communityId, kept);
      return { ok: true, card: copy(kept) };
    },

    // ---- The face, written by whoever runs the community (2026-12-04) ----

    editCommunityFace: async (wallet, house, accountId, face): Promise<DeskCommunityCardAnswer> => {
      const mayWrite = faceDoor(wallet, house, accountId);
      if ('problems' in mayWrite) return mayWrite;
      const { communityId, name, places, does, kind, summary, links, logo, base } = face;
      if (logo !== null && communityLogos.get(communityId)?.has(logo) !== true) {
        return refuse(NO_SUCH_LOGO);
      }
      const before = communityCards.get(communityId);
      const published = before?.published ?? base.published;
      // As the till: a first card that would be public needs an owner, or nothing is written.
      if (before === undefined && published && !(await isOwned(communityId))) {
        return refuse('owner');
      }
      const written: DeskCommunityCard = {
        communityId,
        // The name and the cities are the face's; a card that exists keeps its publication.
        name,
        places: [...places],
        published,
        kind,
        summary,
        links,
        does,
        logo,
        editedBy: mayWrite.who,
        editedAt: now().toISOString(),
        joined: before?.joined ?? joinedToday(now()),
      };
      communityCards.set(communityId, copy(written));
      // Saving drops the community's other pictures, as the till does.
      for (const key of [...(communityLogos.get(communityId)?.keys() ?? [])]) {
        if (key !== logo) communityLogos.get(communityId)?.delete(key);
      }
      return { ok: true, card: copy(written) };
    },

    putCommunityLogo: async (
      wallet,
      house,
      accountId,
      communityId,
      contentType,
      data,
    ): Promise<DeskLogoPutAnswer> => {
      const mayWrite = faceDoor(wallet, house, accountId);
      if ('problems' in mayWrite) return mayWrite;
      const community = readCommunityId(communityId);
      const picture = await readPicture(contentType, data);
      if (community === undefined || picture === undefined) {
        return refuse(
          ...(community === undefined ? [COMMUNITY_CARD_PROBLEMS.community] : []),
          ...(picture === undefined ? [BAD_LOGO] : []),
        );
      }
      const own = communityLogos.get(community) ?? new Map();
      own.set(picture.key, { type: picture.type, data: picture.data });
      communityLogos.set(community, own);
      return { ok: true, key: picture.key, size: picture.size };
    },

    communityLogo: async (communityId, key): Promise<DeskLogoAnswer> => {
      const community = typeof communityId === 'string' ? communityId : '';
      const found = typeof key === 'string' ? communityLogos.get(community)?.get(key) : undefined;
      return found === undefined
        ? refuse(NO_SUCH_LOGO)
        : { ok: true, contentType: found.type, data: found.data };
    },

    // ---- Closing a community (D-131): to the trash, back from it, and the list ----

    closeCommunity: async (wallet, communityId, house): Promise<DeskClosureAnswer> => {
      await seeded();
      const door = await closureDoor(wallet, communityId, house);
      if ('ok' in door) return door;
      if (standingClosing(door.community) !== undefined) return refuse(CLOSURE_PROBLEMS.already);
      const topups = (door.book?.lines ?? [])
        .filter((line) => line.kind === 'topup')
        .reduce((sum, line) => sum + line.amountCents, 0);
      const requested = now();
      const closing: FixtureClosing = {
        communityId: door.community,
        accountId: door.book?.id ?? null,
        requestedAt: requested.toISOString(),
        restoreUntil: new Date(requested.getTime() + trashMs).toISOString(),
        restoredAt: null,
        // An estimate: what the account holds, up to what was paid in. The till works it out lot by lot.
        refundCents: door.book === null ? 0 : Math.max(0, Math.min(balanceOf(door.book), topups)),
      };
      closings.push(closing);
      return { ok: true, closure: closureView(closing) };
    },

    restoreCommunity: async (wallet, communityId, house): Promise<DeskClosureAnswer> => {
      await seeded();
      const door = await closureDoor(wallet, communityId, house);
      if ('ok' in door) return door;
      const closing = standingClosing(door.community);
      if (closing === undefined) return refuse(CLOSURE_PROBLEMS.none);
      if (closureView(closing).state !== 'trash') return refuse(CLOSURE_PROBLEMS.late);
      closing.restoredAt = now().toISOString();
      return { ok: true, closure: closureView(closing) };
    },

    closures: async (house): Promise<DeskClosuresAnswer> => {
      await seeded();
      return isFlag(house)
        ? { ok: true, closures: closings.map(closureView) }
        : refuse(HOUSE_BOOLEAN);
    },

    ...agents,
  };
  closureControls.set(desk, expire);
  return desk;
}

/** Fixture only: makes a community's closure run out now (accounts-source `expireFixtureClosure`). */
export async function expireClosureOf(desk: AccountDesk, communityId: string): Promise<boolean> {
  return (await closureControls.get(desk)?.(communityId)) ?? false;
}
