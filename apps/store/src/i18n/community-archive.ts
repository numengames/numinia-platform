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
  /** The line on the cover that opens the archive's own room. */
  readonly open: string;
  /** The room's page: where a document or a view is kept, how it is composed, and what is missing. */
  readonly room: {
    /** The button that opens a text's file in the forge. */
    readonly forge: string;
    /** Label of the day a document was last updated. */
    readonly updated: string;
    /** Label of the licence a document declares. */
    readonly license: string;
    /** Heading over the files a composed view is read from. */
    readonly composedFrom: string;
    /** What a composed view is, and what to cite instead. */
    readonly composedNote: string;
    /** Heading and text of a community that has published no archive. */
    readonly emptyTitle: string;
    readonly emptyText: string;
    /** The way back from the empty room to the community's cover. */
    readonly backToCover: string;
    /** The way back to the archive's home. */
    readonly backToArchive: string;
  };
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
    open: 'Open the archive',
    room: {
      forge: 'View in the forge',
      updated: 'Updated',
      license: 'Licence',
      composedFrom: 'Composed from',
      composedNote:
        'A composed view: it is generated from the documents below. Cite those, not this page.',
      emptyTitle: 'No archive published yet',
      emptyText:
        'This community has not published its archive. When it does, its documents will be read here, one page each.',
      backToCover: 'Back to the community',
      backToArchive: 'Archive',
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
    open: 'Abrir el archivo',
    room: {
      forge: 'Ver en la forja',
      updated: 'Actualizado',
      license: 'Licencia',
      composedFrom: 'Compuesta a partir de',
      composedNote:
        'Una vista compuesta: se genera a partir de los documentos de abajo. Cita esos, no esta página.',
      emptyTitle: 'Aún no hay archivo publicado',
      emptyText:
        'Esta comunidad todavía no ha publicado su archivo. Cuando lo haga, sus documentos se leerán aquí, uno por página.',
      backToCover: 'Volver a la comunidad',
      backToArchive: 'Archivo',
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
    open: 'アーカイブを開く',
    room: {
      forge: 'フォージで見る',
      updated: '更新日',
      license: 'ライセンス',
      composedFrom: '構成元',
      composedNote:
        '合成されたビューです。下の文書から生成されています。このページではなく、それらを引用してください。',
      emptyTitle: 'まだアーカイブは公開されていません',
      emptyText:
        'このコミュニティはまだアーカイブを公開していません。公開されると、文書が1ページずつここで読めます。',
      backToCover: 'コミュニティに戻る',
      backToArchive: 'アーカイブ',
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
    open: '아카이브 열기',
    room: {
      forge: '포지에서 보기',
      updated: '업데이트',
      license: '라이선스',
      composedFrom: '구성 원본',
      composedNote:
        '합성된 보기입니다. 아래 문서에서 생성되었습니다. 이 페이지가 아니라 그 문서를 인용하세요.',
      emptyTitle: '아직 공개된 아카이브가 없습니다',
      emptyText:
        '이 커뮤니티는 아직 아카이브를 공개하지 않았습니다. 공개되면 문서가 한 페이지씩 여기에서 읽힙니다.',
      backToCover: '커뮤니티로 돌아가기',
      backToArchive: '아카이브',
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
    open: 'Abrir o arquivo',
    room: {
      forge: 'Ver na forja',
      updated: 'Atualizado',
      license: 'Licença',
      composedFrom: 'Composta a partir de',
      composedNote:
        'Uma vista composta: é gerada a partir dos documentos abaixo. Cite esses, não esta página.',
      emptyTitle: 'Ainda não há arquivo publicado',
      emptyText:
        'Esta comunidade ainda não publicou seu arquivo. Quando o fizer, seus documentos serão lidos aqui, um por página.',
      backToCover: 'Voltar à comunidade',
      backToArchive: 'Arquivo',
    },
  },
};
