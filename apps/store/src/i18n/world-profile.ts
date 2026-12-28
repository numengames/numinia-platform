/**
 * The words of a world's profile («ficha de mundo», 2026-12-09): what the world's page says when
 * the community's archive holds a `worlds/<id>/profile.yaml` — the quick panel's rows, the summary,
 * the tabs, «Tu huella en este mundo» — and the small «Ficha del mundo» card that only the people
 * who run the world see. Five locales.
 *
 * ja, ko and pt-br: written by the team, PENDING NATIVE REVIEW (as the rest of the world page).
 * The profile's own texts (subtitle, motto, knowledge) and the taxonomy labels come from data, not
 * from here.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface WorldProfileWords {
  /** The quotation marks around the motto. */
  readonly quote: readonly [string, string];
  /** `{n}`: minutes. */
  readonly minutes: string;
  /** `{min}`, `{max}`: a range of minutes. */
  readonly range: string;
  readonly facts: {
    readonly duration: string;
    readonly difficulty: string;
    readonly experience: string;
    readonly mode: string;
  };
  /** The small word after the difficulty when it is only proposed; its note is the tooltip. */
  readonly difficultyTag: string;
  /** The tooltip of that word. */
  readonly difficultyNote: string;
  readonly summary: {
    readonly challenge: string;
    readonly mechanics: string;
    readonly rewards: string;
    readonly main: string;
    readonly optional: string;
  };
  readonly tabsLabel: string;
  readonly tabs: {
    readonly description: string;
    readonly knowledge: string;
    readonly community: string;
    readonly connections: string;
  };
  readonly knowledge: {
    readonly title: string;
    readonly areas: string;
    readonly competencies: string;
    readonly values: string;
  };
  /** «Tu huella en este mundo»: for a signed-in person only. */
  readonly footprint: {
    /** «Tu huella:», before the line. */
    readonly label: string;
    readonly crossed: string;
    readonly notCrossed: string;
    /** `{n}`: seals held; `{of}`: seals of the door. */
    readonly count: string;
    /** A seal the person holds. */
    readonly held: string;
  };
  readonly connections: {
    readonly title: string;
    /** `{season}`, `{n}`, `{of}`. */
    readonly door: string;
    /** `{season}`. */
    readonly others: string;
  };
  /** The management mode of the people who run the world: the switch, the index and its states. */
  readonly gestion: {
    readonly switchLabel: string;
    readonly ficha: string;
    readonly manage: string;
    readonly indexLabel: string;
    readonly sections: {
      readonly enters: string;
      readonly ai: string;
      readonly functions: string;
      readonly profile: string;
    };
    /** One line under each section of the index; `{n}`, `{on}`, `{total}` are numbers. */
    readonly status: {
      readonly reading: string;
      readonly unavailable: string;
      readonly everyone: string;
      readonly ownersOnly: string;
      readonly rolesOne: string;
      readonly rolesMany: string;
      readonly peopleOne: string;
      readonly peopleMany: string;
      readonly aiNone: string;
      readonly aiOne: string;
      readonly aiMany: string;
      readonly functionsOn: string;
      readonly ready: string;
      readonly missingOne: string;
      readonly missingMany: string;
    };
  };
  /** The card of the people who run the world. */
  readonly manage: {
    readonly title: string;
    /** `{x}`: the community's name, `{path}` is drawn apart. */
    readonly where: string;
    readonly whereNoCommunity: string;
    readonly readOnly: string;
    readonly noProfile: string;
    readonly complete: string;
    readonly missing: string;
    readonly gaps: {
      readonly cover: string;
      readonly synopsis: string;
      readonly type: string;
      readonly adventure: string;
    };
  };
}

