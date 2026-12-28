/**
 * A world's profile («ficha de mundo»): what the world says of its adventure beyond what the
 * game's domain already knows. It sits beside the world's description, in the archive of the
 * community that owns the world:
 *
 *   worlds/<world-id>/profile.yaml          ← this module
 *   worlds/<world-id>/description.md        ← lib/world-description.ts
 *
 * Why a profile and not a copy: a profile may say `adventure: s0-thought`, and the page then
 * takes the adventure's name, guide, challenge, duration, seals, guild and motto from
 * `@numinia/domain` (SEASONS, THRESHOLDS, GUILDS). The file only adds what the domain lacks: the
 * kind of world and of experience, the mechanics, how it is played, its duration range, a grade
 * of difficulty and the adventure's public title. Texts are `{ es, en }` like a card's lines
 * (the other locales read English). A world with no profile file keeps the page it has today.
 *
 *   adventure: s0-thought               # or `noAdventure: true`: the explicit exception
 *   adventureTitle: { es: …, en: … }    # the subtitle under the world's name
 *   worldType: adventure                # ids of content/world-taxonomies.yaml
 *   experienceType: escape_room
 *   mechanics: { main: [exploration, …], secondary: [platforming] }
 *   durationMin: 10
 *   durationMax: 15
 *   difficulty: 1
 *   difficultyStatus: proposed          # an editorial hypothesis, said as such on the page
 *
 * Fail closed: a file that is not YAML or does not have this shape is no profile (null), never
 * a crash and never a half-read one. A value whose id the taxonomies lack is dropped from the
 * view, never shown raw. Nothing unknown is drawn as zero, a dash or «to be confirmed».
 *
 * Pure: the reads are components/mundos/world-profiles.ts's.
 */

import {
  GUILDS,
  SEASONS,
  THRESHOLDS,
  type Adventure,
  type Guild,
  type Season,
  type SupportedLocale,
  type Threshold,
} from '@numinia/domain';
import { parse } from 'yaml';
import { z } from 'zod';
import { worldFolder } from './world-description';
import { readableWorldName } from './world-index';
import {
  TAXONOMY_ID,
  difficultyLabel,
  labelled,
  taxonomyLabel,
  type Labelled,
  type WorldTaxonomies,
} from './world-taxonomies';

/** The file name of a world's profile inside its folder. */
export const PROFILE_FILE = 'profile.yaml';

/** The path of a world's profile in its community's archive. */
export function profilePath(worldId: string): string {
  return `${worldFolder(worldId)}/${PROFILE_FILE}`;
}

// ---- The file ---------------------------------------------------------------

const line = (max: number) => z.string().trim().min(1).max(max);
const pair = (max: number) => z.object({ es: line(max), en: line(max) });
const ids = (max: number) => z.array(z.string().regex(TAXONOMY_ID)).max(max);
const grade = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);
const minutes = z.number().int().min(1).max(600);
const notes = z.array(pair(120)).max(8);

const profileSchema = z
  .object({
    adventure: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    noAdventure: z.literal(true).optional(),
    adventureTitle: pair(120).optional(),
    subtitle: pair(120).optional(),
    motto: pair(200).optional(),
    worldType: z.string().regex(TAXONOMY_ID).optional(),
    secondaryTypes: ids(5).optional(),
    genres: ids(5).optional(),
    experienceType: z.string().regex(TAXONOMY_ID).optional(),
    mechanics: z.object({ main: ids(8).optional(), secondary: ids(8).optional() }).optional(),
    playMode: z.string().regex(TAXONOMY_ID).optional(),
    structure: z.string().regex(TAXONOMY_ID).optional(),
    durationMin: minutes.optional(),
    durationMax: minutes.optional(),
    difficulty: grade.optional(),
    difficultyStatus: z.enum(['proposed', 'validated']).optional(),
    difficultyProfile: z.record(z.string().regex(TAXONOMY_ID), grade).optional(),
    knowledge: z
      .object({ areas: notes.optional(), competencies: notes.optional(), values: notes.optional() })
      .optional(),
  })
  .refine((profile) => !(profile.adventure !== undefined && profile.noAdventure === true), {
    message: 'a world has an adventure or says it has none, not both',
  })
  .refine(
    (profile) =>
      profile.durationMin === undefined ||
      (profile.durationMax !== undefined && profile.durationMin <= profile.durationMax),
    { message: 'durationMin needs a durationMax that is not smaller' },
  );

