/**
 * «Encuentros» (/calendar/), five locales: the city's encounters as a list by
 * month (the default) or as the month grid. Screen words: «encuentro», never
 * ritual; the nav already calls the room «Encuentros» / «Gatherings».
 * Rows reuse the register's own words (modes, «De la ciudad», the countdown)
 * from i18n/communities.ts; only what this page adds lives here.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface EncuentrosMessages {
  readonly title: string;
  readonly lead: string;
  /** The section head's phrase (at most 11 words): the city's list, your agenda's, a community's. */
  readonly headPhrase: string;
  readonly headPhraseMine: string;
  readonly headPhraseCommunity: string;
  /** The group of the two view buttons, for screen readers. */
  readonly viewsLabel: string;
  readonly viewList: string;
  readonly viewMonth: string;
  /** The list's bar (2026-12-02): the search box and the filter by how it is held. */
  readonly searchPlaceholder: string;
  readonly searchLabel: string;
  readonly filterLabel: string;
  readonly filterAll: string;
  readonly noneFound: string;
  /** When there is nothing coming. */
  readonly empty: string;
  /** Under the list: each community has its own feed. */
  readonly note: string;
  /** The main way in: the live feed, the register's gatherings and the city's, each once. */
  readonly subscribeAll: string;
  readonly subscribeAllTitle: string;
  /** The fold that explains the single feeds. */
  readonly subscribeOptions: string;
  readonly subscribeRegister: string;
  readonly subscribeRegisterNote: string;
  readonly subscribeCommunityNote: string;
}

const ES: EncuentrosMessages = {
  title: 'Encuentros',
  lead: 'Todos los encuentros abiertos de la ciudad, en persona o en línea.',
  headPhrase: 'Encuentros abiertos de la ciudad, en persona o en línea.',
  headPhraseMine: 'Los encuentros a los que irás, los más próximos primero.',
  headPhraseCommunity: 'Los encuentros públicos de esta comunidad, en persona o en línea.',
  viewsLabel: 'Cómo verlos',
  viewList: 'Lista',
  viewMonth: 'Mes',
  searchPlaceholder: 'Nombre, comunidad o lugar',
  searchLabel: 'Buscar un encuentro',
  filterLabel: 'Filtrar por cómo se celebra',
  filterAll: 'Todos',
  noneFound: 'Ningún encuentro con esa búsqueda.',
  empty: 'No hay encuentros anunciados por ahora.',
  note: 'Los encuentros con hora se guardan en UTC. Los de día entero se ven igual en todo el mundo. Cada comunidad tiene también el suyo, para suscribirse desde su página.',
  subscribeAll: 'Suscribirte a todos los encuentros',
  subscribeAllTitle:
    'Un solo calendario con todos los encuentros abiertos: los del registro y los publicados desde la ciudad, cada uno una vez.',
  subscribeOptions: 'Otras formas de suscribirte',
  subscribeRegister: 'Calendario del registro',
  subscribeRegisterNote:
    'Solo los del registro, escrito al construir la web: no trae los publicados desde la ciudad después. Es el enlace de siempre y sigue funcionando.',
  subscribeCommunityNote:
    'Si solo quieres seguir una comunidad, cada una tiene el suyo en su página.',
};

const EN: EncuentrosMessages = {
  title: 'Gatherings',
  lead: 'Every open gathering of the city, in person or online.',
  headPhrase: 'Open gatherings of the city, in person or online.',
  headPhraseMine: 'The gatherings you are going to, soonest first.',
  headPhraseCommunity: 'The public gatherings of this community, in person or online.',
  viewsLabel: 'How to see them',
  viewList: 'List',
  viewMonth: 'Month',
  searchPlaceholder: 'Name, community or place',
  searchLabel: 'Search for an encounter',
  filterLabel: 'Filter by how it is held',
  filterAll: 'All',
  noneFound: 'No encounter matches that search.',
  empty: 'No gatherings announced for now.',
  note: 'Timed gatherings are kept in UTC. Whole-day ones look the same everywhere. Each community also has its own, to subscribe to from its page.',
  subscribeAll: 'Subscribe to all encounters',
  subscribeAllTitle:
    "One calendar with every open encounter: the register's and the ones published from the city, each once.",
  subscribeOptions: 'Other ways to subscribe',
  subscribeRegister: 'Register calendar',
  subscribeRegisterNote:
    "Only the register's, written when the site is built: it misses the ones published from the city afterwards. It is the usual link and still works.",
  subscribeCommunityNote: 'To follow just one community, each has its own on its page.',
};

