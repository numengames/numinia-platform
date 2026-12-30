/**
 * The phrase under each section of a community (components/communities/CommunitySectionHeader.astro,
 * «Cabecera de sección V1», third level). One short phrase per `section.id` of
 * lib/place-menu.ts (at most 11 words: the shared head throws at build when it is longer), and the
 * sphere's words. Castilian is the master; the other languages are working translations.
 */
import type { SupportedLocale } from '@numinia/domain';

/** The ids of lib/place-menu.ts's community menu that this head dresses. */
export const COMMUNITY_SECTION_IDS = [
  'cover',
  'members',
  'agents',
  'encounters',
  'worlds',
  'bazaar',
  'software',
  'hardware',
  'keys',
  'plans',
  'pets',
  'vehicles',
  'archive',
  'terms',
  'summary',
  'balance',
  'lab',
  'settings',
] as const;

export type CommunitySectionId = (typeof COMMUNITY_SECTION_IDS)[number];

export interface CommunitySectionHeaderWords {
  readonly phrases: Readonly<Record<CommunitySectionId, string>>;
  /** The sphere's screen-reader label, and what a press does (its tooltip is the community's name). */
  readonly orbLabel: string;
  readonly orbOpen: string;
}

const ES: CommunitySectionHeaderWords = {
  phrases: {
    cover: 'Quiénes son, qué hacen y cómo unirte a ellos.',
    members: 'Las personas que dan vida a esta comunidad.',
    agents: 'Los agentes digitales que trabajan a su lado.',
    encounters: 'Los encuentros que celebra, para acudir cuando quieras.',
    worlds: 'Los mundos en los que se reúne.',
    bazaar: 'Todo lo que tiene esta comunidad.',
    software: 'Las herramientas con las que funciona.',
    hardware: 'Encuentra las cosas que la comunidad comparte aquí.',
    keys: 'Dónde vive cada llave y quién la guarda.',
    plans: 'Cómo está hecha y cómo circula su información.',
    pets: 'Los animales que viven con ella.',
    vehicles: 'Sus vehículos, con revisiones y seguros al día.',
    archive: 'La memoria escrita de la comunidad.',
    terms: 'Las normas que la comunidad se da.',
    summary: 'Cómo va la comunidad, de un vistazo.',
    balance: 'Lo que tiene y lo que consume.',
    lab: 'Una copia de pruebas, aparte de la comunidad real.',
    settings: 'Ajusta la comunidad a tu manera.',
  },
  orbLabel: 'Esta comunidad',
  orbOpen: 'Ir a la portada de la comunidad',
};

const EN: CommunitySectionHeaderWords = {
  phrases: {
    cover: 'Who they are, what they do and how to join.',
    members: 'The people who bring this community to life.',
    agents: 'The digital agents working beside them.',
    encounters: 'The gatherings it holds, to join whenever you like.',
    worlds: 'The worlds where it meets.',
    bazaar: 'Everything this community has.',
    software: 'The tools it runs on.',
    hardware: 'Everything it has, in order and well looked after.',
    keys: 'Where each key lives and who keeps it.',
    plans: 'How it is built and how its information moves.',
    pets: 'The animals that live with it.',
    vehicles: 'Its vehicles, with inspections and insurance up to date.',
    archive: 'The written memory of the community.',
    terms: 'The rules the community gives itself.',
    summary: 'How the community is doing, at a glance.',
    balance: 'What it holds and what it uses.',
    lab: 'A test copy, apart from the real community.',
    settings: 'Set the community up your way.',
  },
  orbLabel: 'This community',
  orbOpen: 'Go to the community’s cover',
};

