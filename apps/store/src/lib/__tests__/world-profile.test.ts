import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SEASON_ZERO, SEASON_ONE, type Season } from '@numinia/domain';
import {
  DOMAIN,
  GESTION_HASH,
  GESTION_SECTIONS,
  LIMITS,
  PROFILE_FILE,
  gestionFromHash,
  gestionHash,
  parseWorldProfile,
  pickProfile,
  TAB_HASH,
  profileGaps,
  profileKey,
  profilePath,
  profileView,
  profilesFrom,
  tabAfterKey,
  tabFromHash,
  tabHash,
  worldPageName,
  type DomainData,
  type WorldProfile,
} from '../world-profile';
import { parseWorldTaxonomies, type WorldTaxonomies } from '../world-taxonomies';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const TAXONOMIES = parseWorldTaxonomies(
  read('../../content/world-taxonomies.yaml'),
) as WorldTaxonomies;
const FIXTURE_PROFILE = read(
  '../../../fixtures/archive-repo/numen-games/files/worlds/threshold-of-thought/profile.yaml',
);
const FIRST = parseWorldProfile(FIXTURE_PROFILE) as WorldProfile;

const profile = (extra: Record<string, unknown>): WorldProfile =>
  parseWorldProfile(JSON.stringify(extra)) as WorldProfile;

describe('where a profile lives', () => {
  it('sits beside the description, in the world’s folder', () => {
    expect(PROFILE_FILE).toBe('profile.yaml');
    expect(profilePath('threshold-of-thought')).toBe('worlds/threshold-of-thought/profile.yaml');
  });
});

describe('parseWorldProfile', () => {
  it('reads the first world’s profile as the issue sets it', () => {
    expect(FIRST).toEqual({
      adventure: 's0-thought',
      adventureTitle: { es: 'El mural de las mil voces', en: 'The mural of a thousand voices' },
      worldType: 'adventure',
      experienceType: 'escape_room',
      mechanics: {
        main: ['exploration', 'observation', 'interpretation', 'manipulation'],
        secondary: ['platforming', 'narrative_choice'],
      },
      durationMin: 10,
      durationMax: 15,
      difficulty: 1,
      difficultyStatus: 'proposed',
    });
  });

  it('reads an empty object: a profile may say nothing yet', () => {
    expect(parseWorldProfile('{}')).toEqual({});
  });

  it('reads the explicit exception: no adventure', () => {
    expect(parseWorldProfile('noAdventure: true\nworldType: social')).toEqual({
      noAdventure: true,
      worldType: 'social',
    });
  });

  it('is null — never a throw — for text that is not YAML or not an object', () => {
    expect(parseWorldProfile('a: [unclosed')).toBeNull();
    expect(parseWorldProfile('just words')).toBeNull();
    expect(parseWorldProfile('- one\n- two')).toBeNull();
    expect(parseWorldProfile('')).toBeNull();
  });

  it('is null when a field has the wrong shape', () => {
    for (const bad of [
      { adventure: 'S0 Thought' },
      { adventureTitle: { es: 'Solo español' } },
      { adventureTitle: { es: '', en: 'x' } },
      { worldType: 'Not Stable' },
      { difficulty: 6 },
      { difficulty: 0 },
      { difficultyStatus: 'maybe' },
      { durationMax: 0 },
      { durationMax: 1.5 },
      { mechanics: { main: ['ok', 'Bad Id'] } },
      { difficultyProfile: { logic: 9 } },
      { noAdventure: false },
      { knowledge: { areas: [{ es: 'sólo' }] } },
    ]) {
      expect(parseWorldProfile(JSON.stringify(bad)), JSON.stringify(bad)).toBeNull();
    }
  });

  it('is null when it has an adventure and says it has none, or a minimum without a maximum', () => {
    expect(parseWorldProfile('adventure: s0-thought\nnoAdventure: true')).toBeNull();
    expect(parseWorldProfile('durationMin: 10')).toBeNull();
    expect(parseWorldProfile('durationMin: 20\ndurationMax: 10')).toBeNull();
    expect(parseWorldProfile('durationMax: 10')).toEqual({ durationMax: 10 });
    expect(parseWorldProfile('durationMin: 10\ndurationMax: 10')).toEqual({
      durationMin: 10,
      durationMax: 10,
    });
  });
});

