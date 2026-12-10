import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES, type LocalizedString } from '../src/types/i18n.js';
import { PUZZLE_TYPES, REWARD_TRACKS, SEASON_STATUSES } from '../src/types/season.js';
import {
  SEASONS,
  SEASON_ONE,
  SEASON_ONE_ADVENTURES,
  SEASON_ZERO,
  SESSION_ZERO_WORLD_URLS,
  rewardOn,
  seasonById,
  seasonMinutes,
  seasonOfAdventure,
} from '../src/constants/seasons.js';
import { SEALS, THRESHOLDS } from '../src/constants/seals.js';
import { THRESHOLD_IDS } from '../src/types/seal.js';

function expectFullyLocalized(context: string, value: LocalizedString): void {
  for (const locale of SUPPORTED_LOCALES) {
    expect(
      value[locale]?.trim().length,
      `${context} is missing locale "${locale}"`,
    ).toBeGreaterThan(0);
  }
}

describe('Season I — The Awakening of the Veil', () => {
  it('is fully localized, season, adventures and rewards', () => {
    expectFullyLocalized('season name', SEASON_ONE.name);
    expectFullyLocalized('season description', SEASON_ONE.description);
    for (const adventure of SEASON_ONE_ADVENTURES) {
      expectFullyLocalized(`${adventure.id} name`, adventure.name);
      expectFullyLocalized(`${adventure.id} description`, adventure.description);
      for (const reward of adventure.rewards) {
        expectFullyLocalized(`${reward.id} name`, reward.name);
        expectFullyLocalized(`${reward.id} description`, reward.description);
      }
    }
  });

  it('has eight doors in order: seven open with a world to enter, the last behind the pass', () => {
    expect(SEASON_ONE.adventures).toHaveLength(8);
    expect(SEASON_ONE.adventures.map((a) => a.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(SEASON_ONE.adventures.map((a) => a.requiresPass)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    for (const adventure of SEASON_ONE.adventures) {
      expect(adventure.seasonId).toBe(SEASON_ONE.id);
      // A gated door never carries its address in the shared domain.
      if (adventure.requiresPass) expect(adventure.worldUrl).toBeNull();
      else expect(adventure.worldUrl).toMatch(/^https:\/\//);
      expect(PUZZLE_TYPES).toContain(adventure.puzzle);
      expect(adventure.difficulty).toBeGreaterThanOrEqual(1);
      expect(adventure.difficulty).toBeLessThanOrEqual(5);
      expect(adventure.durationMinutes).toBeGreaterThan(0);
    }
  });

  it('marks as in preparation the doors whose world does not answer, and only those', () => {
    // Checked by hand on 2026-12-09: Umbral, Raíces answer; the other six do not.
    expect(SEASON_ONE.adventures.filter((a) => a.inPreparation === true).map((a) => a.id)).toEqual([
      'adv-002',
      'adv-004',
      'adv-005',
      'adv-006',
      'adv-007',
      'adv-008',
    ]);
  });

  it('gives exactly one free and one premium reward per door, with unique ids', () => {
    const ids = new Set<string>();
    for (const adventure of SEASON_ONE.adventures) {
      expect(adventure.rewards.map((r) => r.track).sort()).toEqual([...REWARD_TRACKS].sort());
      for (const reward of adventure.rewards) ids.add(reward.id);
    }
    expect(ids.size).toBe(16);
  });

  it('keeps its Spanish names as Spanish (numinia.store stored them under English)', () => {
    expect(SEASON_ONE.adventures[1]!.name.es).toBe('Espejo roto');
    expect(SEASON_ONE.adventures[1]!.name.en).toBe('Broken Mirror');
    expect(SEASON_ONE.adventures[7]!.name.en).toBe('The Veil');
  });

  it('never invents time: no dates until the Oracle sets them', () => {
    expect(SEASON_STATUSES).toContain(SEASON_ONE.status);
    expect(SEASON_ONE.startsAt).toBeNull();
    expect(SEASON_ONE.endsAt).toBeNull();
  });

  it('adds up its minutes and finds a reward by track', () => {
    expect(seasonMinutes(SEASON_ONE)).toBe(125);
    const first = SEASON_ONE.adventures[0]!;
    expect(rewardOn(first, 'premium')?.id).toBe('loot-p-001');
    expect(rewardOn({ ...first, rewards: [] }, 'free')).toBeUndefined();
  });
});

describe('Session Zero — the four thresholds', () => {
  it('is fully localized, season, rooms and seals', () => {
    expectFullyLocalized('season name', SEASON_ZERO.name);
    expectFullyLocalized('season description', SEASON_ZERO.description);
    for (const room of SEASON_ZERO.adventures) {
      expectFullyLocalized(`${room.id} name`, room.name);
      expectFullyLocalized(`${room.id} description`, room.description);
      for (const reward of room.rewards) {
        expectFullyLocalized(`${reward.id} name`, reward.name);
        expectFullyLocalized(`${reward.id} description`, reward.description);
      }
    }
  });

  it('has the four rooms in the canon’s order, one per guild, with their guides', () => {
    expect(SEASON_ZERO.adventures.map((a) => a.id)).toEqual([
      's0-thought',
      's0-transformation',
      's0-justice',
      's0-valor',
    ]);
    expect(SEASON_ZERO.adventures.map((a) => a.order)).toEqual([1, 2, 3, 4]);
    expect(SEASON_ZERO.adventures.map((a) => a.thresholdId)).toEqual([...THRESHOLD_IDS]);
    expect(SEASON_ZERO.adventures.map((a) => a.guide)).toEqual([
      'Lyra',
      'Ursa',
      'Cepheus',
      'Pictor',
    ]);
    expect(SEASON_ZERO.adventures.map((a) => a.name.en)).toEqual([
      'Threshold of Thought',
      'Threshold of Transformation',
      'Threshold of Justice',
      'Threshold of Valor',
    ]);
    for (const room of SEASON_ZERO.adventures) {
      expect(room.seasonId).toBe(SEASON_ZERO.id);
      expect(room.durationMinutes).toBe(15);
      expect(room.requiresPass).toBe(false);
      expect(PUZZLE_TYPES).toContain(room.puzzle);
    }
  });

  it('names its rooms like the thresholds the board and the character card already use', () => {
    for (const room of SEASON_ZERO.adventures) {
      expect(room.name).toBe(THRESHOLDS.find((t) => t.id === room.thresholdId)?.name);
    }
  });

  it('gives each room its two seals: the chest one free, the platform one premium', () => {
    const ids = new Set<string>();
    for (const room of SEASON_ZERO.adventures) {
      expect(room.rewards.map((r) => r.track).sort()).toEqual([...REWARD_TRACKS].sort());
      const sealsOfRoom = SEALS.filter((seal) => seal.thresholdId === room.thresholdId);
      expect(rewardOn(room, 'free')?.id).toBe(
        sealsOfRoom.find((s) => s.obtainedBy === 'chest')?.id,
      );
      expect(rewardOn(room, 'premium')?.id).toBe(
        sealsOfRoom.find((s) => s.obtainedBy === 'challenge')?.id,
      );
      for (const reward of room.rewards) ids.add(reward.id);
    }
    expect(ids.size).toBe(8);
  });

  it('has no pass, no dates, any order — and no address until one is put in SESSION_ZERO_WORLD_URLS', () => {
    expect(SEASON_ZERO.hasPass).toBe(false);
    expect(SEASON_ZERO.anyOrder).toBe(true);
    expect(SEASON_ZERO.startsAt).toBeNull();
    expect(SEASON_ZERO.endsAt).toBeNull();
    expect(SEASON_STATUSES).toContain(SEASON_ZERO.status);
    expect(Object.keys(SESSION_ZERO_WORLD_URLS).sort()).toEqual([...THRESHOLD_IDS].sort());
    for (const room of SEASON_ZERO.adventures) {
      // The address is the single place the pages read it from.
      expect(room.worldUrl).toBe(SESSION_ZERO_WORLD_URLS[room.thresholdId!]);
      if (room.worldUrl !== null) expect(room.worldUrl).toMatch(/^https:\/\//);
    }
  });

  it('gives the first room its world page, and the other three none yet', () => {
    expect(SEASON_ZERO.adventures.map((a) => a.worldId)).toEqual([
      'threshold-of-thought',
      undefined,
      undefined,
      undefined,
    ]);
    // A world id is the shape of a fleet's: lowercase words joined by hyphens.
    for (const door of SEASON_ZERO.adventures) {
      if (door.worldId !== undefined) expect(door.worldId).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
    // Season I's doors are played in worlds outside the city: none has a page of its own.
    expect(SEASON_ONE.adventures.every((a) => a.worldId === undefined)).toBe(true);
  });

  it('adds up its minutes', () => {
    expect(seasonMinutes(SEASON_ZERO)).toBe(60);
  });
});

describe('the seasons together', () => {
  it('offers Session Zero first, the entrance, then Season I', () => {
    expect(SEASONS.map((season) => season.id)).toEqual(['season-000', 'season-001']);
    expect(SEASON_ONE.hasPass).toBe(true);
    expect(SEASON_ONE.anyOrder).toBe(false);
  });

  it('never repeats an adventure id or a reward id across seasons', () => {
    const doors = SEASONS.flatMap((season) => season.adventures.map((a) => a.id));
    expect(new Set(doors).size).toBe(doors.length);
    const rewards = SEASONS.flatMap((season) =>
      season.adventures.flatMap((a) => a.rewards.map((r) => r.id)),
    );
    expect(new Set(rewards).size).toBe(rewards.length);
  });

  it('finds a season by id and the season of an adventure', () => {
    expect(seasonById('season-000')).toBe(SEASON_ZERO);
    expect(seasonById('season-001')).toBe(SEASON_ONE);
    expect(seasonById('season-002')).toBeUndefined();
    expect(seasonOfAdventure('s0-justice')).toBe(SEASON_ZERO);
    expect(seasonOfAdventure('adv-003')).toBe(SEASON_ONE);
    expect(seasonOfAdventure('nope')).toBeUndefined();
  });
});