export type WorldProfile = z.infer<typeof profileSchema>;

/** A profile file's text → the profile, or null when it is not YAML or does not have the shape. */
export function parseWorldProfile(raw: string): WorldProfile | null {
  let data: unknown;
  try {
    data = parse(raw);
  } catch {
    return null;
  }
  const checked = profileSchema.safeParse(data);
  return checked.success ? checked.data : null;
}

// ---- The profiles an install holds -------------------------------------------

/** `<community>/<world>` → its profile, or null for a file that does not hold. */
export type Profiles = ReadonlyMap<string, WorldProfile | null>;

/** The key of a world's profile in `Profiles`. */
export const profileKey = (community: string, world: string): string => `${community}/${world}`;

const PLACED = /\/archive-repo\/([^/]+)\/files\/worlds\/([^/]+)\/profile\.yaml$/;

/** The globbed texts of the archives (`<…>/archive-repo/<community>/files/worlds/<world>/profile.yaml`) → the profiles, by key. */
export function profilesFrom(texts: Readonly<Record<string, string>>): Profiles {
  const found = new Map<string, WorldProfile | null>();
  for (const [path, raw] of Object.entries(texts)) {
    const at = PLACED.exec(path);
    if (at !== null)
      found.set(profileKey(at[1] as string, at[2] as string), parseWorldProfile(raw));
  }
  return found;
}

/**
 * A world's profile among the fetched ones and the snapshot's (the snapshot alone when forced),
 * or null. A fetched file that does not hold is no profile: the snapshot's never stands in for it.
 */
export function pickProfile(
  community: string,
  world: string,
  forced: boolean,
  real: Profiles,
  fixture: Profiles,
): WorldProfile | null {
  const key = profileKey(community, world);
  if (!forced && real.has(key)) return real.get(key) ?? null;
  return fixture.get(key) ?? null;
}

// ---- What the page draws -----------------------------------------------------

/** The most the first view draws of each. */
export const LIMITS = { facts: 6, mechanics: 4, rewards: 3 } as const;

/** What the game's domain knows: the seasons with their doors, the thresholds and the guilds. */
export interface DomainData {
  readonly seasons: readonly Season[];
  readonly thresholds: readonly Threshold[];
  readonly guilds: readonly Guild[];
}

/** The domain as it is. */
export const DOMAIN: DomainData = { seasons: SEASONS, thresholds: THRESHOLDS, guilds: GUILDS };

export type TabId = 'description' | 'knowledge' | 'community' | 'connections';

export type Fact =
  | { readonly id: 'duration'; readonly min: number | null; readonly max: number }
  | {
      readonly id: 'difficulty';
      readonly level: number;
      readonly label: string;
      /** An editorial hypothesis, not a validated grade: the page says so. */
      readonly proposed: boolean;
    }
  | { readonly id: 'experience'; readonly label: string }
  /** Who enters: the page's own slot, as the world page reads it today. */
  | { readonly id: 'access' }
  | { readonly id: 'mode'; readonly label: string };

export interface RewardView {
  readonly id: string;
  /** The free reward is the main one; the premium one is optional. */
  readonly kind: 'main' | 'optional';
  readonly name: string;
  readonly description: string;
}

export interface DifficultyView {
  readonly level: number;
  readonly label: string;
  readonly proposed: boolean;
}

export interface ExperienceView {
  readonly type: string | null;
  readonly duration: { readonly min: number | null; readonly max: number } | null;
  readonly structure: string | null;
  readonly mode: string | null;
  readonly genres: readonly Labelled[];
  readonly mainMechanics: readonly Labelled[];
  readonly secondaryMechanics: readonly Labelled[];
  readonly difficulty: DifficultyView | null;
  /** The dimensions the profile grades, 1 to 5. */
  readonly bars: readonly (Labelled & { readonly level: number })[];
}

export interface KnowledgeView {
  readonly areas: readonly string[];
  readonly competencies: readonly string[];
  readonly values: readonly string[];
}

export interface DoorLink {
  readonly id: string;
  readonly order: number;
  readonly name: string;
  /** The world the door is played in, when it has a page of its own. */
  readonly worldId: string | null;
}