describe('the profiles an install holds', () => {
  const base = '/x/.lore/archive-repo/numen-games/files/worlds/threshold-of-thought/profile.yaml';
  it('keys them by community and world, and keeps a file that does not hold as null', () => {
    const found = profilesFrom({
      [base]: FIXTURE_PROFILE,
      '/x/.lore/archive-repo/vic/files/worlds/vic/profile.yaml': 'a: [unclosed',
      '/x/.lore/archive-repo/vic/files/worlds/vic/description.md': 'not a profile',
      '/x/.lore/archive-repo/vic/files/worlds/vic/aventura/profile.yaml': 'worldType: adventure',
    });
    expect([...found.keys()]).toEqual(['numen-games/threshold-of-thought', 'vic/vic']);
    expect(found.get(profileKey('numen-games', 'threshold-of-thought'))).toEqual(FIRST);
    expect(found.get('vic/vic')).toBeNull();
  });

  it('prefers the fetched profile, falls back to the snapshot, and reads only the snapshot when forced', () => {
    const real = profilesFrom({ [base]: 'worldType: social' });
    const fixture = profilesFrom({ [base]: FIXTURE_PROFILE });
    const key = ['numen-games', 'threshold-of-thought'] as const;
    expect(pickProfile(...key, false, real, fixture)).toEqual({ worldType: 'social' });
    expect(pickProfile(...key, true, real, fixture)).toEqual(FIRST);
    expect(pickProfile(...key, false, new Map(), fixture)).toEqual(FIRST);
    expect(pickProfile(...key, false, new Map(), new Map())).toBeNull();
    expect(pickProfile('vic', 'vic', false, real, fixture)).toBeNull();
  });

  it('never lets the snapshot stand in for a fetched profile that does not hold', () => {
    const real = profilesFrom({ [base]: 'a: [unclosed' });
    const fixture = profilesFrom({ [base]: FIXTURE_PROFILE });
    expect(pickProfile('numen-games', 'threshold-of-thought', false, real, fixture)).toBeNull();
    expect(pickProfile('numen-games', 'threshold-of-thought', true, real, fixture)).toEqual(FIRST);
  });
});

