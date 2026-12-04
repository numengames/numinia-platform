// Astro integration: serves a transplanted archive's static files (numinia.org
// moved into the platform — apps/store/src/lib/archive-site.ts says how).
//
// For each community with a transplant (`manifest.json` in
// apps/store/.lore/archive-reader/<id>/ or, hermetically, in
// apps/store/fixtures/archive-reader/<id>/) it puts, in dev and in the build:
//
//   /archivo-assets/<id>/<file>             ← <transplant>/assets/<file>
//   /archivo-assets/<id>/suma/<name>.css    ← the archive's stylesheets, scoped (archive-css.ts)
//   /es/communities/<id>/archivo/<x>.md     ← <transplant>/md/<x>.md  (every page's text twin)
//
// Dev answers from a middleware; the build copies the files into the output
// (static assets: the Worker never carries them). The fetched archive wins
// over the snapshot unless DATA_SOURCE=fixture asks for the snapshot alone
// (CODEX_SOURCE=lore overrides that), the same rule the pages follow
// (src/lib/community-archive.ts archiveFixtureForced).

import { Buffer } from 'node:buffer';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scopeCss } from '../apps/store/src/lib/archive-css';
import { MAIN_ID, SCOPE, patchScript, scopedName } from '../apps/store/src/lib/archive-names';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.zip': 'application/zip',
  '.wasm': 'application/wasm',
  '.pf_meta': 'application/octet-stream',
};

function* filesUnder(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* filesUnder(path);
    else yield path;
  }
}

/** community id → the folder of its transplant (the fetched one, else the snapshot). */
export function transplantDirs(storeDir, env = process.env) {
  const snapshotOnly = env.DATA_SOURCE === 'fixture' && env.CODEX_SOURCE !== 'lore';
  const found = new Map();
  for (const base of snapshotOnly ? ['fixtures'] : ['.lore', 'fixtures']) {
    const root = join(storeDir, base, 'archive-reader');
    if (!existsSync(root)) continue;
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      const dir = join(root, entry.name);
      if (entry.isDirectory() && !found.has(entry.name) && existsSync(join(dir, 'manifest.json'))) {
        found.set(entry.name, dir);
      }
    }
  }
  return found;
}

/** What one community serves: served path → how to read it (bytes). */
export function servedFiles(community, dir) {
  const served = new Map();
  const scope = (css) =>
    scopeCss(css, { scope: `.${SCOPE}`, main: MAIN_ID, assetBase: `/archivo-assets/${community}` });
  const assets = join(dir, 'assets');
  if (existsSync(assets)) {
    for (const file of filesUnder(assets)) {
      const rel = file
        .slice(assets.length + 1)
        .split(sep)
        .join('/');
      const url = `/archivo-assets/${community}/${rel}`;
      served.set(url, () => readFileSync(file));
      if (rel.startsWith('_astro/') && rel.endsWith('.js')) {
        served.set(url, () => Buffer.from(patchScript(readFileSync(file, 'utf8'))));
      }
      if (rel.startsWith('_astro/') && rel.endsWith('.css')) {
        served.set(`/archivo-assets/${community}/suma/${scopedName(rel)}`, () =>
          Buffer.from(scope(readFileSync(file, 'utf8'))),
        );
        served.delete(url);
      }
    }
  }
  const styles = join(dir, 'styles');
  if (existsSync(styles)) {
    for (const file of filesUnder(styles)) {
      const name = file
        .slice(styles.length + 1)
        .split(sep)
        .join('/');
      served.set(`/archivo-assets/${community}/suma/${scopedName(`styles/${name}`)}`, () =>
        Buffer.from(scope(readFileSync(file, 'utf8'))),
      );
    }
  }
  const md = join(dir, 'md');
  if (existsSync(md)) {
    for (const file of filesUnder(md)) {
      const rel = file
        .slice(md.length + 1)
        .split(sep)
        .join('/');
      served.set(`/es/communities/${community}/archivo/${rel}`, () => readFileSync(file));
    }
  }
  return served;
}

export function archiveStatics() {
  let storeDir = '';
  let all;
  const served = () => {
    if (all === undefined) {
      all = new Map();
      for (const [community, dir] of transplantDirs(storeDir)) {
        for (const [url, read] of servedFiles(community, dir)) all.set(url, read);
      }
    }
    return all;
  };
  return {
    name: 'archive-statics',
    hooks: {
      'astro:config:setup': ({ config }) => {
        storeDir = fileURLToPath(config.root);
      },
      'astro:server:setup': ({ server }) => {
        const cache = new Map();
        server.middlewares.use((req, res, next) => {
          const url = (req.url ?? '').split('?')[0] ?? '';
          let path;
          try {
            path = decodeURIComponent(url);
          } catch {
            return next();
          }
          if (
            !path.startsWith('/archivo-assets/') &&
            !/^\/es\/communities\/[^/]+\/archivo\/.+\.md$/.test(path)
          ) {
            return next();
          }
          const read = served().get(path) ?? served().get(`${path.replace(/\/$/, '')}/index.html`);
          if (read === undefined) return next();
          let body = cache.get(path);
          if (body === undefined) {
            body = read();
            cache.set(path, body);
          }
          res.setHeader('Content-Type', TYPES[extname(path)] ?? 'application/octet-stream');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(body);
        });
        server.watcher.on('change', () => {
          all = undefined;
          cache.clear();
        });
      },
      'astro:build:done': ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        let count = 0;
        let bytes = 0;
        for (const [url, read] of served()) {
          const target = resolve(out, `.${url}`);
          if (!target.startsWith(resolve(out) + sep)) continue;
          mkdirSync(dirname(target), { recursive: true });
          const body = read();
          writeFileSync(target, body);
          count += 1;
          bytes += body.length;
        }
        logger.info(
          `${count} archive files (${(bytes / 1e6).toFixed(1)} MB) copied into the output`,
        );
      },
    },
  };
}
