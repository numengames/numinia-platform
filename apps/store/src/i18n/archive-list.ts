/** The words of a community's one-list archive. */
import type { SupportedLocale } from '@numinia/domain';

type Key =
  | 'title'
  | 'phrase'
  | 'search'
  | 'searchLabel'
  | 'kind'
  | 'state'
  | 'seen'
  | 'doc'
  | 'book'
  | 'decision'
  | 'mission'
  | 'current'
  | 'draft'
  | 'todo'
  | 'doing'
  | 'review'
  | 'done'
  | 'hold'
  | 'old'
  | 'everyone'
  | 'chapters'
  | 'empty'
  | 'cover';

export const ARCHIVE_LIST_UI: Readonly<Record<SupportedLocale, Readonly<Record<Key, string>>>> = {
  es: {
    title: 'Archivo',
    phrase: 'Lee lo que la comunidad ha escrito y decidido.',
    search: 'Buscar…',
    searchLabel: 'Buscar en el archivo',
    kind: 'Qué es',
    state: 'Estado',
    seen: 'Se ve',
    doc: 'Documento',
    book: 'Libro',
    decision: 'Decisión',
    mission: 'Misión',
    current: 'En vigor',
    draft: 'Borrador',
    todo: 'Por hacer',
    doing: 'En curso',
    review: 'En revisión',
    done: 'Hecho',
    hold: 'En pausa',
    old: 'Anterior',
    everyone: 'Todo el mundo',
    chapters: '{n} capítulos',
    empty: 'Esta comunidad todavía no ha escrito nada.',
    cover: 'Volver a la portada',
  },
  en: {
    title: 'Archive',
    phrase: 'Read what the community has written and decided.',
    search: 'Search…',
    searchLabel: 'Search the archive',
    kind: 'What it is',
    state: 'State',
    seen: 'Visible to',
    doc: 'Document',
    book: 'Book',
    decision: 'Decision',
    mission: 'Mission',
    current: 'In force',
    draft: 'Draft',
    todo: 'To do',
    doing: 'Under way',
    review: 'In review',
    done: 'Done',
    hold: 'On hold',
    old: 'Earlier',
    everyone: 'Everyone',
    chapters: '{n} chapters',
    empty: 'This community has not written anything yet.',
    cover: 'Back to the cover',
  },
  ja: {
    title: 'アーカイブ',
    phrase: 'コミュニティが書き、決めたことを読めます。',
    search: '検索…',
    searchLabel: 'アーカイブを検索',
    kind: '種類',
    state: '状態',
    seen: '公開範囲',
    doc: '文書',
    book: '本',
    decision: '決定',
    mission: 'ミッション',
    current: '有効',
    draft: '下書き',
    todo: '未着手',
    doing: '進行中',
    review: 'レビュー中',
    done: '完了',
    hold: '保留',
    old: '以前',
    everyone: '全員',
    chapters: '{n} 章',
    empty: 'このコミュニティはまだ何も書いていません。',
    cover: '表紙に戻る',
  },
  ko: {
    title: '아카이브',
    phrase: '커뮤니티가 쓰고 결정한 것을 읽어 보세요.',
    search: '검색…',
    searchLabel: '아카이브 검색',
    kind: '종류',
    state: '상태',
    seen: '공개 범위',
    doc: '문서',
    book: '책',
    decision: '결정',
    mission: '미션',
    current: '시행 중',
    draft: '초안',
    todo: '할 일',
    doing: '진행 중',
    review: '검토 중',
    done: '완료',
    hold: '보류',
    old: '이전',
    everyone: '모두',
    chapters: '{n}장',
    empty: '이 커뮤니티는 아직 아무것도 쓰지 않았습니다.',
    cover: '표지로 돌아가기',
  },
  'pt-br': {
    title: 'Arquivo',
    phrase: 'Leia o que a comunidade escreveu e decidiu.',
    search: 'Buscar…',
    searchLabel: 'Buscar no arquivo',
    kind: 'O que é',
    state: 'Estado',
    seen: 'Quem vê',
    doc: 'Documento',
    book: 'Livro',
    decision: 'Decisão',
    mission: 'Missão',
    current: 'Em vigor',
    draft: 'Rascunho',
    todo: 'A fazer',
    doing: 'Em andamento',
    review: 'Em revisão',
    done: 'Feito',
    hold: 'Em pausa',
    old: 'Anterior',
    everyone: 'Todo mundo',
    chapters: '{n} capítulos',
    empty: 'Esta comunidade ainda não escreveu nada.',
    cover: 'Voltar à capa',
  },
};
