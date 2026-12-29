import { afterEach, describe, expect, it, vi } from 'vitest';

describe('the site’s origin for absolute links', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each(['https://numinia.test', 'https://numinia.test/'])(
    '%s has no trailing slash',
    async (url) => {
      vi.resetModules();
      vi.stubEnv('GITHUB_REPO_OWNER', 'owner');
      vi.stubEnv('GITHUB_REPO_NAME', 'data');
      vi.stubEnv('PUBLIC_SITE_URL', url);
      const { siteOrigin } = await import('../env');
      expect(siteOrigin()).toBe('https://numinia.test');
    },
  );
});
