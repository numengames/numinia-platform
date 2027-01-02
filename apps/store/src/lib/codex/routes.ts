/**
 * Route resolution for /lap/codex/[chapter] (D8). Redirects can only be
 * issued by the PAGE component in Astro, so the decision lives here and
 * every locale page applies it in one line.
 */
import { GLOSSARY_SLUG } from '../../components/lap/codex/codex-book.js';
import { identityOf } from '../../components/lap/codex/identidades.js';
import { loadCodex, type CodexLang } from './source.js';

export type CodexRoute =
  | { readonly kind: 'chapter'; readonly slug: string }
  | { readonly kind: 'redirect'; readonly to: string; readonly permanent: boolean };

export function resolveCodexRoute(slug: string, prefix: string, lang: CodexLang): CodexRoute {
  const { chapters } = loadCodex(lang);
  // Legacy reader ids (capitulo-N) keep resolving: URLs are promises.
  const legacy = /^capitulo-(\d)$/.exec(slug);
  if (legacy) {
    const target = chapters.find((entry) => entry.number === Number(legacy[1]));
    if (target) {
      return { kind: 'redirect', to: `${prefix}/lap/codex/${target.slug}/`, permanent: true };
    }
  }
  if (!chapters.some((entry) => entry.slug === slug)) {
    // A slug of the other edition (e.g. /lap/codex/bienvenidos-a-numinia/,
    // shared before the English manual) lands on the same chapter here.
    const other = loadCodex(lang === 'es' ? 'en' : 'es').chapters;
    const index = other.findIndex((entry) => entry.slug === slug);
    const target = index >= 0 ? chapters[index] : undefined;
    if (target) {
      return { kind: 'redirect', to: `${prefix}/lap/codex/${target.slug}/`, permanent: true };
    }
    return { kind: 'redirect', to: `${prefix}/lap/codex/`, permanent: false };
  }
  return { kind: 'chapter', slug };
}

/** What the reading address shows: identities and the glossary live beside the chapters. */
export type CodexPageRoute =
  | CodexRoute
  | { readonly kind: 'identity'; readonly id: string }
  | { readonly kind: 'glossary' }
  | { readonly kind: 'missing' };

/** Pages folded into the list: the same thing, with a filter on. */
const FOLDED = new Map([['identities', '?filter=identity']]);

export function resolveCodexPage(slug: string, prefix: string, lang: CodexLang): CodexPageRoute {
  const filter = FOLDED.get(slug);
  // Temporary, so no browser remembers it.
  if (filter) return { kind: 'redirect', to: `${prefix}/lap/codex/${filter}`, permanent: false };
  if (slug === GLOSSARY_SLUG) return { kind: 'glossary' };
  if (identityOf(slug)) return { kind: 'identity', id: slug };
  const route = resolveCodexRoute(slug, prefix, lang);
  // The only temporary redirect is the one for an address that does not exist.
  return route.kind === 'redirect' && !route.permanent ? { kind: 'missing' } : route;
}
