/**
 * The words of a community's archive by shelves (lib/community-archive.ts),
 * five locales. Castilian is the master; the English is written by the team;
 * Japanese, Korean and Brazilian Portuguese are working translations, to be
 * read over by a native speaker. A shelf the list does not name is shown by
 * its own series name, as the archive writes it.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface CommunityArchiveMessages {
  /** `{n}`: documents in the whole archive; `{x}`: the site that publishes it. */
  readonly lead: string;
  /** `{n}`: the shelf's documents; `{x}`: the shelf's name. */
  readonly all: string;
  /** `{x}`: the site that publishes the archive. */
  readonly whole: string;
  /** Heading over the hand-listed pieces that live outside the archive. */
  readonly elsewhere: string;
  readonly shelves: Readonly<Record<string, string>>;
}

export const COMMUNITY_ARCHIVE_UI: Readonly<Record<SupportedLocale, CommunityArchiveMessages>> = {
  en: {
    lead: '{n} documents, by shelves. They are its files: each one opens where it is published, at {x}.',
    all: 'See all {n} in {x}',
    whole: 'Open the whole archive at {x}',
    elsewhere: 'Also published',
    shelves: {
      principles: 'Principles',
      standards: 'Standards',
      procedures: 'Procedures',
      decisions: 'Decisions',
      designs: 'Designs',
      system: 'System',
      operations: 'Operations',
      reports: 'Reports',
      missions: 'Missions',
      opportunities: 'Opportunities',
      stakeholders: 'Stakeholders',
      agents: 'Agents',
      lore: 'Lore',
      objects: 'Objects',
      debt: 'Debt',
      legal: 'Legal',
    },
  },
  es: {
    lead: '{n} documentos, por estantes. Son sus ficheros: cada uno se abre donde está publicado, en {x}.',
    all: 'Ver los {n} de {x}',
    whole: 'Abrir el archivo entero en {x}',
    elsewhere: 'También ha publicado',
    shelves: {
      principles: 'Principios',
      standards: 'Estándares',
      procedures: 'Procedimientos',
      decisions: 'Decisiones',
      designs: 'Diseños',
      system: 'Sistema',
      operations: 'Operaciones',
      reports: 'Informes',
      missions: 'Misiones',
      opportunities: 'Oportunidades',
      stakeholders: 'Interlocutores',
      agents: 'Agentes',
      lore: 'Relato',
      objects: 'Objetos',
      debt: 'Deuda',
      legal: 'Legal',
    },
  },
  ja: {
    lead: '{n} 件の文書を棚ごとに。すべてこのコミュニティのファイルで、公開元の {x} で開きます。',
    all: '{x}の {n} 件をすべて見る',
    whole: '{x} でアーカイブ全体を開く',
    elsewhere: 'そのほかの公開物',
    shelves: {
      principles: '原則',
      standards: '標準',
      procedures: '手順',
      decisions: '決定',
      designs: '設計',
      system: 'システム',
      operations: '運営',
      reports: '報告',
      missions: 'ミッション',
      opportunities: '機会',
      stakeholders: '関係者',
      agents: 'エージェント',
      lore: '物語',
      objects: 'オブジェクト',
      debt: '負債',
      legal: '法務',
    },
  },
  ko: {
    lead: '문서 {n}건, 서가별로. 모두 이 커뮤니티의 파일이며, 공개된 곳인 {x}에서 열립니다.',
    all: '{x} {n}건 모두 보기',
    whole: '{x}에서 아카이브 전체 열기',
    elsewhere: '그 밖에 공개한 것',
    shelves: {
      principles: '원칙',
      standards: '표준',
      procedures: '절차',
      decisions: '결정',
      designs: '설계',
      system: '시스템',
      operations: '운영',
      reports: '보고서',
      missions: '미션',
      opportunities: '기회',
      stakeholders: '이해관계자',
      agents: '에이전트',
      lore: '이야기',
      objects: '오브젝트',
      debt: '부채',
      legal: '법무',
    },
  },
  'pt-br': {
    lead: '{n} documentos, por estantes. São seus arquivos: cada um abre onde está publicado, em {x}.',
    all: 'Ver os {n} de {x}',
    whole: 'Abrir o arquivo inteiro em {x}',
    elsewhere: 'Também publicou',
    shelves: {
      principles: 'Princípios',
      standards: 'Padrões',
      procedures: 'Procedimentos',
      decisions: 'Decisões',
      designs: 'Designs',
      system: 'Sistema',
      operations: 'Operações',
      reports: 'Relatórios',
      missions: 'Missões',
      opportunities: 'Oportunidades',
      stakeholders: 'Interlocutores',
      agents: 'Agentes',
      lore: 'Relato',
      objects: 'Objetos',
      debt: 'Dívida',
      legal: 'Jurídico',
    },
  },
};