describe('profileView: Threshold of Thought, as the page draws it', () => {
  const es = profileView(FIRST, TAXONOMIES, DOMAIN, 'es');
  const en = profileView(FIRST, TAXONOMIES, DOMAIN, 'en');

  it('says the adventure, its public title and its collection line', () => {
    expect(es.adventureId).toBe('s0-thought');
    expect(es.withoutAdventure).toBe(false);
    expect(es.subtitle).toBe('El mural de las mil voces');
    expect(en.subtitle).toBe('The mural of a thousand voices');
    expect(es.collection).toEqual({
      season: 'Sesión Cero',
      guild: 'Exégetas',
      line: 'Sesión Cero · Exégetas',
    });
    expect(en.collection?.line).toBe('Session Zero · Exegetes');
  });

  it('takes the motto, the challenge and the guide from the domain', () => {
    expect(es.motto).toBe('Más allá de este umbral, las palabras no se leen: se desentierran.');
    expect(en.motto).toBe('Beyond this threshold, words are not read: they are unearthed.');
    expect(es.challenge).toBe(SEASON_ZERO.adventures[0]?.description.es);
    expect(es.guide).toBe('Lyra');
  });

  it('keeps the quick panel to the known values, «who enters» among them, with the grade as a proposal', () => {
    expect(es.facts).toEqual([
      { id: 'duration', min: 10, max: 15 },
      { id: 'difficulty', level: 1, label: 'Introductoria', proposed: true },
      { id: 'experience', label: 'Escape room' },
      { id: 'access' },
    ]);
    expect(es.facts.length).toBeLessThanOrEqual(LIMITS.facts);
  });

  it('lists the four main mechanics and keeps the other two for the experience tab', () => {
    expect(es.mechanics.map((m) => m.id)).toEqual([
      'exploration',
      'observation',
      'interpretation',
      'manipulation',
    ]);
    expect(es.mechanics.map((m) => m.label)).toEqual([
      'Exploración',
      'Observación',
      'Interpretación',
      'Manipulación',
    ]);
    expect(es.experience?.secondaryMechanics.map((m) => m.label)).toEqual([
      'Plataformas',
      'Decisión narrativa',
    ]);
  });

  it('features the two seals, the chest one as main and the challenge one as optional, with no amount', () => {
    expect(es.featuredRewards).toEqual([
      expect.objectContaining({ id: 'seal-of-culture', kind: 'main', name: 'Sello de la Cultura' }),
      expect.objectContaining({
        id: 'seal-of-wisdom',
        kind: 'optional',
        name: 'Sello de la Sabiduría',
      }),
    ]);
    expect(es.rewards).toEqual(es.featuredRewards);
    expect(JSON.stringify(es.rewards)).not.toMatch(/€|EUR|\d+\s?(USD|NUM)/);
  });

  it('describes the experience: type, duration, difficulty with its proposed flag, and no bars unasked', () => {
    expect(es.experience).toEqual({
      type: 'Escape room',
      duration: { min: 10, max: 15 },
      structure: null,
      mode: null,
      genres: [],
      mainMechanics: es.mechanics,
      secondaryMechanics: [
        { id: 'platforming', label: 'Plataformas' },
        { id: 'narrative_choice', label: 'Decisión narrativa' },
      ],
      difficulty: { level: 1, label: 'Introductoria', proposed: true },
      bars: [],
    });
  });

  it('sits the door among the season’s: 1 of 4, with the other three and their ids', () => {
    expect(es.connection).toEqual({
      seasonId: 'season-000',
      seasonName: 'Sesión Cero',
      door: 1,
      of: 4,
      others: [
        { id: 's0-transformation', order: 2, name: 'Umbral de la Transformación', worldId: null },
        { id: 's0-justice', order: 3, name: 'Umbral de la Justicia', worldId: null },
        { id: 's0-valor', order: 4, name: 'Umbral del Valor', worldId: null },
      ],
    });
  });

  it('draws the tabs that have data, in order, and not the empty ones', () => {
    // The experience and the rewards repeat the summary above the tabs: no tab of their own.
    expect(es.tabs).toEqual(['description', 'community', 'connections']);
    expect(es.knowledge).toBeNull();
    expect(profileView(FIRST, TAXONOMIES, DOMAIN, 'es', { community: false }).tabs).toEqual([
      'description',
      'connections',
    ]);
    expect(profileView(FIRST, TAXONOMIES, DOMAIN, 'es', { community: true }).tabs).toContain(
      'community',
    );
  });

  it('reads the other locales in English when the profile has none, and the taxonomy in their own', () => {
    const ja = profileView(FIRST, TAXONOMIES, DOMAIN, 'ja');
    expect(ja.subtitle).toBe('The mural of a thousand voices');
    expect(ja.collection?.guild).toBe('釈義者');
    expect(ja.facts[2]).toEqual({ id: 'experience', label: '脱出ゲーム' });
    const pt = profileView(FIRST, TAXONOMIES, DOMAIN, 'pt-br');
    expect(pt.motto).toBe('Além deste umbral, as palavras não se leem: desenterram-se.');
  });
});

