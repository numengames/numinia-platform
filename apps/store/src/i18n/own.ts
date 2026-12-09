/**
 * The words of «Todas | Tuyas» (chrome/OwnSwitch.astro): the same list of
 * communities, worlds or encounters, all of them or only yours, and the mark
 * a thing of yours carries inside the list — in the five locales.
 */
import type { SupportedLocale } from '@numinia/domain';

export interface OwnWords {
  /** The switch's name, for a reader that does not see it. */
  readonly switchLabel: string;
  readonly allCommunities: string;
  readonly mineCommunities: string;
  /** Worlds and encounters are masculine in most of the five languages. */
  readonly allThings: string;
  readonly mineThings: string;
  /** The panel's door on a community you lead. */
  readonly manage: string;
  /** The mark on a world of yours. */
  readonly yoursMark: string;
  /** The mark on an encounter you go to. */
  readonly goingMark: string;
  readonly emptyCommunities: string;
  readonly seeAllCommunities: string;
  readonly openOne: string;
}

const es: OwnWords = {
  switchLabel: 'Cuáles ver',
  allCommunities: 'Todas',
  mineCommunities: 'Tuyas',
  allThings: 'Todos',
  mineThings: 'Tuyos',
  manage: 'Gestionar',
  yoursMark: 'Tuyo',
  goingMark: 'Voy',
  emptyCommunities: 'Todavía no tienes ninguna comunidad.',
  seeAllCommunities: 'Ver todas',
  openOne: 'Abrir una',
};

const en: OwnWords = {
  switchLabel: 'Which to see',
  allCommunities: 'All',
  mineCommunities: 'Yours',
  allThings: 'All',
  mineThings: 'Yours',
  manage: 'Manage',
  yoursMark: 'Yours',
  goingMark: 'Going',
  emptyCommunities: 'You have no community yet.',
  seeAllCommunities: 'See all',
  openOne: 'Open one',
};

const ja: OwnWords = {
  switchLabel: '表示する範囲',
  allCommunities: 'すべて',
  mineCommunities: 'あなたの',
  allThings: 'すべて',
  mineThings: 'あなたの',
  manage: '管理',
  yoursMark: 'あなたの',
  goingMark: '参加予定',
  emptyCommunities: 'まだコミュニティがありません。',
  seeAllCommunities: 'すべて見る',
  openOne: '開設する',
};

const ko: OwnWords = {
  switchLabel: '표시 범위',
  allCommunities: '전체',
  mineCommunities: '내 것',
  allThings: '전체',
  mineThings: '내 것',
  manage: '관리',
  yoursMark: '내 것',
  goingMark: '참석',
  emptyCommunities: '아직 커뮤니티가 없습니다.',
  seeAllCommunities: '전체 보기',
  openOne: '새로 열기',
};

const ptBr: OwnWords = {
  switchLabel: 'Quais ver',
  allCommunities: 'Todas',
  mineCommunities: 'Suas',
  allThings: 'Todos',
  mineThings: 'Seus',
  manage: 'Gerenciar',
  yoursMark: 'Seu',
  goingMark: 'Eu vou',
  emptyCommunities: 'Você ainda não tem nenhuma comunidade.',
  seeAllCommunities: 'Ver todas',
  openOne: 'Abrir uma',
};

export const OWN_UI: Readonly<Record<SupportedLocale, OwnWords>> = {
  es,
  en,
  ja,
  ko,
  'pt-br': ptBr,
};