const ES: WorldProfileWords = {
  quote: ['«', '»'],
  minutes: '{n} min',
  range: '{min}–{max} min',
  facts: {
    duration: 'Duración',
    difficulty: 'Dificultad',
    experience: 'Experiencia',
    mode: 'Modalidad',
  },
  difficultyTag: 'propuesta',
  difficultyNote: 'Dificultad propuesta, pendiente de validar.',
  summary: {
    challenge: 'El desafío',
    mechanics: 'Mecánicas principales',
    rewards: 'Lo que te llevas',
    main: 'Principal',
    optional: 'Opcional',
  },
  tabsLabel: 'Secciones del mundo',
  tabs: {
    description: 'Descripción',
    knowledge: 'Conocimiento',
    community: 'Comunidad',
    connections: 'Conexiones',
  },
  knowledge: {
    title: 'Conocimiento',
    areas: 'Áreas',
    competencies: 'Competencias',
    values: 'Valores',
  },
  footprint: {
    label: 'Tu huella:',
    crossed: 'Has cruzado este umbral',
    notCrossed: 'Aún no has cruzado este umbral',
    count: '{n} de {of} sellos',
    held: 'Lo tienes',
  },
  connections: {
    title: 'Conexiones',
    door: '{season} · puerta {n} de {of}',
    others: 'Otras puertas de {season}',
  },
  gestion: {
    switchLabel: 'Vista',
    ficha: 'Ficha',
    manage: 'Gestión',
    indexLabel: 'Gestión del mundo',
    sections: {
      enters: 'Quién entra',
      ai: 'IA',
      functions: 'Funciones',
      profile: 'Ficha',
    },
    status: {
      reading: 'Leyendo…',
      unavailable: 'No disponible',
      everyone: 'Cualquier persona',
      ownersOnly: 'Solo titulares',
      rolesOne: '{n} rol',
      rolesMany: '{n} roles',
      peopleOne: '{n} persona',
      peopleMany: '{n} personas',
      aiNone: 'Ninguna todavía',
      aiOne: '{n} IA',
      aiMany: '{n} IAs',
      functionsOn: '{on} de {total} encendidas',
      ready: 'Lista para publicar',
      missingOne: 'Falta {n} dato',
      missingMany: 'Faltan {n} datos',
    },
  },
  manage: {
    title: 'Ficha del mundo',
    where: 'La ficha vive en el archivo de {x}, en:',
    whereNoCommunity: 'La ficha vive en el archivo de la comunidad que cuida el mundo, en:',
    readOnly: 'Solo lectura por ahora: el editor llega más adelante.',
    noProfile: 'Este mundo aún no tiene ficha.',
    complete: 'No falta nada para publicarla.',
    missing: 'Falta para publicarla:',
    gaps: {
      cover: 'Una imagen de portada',
      synopsis: 'Una sinopsis (la descripción del mundo)',
      type: 'El tipo de mundo',
      adventure: 'Una aventura, o decir que no tiene',
    },
  },
};

const EN: WorldProfileWords = {
  quote: ['“', '”'],
  minutes: '{n} min',
  range: '{min}–{max} min',
  facts: {
    duration: 'Duration',
    difficulty: 'Difficulty',
    experience: 'Experience',
    mode: 'Play mode',
  },
  difficultyTag: 'proposed',
  difficultyNote: 'Proposed difficulty, still to be validated.',
  summary: {
    challenge: 'The challenge',
    mechanics: 'Main mechanics',
    rewards: 'What you take away',
    main: 'Main',
    optional: 'Optional',
  },
  tabsLabel: 'Sections of the world',
  tabs: {
    description: 'Description',
    knowledge: 'Knowledge',
    community: 'Community',
    connections: 'Connections',
  },
  knowledge: {
    title: 'Knowledge',
    areas: 'Areas',
    competencies: 'Competencies',
    values: 'Values',
  },
  footprint: {
    label: 'Your footprint:',
    crossed: 'You have crossed this threshold',
    notCrossed: 'You have not crossed this threshold yet',
    count: '{n} of {of} seals',
    held: 'You hold it',
  },
  connections: {
    title: 'Connections',
    door: '{season} · door {n} of {of}',
    others: 'Other doors of {season}',
  },
  gestion: {
    switchLabel: 'View',
    ficha: 'Profile',
    manage: 'Management',
    indexLabel: 'Manage the world',
    sections: {
      enters: 'Who goes in',
      ai: 'AI',
      functions: 'Functions',
      profile: 'Profile',
    },
    status: {
      reading: 'Reading…',
      unavailable: 'Unavailable',
      everyone: 'Anyone',
      ownersOnly: 'Owners only',
      rolesOne: '{n} role',
      rolesMany: '{n} roles',
      peopleOne: '{n} person',
      peopleMany: '{n} people',
      aiNone: 'None yet',
      aiOne: '{n} AI',
      aiMany: '{n} AIs',
      functionsOn: '{on} of {total} on',
      ready: 'Ready to publish',
      missingOne: '{n} thing missing',
      missingMany: '{n} things missing',
    },
  },
  manage: {
    title: 'World profile',
    where: 'The profile lives in {x}’s archive, at:',
    whereNoCommunity: 'The profile lives in the archive of the community that keeps the world, at:',
    readOnly: 'Read-only for now: the editor comes later.',
    noProfile: 'This world has no profile yet.',
    complete: 'Nothing is missing to publish it.',
    missing: 'Missing to publish it:',
    gaps: {
      cover: 'A cover image',
      synopsis: 'A synopsis (the world’s description)',
      type: 'The world’s type',
      adventure: 'An adventure, or a statement that it has none',
    },
  },
};

