/**
 * Words of the Oracle's view inside /mundos/: the filter's state and visibility
 * options and the ways in and out of the whole fleet. No world data here.
 */
import type { SupportedLocale } from '@numinia/domain';

export const FLEET_VIEW_UI: Readonly<
  Record<
    SupportedLocale,
    Record<
      'group' | 'published' | 'off' | 'private' | 'all' | 'asPeople' | 'manage' | 'tools',
      string
    >
  >
> = {
  es: {
    group: 'Flota',
    published: 'Publicados',
    off: 'Apagados',
    private: 'Privados',
    all: 'Toda la flota',
    asPeople: 'Ver como la gente',
    manage: 'Gestionar',
    tools: 'Herramientas',
  },
  en: {
    group: 'Fleet',
    published: 'Published',
    off: 'Switched off',
    private: 'Private',
    all: 'Whole fleet',
    asPeople: 'See it as people do',
    manage: 'Manage',
    tools: 'Tools',
  },
  'pt-br': {
    group: 'Frota',
    published: 'Publicados',
    off: 'Desligados',
    private: 'Privados',
    all: 'Toda a frota',
    asPeople: 'Ver como as pessoas',
    manage: 'Gerenciar',
    tools: 'Ferramentas',
  },
  ja: {
    group: '全ワールド管理',
    published: '公開中',
    off: '停止中',
    private: '非公開',
    all: 'すべてのワールド',
    asPeople: '一般の表示を見る',
    manage: '管理',
    tools: 'ツール',
  },
  ko: {
    group: '전체 관리',
    published: '공개됨',
    off: '꺼짐',
    private: '비공개',
    all: '전체 월드',
    asPeople: '일반 화면으로 보기',
    manage: '관리',
    tools: '도구',
  },
};