const JA: EncuentrosMessages = {
  title: '集まり',
  lead: '都市のすべての公開の集まり。対面でもオンラインでも。',
  headPhrase: '都市の公開の集まり。対面でもオンラインでも。',
  headPhraseMine: 'あなたが参加する集まり。近い順。',
  headPhraseCommunity: 'このコミュニティの公開の集まり。対面でもオンラインでも。',
  viewsLabel: '表示方法',
  viewList: '一覧',
  viewMonth: '月',
  searchPlaceholder: '名前、コミュニティ、場所',
  searchLabel: '集まりを検索',
  filterLabel: '開催方法で絞り込む',
  filterAll: 'すべて',
  noneFound: '該当する集まりはありません。',
  empty: '今のところ告知された集まりはありません。',
  note: '時刻のある集まりは UTC で保存されます。終日の集まりはどこでも同じ日に見えます。各コミュニティにも独自のカレンダーがあり、そのページから購読できます。',
  subscribeAll: 'すべての集まりを購読',
  subscribeAllTitle:
    '開かれたすべての集まりを1つのカレンダーに: 登録簿のものと都市から公開されたもの、重複なし。',
  subscribeOptions: 'ほかの購読方法',
  subscribeRegister: '登録簿のカレンダー',
  subscribeRegisterNote:
    '登録簿の集まりのみ。サイトのビルド時に書き出されるため、その後に都市から公開された集まりは含まれません。従来のリンクで、そのまま使えます。',
  subscribeCommunityNote: '1つのコミュニティだけ追うなら、各ページに専用のカレンダーがあります。',
};

const KO: EncuentrosMessages = {
  title: '모임',
  lead: '도시의 모든 공개 모임, 대면이든 온라인이든.',
  headPhrase: '도시의 공개 모임, 대면이든 온라인이든.',
  headPhraseMine: '참석하기로 한 모임, 가까운 순.',
  headPhraseCommunity: '이 커뮤니티의 공개 모임, 대면이든 온라인이든.',
  viewsLabel: '보는 방법',
  viewList: '목록',
  viewMonth: '월',
  searchPlaceholder: '이름, 커뮤니티, 장소',
  searchLabel: '모임 검색',
  filterLabel: '진행 방식으로 필터',
  filterAll: '전체',
  noneFound: '해당하는 모임이 없습니다.',
  empty: '지금은 공지된 모임이 없습니다.',
  note: '시간이 있는 모임은 UTC로 저장됩니다. 종일 모임은 어디서나 같은 날로 보입니다. 각 커뮤니티에도 자체 달력이 있어 그 페이지에서 구독할 수 있습니다.',
  subscribeAll: '모든 모임 구독',
  subscribeAllTitle:
    '열린 모든 모임을 하나의 달력으로: 등록부의 모임과 도시에서 공개한 모임을 중복 없이.',
  subscribeOptions: '다른 구독 방법',
  subscribeRegister: '등록부 달력',
  subscribeRegisterNote:
    '등록부의 모임만 담으며 사이트를 빌드할 때 작성됩니다. 이후 도시에서 공개한 모임은 빠집니다. 기존 링크이며 계속 작동합니다.',
  subscribeCommunityNote: '한 커뮤니티만 따르려면 각 페이지에 자체 달력이 있습니다.',
};

const PT_BR: EncuentrosMessages = {
  title: 'Encontros',
  lead: 'Todos os encontros abertos da cidade, presenciais ou online.',
  headPhrase: 'Encontros abertos da cidade, presenciais ou online.',
  headPhraseMine: 'Os encontros a que você vai, os mais próximos primeiro.',
  headPhraseCommunity: 'Os encontros públicos desta comunidade, presenciais ou online.',
  viewsLabel: 'Como vê-los',
  viewList: 'Lista',
  viewMonth: 'Mês',
  searchPlaceholder: 'Nome, comunidade ou lugar',
  searchLabel: 'Buscar um encontro',
  filterLabel: 'Filtrar por como acontece',
  filterAll: 'Todos',
  noneFound: 'Nenhum encontro com essa busca.',
  empty: 'Nenhum encontro anunciado por enquanto.',
  note: 'Encontros com horário são guardados em UTC. Os de dia inteiro aparecem iguais no mundo todo. Cada comunidade também tem o seu, para assinar na página dela.',
  subscribeAll: 'Assinar todos os encontros',
  subscribeAllTitle:
    'Um só calendário com todos os encontros abertos: os do registro e os publicados pela cidade, cada um uma vez.',
  subscribeOptions: 'Outras formas de assinar',
  subscribeRegister: 'Calendário do registro',
  subscribeRegisterNote:
    'Só os do registro, escrito quando o site é construído: não traz os publicados pela cidade depois. É o link de sempre e continua funcionando.',
  subscribeCommunityNote: 'Para seguir só uma comunidade, cada uma tem o seu na página dela.',
};

export const ENCUENTROS_UI: Readonly<Record<SupportedLocale, EncuentrosMessages>> = {
  es: ES,
  en: EN,
  ja: JA,
  ko: KO,
  'pt-br': PT_BR,
};