/** «Session Zero, door 1 of 4»: where the adventure sits in its season. */
export interface Connection {
  readonly seasonId: string;
  readonly seasonName: string;
  readonly door: number;
  readonly of: number;
  readonly others: readonly DoorLink[];
}

export interface Collection {
  readonly season: string;
  readonly guild: string | null;
  /** «Session Zero · Exegetes». */
  readonly line: string;
}

/** Exactly what the world page draws from a profile. */
export interface ProfileView {
  readonly adventureId: string | null;
  /** The profile says the world has no adventure, explicitly. */
  readonly withoutAdventure: boolean;
  readonly subtitle: string | null;
  readonly collection: Collection | null;
  readonly motto: string | null;
  /** The adventure's own description: the challenge, as the domain tells it. */
  readonly challenge: string | null;
  readonly guide: string | null;
  /** At most six, only the known ones, in the order the panel draws them. */
  readonly facts: readonly Fact[];
  /** The main mechanics, at most four. */
  readonly mechanics: readonly Labelled[];
  /** At most three, main first. */
  readonly featuredRewards: readonly RewardView[];
  readonly rewards: readonly RewardView[];
  readonly experience: ExperienceView | null;
  readonly knowledge: KnowledgeView | null;
  readonly connection: Connection | null;
  /** The tabs that have something to show, in order. */
  readonly tabs: readonly TabId[];
}

export interface ProfileViewOptions {
  /** Whether the community tab has anything to draw (encounters, the community card). Default: yes. */
  readonly community?: boolean;
  /** Whether the archive's description has text to draw in the first tab. Default: yes. */
  readonly description?: boolean;
}

const pairText = (value: { readonly es: string; readonly en: string }, locale: SupportedLocale) =>
  locale === 'es' ? value.es : value.en;

const pairTexts = (
  values: readonly { readonly es: string; readonly en: string }[] | undefined,
  locale: SupportedLocale,
): readonly string[] => (values ?? []).map((value) => pairText(value, locale));

/** A season's short name: «Session Zero — The Four Thresholds» → «Session Zero». */
function shortSeasonName(season: Season, locale: SupportedLocale): string {
  return (season.name[locale].split(' — ')[0] as string).trim();
}

