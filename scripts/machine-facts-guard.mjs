// Machine facts guard: no public file may carry a fleet machine's host name,
// its provider or what it costs. Those reach a browser only inside the
// protected admin API's answer (apps/store/src/lib/machines-private.ts).
//
// The values are read from that module, never copied here, and patterns back
// them up for a machine written somewhere else. Findings name the file and
// the kind of fact, never the value: this log is public.
//
//   node scripts/machine-facts-guard.mjs [built-client-directory]

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MODULE = new URL('../apps/store/src/lib/machines-private.ts', import.meta.url);
const DIST = fileURLToPath(new URL('../apps/store/dist/client', import.meta.url));
// Text only: compressed binaries match short words by chance.
const TEXT = new Set([
  '',
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.map',
  '.txt',
  '.xml',
  '.svg',
  '.md',
  '.webmanifest',
]);
/**
 * Public pages that name the provider on purpose, relative to the built directory:
 * the Numen Games archive's home lists the house's suppliers as a published record.
 */
const ALLOWED_PROVIDER = new Set([
  'es/communities/numen-games/archivo/home.md',
  ...['', 'es/', 'ja/', 'ko/', 'pt-br/'].map(
    (prefix) => `${prefix}communities/numen-games/archivo/index.html`,
  ),
]);

const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function machinePatterns() {
  const { FLEET_MACHINES, SERVER_FACTS, RENT_OFFERS, PROVIDER_NAME } = await import(MODULE.href);
  const facts = Object.values(SERVER_FACTS);
  const hosts = FLEET_MACHINES.map((machine) => machine.host);
  const names = [PROVIDER_NAME, ...facts.map((own) => own.provider)].filter(Boolean);
  const sites = [
    ...facts.map((own) => own.providerUrl),
    ...RENT_OFFERS.map((offer) => offer.source),
  ]
    .filter(Boolean)
    .map((url) => new URL(url).hostname.replace(/^(www|api)\./, ''));
  const costs = [...new Set([...facts, ...RENT_OFFERS].map((own) => own.eurMonth).filter(Boolean))];
  if (hosts.length === 0 || names.length === 0 || costs.length === 0) {
    throw new Error('the private module holds no machine facts to look for');
  }
  const amount = `(?:${costs.map((cost) => literal(cost.toFixed(2)).replace('\\.', '[.,]')).join('|')})`;
  return {
    'host name': [...hosts.map((host) => new RegExp(literal(host), 'i')), /\bvps-[0-9a-f]{6,}\b/i],
    provider: [
      ...[...new Set(names)].map((name) => new RegExp(`\\b${literal(name)}\\b`)),
      ...[...new Set(sites)].map((site) => new RegExp(literal(site), 'i')),
      /ovhcloud|\.vps\.ovh\./i,
    ],
    cost: [
      new RegExp(
        `eurMonth["']?\\s*[:=]\\s*["']?(?:${costs.map((c) => literal(String(c))).join('|')})(?![0-9])`,
      ),
      new RegExp(`(?<![0-9.,])${amount}(?:\\s|&nbsp;)*(?:€|EUR\\b)`),
      new RegExp(`(?:€|\\bEUR)(?:\\s|&nbsp;)*${amount}(?![0-9])`),
    ],
  };
}

function filesUnder(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

export async function findMachineFacts(directory) {
  const patterns = await machinePatterns();
  const files = filesUnder(directory).filter((path) => TEXT.has(extname(path).toLowerCase()));
  if (files.length === 0) throw new Error(`no built files under ${directory}: build first`);
  const findings = [];
  for (const path of files) {
    const file = relative(directory, path);
    // Inline fonts and images are noise, not words.
    const text = readFileSync(path, 'utf8').replace(/;base64,[A-Za-z0-9+/=]+/g, '');
    const kinds = Object.entries(patterns)
      .filter(([kind]) => !(kind === 'provider' && ALLOWED_PROVIDER.has(file)))
      .filter(([, list]) => list.some((pattern) => pattern.test(text)))
      .map(([kind]) => kind);
    if (kinds.length > 0) findings.push({ file, kinds });
  }
  return { findings, scanned: files.length };
}

if (
  process.argv[1] === fileURLToPath(import.meta.url) &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const { findings, scanned } = await findMachineFacts(process.argv[2] ?? DIST);
    for (const { file, kinds } of findings) {
      process.stderr.write(`machine facts (${kinds.join(', ')}) in a public file: ${file}\n`);
    }
    if (findings.length > 0) process.exit(1);
    process.stdout.write(`machine facts guard: ${scanned} public files clean\n`);
  } catch (error) {
    process.stderr.write(`machine facts guard could not run: ${error.message}\n`);
    process.exit(1);
  }
}
