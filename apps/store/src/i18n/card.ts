/**
 * The words of the platform's one card (chrome/Card.astro): what the thing
 * is, said in its first line.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface CardMessages {
  readonly encounter: string;
  readonly world: string;
  readonly server: string;
}

export const CARD_UI: Readonly<Record<SupportedLocale, CardMessages>> = {
  en: { encounter: 'Encounter', world: 'World', server: 'Server' },
  es: { encounter: 'Encuentro', world: 'Mundo', server: 'Servidor' },
  ja: { encounter: '集まり', world: 'ワールド', server: 'サーバー' },
  ko: { encounter: '모임', world: '월드', server: '서버' },
  'pt-br': { encounter: 'Encontro', world: 'Mundo', server: 'Servidor' },
};
