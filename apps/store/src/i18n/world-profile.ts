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
  /** Under the quick panel, after the difficulty's mark. */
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
    readonly experience: string;
    readonly knowledge: string;
    readonly rewards: string;
    readonly community: string;
    readonly connections: string;
  };
  readonly experience: {
    readonly title: string;
    readonly type: string;
    readonly structure: string;
    readonly genres: string;
    readonly main: string;
    readonly secondary: string;
    readonly bars: string;
    /** `{x}`: the dimension; `{n}`: its grade, of five. */
    readonly bar: string;
  };
  readonly knowledge: {
    readonly title: string;
    readonly areas: string;
    readonly competencies: string;
    readonly values: string;
  };
  readonly rewards: { readonly title: string };
  /** «Tu huella en este mundo»: for a signed-in person only. */
  readonly footprint: {
    readonly title: string;
    readonly crossed: string;
    readonly notCrossed: string;
    readonly seals: string;
    readonly held: string;
    readonly notHeld: string;
  };
  readonly connections: {
    readonly title: string;
    /** `{season}`, `{n}`, `{of}`. */
    readonly door: string;
    /** `{season}`. */
    readonly others: string;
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
  difficultyNote: 'Dificultad propuesta, pendiente de validar.',
  summary: {
    challenge: 'El desafío',
    mechanics: 'Mecánicas principales',
    rewards: 'Recompensas destacadas',
    main: 'Principal',
    optional: 'Opcional',
  },
  tabsLabel: 'Secciones del mundo',
  tabs: {
    description: 'Descripción',
    experience: 'Experiencia',
    knowledge: 'Conocimiento',
    rewards: 'Recompensas',
    community: 'Comunidad',
    connections: 'Conexiones',
  },
  experience: {
    title: 'La experiencia',
    type: 'Tipo de experiencia',
    structure: 'Estructura',
    genres: 'Géneros',
    main: 'Mecánicas principales',
    secondary: 'Mecánicas secundarias',
    bars: 'Perfil de dificultad',
    bar: '{x}: {n} de 5',
  },
  knowledge: {
    title: 'Conocimiento',
    areas: 'Áreas',
    competencies: 'Competencias',
    values: 'Valores',
  },
  rewards: { title: 'Objetivos y recompensas' },
  footprint: {
    title: 'Tu huella en este mundo',
    crossed: 'Has cruzado este umbral.',
    notCrossed: 'Aún no has cruzado este umbral.',
    seals: 'Sellos',
    held: 'Lo tienes',
    notHeld: 'Aún no',
  },
  connections: {
    title: 'Conexiones',
    door: '{season} · puerta {n} de {of}',
    others: 'Otras puertas de {season}',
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
  difficultyNote: 'Proposed difficulty, still to be validated.',
  summary: {
    challenge: 'The challenge',
    mechanics: 'Main mechanics',
    rewards: 'Featured rewards',
    main: 'Main',
    optional: 'Optional',
  },
  tabsLabel: 'Sections of the world',
  tabs: {
    description: 'Description',
    experience: 'Experience',
    knowledge: 'Knowledge',
    rewards: 'Rewards',
    community: 'Community',
    connections: 'Connections',
  },
  experience: {
    title: 'The experience',
    type: 'Type of experience',
    structure: 'Structure',
    genres: 'Genres',
    main: 'Main mechanics',
    secondary: 'Secondary mechanics',
    bars: 'Difficulty profile',
    bar: '{x}: {n} of 5',
  },
  knowledge: {
    title: 'Knowledge',
    areas: 'Areas',
    competencies: 'Competencies',
    values: 'Values',
  },
  rewards: { title: 'Goals and rewards' },
  footprint: {
    title: 'Your footprint in this world',
    crossed: 'You have crossed this threshold.',
    notCrossed: 'You have not crossed this threshold yet.',
    seals: 'Seals',
    held: 'You hold it',
    notHeld: 'Not yet',
  },
  connections: {
    title: 'Connections',
    door: '{season} · door {n} of {of}',
    others: 'Other doors of {season}',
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
  difficultyNote: '難易度は提案中で、検証待ちです。',
  summary: {
    challenge: 'チャレンジ',
    mechanics: '主なメカニクス',
    rewards: '注目の報酬',
    main: 'メイン',
    optional: '任意',
  },
  tabsLabel: 'ワールドのセクション',
  tabs: {
    description: '説明',
    experience: '体験',
    knowledge: '知識',
    rewards: '報酬',
    community: 'コミュニティ',
    connections: 'つながり',
  },
  experience: {
    title: '体験',
    type: '体験の種類',
    structure: '構成',
    genres: 'ジャンル',
    main: '主なメカニクス',
    secondary: '副次的なメカニクス',
    bars: '難易度の内訳',
    bar: '{x}：5段階中{n}',
  },
  knowledge: { title: '知識', areas: '分野', competencies: '力', values: '価値観' },
  rewards: { title: '目標と報酬' },
  footprint: {
    title: 'このワールドでのあなたの足跡',
    crossed: 'この門をくぐりました。',
    notCrossed: 'まだこの門をくぐっていません。',
    seals: '印章',
    held: '持っています',
    notHeld: 'まだです',
  },
  connections: {
    title: 'つながり',
    door: '{season} · {of}つの扉のうち{n}番目',
    others: '{season}のほかの扉',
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
  difficultyNote: '난이도는 제안 단계이며 검증을 기다리고 있습니다.',
  summary: {
    challenge: '도전 과제',
    mechanics: '주요 메커닉',
    rewards: '주요 보상',
    main: '주요',
    optional: '선택',
  },
  tabsLabel: '월드 섹션',
  tabs: {
    description: '설명',
    experience: '경험',
    knowledge: '지식',
    rewards: '보상',
    community: '커뮤니티',
    connections: '연결',
  },
  experience: {
    title: '경험',
    type: '경험 유형',
    structure: '구성',
    genres: '장르',
    main: '주요 메커닉',
    secondary: '보조 메커닉',
    bars: '난이도 구성',
    bar: '{x}: 5점 만점에 {n}',
  },
  knowledge: { title: '지식', areas: '분야', competencies: '역량', values: '가치' },
  rewards: { title: '목표와 보상' },
  footprint: {
    title: '이 월드에서의 내 발자취',
    crossed: '이 문턱을 넘었습니다.',
    notCrossed: '아직 이 문턱을 넘지 않았습니다.',
    seals: '인장',
    held: '보유 중',
    notHeld: '아직 아님',
  },
  connections: {
    title: '연결',
    door: '{season} · {of}개 중 {n}번째 문',
    others: '{season}의 다른 문',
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
  difficultyNote: 'Dificuldade proposta, ainda a validar.',
  summary: {
    challenge: 'O desafio',
    mechanics: 'Mecânicas principais',
    rewards: 'Recompensas em destaque',
    main: 'Principal',
    optional: 'Opcional',
  },
  tabsLabel: 'Seções do mundo',
  tabs: {
    description: 'Descrição',
    experience: 'Experiência',
    knowledge: 'Conhecimento',
    rewards: 'Recompensas',
    community: 'Comunidade',
    connections: 'Conexões',
  },
  experience: {
    title: 'A experiência',
    type: 'Tipo de experiência',
    structure: 'Estrutura',
    genres: 'Gêneros',
    main: 'Mecânicas principais',
    secondary: 'Mecânicas secundárias',
    bars: 'Perfil de dificuldade',
    bar: '{x}: {n} de 5',
  },
  knowledge: {
    title: 'Conhecimento',
    areas: 'Áreas',
    competencies: 'Competências',
    values: 'Valores',
  },
  rewards: { title: 'Objetivos e recompensas' },
  footprint: {
    title: 'Sua marca neste mundo',
    crossed: 'Você já cruzou este limiar.',
    notCrossed: 'Você ainda não cruzou este limiar.',
    seals: 'Selos',
    held: 'Você tem',
    notHeld: 'Ainda não',
  },
  connections: {
    title: 'Conexões',
    door: '{season} · porta {n} de {of}',
    others: 'Outras portas de {season}',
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
