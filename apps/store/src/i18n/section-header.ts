/**
 * The words of the section head (chrome/SectionHeader.astro), «Cabecera de sección V1».
 * The phrase under each section is at most 11 words, with no frame: the
 * head rejects longer copy except the approved Your communities introductions.
 */
import type { SupportedLocale } from '@numinia/domain';

export interface SectionHeaderWords {
  /** The section's phrase (Alegreya, at most 11 words). */
  readonly communities: string;
  readonly yourCommunities: string;
  /** Screen-reader and tooltip text of the left hologram. */
  readonly sectionHint: string;
  readonly sectionsLabel: string;
  /** The right sphere: what a swipe and a press do. */
  readonly orbHint: string;
  readonly sortLabel: string;
  readonly sortDownLabel: string;
  readonly filterShort: string;
  /** The search box's placeholder in the bar: short, so it reads at 360 px. The full label stays on the box. */
  readonly searchShort: string;
}

const ES: SectionHeaderWords = {
  communities: 'Explora las comunidades, sus encuentros y sus mundos. Únete cuando quieras.',
  yourCommunities: 'Cuida tus comunidades y sus espacios, disfruta de sus eventos y de sus gentes.',
  sectionHint: 'Desliza para cambiar de sección o pulsa para elegir',
  sectionsLabel: 'Secciones de la ciudad',
  orbHint: 'Desliza para descubrir otra o pulsa para abrir',
  sortLabel: 'Ordenar por nombre',
  sortDownLabel: 'Ordenar por nombre, de la Z a la A',
  filterShort: 'Filtro',
  searchShort: 'Buscar',
};

const EN: SectionHeaderWords = {
  communities: 'Explore the communities, their gatherings and worlds. Join whenever you like.',
  yourCommunities: 'Care for your communities and their spaces. Enjoy their events and people.',
  sectionHint: 'Swipe to change section or press to choose',
  sectionsLabel: 'Sections of the city',
  orbHint: 'Swipe to discover another or press to open',
  sortLabel: 'Sort by name',
  sortDownLabel: 'Sort by name, Z to A',
  filterShort: 'Filter',
  searchShort: 'Search',
};

const PT: SectionHeaderWords = {
  ...EN,
  communities: 'Explore as comunidades, seus encontros e seus mundos. Entre quando quiser.',
  yourCommunities:
    'Cuide das suas comunidades e dos espaços delas. Aproveite os eventos e a companhia das pessoas.',
  sectionHint: 'Deslize para mudar de seção ou pressione para escolher',
  sectionsLabel: 'Seções da cidade',
  orbHint: 'Deslize para descobrir outra ou pressione para abrir',
  sortLabel: 'Ordenar por nome',
  sortDownLabel: 'Ordenar por nome, de Z a A',
  filterShort: 'Filtro',
  searchShort: 'Buscar',
};

const JA: SectionHeaderWords = {
  communities: 'コミュニティとその集まりやワールドを探そう。参加はいつでも。',
  yourCommunities: 'あなたのコミュニティと居場所を大切に。集まりと仲間を楽しもう。',
  sectionHint: 'スワイプでセクションを切り替え、押して選択',
  sectionsLabel: '街のセクション',
  orbHint: 'スワイプで別のものを見つけ、押して開く',
  sortLabel: '名前で並び替え',
  sortDownLabel: '名前で並び替え（Zから）',
  filterShort: '絞り込み',
  searchShort: '検索',
};

const KO: SectionHeaderWords = {
  communities: '커뮤니티와 모임, 월드를 둘러보고 언제든 함께하세요.',
  yourCommunities: '내 커뮤니티와 공간을 가꾸고, 모임과 사람들을 즐기세요.',
  sectionHint: '밀어서 섹션을 바꾸거나 눌러서 선택',
  sectionsLabel: '도시의 섹션',
  orbHint: '밀어서 다른 곳을 발견하거나 눌러서 열기',
  sortLabel: '이름순 정렬',
  sortDownLabel: '이름 역순 정렬',
  filterShort: '필터',
  searchShort: '검색',
};

export const SECTION_HEADER_UI: Record<SupportedLocale, SectionHeaderWords> = {
  es: ES,
  en: EN,
  'pt-br': PT,
  ja: JA,
  ko: KO,
};

/** Default section header word limit. */
export const PHRASE_MAX_WORDS = 11;

export function fitsHeader(locale: SupportedLocale, metric: string, phrase: string): boolean {
  return (
    wordsOf(phrase).length <= PHRASE_MAX_WORDS ||
    (metric === 'belong-head' && phrase === SECTION_HEADER_UI[locale].yourCommunities)
  );
}

/** The words of a phrase, as a reader counts them. */
export function wordsOf(phrase: string): string[] {
  return phrase
    .trim()
    .split(/\s+/)
    .filter((word) => word !== '');
}
