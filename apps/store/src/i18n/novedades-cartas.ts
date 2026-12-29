import type { SupportedLocale } from '@numinia/domain';

interface Words {
  readonly phrase: string;
  readonly search: string;
  readonly latest: string;
  readonly what: string;
  readonly date: string;
  readonly empty: string;
  readonly home: string;
}

export const UPDATE_CARDS: Record<SupportedLocale, Words> = {
  en: {
    phrase: 'What has changed in Numinia.',
    search: 'Search a change',
    latest: 'See the latest',
    what: 'What it is',
    date: 'Date',
    empty: 'There are no changes to show.',
    home: 'Back to Now',
  },
  es: {
    phrase: 'Lo que ha cambiado en Numinia.',
    search: 'Busca un cambio',
    latest: 'Ver lo último',
    what: 'Qué es',
    date: 'Fecha',
    empty: 'No hay cambios que enseñar.',
    home: 'Volver a Ahora',
  },
  ja: {
    phrase: 'Numiniaで変わったこと。',
    search: '変更を検索',
    latest: '最新を見る',
    what: '種類',
    date: '日付',
    empty: '表示する変更はありません。',
    home: '「今」に戻る',
  },
  ko: {
    phrase: 'Numinia에서 달라진 것.',
    search: '변경 검색',
    latest: '최신 보기',
    what: '종류',
    date: '날짜',
    empty: '보여 줄 변경이 없습니다.',
    home: '지금으로 돌아가기',
  },
  'pt-br': {
    phrase: 'O que mudou em Numinia.',
    search: 'Busque uma mudança',
    latest: 'Ver o último',
    what: 'O que é',
    date: 'Data',
    empty: 'Não há mudanças para mostrar.',
    home: 'Voltar a Agora',
  },
};