/** The profile → what the page draws, in `locale`. */
export function profileView(
  profile: WorldProfile,
  taxonomies: WorldTaxonomies,
  domain: DomainData,
  locale: SupportedLocale,
  options: ProfileViewOptions = {},
): ProfileView {
  const season =
    profile.adventure === undefined
      ? undefined
      : domain.seasons.find((each) =>
          each.adventures.some((door) => door.id === profile.adventure),
        );
  const adventure: Adventure | undefined = season?.adventures.find(
    (door) => door.id === profile.adventure,
  );
  const threshold =
    adventure?.thresholdId === undefined
      ? undefined
      : domain.thresholds.find((each) => each.id === adventure.thresholdId);
  const guild =
    threshold === undefined
      ? undefined
      : domain.guilds.find((each) => each.id === threshold.guildId);

  const subtitleText = profile.subtitle ?? profile.adventureTitle;
  const collection: Collection | null =
    season === undefined || adventure === undefined
      ? null
      : (() => {
          const seasonName = shortSeasonName(season, locale);
          const guildName = guild === undefined ? null : guild.name[locale];
          return {
            season: seasonName,
            guild: guildName,
            line: guildName === null ? seasonName : `${seasonName} · ${guildName}`,
          };
        })();
  const mottoText =
    profile.motto !== undefined
      ? pairText(profile.motto, locale)
      : (threshold?.description[locale] ?? null);

  // The facts, the known ones only.
  const duration =
    profile.durationMax !== undefined
      ? { min: profile.durationMin ?? null, max: profile.durationMax }
      : adventure === undefined
        ? null
        : { min: null, max: adventure.durationMinutes };
  const level =
    profile.difficulty === undefined
      ? null
      : difficultyLabel(taxonomies, profile.difficulty, locale);
  const difficulty: DifficultyView | null =
    profile.difficulty === undefined || level === null
      ? null
      : {
          level: profile.difficulty,
          label: level,
          proposed: profile.difficultyStatus === 'proposed',
        };
  const experienceType =
    profile.experienceType === undefined
      ? null
      : taxonomyLabel(taxonomies, 'experienceTypes', profile.experienceType, locale);
  const mode =
    profile.playMode === undefined
      ? null
      : taxonomyLabel(taxonomies, 'playModes', profile.playMode, locale);
  const structure =
    profile.structure === undefined
      ? null
      : taxonomyLabel(taxonomies, 'structures', profile.structure, locale);

  const known: Fact[] = [];
  if (duration !== null) known.push({ id: 'duration', ...duration });
  if (difficulty !== null) known.push({ id: 'difficulty', ...difficulty });
  if (experienceType !== null) known.push({ id: 'experience', label: experienceType });
  if (mode !== null) known.push({ id: 'mode', label: mode });
  // «Who enters» is the page's own slot: it goes in once there is something else to show beside it.
  if (known.length > 0) known.splice(Math.min(known.length, 3), 0, { id: 'access' });
  const facts = known.slice(0, LIMITS.facts);

  const mainMechanics = labelled(
    taxonomies,
    'mechanicFamilies',
    profile.mechanics?.main ?? [],
    locale,
  );
  const secondaryMechanics = labelled(
    taxonomies,
    'mechanicFamilies',
    (profile.mechanics?.secondary ?? []).filter(
      (id) => !(profile.mechanics?.main ?? []).includes(id),
    ),
    locale,
  );
  const genres = labelled(taxonomies, 'genres', profile.genres ?? [], locale);
  const bars = Object.entries(profile.difficultyProfile ?? {}).flatMap(([id, grade]) => {
    const label = taxonomyLabel(taxonomies, 'difficultyDimensions', id, locale);
    return label === null ? [] : [{ id, label, level: grade }];
  });

  const rewards: RewardView[] = [...(adventure?.rewards ?? [])]
    .map((reward): RewardView => ({
      id: reward.id,
      kind: reward.track === 'free' ? 'main' : 'optional',
      name: reward.name[locale],
      description: reward.description[locale],
    }))
    .sort((a, b) => Number(b.kind === 'main') - Number(a.kind === 'main'));

  const hasExperience =
    duration !== null ||
    difficulty !== null ||
    experienceType !== null ||
    mode !== null ||
    structure !== null ||
    genres.length > 0 ||
    mainMechanics.length > 0 ||
    secondaryMechanics.length > 0 ||
    bars.length > 0;
  const experience: ExperienceView | null = hasExperience
    ? {
        type: experienceType,
        duration,
        structure,
        mode,
        genres,
        mainMechanics,
        secondaryMechanics,
        difficulty,
        bars,
      }
    : null;

  const knowledgeView: KnowledgeView = {
    areas: pairTexts(profile.knowledge?.areas, locale),
    competencies: pairTexts(profile.knowledge?.competencies, locale),
    values: pairTexts(profile.knowledge?.values, locale),
  };
  const knowledge =
    knowledgeView.areas.length + knowledgeView.competencies.length + knowledgeView.values.length > 0
      ? knowledgeView
      : null;

  const connection: Connection | null =
    season === undefined || adventure === undefined
      ? null
      : {
          seasonId: season.id,
          seasonName: shortSeasonName(season, locale),
          door: adventure.order,
          of: season.adventures.length,
          others: season.adventures
            .filter((door) => door.id !== adventure.id)
            .sort((a, b) => a.order - b.order)
            .map((door) => ({
              id: door.id,
              order: door.order,
              name: door.name[locale],
              worldId: door.worldId ?? null,
            })),
        };

  const tabs: TabId[] = [];
  // The experience and the rewards repeat the summary above the tabs: they have no tab of their own.
  if (options.description !== false) tabs.push('description');
  if (knowledge !== null) tabs.push('knowledge');
  if (options.community !== false) tabs.push('community');
  if (connection !== null) tabs.push('connections');

  return {
    adventureId: adventure?.id ?? null,
    withoutAdventure: profile.noAdventure === true,
    subtitle: subtitleText === undefined ? null : pairText(subtitleText, locale),
    collection,
    motto: mottoText,
    challenge: adventure?.description[locale] ?? null,
    guide: adventure?.guide ?? null,
    facts,
    mechanics: mainMechanics.slice(0, LIMITS.mechanics),
    featuredRewards: rewards.slice(0, LIMITS.rewards),
    rewards,
    experience,
    knowledge,
    connection,
    tabs,
  };
}

