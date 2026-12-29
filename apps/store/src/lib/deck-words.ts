import { isSupportedLocale, type SupportedLocale } from '@numinia/domain';
import { DECK_UI, type DeckWords } from '../i18n/deck';

/** The sentences a card filled in the browser has to write again. */
export type CardSentences = Pick<DeckWords, 'front' | 'back' | 'open' | 'type'>;

/** The language a card speaks: the one its caller asks for, else the page's, else English. */
export function deckLocale(asked: string | undefined, page: string | undefined): SupportedLocale {
  for (const locale of [asked, page]) {
    if (locale !== undefined && isSupportedLocale(locale)) return locale;
  }
  return 'en';
}

/** Fills `{key}` marks. A replacer function, so `$` in a name stays as written. */
export function deckSay(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return template.replace(/\{(\w+)\}/g, (mark: string, key: string) => String(values[key] ?? mark));
}

/** A drawing with its text alternative in the given language. */
export function artIn(key: string, markup: string, locale: SupportedLocale): string {
  const label = DECK_UI[locale].art[key];
  return label === undefined
    ? markup
    : markup.replace(/aria-label="[^"]*"/, () => `aria-label="${label}"`);
}

/** The sentences the server left on the card inside `root`. */
function sentences(root: ParentNode): CardSentences | undefined {
  const raw = root.querySelector('[data-bj-words]')?.getAttribute('data-bj-words');
  return raw ? (JSON.parse(raw) as CardSentences) : undefined;
}

/** Writes a new name into the labels of the card inside `root`. */
export function nameCard(root: ParentNode, name: string): void {
  const words = sentences(root);
  if (!words) return;
  const label = (selector: string, template: string): void => {
    root.querySelector(selector)?.setAttribute('aria-label', deckSay(template, { name }));
  };
  label('.bj-anverso', words.front);
  label('.bj-reverso', words.back);
  label('.bj-anverso .bj-nombre', words.open);
}

/** Writes a new kind into the label and the help of the card's type mark. */
export function typeCard(root: ParentNode, kind: string): void {
  const words = sentences(root);
  if (!words) return;
  const mark = root.querySelector('.bj-anverso .bj-tipo');
  const text = deckSay(words.type, { kind });
  mark?.setAttribute('aria-label', text);
  mark?.setAttribute('data-bj-ayuda', text);
}