// Pending native review (ja, ko, pt-br).
const JA: WorldProfileWords = {
  quote: ['「', '」'],
  minutes: '{n}分',
  range: '{min}〜{max}分',
  facts: { duration: '所要時間', difficulty: '難易度', experience: '体験', mode: 'プレイ形式' },
  difficultyTag: '提案',
  difficultyNote: '難易度は提案中で、検証待ちです。',
  summary: {
    challenge: 'チャレンジ',
    mechanics: '主なメカニクス',
    rewards: '持ち帰れるもの',
    main: 'メイン',
    optional: '任意',
  },
  tabsLabel: 'ワールドのセクション',
  tabs: {
    description: '説明',
    knowledge: '知識',
    community: 'コミュニティ',
    connections: 'つながり',
  },
  knowledge: { title: '知識', areas: '分野', competencies: '力', values: '価値観' },
  footprint: {
    label: 'あなたの足跡：',
    crossed: 'この門をくぐりました',
    notCrossed: 'まだこの門をくぐっていません',
    count: '印章 {of}個中{n}個',
    held: '持っています',
  },
  connections: {
    title: 'つながり',
    door: '{season} · {of}つの扉のうち{n}番目',
    others: '{season}のほかの扉',
  },
  gestion: {
    switchLabel: '表示',
    ficha: 'プロフィール',
    manage: '管理',
    indexLabel: 'ワールドの管理',
    sections: {
      enters: '入れる人',
      ai: 'AI',
      functions: '機能',
      profile: 'プロフィール',
    },
    status: {
      reading: '読み込み中…',
      unavailable: '利用できません',
      everyone: 'だれでも',
      ownersOnly: 'オーナーのみ',
      rolesOne: '{n}ロール',
      rolesMany: '{n}ロール',
      peopleOne: '{n}人',
      peopleMany: '{n}人',
      aiNone: 'まだありません',
      aiOne: 'AI {n}体',
      aiMany: 'AI {n}体',
      functionsOn: '{total}件中{on}件オン',
      ready: '公開できます',
      missingOne: '不足 {n}件',
      missingMany: '不足 {n}件',
    },
  },
  manage: {
    title: 'ワールドのプロフィール',
    where: 'プロフィールは {x} のアーカイブの次の場所にあります：',
    whereNoCommunity:
      'プロフィールはこのワールドを運営するコミュニティのアーカイブの次の場所にあります：',
    readOnly: '今のところ閲覧のみです。エディタは後日追加されます。',
    noProfile: 'このワールドにはまだプロフィールがありません。',
    complete: '公開に足りないものはありません。',
    missing: '公開に足りないもの：',
    gaps: {
      cover: 'カバー画像',
      synopsis: 'あらすじ（ワールドの説明）',
      type: 'ワールドの種類',
      adventure: 'アドベンチャー、またはないという表明',
    },
  },
};

const KO: WorldProfileWords = {
  quote: ['“', '”'],
  minutes: '{n}분',
  range: '{min}–{max}분',
  facts: { duration: '소요 시간', difficulty: '난이도', experience: '경험', mode: '플레이 방식' },
  difficultyTag: '제안',
  difficultyNote: '난이도는 제안 단계이며 검증을 기다리고 있습니다.',
  summary: {
    challenge: '도전 과제',
    mechanics: '주요 메커닉',
    rewards: '얻을 수 있는 것',
    main: '주요',
    optional: '선택',
  },
  tabsLabel: '월드 섹션',
  tabs: {
    description: '설명',
    knowledge: '지식',
    community: '커뮤니티',
    connections: '연결',
  },
  knowledge: { title: '지식', areas: '분야', competencies: '역량', values: '가치' },
  footprint: {
    label: '내 발자취:',
    crossed: '이 문턱을 넘었습니다',
    notCrossed: '아직 이 문턱을 넘지 않았습니다',
    count: '인장 {of}개 중 {n}개',
    held: '보유 중',
  },
  connections: {
    title: '연결',
    door: '{season} · {of}개 중 {n}번째 문',
    others: '{season}의 다른 문',
  },
  gestion: {
    switchLabel: '보기',
    ficha: '프로필',
    manage: '관리',
    indexLabel: '월드 관리',
    sections: {
      enters: '입장 가능한 사람',
      ai: 'AI',
      functions: '기능',
      profile: '프로필',
    },
    status: {
      reading: '불러오는 중…',
      unavailable: '사용할 수 없음',
      everyone: '누구나',
      ownersOnly: '소유자만',
      rolesOne: '역할 {n}개',
      rolesMany: '역할 {n}개',
      peopleOne: '{n}명',
      peopleMany: '{n}명',
      aiNone: '아직 없음',
      aiOne: 'AI {n}개',
      aiMany: 'AI {n}개',
      functionsOn: '{total}개 중 {on}개 켜짐',
      ready: '게시 준비 완료',
      missingOne: '{n}개 부족',
      missingMany: '{n}개 부족',
    },
  },
  manage: {
    title: '월드 프로필',
    where: '프로필은 {x}의 아카이브 안에 있습니다:',
    whereNoCommunity: '프로필은 이 월드를 운영하는 커뮤니티의 아카이브 안에 있습니다:',
    readOnly: '지금은 읽기 전용입니다. 편집기는 나중에 추가됩니다.',
    noProfile: '이 월드에는 아직 프로필이 없습니다.',
    complete: '공개하는 데 부족한 것이 없습니다.',
    missing: '공개하려면 필요한 것:',
    gaps: {
      cover: '커버 이미지',
      synopsis: '줄거리(월드 설명)',
      type: '월드 유형',
      adventure: '어드벤처, 또는 없다는 표시',
    },
  },
};

