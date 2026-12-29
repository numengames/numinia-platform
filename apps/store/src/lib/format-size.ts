/**
 * Size formatting utilities — pure functions for displaying file sizes.
 *
 * These functions are used by both server-side code and test code, so they
 * must not import anything that requires environment validation.
 */

const NUMBER_LOCALE: Record<string, string> = {
  es: 'es-ES',
  en: 'en-GB',
  ja: 'ja-JP',
  ko: 'ko-KR',
  'pt-br': 'pt-BR',
};

/** A file size as a reader says it: "196 KB", "8,9 MB". */
export function sizeText(bytes: number, locale: string): string {
  const format = new Intl.NumberFormat(NUMBER_LOCALE[locale] ?? 'en-GB', {
    maximumFractionDigits: 1,
  });
  if (bytes < 1_048_576) return `${format.format(Math.max(1, Math.round(bytes / 1024)))} KB`;
  return `${format.format(Math.round((bytes / 1_048_576) * 10) / 10)} MB`;
}
