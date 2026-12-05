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
};

export const LIST_HEAD_UI: Readonly<Record<SupportedLocale, ListHeadWords>> = {
  es,
  en,
  ja,
  ko,
  'pt-br': ptBr,
};