describe('profileView: what it leaves out', () => {
  const view = (extra: Record<string, unknown>, domain: DomainData = DOMAIN) =>
    profileView(profile(extra), TAXONOMIES, domain, 'es');

  it('draws nothing for a profile that says nothing, but the description and community tabs', () => {
    const empty = view({});
    expect(empty).toEqual({
      adventureId: null,
      withoutAdventure: false,
      subtitle: null,
      collection: null,
      motto: null,
      challenge: null,
      guide: null,
      facts: [],
      mechanics: [],
      featuredRewards: [],
      rewards: [],
      experience: null,
      knowledge: null,
      connection: null,
      tabs: ['description', 'community'],
    });
  });

  it('says «without an adventure» only when the profile says so, and draws no adventure', () => {
    const none = view({ noAdventure: true, worldType: 'social' });
    expect(none.withoutAdventure).toBe(true);
    expect(none.adventureId).toBeNull();
    expect(none.rewards).toEqual([]);
    expect(none.tabs).toEqual(['description', 'community']);
  });

  it('keeps what the profile says when the adventure is not in the domain, and takes nothing from it', () => {
    const lost = view({ adventure: 'no-such-door', durationMax: 20, genres: ['mystery'] });
    expect(lost.adventureId).toBeNull();
    expect(lost.collection).toBeNull();
    expect(lost.connection).toBeNull();
    expect(lost.challenge).toBeNull();
    expect(lost.facts).toEqual([{ id: 'duration', min: null, max: 20 }, { id: 'access' }]);
    expect(lost.experience?.genres).toEqual([{ id: 'mystery', label: 'Misterio' }]);
  });

  it('drops a value whose id the taxonomy does not have, and the whole fact with it', () => {
    const v = view({
      experienceType: 'made_up',
      playMode: 'made_up',
      structure: 'made_up',
      genres: ['made_up'],
      mechanics: { main: ['made_up'], secondary: ['made_up'] },
      difficultyProfile: { made_up: 3 },
    });
    expect(v.facts).toEqual([]);
    expect(v.tabs).toEqual(['description', 'community']);
    expect(v.mechanics).toEqual([]);
    expect(v.experience).toBeNull();
  });

  it('draws no difficulty when the taxonomy has no label for the grade', () => {
    const bare = { ...TAXONOMIES, difficultyLevels: [] };
    const v = profileView(profile({ difficulty: 3 }), bare, DOMAIN, 'es');
    expect(v.facts).toEqual([]);
    expect(v.experience).toBeNull();
  });

  it('says a grade is a proposal only when the profile says so', () => {
    expect(view({ difficulty: 2 }).facts[0]).toEqual({
      id: 'difficulty',
      level: 2,
      label: 'Fácil',
      proposed: false,
    });
    expect(view({ difficulty: 2, difficultyStatus: 'validated' }).experience?.difficulty).toEqual({
      level: 2,
      label: 'Fácil',
      proposed: false,
    });
    expect(view({ difficulty: 2, difficultyStatus: 'proposed' }).experience?.difficulty).toEqual({
      level: 2,
      label: 'Fácil',
      proposed: true,
    });
  });

  it('falls back to the adventure’s own minutes when the profile gives no range, as a maximum only', () => {
    expect(view({ adventure: 's0-thought' }).facts[0]).toEqual({
      id: 'duration',
      min: null,
      max: 15,
    });
    expect(view({ adventure: 's0-thought', durationMax: 12 }).facts[0]).toEqual({
      id: 'duration',
      min: null,
      max: 12,
    });
  });
});

