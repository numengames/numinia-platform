/** Visible texts of the Codex list and reading pages, in the five UI languages. */
import type { SupportedLocale } from '@numinia/domain';

const KEYS = [
  'title',
  'phrase',
  'start',
  'resume',
  'open',
  'description',
  'search',
  'searchLabel',
  'chapter',
  'identity',
  'term',
  'what',
  'access',
  'free',
  'account',
  'name',
  'meaning',
  'where',
  'read',
  'download',
  'minutes',
  'unavailable',
  'adventures',
  'mark',
  'unmark',
  'next',
  'version',
  'licence',
  'changes',
  'notFound',
  'seeCodex',
  'chapterData',
  'contributes',
  'related',
  'wear',
] as const;

const FAMILY_KEYS = [
  'species',
  'guild',
  'faction',
  'district',
  'archetype',
  'humor',
  'competence',
] as const;

export type CodiceWords = Readonly<Record<(typeof KEYS)[number], string>> & {
  /** The kind of one identity, in the singular. */
  readonly families: Readonly<Record<(typeof FAMILY_KEYS)[number], string>>;
};

type Row = [string, string, string, string, string];

/** One row per key: es, en, ja, ko, pt-br. */
const ROWS: Readonly<Record<(typeof KEYS)[number], Row>> = {
  title: ['Códice', 'Codex', 'コデックス', '코덱스', 'Códice'],
  phrase: [
    'El manual del juego de rol.',
    'The role-playing game manual.',
    'ロールプレイングゲームのマニュアル。',
    '롤플레잉 게임 매뉴얼.',
    'O manual do jogo de interpretação.',
  ],
  start: ['Empezar a leer', 'Start reading', '読み始める', '읽기 시작', 'Começar a ler'],
  resume: ['Seguir leyendo', 'Keep reading', '続きを読む', '이어서 읽기', 'Continuar lendo'],
  open: ['Abrir', 'Open', '開く', '열기', 'Abrir'],
  description: [
    'El Códice de Numinia: capítulos, identidades y términos.',
    'The Numinia Codex: chapters, identities and terms.',
    'ヌミニアのコデックス：章、アイデンティティ、用語。',
    '누미니아 코덱스: 장, 정체성, 용어.',
    'O Códice de Numinia: capítulos, identidades e termos.',
  ],
  search: ['Buscar', 'Search', '検索', '검색', 'Buscar'],
  searchLabel: [
    'Buscar en el Códice',
    'Search the Codex',
    'コデックスを検索',
    '코덱스 검색',
    'Buscar no Códice',
  ],
  chapter: ['Capítulo', 'Chapter', '章', '장', 'Capítulo'],
  identity: ['Identidad', 'Identity', 'アイデンティティ', '정체성', 'Identidade'],
  term: ['Término', 'Term', '用語', '용어', 'Termo'],
  what: ['Qué es', 'What it is', '種類', '종류', 'O que é'],
  access: ['Acceso', 'Access', 'アクセス', '접근', 'Acesso'],
  free: ['Abierto', 'Open', '公開', '공개', 'Aberto'],
  account: ['Con cuenta', 'With account', 'アカウントが必要', '계정 필요', 'Com conta'],
  name: ['Nombre', 'Name', '名前', '이름', 'Nome'],
  meaning: ['Qué significa', 'What it means', '意味', '뜻', 'O que significa'],
  where: [
    'Dónde se explica',
    'Where it is explained',
    '説明されている場所',
    '설명하는 곳',
    'Onde se explica',
  ],
  read: ['Leer', 'Read', '読む', '읽기', 'Ler'],
  download: [
    'Descargar el manual',
    'Download the manual',
    'マニュアルをダウンロード',
    '매뉴얼 내려받기',
    'Baixar o manual',
  ],
  minutes: ['min', 'min', '分', '분', 'min'],
  unavailable: [
    'El manual no está disponible ahora mismo.',
    'The manual is not available right now.',
    '現在マニュアルは利用できません。',
    '지금은 매뉴얼을 볼 수 없습니다.',
    'O manual não está disponível agora.',
  ],
  adventures: [
    'Ver las aventuras',
    'See the adventures',
    '冒険を見る',
    '모험 보기',
    'Ver as aventuras',
  ],
  mark: ['Marcar aquí', 'Mark here', 'ここに栞をはさむ', '여기에 책갈피', 'Marcar aqui'],
  unmark: ['Quitar la marca', 'Remove the mark', '栞を外す', '책갈피 빼기', 'Tirar a marca'],
  next: ['Sigue leyendo', 'Keep reading', '次を読む', '이어지는 글', 'Continue lendo'],
  version: ['Versión', 'Version', 'バージョン', '버전', 'Versão'],
  licence: ['Licencia', 'Licence', 'ライセンス', '라이선스', 'Licença'],
  changes: ['Cambios', 'Changes', '変更', '변경 사항', 'Mudanças'],
  notFound: [
    'No encontramos este capítulo.',
    'We cannot find this chapter.',
    'この章は見つかりません。',
    '이 장을 찾을 수 없습니다.',
    'Não encontramos este capítulo.',
  ],
  seeCodex: ['Ver el Códice', 'See the Codex', 'コデックスを見る', '코덱스 보기', 'Ver o Códice'],
  chapterData: [
    'Ver datos e historia',
    'See details and history',
    '情報と履歴を見る',
    '정보와 이력 보기',
    'Ver dados e história',
  ],
  contributes: [
    'Qué aporta a tu personaje',
    'What it gives your character',
    'キャラクターにもたらすもの',
    '캐릭터에 더해 주는 것',
    'O que dá ao seu personagem',
  ],
  related: ['Relacionado', 'Related', '関連', '관련', 'Relacionado'],
  wear: [
    'Ponérsela a mi personaje',
    'Give it to my character',
    '自分のキャラクターに設定',
    '내 캐릭터에 적용',
    'Dar ao meu personagem',
  ],
};

const FAMILIES: Readonly<Record<(typeof FAMILY_KEYS)[number], Row>> = {
  species: ['Especie', 'Species', '種族', '종족', 'Espécie'],
  guild: ['Gremio', 'Guild', 'ギルド', '길드', 'Guilda'],
  faction: ['Facción', 'Faction', '派閥', '파벌', 'Facção'],
  district: ['Distrito', 'District', '地区', '지구', 'Distrito'],
  archetype: ['Arquetipo', 'Archetype', 'アーキタイプ', '원형', 'Arquétipo'],
  humor: ['Humor', 'Humor', '体液', '기질', 'Humor'],
  competence: ['Competencia', 'Competence', 'コンピテンス', '역량', 'Competência'],
};

const COLUMN: Readonly<Record<SupportedLocale, number>> = {
  es: 0,
  en: 1,
  ja: 2,
  ko: 3,
  'pt-br': 4,
};

function words(locale: SupportedLocale): CodiceWords {
  const at = COLUMN[locale];
  const pick = <K extends string>(table: Readonly<Record<K, Row>>, keys: readonly K[]) =>
    Object.fromEntries(keys.map((key) => [key, table[key][at]!])) as Record<K, string>;
  return { ...pick(ROWS, KEYS), families: pick(FAMILIES, FAMILY_KEYS) };
}

export const CODICE_UI: Readonly<Record<SupportedLocale, CodiceWords>> = {
  es: words('es'),
  en: words('en'),
  ja: words('ja'),
  ko: words('ko'),
  'pt-br': words('pt-br'),
};
