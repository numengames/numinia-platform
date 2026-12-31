/**
 * The servers screens' data, for the five pages: the very answer of GET /api/admin/worlds, which reads
 * the session itself and only an Oracle passes, grouped by server (lib/servers.ts). It only reads.
 */
import type { APIContext } from 'astro';
import type { SupportedLocale } from '@numinia/domain';
import type { ServerRoomWords } from '../../../i18n/salas-casa';
import { fill, formatEuros } from '../../../lib/accounts';
import { serverCards, type ServerCard, type ServerFacts } from '../../../lib/servers';
import type { WorldCard } from '../../../lib/world-index';
import type { MachineSummary, WorldRow } from '../../../lib/worlds';
import { GET } from '../../../pages/api/admin/worlds';
import { loadWorldIndexFor } from '../../mundos/world-index-data';
import { roomAccess } from './house-room';

export type ServersPage =
  | { readonly at: 'session' | 'permission' | 'absent' }
  /** Null: the source did not answer. */
  | { readonly at: 'list'; readonly servers: readonly ServerCard[] | null }
  | {
      readonly at: 'server';
      readonly server: ServerCard;
      /** The worlds as the city lists them: their community and whether they have a page. */
      readonly known: ReadonlyMap<string, WorldCard>;
    };

interface Answer {
  readonly machines: readonly MachineSummary[];
  readonly rows: readonly WorldRow[];
  readonly facts?: Readonly<Record<string, ServerFacts>>;
}

async function readServers(cookies: APIContext['cookies']): Promise<readonly ServerCard[] | null> {
  try {
    const response = await GET({ cookies } as APIContext);
    if (!response.ok) return null;
    const { machines, rows, facts } = (await response.json()) as Answer;
    if (!facts) return null;
    return [...serverCards(machines, rows, facts)].sort((a, b) => a.id.localeCompare(b.id));
  } catch {
    return null;
  }
}

export async function loadServersPage(astro: {
  readonly cookies: APIContext['cookies'];
  readonly url: URL;
  readonly response: { status?: number | undefined; readonly headers: Headers };
}): Promise<ServersPage> {
  const access = await roomAccess(astro.cookies, astro.response.headers, 'manage-worlds');
  if (access.at !== 'in') return access;
  const id = astro.url.searchParams.get('s');
  const [servers, index] = await Promise.all([
    readServers(astro.cookies),
    id === null ? null : loadWorldIndexFor(access.asker).catch(() => null),
  ]);
  if (id === null || servers === null) return { at: 'list', servers };
  const server = servers.find((card) => card.id === id);
  if (server === undefined) {
    astro.response.status = 404;
    return { at: 'absent' };
  }
  return {
    at: 'server',
    server,
    known: new Map((index?.ok ? index.cards : []).map((card) => [card.id, card])),
  };
}

const gigas = (bytes: number): number => Math.round(bytes / 1e9);
const round = (value: number): number => Math.round(value * 10) / 10;

export interface Gauge {
  readonly label: string;
  readonly text: string;
  /** From 0 to 1; null when there is no whole to compare with. */
  readonly share: number | null;
}

/** A server's facts in words; «—» for what nobody has said. */
export function serverWords(card: ServerCard, t: ServerRoomWords, locale: SupportedLocale) {
  const { disk, facts } = card;
  const { monthly, renewsOn } = facts;
  const size = [
    facts.model,
    facts.vcores === null ? null : `${facts.vcores} vCPU`,
    facts.ramGb === null ? null : `${facts.ramGb} GB`,
  ];
  const model = facts.model === null ? '—' : size.filter((part) => part !== null).join(' · ');
  const used = (n: number, m: number | null, u: string): Pick<Gauge, 'text' | 'share'> => ({
    text: m === null ? '—' : fill(t.usedOf, { n: round(n), m: round(m), u }),
    share: m === null || m <= 0 ? null : Math.min(1, n / m),
  });
  const diskUse =
    disk && used((disk.totalBytes - disk.freeBytes) / 1e9, disk.totalBytes / 1e9, t.gb);
  const gauges: Gauge[] = [
    { label: t.diskUsed, ...(diskUse ?? { text: '—', share: null }) },
    { label: t.memory, ...used(card.reservedGb, facts.ramGb, t.gb) },
    { label: t.cpu, ...used(card.reservedCpus, facts.vcores, t.cores) },
  ];
  return {
    state: { open: t.answers, closed: t.silent, hand: t.hand }[card.state],
    running: fill(t.runningOf, { n: card.running, m: card.worlds.length }),
    disk: disk ? fill(t.diskOf, { f: gigas(disk.freeBytes), t: gigas(disk.totalBytes) }) : '—',
    fits: card.fits === null ? '—' : String(card.fits),
    provider: [facts.provider, facts.country].filter((part) => part !== null).join(' · ') || '—',
    model: facts.model !== null && facts.unconfirmed ? fill(t.unconfirmed, { v: model }) : model,
    month:
      facts.eurMonth === null
        ? '—'
        : fill(t.plusVat, { v: formatEuros(Math.round(facts.eurMonth * 100), locale) }),
    renews: monthly
      ? renewsOn === null
        ? t.monthly
        : fill(t.monthlyOn, { d: renewsOn })
      : (renewsOn ?? '—'),
    gauges,
  };
}