const PT: CommunitySectionHeaderWords = {
  phrases: {
    cover: 'Quem são, o que fazem e como se juntar a eles.',
    members: 'As pessoas que dão vida a esta comunidade.',
    agents: 'Os agentes digitais que trabalham ao lado deles.',
    encounters: 'Os encontros que realiza, para ir quando quiser.',
    worlds: 'Os mundos onde ela se reúne.',
    bazaar: 'Tudo o que esta comunidade tem.',
    software: 'As ferramentas com que funciona.',
    hardware: 'Tudo o que tem, em ordem e bem cuidado.',
    keys: 'Onde mora cada chave e quem a guarda.',
    plans: 'Como é feita e como circula sua informação.',
    pets: 'Os animais que vivem com ela.',
    vehicles: 'Seus veículos, com revisões e seguros em dia.',
    archive: 'A memória escrita da comunidade.',
    terms: 'As normas que a comunidade se dá.',
    summary: 'Como vai a comunidade, num relance.',
    balance: 'O que ela tem e o que consome.',
    lab: 'Uma cópia de testes, separada da comunidade real.',
    settings: 'Ajuste a comunidade do seu jeito.',
  },
  orbLabel: 'Esta comunidade',
  orbOpen: 'Ir à capa da comunidade',
};

export const COMMUNITY_SECTION_HEADER_UI: Record<SupportedLocale, CommunitySectionHeaderWords> = {
  es: ES,
  en: EN,
  'pt-br': PT,
  ja: {
    phrases: {
      cover: 'どんな人たちで、何をして、どう参加するか。',
      members: 'このコミュニティに命を吹き込む人たちです。',
      agents: 'そばで働くデジタルエージェントです。',
      encounters: '開かれる集まり。いつでも参加できます。',
      worlds: '集まる場所となるワールドです。',
      bazaar: 'このコミュニティが持つすべて。',
      software: 'コミュニティを支えるツールです。',
      hardware: 'コミュニティで共有している備品を探せます。',
      keys: '鍵の保管場所と管理者を確認できます。',
      plans: '仕組みと情報の流れを図で示します。',
      pets: '一緒に暮らす動物たちです。',
      vehicles: '車両の点検や保険の状況を確認できます。',
      archive: 'コミュニティの歩みを記した資料です。',
      terms: 'コミュニティが定めたルールです。',
      summary: 'コミュニティの様子をひと目で。',
      balance: '持っているものと使っているもの。',
      lab: '本物とは別の、お試し用の複製です。',
      settings: 'コミュニティを思いどおりに設定。',
    },
    orbLabel: 'このコミュニティ',
    orbOpen: 'コミュニティのトップに戻る',
  },
  ko: {
    phrases: {
      cover: '어떤 사람들이 무엇을 하는지, 참여 방법까지.',
      members: '이 커뮤니티에 생기를 불어넣는 사람들입니다.',
      agents: '곁에서 함께 일하는 디지털 에이전트입니다.',
      encounters: '커뮤니티가 여는 모임, 언제든 참여하세요.',
      worlds: '커뮤니티가 모이는 월드입니다.',
      bazaar: '이 커뮤니티가 가진 모든 것.',
      software: '커뮤니티 운영에 사용하는 도구입니다.',
      hardware: '커뮤니티에서 함께 쓰는 비품을 찾아보세요.',
      keys: '각 열쇠의 보관 장소와 관리자를 확인하세요.',
      plans: '구조와 정보의 흐름을 보여 줍니다.',
      pets: '커뮤니티와 함께 사는 동물입니다.',
      vehicles: '차량 점검 및 보험 현황을 확인하세요.',
      archive: '커뮤니티의 역사를 담은 기록입니다.',
      terms: '커뮤니티가 정한 규칙입니다.',
      summary: '커뮤니티 현황을 한눈에.',
      balance: '가진 것과 사용하는 것.',
      lab: '실제 커뮤니티와 분리된 시험용 사본입니다.',
      settings: '커뮤니티를 원하는 대로 설정하세요.',
    },
    orbLabel: '이 커뮤니티',
    orbOpen: '커뮤니티 표지로 돌아가기',
  },
};

export function isCommunitySectionId(id: string): id is CommunitySectionId {
  return (COMMUNITY_SECTION_IDS as readonly string[]).includes(id);
}
