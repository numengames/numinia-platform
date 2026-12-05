import { describe, expect, it } from 'vitest';
import { activeSeasonId, seasonTabHref } from '../season-tabs';

const IDS = ['season-000', 'season-001'] as const;

describe('season-tabs', () => {
  it('lands on the entrance when the address names no season', () => {
    expect(activeSeasonId('', '', IDS)).toBe('season-000');
    expect(activeSeasonId('?utm=x', '', IDS)).toBe('season-000');
  });

  it('reads the season from the query, and from the hash when the query has none', () => {
    expect(activeSeasonId('?season=season-001', '', IDS)).toBe('season-001');
    expect(activeSeasonId('', '#season-001', IDS)).toBe('season-001');
    expect(activeSeasonId('?season=season-000', '#season-001', IDS)).toBe('season-000');
  });

  it('never fails on a season that does not exist: back to the entrance', () => {
    expect(activeSeasonId('?season=season-009', '', IDS)).toBe('season-000');
    expect(activeSeasonId('?season=season-009', '#nope', IDS)).toBe('season-000');
    expect(activeSeasonId('', '', [])).toBe('');
  });

  it('builds the link that opens a tab', () => {
    expect(seasonTabHref('/es/lap/seasons/', 'season-001')).toBe(
      '/es/lap/seasons/?season=season-001',
    );
  });
});