// ---- The page around the profile ---------------------------------------------

/**
 * The name the page carries. The index's card says the name the world states of itself; a world
 * that states none (it is off, or has not said) gets its id read as words there, which is not a
 * name — then the title of the description the community keeps is the better one.
 */
export function worldPageName(
  cardName: string | null,
  descriptionTitle: string | null,
  worldId: string,
): string {
  const asWords = readableWorldName(worldId);
  const title = descriptionTitle === null ? '' : descriptionTitle.trim();
  if (cardName !== null && (cardName !== asWords || title === '')) return cardName;
  return title === '' ? asWords : title;
}

/** What a manager is told is missing before the profile can be published. */
export type ProfileGap = 'cover' | 'synopsis' | 'type' | 'adventure';

/**
 * The publishable fields the world still lacks, in the order the card lists them: a cover, a
 * synopsis (the description), a world type, and an adventure — or the profile saying outright
 * that the world has none. A world with no profile file lacks the last two for sure.
 */
export function profileGaps(
  profile: WorldProfile | null,
  seen: { readonly cover: boolean; readonly synopsis: boolean },
): readonly ProfileGap[] {
  const gaps: ProfileGap[] = [];
  if (!seen.cover) gaps.push('cover');
  if (!seen.synopsis) gaps.push('synopsis');
  if (profile?.worldType === undefined) gaps.push('type');
  if (profile?.adventure === undefined && profile?.noAdventure !== true) gaps.push('adventure');
  return gaps;
}

// ---- The tabs ----------------------------------------------------------------

/** The prefix of a tab's hash: `#tab-rewards`. */
export const TAB_HASH = '#tab-';

/** The hash that keeps `tab` through a reload. */
export const tabHash = (tab: string): string => `${TAB_HASH}${tab}`;

/** The tab a hash names among `tabs`, else the first one; null when there are no tabs. */
export function tabFromHash(hash: string, tabs: readonly string[]): string | null {
  const named = hash.startsWith(TAB_HASH) ? hash.slice(TAB_HASH.length) : '';
  return tabs.find((tab) => tab === named) ?? tabs[0] ?? null;
}

/**
 * The tab a key moves to from `current`, or null when the key is not a tab key (the browser
 * keeps it): arrows go to the neighbour and wrap, Home and End to the ends. A right-to-left
 * page swaps the arrows.
 */
export function tabAfterKey(
  tabs: readonly string[],
  current: string,
  key: string,
  rtl = false,
): string | null {
  const at = tabs.indexOf(current);
  if (at < 0 || tabs.length === 0) return null;
  const last = tabs.length - 1;
  const step = (by: number): string => tabs[(at + by + tabs.length) % tabs.length] as string;
  if (key === 'Home') return tabs[0] as string;
  if (key === 'End') return tabs[last] as string;
  if (key === 'ArrowRight') return step(rtl ? -1 : 1);
  if (key === 'ArrowLeft') return step(rtl ? 1 : -1);
  return null;
}

// ---- The management mode ------------------------------------------------------

/** The sections of the management mode, in the order its index lists them. */
export const GESTION_SECTIONS = ['entra', 'ia', 'funciones', 'ficha'] as const;

export type GestionSection = (typeof GESTION_SECTIONS)[number];

/** The prefix of the management mode's hash: `#gestion/funciones`. */
export const GESTION_HASH = '#gestion';

/** The hash that keeps the management mode and its section through a reload. */
export const gestionHash = (section: GestionSection): string => `${GESTION_HASH}/${section}`;

/**
 * The section a hash asks for, or null when it asks for the player view. `#gestion` alone, an
 * unknown section and the old `#mundo-admin` anchor all mean the first section.
 */
export function gestionFromHash(hash: string): GestionSection | null {
  if (hash === '#mundo-admin' || hash === GESTION_HASH) return GESTION_SECTIONS[0];
  if (!hash.startsWith(`${GESTION_HASH}/`)) return null;
  const named = hash.slice(GESTION_HASH.length + 1);
  return GESTION_SECTIONS.find((section) => section === named) ?? GESTION_SECTIONS[0];
}