const PT_BR: WorldProfileWords = {
  quote: ['«', '»'],
  minutes: '{n} min',
  range: '{min}–{max} min',
  facts: {
    duration: 'Duração',
    difficulty: 'Dificuldade',
    experience: 'Experiência',
    mode: 'Modalidade',
  },
  difficultyTag: 'proposta',
  difficultyNote: 'Dificuldade proposta, ainda a validar.',
  summary: {
    challenge: 'O desafio',
    mechanics: 'Mecânicas principais',
    rewards: 'O que você leva',
    main: 'Principal',
    optional: 'Opcional',
  },
  tabsLabel: 'Seções do mundo',
  tabs: {
    description: 'Descrição',
    knowledge: 'Conhecimento',
    community: 'Comunidade',
    connections: 'Conexões',
  },
  knowledge: {
    title: 'Conhecimento',
    areas: 'Áreas',
    competencies: 'Competências',
    values: 'Valores',
  },
  footprint: {
    label: 'Sua marca:',
    crossed: 'Você já cruzou este limiar',
    notCrossed: 'Você ainda não cruzou este limiar',
    count: '{n} de {of} selos',
    held: 'Você tem',
  },
  connections: {
    title: 'Conexões',
    door: '{season} · porta {n} de {of}',
    others: 'Outras portas de {season}',
  },
  gestion: {
    switchLabel: 'Vista',
    ficha: 'Ficha',
    manage: 'Gestão',
    indexLabel: 'Gestão do mundo',
    sections: {
      enters: 'Quem entra',
      ai: 'IA',
      functions: 'Funções',
      profile: 'Ficha',
    },
    status: {
      reading: 'Lendo…',
      unavailable: 'Indisponível',
      everyone: 'Qualquer pessoa',
      ownersOnly: 'Só titulares',
      rolesOne: '{n} papel',
      rolesMany: '{n} papéis',
      peopleOne: '{n} pessoa',
      peopleMany: '{n} pessoas',
      aiNone: 'Nenhuma ainda',
      aiOne: '{n} IA',
      aiMany: '{n} IAs',
      functionsOn: '{on} de {total} ligadas',
      ready: 'Pronta para publicar',
      missingOne: 'Falta {n} item',
      missingMany: 'Faltam {n} itens',
    },
  },
  manage: {
    title: 'Ficha do mundo',
    where: 'A ficha mora no arquivo de {x}, em:',
    whereNoCommunity: 'A ficha mora no arquivo da comunidade que cuida do mundo, em:',
    readOnly: 'Somente leitura por enquanto: o editor chega mais tarde.',
    noProfile: 'Este mundo ainda não tem ficha.',
    complete: 'Não falta nada para publicá-la.',
    missing: 'Falta para publicá-la:',
    gaps: {
      cover: 'Uma imagem de capa',
      synopsis: 'Uma sinopse (a descrição do mundo)',
      type: 'O tipo de mundo',
      adventure: 'Uma aventura, ou dizer que não tem',
    },
  },
};

export const WORLD_PROFILE_UI: Readonly<Record<SupportedLocale, WorldProfileWords>> = {
  es: ES,
  en: EN,
  ja: JA,
  ko: KO,
  'pt-br': PT_BR,
};
