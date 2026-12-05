/**
 * The words of the platform's one card (chrome/Card.astro): what the thing
 * is, said in its first line. A kind is added here when a list draws it.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface CardMessages {
  readonly world: string;
}

export const CARD_UI: Readonly<Record<SupportedLocale, CardMessages>> = {
  en: { world: 'World' },
  es: { world: 'Mundo' },
  ja: { world: 'ワールド' },
  ko: { world: '월드' },
  'pt-br': { world: 'Mundo' },
};