describe('profileView: the other parts a profile can hold', () => {
  const view = (extra: Record<string, unknown>, domain: DomainData = DOMAIN) =>
    profileView(profile(extra), TAXONOMIES, domain, 'en', {});

  it('orders the panel: duration, difficulty, experience, who enters, then the way it is played', () => {
    const v = view({
      durationMax: 30,
      difficulty: 4,
      experienceType: 'investigation',
      playMode: 'cooperative',
      structure: 'branching',
    });
    expect(v.facts.map((fact) => fact.id)).toEqual([
      'duration',
      'difficulty',
      'experience',
      'access',
      'mode',
    ]);
    expect(v.facts[4]).toEqual({ id: 'mode', label: 'Cooperative' });
    expect(v.experience?.structure).toBe('Branching');
    expect(v.experience?.mode).toBe('Cooperative');
  });

  it('puts «who enters» after what is there when there is little', () => {
    expect(view({ playMode: 'individual' }).facts.map((fact) => fact.id)).toEqual([
      'mode',
      'access',
    ]);
    expect(
      view({ experienceType: 'search', playMode: 'individual' }).facts.map((f) => f.id),
    ).toEqual(['experience', 'mode', 'access']);
  });

  it('caps the first view: four mechanics, three rewards, six facts', () => {
    const many = view({
      mechanics: {
        main: ['exploration', 'observation', 'logic', 'decoding', 'interpretation'],
        secondary: ['logic', 'social', 'social'],
      },
    });
    expect(many.mechanics.map((m) => m.id)).toEqual([
      'exploration',
      'observation',
      'logic',
      'decoding',
    ]);
    // The experience tab keeps every main one, and the secondary ones that are not main already.
    expect(many.experience?.mainMechanics).toHaveLength(5);
    expect(many.experience?.secondaryMechanics.map((m) => m.id)).toEqual(['social']);

    const three: DomainData = {
      ...DOMAIN,
      seasons: [
        {
          ...SEASON_ZERO,
          adventures: [
            {
              ...(SEASON_ZERO.adventures[0] as NonNullable<(typeof SEASON_ZERO.adventures)[0]>),
              rewards: [
                { id: 'a', track: 'premium', name: n('A'), description: n('a') },
                { id: 'b', track: 'free', name: n('B'), description: n('b') },
                { id: 'c', track: 'premium', name: n('C'), description: n('c') },
                { id: 'd', track: 'free', name: n('D'), description: n('d') },
              ],
            },
          ],
        },
      ],
    };
    const v = view({ adventure: 's0-thought' }, three);
    expect(v.rewards.map((r) => `${r.id}:${r.kind}`)).toEqual([
      'b:main',
      'd:main',
      'a:optional',
      'c:optional',
    ]);
    expect(v.featuredRewards.map((r) => r.id)).toEqual(['b', 'd', 'a']);
    expect(v.rewards).toHaveLength(4);
    expect(v.connection?.of).toBe(1);
    expect(v.connection?.others).toEqual([]);
  });

  it('grades only the dimensions the profile gives, in its order, dropping unknown ones', () => {
    const v = view({ difficultyProfile: { observation: 2, logic: 1, made_up: 3 } });
    expect(v.experience?.bars).toEqual([
      { id: 'observation', label: 'Observation', level: 2 },
      { id: 'logic', label: 'Logic', level: 1 },
    ]);
    expect(v.facts).toEqual([]);
    expect(v.tabs).toEqual(['description', 'community']);
  });

  it('shows the knowledge tab only with something in it, in the locale', () => {
    const v = view({
      knowledge: {
        areas: [{ es: 'Historia', en: 'History' }],
        competencies: [{ es: 'Deducción', en: 'Deduction' }],
        values: [],
      },
    });
    expect(v.knowledge).toEqual({ areas: ['History'], competencies: ['Deduction'], values: [] });
    expect(v.tabs).toEqual(['description', 'knowledge', 'community']);
    const es = profileView(
      profile({ knowledge: { values: [{ es: 'Curiosidad', en: 'Curiosity' }] } }),
      TAXONOMIES,
      DOMAIN,
      'es',
    );
    expect(es.knowledge).toEqual({ areas: [], competencies: [], values: ['Curiosidad'] });
    expect(view({ knowledge: {} }).knowledge).toBeNull();
  });

  it('lets the profile override the subtitle and the motto, the subtitle before the adventure title', () => {
    const v = view({
      adventure: 's0-thought',
      adventureTitle: { es: 'Título', en: 'Title' },
      subtitle: { es: 'Subtítulo', en: 'Subtitle' },
      motto: { es: 'Lema', en: 'Motto' },
    });
    expect(v.subtitle).toBe('Subtitle');
    expect(v.motto).toBe('Motto');
    const e = profileView(
      profile({ motto: { es: 'Lema', en: 'Motto' } }),
      TAXONOMIES,
      DOMAIN,
      'es',
    );
    expect(e.motto).toBe('Lema');
    expect(view({ adventureTitle: { es: 'Título', en: 'Title' } }).subtitle).toBe('Title');
  });

  it('draws a Season I door with no threshold: no guild, no motto, the season’s own name', () => {
    const v = view({ adventure: 'adv-001' });
    expect(v.collection).toEqual({
      season: 'Season I',
      guild: null,
      line: 'Season I',
    });
    expect(v.motto).toBeNull();
    expect(v.guide).toBeNull();
    expect(v.connection?.of).toBe(8);
    expect(v.connection?.door).toBe(1);
    expect(v.facts[0]).toEqual({ id: 'duration', min: null, max: 25 });
    expect(SEASON_ONE.adventures[0]?.worldId).toBeUndefined();
  });

  it('names a threshold whose guild the domain lacks without a guild, and a door’s world when it has one', () => {
    const season: Season = {
      ...SEASON_ZERO,
      adventures: SEASON_ZERO.adventures.map((door, index) =>
        index === 1 ? { ...door, worldId: 'threshold-of-transformation' } : door,
      ),
    };
    const v = view({ adventure: 's0-thought' }, { ...DOMAIN, seasons: [season], guilds: [] });
    expect(v.collection?.guild).toBeNull();
    expect(v.collection?.line).toBe('Session Zero');
    expect(v.motto).toBe('Beyond this threshold, words are not read: they are unearthed.');
    expect(v.connection?.others[0]).toEqual({
      id: 's0-transformation',
      order: 2,
      name: 'Threshold of Transformation',
      worldId: 'threshold-of-transformation',
    });
    const noThreshold = view({ adventure: 's0-thought' }, { ...DOMAIN, thresholds: [] });
    expect(noThreshold.motto).toBeNull();
    expect(noThreshold.collection?.guild).toBeNull();
  });

  it('lists the other doors in the season’s order whatever order the domain keeps them in', () => {
    const season: Season = { ...SEASON_ZERO, adventures: [...SEASON_ZERO.adventures].reverse() };
    const v = view({ adventure: 's0-thought' }, { ...DOMAIN, seasons: [season] });
    expect(v.connection?.others.map((door) => door.order)).toEqual([2, 3, 4]);
  });
});

