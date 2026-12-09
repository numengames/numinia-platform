/**
 * The words of the platform's one card (chrome/Card.astro): what the thing
 * is, said in its first line.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface CardMessages {
  readonly encounter: string;
  readonly world: string;
}

export const CARD_UI: Readonly<Record<SupportedLocale, CardMessages>> = {
  en: { encounter: 'Encounter', world: 'World' },
  es: { encounter: 'Encuentro', world: 'Mundo' },
  ja: { encounter: '集まり', world: 'ワールド' },
  ko: { encounter: '모임', world: '월드' },
  'pt-br': { encounter: 'Encontro', world: 'Mundo' },
};
