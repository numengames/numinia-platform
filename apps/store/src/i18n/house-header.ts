/**
 * The phrase under the shared section head in the platform's rooms (components/lap/HouseHeader.astro).
 * One short phrase a room, at most 11 words (the head throws at build when longer), no figures and
 * no repeat of the room's name. Spanish, English, Brazilian Portuguese, Japanese and Korean.
 */
import type { SupportedLocale } from '@numinia/domain';

/** The ids of the house's rooms, as lib/place-menu.ts names them. */
export const HOUSE_ROOMS = [
  'house-lab',
  'house-assets',
  'house-prices',
  'house-servers',
  'house-census',
  'house-settings',
] as const;
export type HouseRoom = (typeof HOUSE_ROOMS)[number];

/** The head's words in the platform's rooms. */
export interface HouseHeaderWords {
  readonly phrase: Readonly<Record<HouseRoom, string>>;
}

const ES: HouseHeaderWords = {
  phrase: {
    'house-lab': 'El motor y la plataforma se prueban aquí antes de salir.',
    'house-assets': 'Todo lo que la ciudad custodia: formato, categoría y capas.',
    'house-prices': 'Lo que cuesta cada mundo y la tarifa de la caja.',
    'house-servers': 'Las máquinas de la ciudad y los mundos que viven dentro.',
    'house-census': 'El registro público de rangos: quién es quién en la ciudad.',
    'house-settings': 'Las piezas de la plataforma entera, no las de una comunidad.',
  },
};

const EN: HouseHeaderWords = {
  phrase: {
    'house-lab': 'The engine and the platform are tried here before they ship.',
    'house-assets': 'Everything the city keeps: format, category and layers.',
    'house-prices': 'What each world costs and the tariff the till charges.',
    'house-servers': "The city's machines, and the worlds living inside each.",
    'house-census': 'The public register of ranks: who is who in the city.',
    'house-settings': "The pieces of the whole platform, not one community's.",
  },
};

const PT: HouseHeaderWords = {
  phrase: {
    'house-lab': 'O motor e a plataforma são testados aqui antes de seguir.',
    'house-assets': 'Tudo o que a cidade guarda: formato, categoria e camadas.',
    'house-prices': 'Quanto custa cada mundo e a tarifa cobrada pela caixa.',
    'house-servers': 'As máquinas da cidade e os mundos que vivem dentro delas.',
    'house-census': 'O registro público de postos: quem é quem na cidade.',
    'house-settings': 'As peças da plataforma inteira, não de uma comunidade.',
  },
};

const JA: HouseHeaderWords = {
  phrase: {
    'house-lab': 'エンジンとプラットフォームは、公開の前にここで試します。',
    'house-assets': '都市が預かるものすべて。形式、分類、層ごとに。',
    'house-prices': 'ワールドごとの費用と、レジが請求する料金表。',
    'house-servers': '都市のマシンと、その中で動くワールド。',
    'house-census': 'ランクの公開名簿。都市で誰が誰かを確かめます。',
    'house-settings': 'コミュニティ単位ではなく、プラットフォーム全体の設定です。',
  },
};

const KO: HouseHeaderWords = {
  phrase: {
    'house-lab': '엔진과 플랫폼은 공개하기 전에 여기서 시험합니다.',
    'house-assets': '도시가 보관하는 모든 것: 형식, 분류, 계층.',
    'house-prices': '월드별 비용과 계산대가 청구하는 요금표.',
    'house-servers': '도시의 기계와 그 안에서 움직이는 월드.',
    'house-census': '등급의 공개 명부: 도시에서 누가 누구인지.',
    'house-settings': '커뮤니티가 아닌 플랫폼 전체의 설정입니다.',
  },
};

export const HOUSE_HEADER_UI: Record<SupportedLocale, HouseHeaderWords> = {
  es: ES,
  en: EN,
  'pt-br': PT,
  ja: JA,
  ko: KO,
};