function n(text: string) {
  return { es: text, en: text, ja: text, ko: text, 'pt-br': text };
}

describe('the description tab', () => {
  it('is left out when the archive has no description text', () => {
    const v = profileView(FIRST, TAXONOMIES, DOMAIN, 'es', { description: false });
    expect(v.tabs).toEqual(['community', 'connections']);
    expect(profileView(FIRST, TAXONOMIES, DOMAIN, 'es', { description: true }).tabs[0]).toBe(
      'description',
    );
  });
});

describe('worldPageName', () => {
  it('keeps the name the index’s card carries', () => {
    expect(worldPageName('Numen Portfolio', 'Another', 'portfolio')).toBe('Numen Portfolio');
    expect(worldPageName('Threshold of Thought', null, 'threshold-of-thought')).toBe(
      'Threshold of Thought',
    );
  });

  it('takes the description’s title when the card only read the id as words', () => {
    expect(
      worldPageName('Threshold Of Thought', 'Threshold of Thought', 'threshold-of-thought'),
    ).toBe('Threshold of Thought');
    expect(worldPageName(null, ' Threshold of Thought ', 'threshold-of-thought')).toBe(
      'Threshold of Thought',
    );
  });

  it('reads the id as words when nothing else names the world', () => {
    expect(worldPageName(null, null, 'threshold-of-thought')).toBe('Threshold Of Thought');
    expect(worldPageName('Threshold Of Thought', '  ', 'threshold-of-thought')).toBe(
      'Threshold Of Thought',
    );
    expect(worldPageName(null, '', 'portfolio')).toBe('Portfolio');
  });
});

