/**
 * The words of a list's head (chrome/ListHead.astro): the columns a list of
 * rows is put in order by, in the five locales.
 */
import type { SupportedLocale } from '@numinia/domain';

export interface ListHeadWords {
  /** The group's name, for a reader that does not see it. */
  readonly label: string;
  /** A column's tooltip: «Ordenar por {c}». */
  readonly sortBy: string;
  readonly name: string;
  readonly kind: string;
  readonly place: string;
  readonly next: string;
  readonly state: string;
  readonly world: string;
  readonly owner: string;
  readonly inside: string;
  readonly date: string;
  readonly encounter: string;
  readonly community: string;
  readonly mode: string;
  /** The house's rooms: their bar's own words. */
  readonly filterLabel: string;
  readonly filterAll: string;
  readonly viewLabel: string;
  readonly viewGrid: string;
  readonly viewList: string;
  readonly withOrganization: string;
  readonly withoutOrganization: string;
}

const es: ListHeadWords = {
  label: 'Ordenar la lista',
  sortBy: 'Ordenar por {c}',
  name: 'Comunidad',
  kind: 'Qué es',
  place: 'Lugar',
  next: 'Próximo encuentro',
  state: 'Estado',
  world: 'Mundo',
  owner: 'De quién',
  inside: 'Dentro',
  date: 'Fecha',
  encounter: 'Encuentro',
  community: 'Comunidad',
  mode: 'Cómo',
  filterLabel: 'Filtro',
  filterAll: 'Todo',
  viewLabel: 'Vista',
  viewGrid: 'Cuadrícula',
  viewList: 'Lista',
  withOrganization: 'Con organización',
  withoutOrganization: 'Sin organización',
};

const en: ListHeadWords = {
  label: 'Sort the list',
  sortBy: 'Sort by {c}',
  name: 'Community',
  kind: 'What it is',
  place: 'Place',
  next: 'Next gathering',
  state: 'State',
  world: 'World',
  owner: 'Whose',
  inside: 'Inside',
  date: 'Date',
  encounter: 'Gathering',
  community: 'Community',
  mode: 'How',
  filterLabel: 'Filter',
  filterAll: 'All',
  viewLabel: 'View',
  viewGrid: 'Grid',
  viewList: 'List',
  withOrganization: 'In an organization',
  withoutOrganization: 'In no organization',
};

const ja: ListHeadWords = {
  label: 'リストの並べ替え',
  sortBy: '{c}で並べ替え',
  name: 'コミュニティ',
  kind: '種類',
  place: '場所',
  next: '次の集まり',
  state: '状態',
  world: 'ワールド',
  owner: '持ち主',
  inside: '参加中',
  date: '日付',
  encounter: '集まり',
  community: 'コミュニティ',
  mode: '形式',
  filterLabel: '絞り込み',
  filterAll: 'すべて',
  viewLabel: '表示',
  viewGrid: 'グリッド',
  viewList: 'リスト',
  withOrganization: '組織あり',
  withoutOrganization: '組織なし',
};

const ko: ListHeadWords = {
  label: '목록 정렬',
  sortBy: '{c} 기준으로 정렬',
  name: '커뮤니티',
  kind: '종류',
  place: '장소',
  next: '다음 모임',
  state: '상태',
  world: '월드',
  owner: '소유',
  inside: '접속 중',
  date: '날짜',
  encounter: '모임',
  community: '커뮤니티',
  mode: '방식',
  filterLabel: '필터',
  filterAll: '전체',
  viewLabel: '보기',
  viewGrid: '격자',
  viewList: '목록',
  withOrganization: '조직 있음',
  withoutOrganization: '조직 없음',
};

const ptBr: ListHeadWords = {
  label: 'Ordenar a lista',
  sortBy: 'Ordenar por {c}',
  name: 'Comunidade',
  kind: 'O que é',
  place: 'Lugar',
  next: 'Próximo encontro',
  state: 'Estado',
  world: 'Mundo',
  owner: 'De quem',
  inside: 'Dentro',
  date: 'Data',
  encounter: 'Encontro',
  community: 'Comunidade',
  mode: 'Como',
  filterLabel: 'Filtro',
  filterAll: 'Tudo',
  viewLabel: 'Vista',
  viewGrid: 'Grade',
  viewList: 'Lista',
  withOrganization: 'Com organização',
  withoutOrganization: 'Sem organização',
};

export const LIST_HEAD_UI: Readonly<Record<SupportedLocale, ListHeadWords>> = {
  es,
  en,
  ja,
  ko,
  'pt-br': ptBr,
};
