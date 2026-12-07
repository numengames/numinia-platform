/**
 * The site's languages as the chrome draws them: each one's own name (never
 * translated, an a11y convention), its short code, the order they are listed
 * in, the address of a page in another language, and which of them a
 * browser's own language tag means.
 */

import type { SupportedLocale } from '@numinia/domain';

export const LANGUAGE_NAMES: Record<SupportedLocale, string> = {
  es: 'Español',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  'pt-br': 'Português',
};

export const LANGUAGE_SHORT: Record<SupportedLocale, string> = {
  en: 'EN',
  es: 'ES',
  'pt-br': 'PT',
  ja: '日本',
  ko: '한국',
};

/** The two widest first, then the rest. */
export const LANGUAGE_ORDER: readonly SupportedLocale[] = ['en', 'es', 'pt-br', 'ja', 'ko'];

/** The same page in another language: English has no prefix. */
export function languagePath(target: SupportedLocale, basePath: string): string {
  return `${target === 'en' ? '' : `/${target}`}${basePath}`;
}

/** The site's language for a browser's tag («es-AR», «pt-PT», «fr»…): English when it is none of ours. */
export function languageOfTag(tag: string | null | undefined): SupportedLocale {
  const lower = (tag ?? '').toLowerCase();
  if (lower.startsWith('pt')) return 'pt-br';
  const short = lower.slice(0, 2);
  return short === 'es' || short === 'ja' || short === 'ko' ? short : 'en';
}