describe('profileGaps', () => {
  const seen = { cover: true, synopsis: true };

  it('lists everything a world with no profile lacks, in the card’s order', () => {
    expect(profileGaps(null, { cover: false, synopsis: false })).toEqual([
      'cover',
      'synopsis',
      'type',
      'adventure',
    ]);
  });

  it('lists nothing for a complete profile', () => {
    expect(profileGaps(FIRST, seen)).toEqual([]);
  });

  it('wants a type, and an adventure or the explicit «none»', () => {
    expect(profileGaps(profile({ adventure: 's0-thought' }), seen)).toEqual(['type']);
    expect(profileGaps(profile({ worldType: 'adventure' }), seen)).toEqual(['adventure']);
    expect(profileGaps(profile({ worldType: 'adventure', noAdventure: true }), seen)).toEqual([]);
  });

  it('asks for the cover and the synopsis the page could not find', () => {
    expect(profileGaps(FIRST, { cover: false, synopsis: true })).toEqual(['cover']);
    expect(profileGaps(FIRST, { cover: true, synopsis: false })).toEqual(['synopsis']);
  });
});

describe('the tabs’ hash and keys', () => {
  const tabs = ['description', 'experience', 'rewards'];

  it('keeps a tab in the hash', () => {
    expect(TAB_HASH).toBe('#tab-');
    expect(tabHash('rewards')).toBe('#tab-rewards');
    expect(tabFromHash('#tab-rewards', tabs)).toBe('rewards');
  });

  it('falls back to the first tab for a hash that names none of them', () => {
    expect(tabFromHash('', tabs)).toBe('description');
    expect(tabFromHash('#mundo-admin', tabs)).toBe('description');
    expect(tabFromHash('#tab-knowledge', tabs)).toBe('description');
    expect(tabFromHash('#tab-rewards', [])).toBeNull();
  });

  it('moves with the arrows, wrapping, and Home and End', () => {
    expect(tabAfterKey(tabs, 'description', 'ArrowRight')).toBe('experience');
    expect(tabAfterKey(tabs, 'rewards', 'ArrowRight')).toBe('description');
    expect(tabAfterKey(tabs, 'experience', 'ArrowLeft')).toBe('description');
    expect(tabAfterKey(tabs, 'description', 'ArrowLeft')).toBe('rewards');
    expect(tabAfterKey(tabs, 'experience', 'Home')).toBe('description');
    expect(tabAfterKey(tabs, 'experience', 'End')).toBe('rewards');
  });

  it('swaps the arrows on a right-to-left page', () => {
    expect(tabAfterKey(tabs, 'experience', 'ArrowRight', true)).toBe('description');
    expect(tabAfterKey(tabs, 'experience', 'ArrowLeft', true)).toBe('rewards');
  });

  it('leaves every other key, and an unknown tab, to the browser', () => {
    expect(tabAfterKey(tabs, 'experience', 'Enter')).toBeNull();
    expect(tabAfterKey(tabs, 'experience', 'ArrowDown')).toBeNull();
    expect(tabAfterKey(tabs, 'nope', 'ArrowRight')).toBeNull();
    expect(tabAfterKey([], 'x', 'Home')).toBeNull();
  });
});

describe('the management mode’s hash', () => {
  it('keeps a section in the hash', () => {
    expect(GESTION_HASH).toBe('#gestion');
    expect(GESTION_SECTIONS).toEqual(['entra', 'ia', 'funciones', 'ficha']);
    expect(gestionHash('funciones')).toBe('#gestion/funciones');
    for (const section of GESTION_SECTIONS) {
      expect(gestionFromHash(gestionHash(section))).toBe(section);
    }
  });

  it('opens on the first section for the bare hash, an unknown section and the old anchor', () => {
    expect(gestionFromHash('#gestion')).toBe('entra');
    expect(gestionFromHash('#gestion/nope')).toBe('entra');
    expect(gestionFromHash('#mundo-admin')).toBe('entra');
  });

  it('leaves the player view alone for any other hash', () => {
    expect(gestionFromHash('')).toBeNull();
    expect(gestionFromHash('#tab-community')).toBeNull();
    expect(gestionFromHash('#gestionar')).toBeNull();
  });
});
