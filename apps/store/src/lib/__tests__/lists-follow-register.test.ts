/**
 * The lists of the city follow the register live: each address is rendered
 * on demand and draws the communities public now, born ones included.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { pageCommunities } from '../../components/communities/catalogue';

const shared = vi.hoisted(() => ({ desk: null as unknown }));
vi.mock('../../components/communities/register', () => {
  const filed = (id: string) => ({ id, name: id, visibility: 'public' });
  return {
    REGISTER: [filed('filed'), filed('shut')],
    COMMUNITIES: [filed('filed'), filed('shut')],
    SOLO_COMMUNITY: null,
    rituals: () => [],
    communityRituals: () => [],
  };
});
vi.mock('../accounts-source', () => ({ accountsFrom: () => shared.desk }));

const LOCALES = ['', 'es/', 'ja/', 'ko/', 'pt-br/'];
const LISTS = ['communities', 'calendar'];
const source = (path: string): string =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

const card = (communityId: string, published: boolean) => ({
  communityId,
  name: communityId,
  kind: { es: 'Club', en: 'Club' },
  summary: { es: 'Resumen', en: 'Summary' },
  places: ['online'],
  links: [],
  published,
  editedBy: `0x${'99'.repeat(20)}`,
  editedAt: '2026-12-19T09:00:00.000Z',
});

const ask = () => pageCommunities(new Request('https://numinia.test/communities/'));

describe('what a list page draws', () => {
  it('is the communities public now: without the retired one, with the born one', async () => {
    const cards = [card('shut', false), card('born', true)];
    shared.desk = {
      closures: async () => ({ ok: true, closures: [] }),
      communityCards: async (house: boolean) => ({
        ok: true,
        cards: cards.filter((entry) => house || entry.published),
      }),
    };
    const read = await ask();
    expect(!(read instanceof Response) && read.map(({ id }) => id).sort()).toEqual([
      'born',
      'filed',
    ]);
  });

  it('negative: is no list at all while the till cannot say', async () => {
    shared.desk = {
      communityCards: async () => {
        throw new Error('down');
      },
    };
    const read = await ask();
    expect(read instanceof Response && read.status).toBe(502);
  });
});

describe.each(LOCALES)('the list pages under /%s', (locale) => {
  it.each(LISTS)('renders %s on demand from that answer', (list) => {
    const page = source(`pages/${locale}${list}/index.astro`);
    expect(page).toContain('export const prerender = false;');
    expect(page).toContain('await pageCommunities(Astro.request)');
    expect(page).toContain('communities={communities}');
  });

  it('sends the old belong address to the list with «Yours» on', () => {
    expect(source(`pages/${locale}belong/index.astro`)).toContain(
      `Astro.redirect('/${locale}communities/?tuyas=1')`,
    );
  });

  it('renders a filed encounter on demand too', () => {
    const page = source(`pages/${locale}rituals/[id]/index.astro`);
    expect(page).toContain('export const prerender = false;');
    expect(page).toContain('await filedEncounter(Astro.request, Astro.params.id)');
  });
});

describe('the components of the lists', () => {
  it.each(['components/communities/CommunitiesIndex.astro'])(
    '%s takes its communities and its encounters from them',
    (path) => {
      const component = source(path);
      expect(component).toContain('communities: COMMUNITIES = BUILT');
      expect(component).toContain('rituals(new Date(), COMMUNITIES)');
    },
  );

  it('the city’s calendar takes them too, and hands both to the one calendar', () => {
    const component = source('components/encuentros/EncuentrosPage.astro');
    expect(component).toContain('communities = BUILT } = Astro.props');
    expect(component).toMatch(/allRituals\(\s*rituals\(now, communities\),/);
    expect(component).toMatch(/<Calendario\b[^>]*communities=\{communities\} rituals=\{all\}/);
    expect(source('components/encuentros/Calendario.astro')).not.toMatch(
      /import \{[^}]*\b(?:COMMUNITIES|rituals)\b[^}]*\} from '\.\.\/communities\/register'/,
    );
  });
});
