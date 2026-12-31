// @ts-check
import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';
import react from '@astrojs/react';
import node from '@astrojs/node';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';
import { parseEnv } from '@numinia/domain';
import { satteri } from '@astrojs/markdown-satteri';
import { licenseManifest } from '../../scripts/vite-license-manifest.mjs';
import { cspScriptHashes } from '../../scripts/csp-script-hashes.mjs';
// numinia.org's files, served under /archivo-assets/ and as .md twins (apps/store/src/lib/archive-site.ts).
import { archiveStatics } from '../../scripts/archive-statics.mjs';
// The doors that went out (v0.83.0) and where each leads now — one map,
// also read by the link checker and the tests (src/lib/redirects.ts).
import { REDIRECTS } from './src/lib/redirects';
import { notFoundDelivery } from './src/lib/not-found-delivery';

// Fail closed AT BOOT: a missing required variable kills dev/build here,
// before any server binds (MISSION-000 env-validation scenario).
// .env values are hoisted into process.env so that application modules
// (src/lib/env.ts) see the exact same environment during build and runtime.
const fileEnv = loadEnv(process.env.NODE_ENV ?? 'development', process.cwd(), '');
for (const [key, value] of Object.entries(fileEnv)) {
  if (process.env[key] === undefined) process.env[key] = value;
}
const env = parseEnv(process.env);

/**
 * The Cloudflare prerender runs inside a Worker that does NOT inherit
 * process.env, so the PUBLIC build configuration is injected statically.
 * Only non-secret keys are listed here — a secret in `define` would be
 * compiled into the bundle, which is exactly what must never happen.
 */
const PUBLIC_BUILD_KEYS = [
  // The deploy's commit, for the footer build line and /telemetry
  // (src/lib/build-info.ts). Workers Builds injects it into the build's
  // process.env, but the prerender Worker does not inherit it: without this
  // entry the live footer printed "dev" while /version.json, written by
  // scripts/build-cloudflare.mjs outside the prerender, had the real SHA.
  'WORKERS_CI_COMMIT_SHA',
  'GITHUB_REPO_OWNER',
  'GITHUB_REPO_NAME',
  'GITHUB_BRANCH',
  'PUBLIC_SITE_URL',
  'DATA_SOURCE',
  // Where the archive's files are in the forge: its «Source» links (lib/archive-site.ts).
  'ARCHIVE_FORGE_URL',
];
const publicDefines = Object.fromEntries(
  PUBLIC_BUILD_KEYS.filter((key) => process.env[key] !== undefined).map((key) => [
    `process.env.${key}`,
    JSON.stringify(process.env[key]),
  ]),
);

/**
 * Sätteri hast plugin: external links in markdown content open in a new tab
 * (UX rule: leaving numinia always opens a new tab).
 */
const externalLinksNewTab = {
  name: 'external-links-new-tab',
  element: {
    filter: ['a'],
    visit(node) {
      const href = String(node.properties?.href ?? '');
      if (!/^https?:\/\//i.test(href)) return;
      return {
        ...node,
        properties: { ...node.properties, target: '_blank', rel: 'noopener noreferrer' },
      };
    },
  },
};

/**
 * The dev server only: `cloudflare:workers` exists on workerd alone, and
 * Vite's import analysis stops a browser module that reaches
 * src/lib/runtime-env.ts (the worlds room does, through worlds-source) with
 * «Failed to resolve import». An empty stand-in answers it here; the build
 * never sees this plugin, and runtime-env falls back to process.env as it
 * does off workerd.
 */
const workerdStandIn = {
  name: 'workerd-stand-in',
  apply: 'serve',
  enforce: 'pre',
  resolveId(id) {
    return id === 'cloudflare:workers' ? '\0workerd-stand-in' : null;
  },
  load(id) {
    return id === '\0workerd-stand-in' ? 'export const env = undefined;' : null;
  },
};

export default defineConfig({
  site: env.publicSiteUrl,
  output: 'static',
  /**
   * Permanent redirects. Both adapters turn Astro's meta-refresh pages off
   * (`build.redirects: false`): the Node server answers each with a 301,
   * the Cloudflare adapter writes it into dist/client/_redirects, which the
   * Workers static assets layer serves as a 301 before any file. The pages folded
   * into another screen (FOLDED) answer their 302 from src/pages.
   */
  redirects: { ...REDIRECTS },
  vite: {
    define: publicDefines,
    plugins: [licenseManifest(), workerdStandIn],
    // Never inline a bundled script into the HTML: CSP script-src is 'self'.
    build: { assetsInlineLimit: 0 },
  },
  /**
   * Astro sessions off: we never use them (our session is our own signed
   * cookie), and leaving them on makes the Cloudflare adapter demand a KV
   * namespace the deploy would have to create for nothing.
   */
  session: false,
  /**
   * Adapter by target. Locally (and in CI/e2e) the Node adapter serves the
   * on-demand auth endpoints; the numinia.com deploy runs on Cloudflare
   * Workers, where @numinia/auth works unchanged because it was written
   * WinterCG-pure (Web Crypto only) from the start.
   *   DEPLOY_TARGET=cloudflare npm run build   → Workers bundle
   *   npm run build                            → Node bundle (default)
   */
  adapter:
    process.env.DEPLOY_TARGET === 'cloudflare'
      ? cloudflare({ imageService: 'passthrough' })
      : node({ mode: 'standalone' }),
  integrations: [
    react(),
    archiveStatics(),
    // MIS-269: seals the script-src hash list into _headers from the built pages.
    cspScriptHashes(),
    // The «not found» page in the language of the address (src/lib/not-found-delivery.ts).
    notFoundDelivery({ onDemand: process.env.DEPLOY_TARGET !== 'cloudflare' }),
    sitemap({
      // Rendered on demand, so the integration does not see them.
      customPages: ['', 'es/', 'ja/', 'ko/', 'pt-br/'].flatMap((locale) =>
        ['updates', 'how-it-works', 'live'].map(
          (page) => new URL(`/${locale}${page}/`, env.publicSiteUrl).href,
        ),
      ),
      // Internal pages stay out of the index (robots.txt disallows them too).
      // Internal pages and redirect stubs stay out of the index.
      filter: (page) =>
        !page.includes('/spike/') &&
        !/\/city\//.test(page) &&
        !/\/legal\/notice\/$/.test(page) &&
        // STD-044 CEL-010: a thanks page is reached by paying, never by search.
        // Both addresses send on to /back/.
        !/\/(back|support)\/thanks\//.test(page) &&
        // Saldo's old members tab only sends to the panel's Miembros now.
        !/\/saldo\/miembros\//.test(page) &&
        // The «not found» pages (one per language) answer with 404 and are no addresses to index.
        !/\/404\/$/.test(page),
    }),
  ],
  markdown: {
    // Light syntax theme: the default dark theme fails WCAG contrast on our
    // light surface background (caught by the axe gate on the docs pages,
    // retired in v0.83.0; the legal corpus is markdown too).
    shikiConfig: { theme: 'github-light' },
    processor: satteri({ hastPlugins: [externalLinksNewTab] }),
  },
  i18n: {
    locales: ['es', 'en', 'ja', 'ko', 'pt-br'],
    defaultLocale: 'en',
    routing: {
      prefixDefaultLocale: false,
    },
  },
});
