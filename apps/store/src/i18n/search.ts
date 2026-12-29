/**
 * The search dialog's words. An unknown locale reads English.
 */

import type { SearchKind } from '../lib/search';

export interface SearchWords {
  readonly title: string;
  readonly placeholder: string;
  readonly hint: string;
  readonly none: string;
  readonly failed: string;
  /** «{n} results»: spoken when the list changes (a polite status of its own). */
  readonly found: string;
  readonly foundOne: string;
  readonly close: string;
  readonly keys: string;
  readonly kinds: Readonly<Record<SearchKind, string>>;
}

const ES: SearchWords = {
  title: 'Buscar en la ciudad',
  placeholder: 'Comunidades, encuentros, mundos…',
  hint: 'Escribe para buscar comunidades, encuentros, mundos y pantallas.',
  none: 'Nada con ese nombre.',
  failed: 'No se ha podido leer la ciudad. Prueba otra vez.',
  found: '{n} resultados',
  foundOne: '1 resultado',
  close: 'Cerrar',
  keys: '↑ ↓ para moverte · Intro para abrir · Esc para cerrar',
  kinds: { community: 'Comunidades', encounter: 'Encuentros', world: 'Mundos', page: 'Pantallas' },
};

const EN: SearchWords = {
  title: 'Search the city',
  placeholder: 'Communities, encounters, worlds…',
  hint: 'Type to search communities, encounters, worlds and screens.',
  none: 'Nothing by that name.',
  failed: 'The city could not be read. Try again.',
  found: '{n} results',
  foundOne: '1 result',
  close: 'Close',
  keys: '↑ ↓ to move · Enter to open · Esc to close',
  kinds: { community: 'Communities', encounter: 'Encounters', world: 'Worlds', page: 'Screens' },
};

const JA: SearchWords = {
  title: '街を検索',
  placeholder: 'コミュニティ、集まり、ワールド…',
  hint: '入力して、コミュニティ、集まり、ワールド、画面を検索します。',
  none: 'その名前のものはありません。',
  failed: '街の情報を読み込めませんでした。もう一度お試しください。',
  found: '{n}件の結果',
  foundOne: '1件の結果',
  close: '閉じる',
  keys: '↑ ↓ で移動 · Enter で開く · Esc で閉じる',
  kinds: { community: 'コミュニティ', encounter: '集まり', world: 'ワールド', page: '画面' },
};

const KO: SearchWords = {
  title: '도시에서 검색',
  placeholder: '커뮤니티, 모임, 월드…',
  hint: '입력해서 커뮤니티, 모임, 월드, 화면을 검색하세요.',
  none: '해당 이름의 항목이 없습니다.',
  failed: '도시 정보를 읽지 못했습니다. 다시 시도해 주세요.',
  found: '결과 {n}개',
  foundOne: '결과 1개',
  close: '닫기',
  keys: '↑ ↓ 이동 · Enter 열기 · Esc 닫기',
  kinds: { community: '커뮤니티', encounter: '모임', world: '월드', page: '화면' },
};

const PT: SearchWords = {
  title: 'Buscar na cidade',
  placeholder: 'Comunidades, encontros, mundos…',
  hint: 'Digite para buscar comunidades, encontros, mundos e telas.',
  none: 'Nada com esse nome.',
  failed: 'Não foi possível ler a cidade. Tente de novo.',
  found: '{n} resultados',
  foundOne: '1 resultado',
  close: 'Fechar',
  keys: '↑ ↓ para mover · Enter para abrir · Esc para fechar',
  kinds: { community: 'Comunidades', encounter: 'Encontros', world: 'Mundos', page: 'Telas' },
};

const BY_LOCALE: Readonly<Record<string, SearchWords>> = { es: ES, ja: JA, ko: KO, 'pt-br': PT };

export function searchWords(locale: string): SearchWords {
  return BY_LOCALE[locale] ?? EN;
}
