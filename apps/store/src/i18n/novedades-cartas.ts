import type { SupportedLocale } from '@numinia/domain';

interface Words {
  readonly phrase: string;
  readonly search: string;
  readonly latest: string;
  readonly name: string;
  readonly what: string;
  readonly date: string;
  readonly version: string;
  readonly soon: string;
  readonly noDate: string;
  readonly read: string;
  readonly more: string;
  readonly record: string;
  readonly detail: string;
  readonly empty: string;
  readonly home: string;
}

export const UPDATE_CARDS: Record<SupportedLocale, Words> = {
  en: {
    phrase: 'What has changed in Numinia.',
    search: 'Search a change',
    latest: 'See the latest',
    name: 'Change',
    what: 'What it is',
    date: 'Date',
    version: 'Version',
    soon: 'Coming soon',
    noDate: 'No date',
    read: 'Read',
    more: 'See more',
    record: 'Technical record',
    detail: 'See the technical detail',
    empty: 'There are no changes to show.',
    home: 'Back to Now',
  },
  es: {
    phrase: 'Lo que ha cambiado en Numinia.',
    search: 'Busca un cambio',
    latest: 'Ver lo último',
    name: 'Cambio',
    what: 'Qué es',
    date: 'Fecha',
    version: 'Versión',
    soon: 'Próximamente',
    noDate: 'Sin fecha',
    read: 'Leer',
    more: 'Ver más',
    record: 'Registro técnico',
    detail: 'Ver el detalle técnico',
    empty: 'No hay cambios que enseñar.',
    home: 'Volver a Ahora',
  },
  ja: {
    phrase: 'Numiniaで変わったこと。',
    search: '変更を検索',
    latest: '最新を見る',
    name: '変更',
    what: '種類',
    date: '日付',
    version: 'バージョン',
    soon: '近日公開',
    noDate: '日付未定',
    read: '読む',
    more: 'もっと見る',
    record: '技術記録',
    detail: '技術的な詳細を見る',
    empty: '表示する変更はありません。',
    home: '「今」に戻る',
  },
  ko: {
    phrase: 'Numinia에서 달라진 것.',
    search: '변경 검색',
    latest: '최신 보기',
    name: '변경',
    what: '종류',
    date: '날짜',
    version: '버전',
    soon: '곧 제공',
    noDate: '날짜 미정',
    read: '읽기',
    more: '더 보기',
    record: '기술 기록',
    detail: '기술 세부 정보 보기',
    empty: '보여 줄 변경이 없습니다.',
    home: '지금으로 돌아가기',
  },
  'pt-br': {
    phrase: 'O que mudou em Numinia.',
    search: 'Busque uma mudança',
    latest: 'Ver o último',
    name: 'Mudança',
    what: 'O que é',
    date: 'Data',
    version: 'Versão',
    soon: 'Em breve',
    noDate: 'Sem data',
    read: 'Ler',
    more: 'Ver mais',
    record: 'Registro técnico',
    detail: 'Ver o detalhe técnico',
    empty: 'Não há mudanças para mostrar.',
    home: 'Voltar a Agora',
  },
};
