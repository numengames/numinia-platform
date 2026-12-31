import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  declaredHouseCommunity,
  DEFAULT_HOUSE_COMMUNITY,
  houseCommunity,
  HOUSE_COMMUNITY_META,
} from '../house-community';

describe('the house community of an installation', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('is the sample community when the installation says nothing', () => {
    vi.stubEnv('HOUSE_COMMUNITY', '');
    expect(declaredHouseCommunity()).toBeNull();
    expect(houseCommunity()).toBe(DEFAULT_HOUSE_COMMUNITY);
  });

  it('is the one the installation names', () => {
    vi.stubEnv('HOUSE_COMMUNITY', ' my-house ');
    expect(houseCommunity()).toBe('my-house');
  });

  it('never takes a value that is not a community id', () => {
    vi.stubEnv('HOUSE_COMMUNITY', '../elsewhere');
    expect(houseCommunity()).toBe(DEFAULT_HOUSE_COMMUNITY);
  });

  it('reads the meta tag in the browser, not the environment', () => {
    vi.stubEnv('HOUSE_COMMUNITY', 'server-only');
    let content: string | null = 'my-house';
    vi.stubGlobal('document', {
      querySelector: (selector: string) =>
        selector === `meta[name="${HOUSE_COMMUNITY_META}"]`
          ? { getAttribute: () => content }
          : null,
    });
    expect(houseCommunity()).toBe('my-house');
    content = null;
    expect(houseCommunity()).toBe(DEFAULT_HOUSE_COMMUNITY);
  });
});
