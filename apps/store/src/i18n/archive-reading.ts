/** The words of the archive's one reading page. */
import type { SupportedLocale } from '@numinia/domain';

interface Words {
  readonly related: string;
  readonly origin: string;
  readonly partOf: string;
  readonly relatedOne: string;
  readonly data: string;
  readonly datum: string;
  readonly value: string;
  readonly version: string;
  readonly license: string;
  readonly author: string;
  readonly audience: string;
  readonly everyone: string;
  readonly since: string;
  readonly chapter: string;
  readonly chapters: string;
  readonly oneChapter: string;
  readonly minutes: string;
}

export const ARCHIVE_READING_UI: Readonly<Record<SupportedLocale, Words>> = {
  es: {
    related: 'Relacionado',
    origin: 'La que lo originó',
    partOf: 'Forma parte',
    relatedOne: 'Tiene que ver',
    data: 'Ver datos e historia',
    datum: 'Dato',
    value: 'Valor',
    version: 'Versión',
    license: 'Licencia',
    author: 'Lo escribió',
    audience: 'Quién lo ve',
    everyone: 'Todo el mundo',
    since: 'Desde',
    chapter: 'Capítulo',
    chapters: '{n} capítulos',
    oneChapter: '1 capítulo',
    minutes: '{n} min',
  },
  en: {
    related: 'Related',
    origin: 'What led to it',
    partOf: 'Part of',
    relatedOne: 'Has to do with it',
    data: 'See data and history',
    datum: 'Field',
    value: 'Value',
    version: 'Version',
    license: 'Licence',
    author: 'Written by',
    audience: 'Who sees it',
    everyone: 'Everyone',
    since: 'Since',
    chapter: 'Chapter',
    chapters: '{n} chapters',
    oneChapter: '1 chapter',
    minutes: '{n} min',
  },
  ja: {
    related: '関連',
    origin: 'きっかけ',
    partOf: '収録先',
    relatedOne: '関係するもの',
    data: 'データと履歴を見る',
    datum: '項目',
    value: '値',
    version: 'バージョン',
    license: 'ライセンス',
    author: '書いた人',
    audience: '閲覧できる人',
    everyone: 'すべての人',
    since: 'いつから',
    chapter: '章',
    chapters: '全{n}章',
    oneChapter: '全1章',
    minutes: '{n}分',
  },
  ko: {
    related: '관련 항목',
    origin: '계기가 된 것',
    partOf: '포함된 곳',
    relatedOne: '관련 있음',
    data: '데이터와 이력 보기',
    datum: '항목',
    value: '값',
    version: '버전',
    license: '라이선스',
    author: '작성자',
    audience: '볼 수 있는 사람',
    everyone: '모두',
    since: '시점',
    chapter: '장',
    chapters: '{n}개 장',
    oneChapter: '1개 장',
    minutes: '{n}분',
  },
  'pt-br': {
    related: 'Relacionado',
    origin: 'O que deu origem',
    partOf: 'Faz parte de',
    relatedOne: 'Tem a ver',
    data: 'Ver dados e história',
    datum: 'Dado',
    value: 'Valor',
    version: 'Versão',
    license: 'Licença',
    author: 'Quem escreveu',
    audience: 'Quem vê',
    everyone: 'Todo mundo',
    since: 'Desde',
    chapter: 'Capítulo',
    chapters: '{n} capítulos',
    oneChapter: '1 capítulo',
    minutes: '{n} min',
  },
};
