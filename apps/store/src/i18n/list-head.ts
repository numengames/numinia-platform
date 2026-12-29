/**
 * The words of a list's head (chrome/ListHead.astro): the columns a list of
 * rows is put in order by.
 */
import type { SupportedLocale } from '@numinia/domain';

export interface ListHeadWords {
  /** The group's name, for a reader that does not see it. */
  readonly label: string;
  /** A column's tooltip: «Ordenar por {c}». */
  readonly sortBy: string;
  readonly name: string;
  readonly kind: string;
  readonly place: string;
  readonly next: string;
  readonly heldCount: string;
  readonly access: string;
  /** Your part in it. */
  readonly role: string;
  readonly state: string;
  readonly world: string;
  readonly owner: string;
  readonly inside: string;
  readonly date: string;
  readonly encounter: string;
  readonly community: string;
  readonly mode: string;
  /** The house's rooms: their bar's words. */
  readonly search: string;
  readonly filterLabel: string;
  readonly filterAll: string;
  readonly noneFound: string;
  readonly countOf: string;
  readonly visibility: string;
  readonly person: string;
  readonly firstSeen: string;
  readonly lastSeen: string;
  readonly communities: string;
  readonly server: string;
  readonly charts: string;
  readonly byServer: string;
  readonly serversRoom: string;
  readonly viewLabel: string;
  readonly viewGrid: string;
  readonly viewList: string;
  readonly withCommunity: string;
  readonly withoutCommunity: string;
  readonly roleHere: string;
  readonly cityRank: string;
  readonly noRole: string;
  readonly others: string;
  readonly ownersOnly: string;
  readonly searchEncounters: string;
  readonly searchWorlds: string;
  readonly upcoming: string;
  readonly held: string;
  readonly mayEnter: string;
  /** The house's worlds room: a world's short card, its sheet, the charts. */
  readonly insideCount: string;
  readonly engine: string;
  readonly openSheet: string;
  readonly closeSheet: string;
  readonly newEmpty: string;
  readonly peopleInside: string;
  readonly engineLine: string;
  readonly engineBehind: string;
  readonly worldByWorld: string;
  readonly more: string;
  readonly tools: string;
}

const es: ListHeadWords = {
  label: 'Ordenar la lista',
  sortBy: 'Ordenar por {c}',
  name: 'Comunidad',
  kind: 'Qué es',
  place: 'Lugar',
  next: 'Próximo encuentro',
  heldCount: 'Celebrados',
  access: 'Acceso',
  role: 'Tu papel',
  state: 'Estado',
  world: 'Mundo',
  owner: 'De quién',
  inside: 'Dentro',
  date: 'Fecha',
  encounter: 'Encuentro',
  community: 'Comunidad',
  mode: 'Cómo',
  search: 'Buscar',
  filterLabel: 'Filtro',
  filterAll: 'Todas',
  noneFound: 'Nada coincide con lo que buscas.',
  countOf: '{n} de {m}',
  visibility: 'Visibilidad',
  person: 'Persona',
  firstSeen: 'Primera vez',
  lastSeen: 'Última vez',
  communities: 'Comunidades',
  server: 'Servidor',
  charts: 'Gráficas',
  byServer: 'Mundos por servidor',
  serversRoom: 'Abrir la sala de servidores',
  viewLabel: 'Vista',
  viewGrid: 'Cuadrícula',
  viewList: 'Lista',
  withCommunity: 'Con comunidad',
  withoutCommunity: 'Sin comunidad',
  roleHere: 'Rol aquí',
  cityRank: 'Rango en la ciudad',
  noRole: 'Sin rol',
  others: 'Otros',
  ownersOnly: 'Solo superadministradores',
  searchEncounters: 'Encuentro o lugar',
  searchWorlds: 'Nombre del mundo',
  upcoming: 'Próximos',
  held: 'Ya celebrados',
  mayEnter: 'Pueden entrar',
  insideCount: '{n} personas dentro',
  engine: 'Motor',
  openSheet: 'Abrir la ficha de {w}',
  closeSheet: 'Cerrar la ficha',
  newEmpty: 'Crear uno vacío',
  peopleInside: 'Personas dentro',
  engineLine: 'Motor vigente {v}.',
  engineBehind: '{n} mundos pueden actualizarse.',
  worldByWorld: 'Ver mundo a mundo',
  more: 'Ver más',
  tools: 'Herramientas',
};

const en: ListHeadWords = {
  label: 'Sort the list',
  sortBy: 'Sort by {c}',
  name: 'Community',
  kind: 'What it is',
  place: 'Place',
  next: 'Next encounter',
  heldCount: 'Held',
  access: 'Access',
  role: 'Your role',
  state: 'State',
  world: 'World',
  owner: 'Whose',
  inside: 'Inside',
  date: 'Date',
  encounter: 'Encounter',
  community: 'Community',
  mode: 'How',
  search: 'Search',
  filterLabel: 'Filter',
  filterAll: 'All',
  noneFound: 'Nothing matches your search.',
  countOf: '{n} of {m}',
  visibility: 'Visibility',
  person: 'Person',
  firstSeen: 'First time',
  lastSeen: 'Last time',
  communities: 'Communities',
  server: 'Server',
  charts: 'Charts',
  byServer: 'Running, by server',
  serversRoom: 'Open the servers room',
  viewLabel: 'View',
  viewGrid: 'Grid',
  viewList: 'List',
  withCommunity: 'In a community',
  withoutCommunity: 'In no community',
  roleHere: 'Role here',
  cityRank: 'Rank in the city',
  noRole: 'No role',
  others: 'Others',
  ownersOnly: 'Owners only',
  searchEncounters: 'Encounter or place',
  searchWorlds: 'World’s name',
  upcoming: 'Coming',
  held: 'Already held',
  mayEnter: 'May enter',
  insideCount: '{n} people inside',
  engine: 'Engine',
  openSheet: 'Open the sheet of {w}',
  closeSheet: 'Close the sheet',
  newEmpty: 'Create an empty one',
  peopleInside: 'People inside',
  engineLine: 'Current engine {v}.',
  engineBehind: '{n} worlds can be updated.',
  worldByWorld: 'See world by world',
  more: 'See more',
  tools: 'Tools',
};

const ja: ListHeadWords = {
  label: '一覧の並び替え',
  sortBy: '{c}で並び替え',
  name: 'コミュニティ',
  kind: '種類',
  place: '場所',
  next: '次の集まり',
  heldCount: '開催回数',
  access: '公開範囲',
  role: 'あなたの役割',
  state: '状態',
  world: 'ワールド',
  owner: '持ち主',
  inside: '中にいる人',
  date: '日付',
  encounter: '集まり',
  community: 'コミュニティ',
  mode: '形式',
  search: '検索',
  filterLabel: '絞り込み',
  filterAll: 'すべて',
  noneFound: '検索に一致するものはありません。',
  countOf: '{m}件中{n}件',
  visibility: '公開範囲',
  person: '人',
  firstSeen: '初回',
  lastSeen: '最終',
  communities: 'コミュニティ',
  server: 'サーバー',
  charts: 'グラフ',
  byServer: 'サーバー別の稼働数',
  serversRoom: 'サーバーの部屋を開く',
  viewLabel: '表示',
  viewGrid: 'グリッド',
  viewList: 'リスト',
  withCommunity: 'コミュニティあり',
  withoutCommunity: 'コミュニティなし',
  roleHere: 'ここでの役割',
  cityRank: '街でのランク',
  noRole: '役割なし',
  others: 'その他',
  ownersOnly: 'オーナー専用',
  searchEncounters: '集まりか場所',
  searchWorlds: 'ワールド名',
  upcoming: '今後',
  held: '開催済み',
  mayEnter: '入れる人',
  insideCount: '中に{n}人',
  engine: 'エンジン',
  openSheet: '{w}の詳細を開く',
  closeSheet: '詳細を閉じる',
  newEmpty: '空のワールドを作成',
  peopleInside: '中にいる人',
  engineLine: '現行エンジン {v}。',
  engineBehind: '{n}件のワールドを更新できます。',
  worldByWorld: 'ワールドごとに見る',
  more: 'もっと見る',
  tools: 'ツール',
};

const ko: ListHeadWords = {
  label: '목록 정렬',
  sortBy: '{c} 기준 정렬',
  name: '커뮤니티',
  kind: '종류',
  place: '장소',
  next: '다음 모임',
  heldCount: '개최 횟수',
  access: '공개 범위',
  role: '내 역할',
  state: '상태',
  world: '월드',
  owner: '소유자',
  inside: '안에 있는 사람',
  date: '날짜',
  encounter: '모임',
  community: '커뮤니티',
  mode: '방식',
  search: '검색',
  filterLabel: '필터',
  filterAll: '전체',
  noneFound: '검색 결과가 없습니다.',
  countOf: '{m}개 중 {n}개',
  visibility: '공개 범위',
  person: '사람',
  firstSeen: '처음',
  lastSeen: '마지막',
  communities: '커뮤니티',
  server: '서버',
  charts: '차트',
  byServer: '서버별 실행 중',
  serversRoom: '서버 방 열기',
  viewLabel: '보기',
  viewGrid: '격자',
  viewList: '목록',
  withCommunity: '커뮤니티 있음',
  withoutCommunity: '커뮤니티 없음',
  roleHere: '이곳의 역할',
  cityRank: '도시 등급',
  noRole: '역할 없음',
  others: '기타',
  ownersOnly: '소유자 전용',
  searchEncounters: '모임 또는 장소',
  searchWorlds: '월드 이름',
  upcoming: '예정',
  held: '개최 완료',
  mayEnter: '입장 가능',
  insideCount: '안에 {n}명',
  engine: '엔진',
  openSheet: '{w} 상세 열기',
  closeSheet: '상세 닫기',
  newEmpty: '빈 월드 만들기',
  peopleInside: '안에 있는 사람',
  engineLine: '현재 엔진 {v}.',
  engineBehind: '월드 {n}개를 업데이트할 수 있습니다.',
  worldByWorld: '월드별로 보기',
  more: '더 보기',
  tools: '도구',
};

const ptBr: ListHeadWords = {
  label: 'Ordenar a lista',
  sortBy: 'Ordenar por {c}',
  name: 'Comunidade',
  kind: 'O que é',
  place: 'Lugar',
  next: 'Próximo encontro',
  heldCount: 'Realizados',
  access: 'Acesso',
  role: 'Seu papel',
  state: 'Estado',
  world: 'Mundo',
  owner: 'De quem',
  inside: 'Dentro',
  date: 'Data',
  encounter: 'Encontro',
  community: 'Comunidade',
  mode: 'Como',
  search: 'Buscar',
  filterLabel: 'Filtro',
  filterAll: 'Todas',
  noneFound: 'Nada corresponde à sua busca.',
  countOf: '{n} de {m}',
  visibility: 'Visibilidade',
  person: 'Pessoa',
  firstSeen: 'Primeira vez',
  lastSeen: 'Última vez',
  communities: 'Comunidades',
  server: 'Servidor',
  charts: 'Gráficos',
  byServer: 'Em execução, por servidor',
  serversRoom: 'Abrir a sala de servidores',
  viewLabel: 'Visualização',
  viewGrid: 'Grade',
  viewList: 'Lista',
  withCommunity: 'Com comunidade',
  withoutCommunity: 'Sem comunidade',
  roleHere: 'Papel aqui',
  cityRank: 'Posto na cidade',
  noRole: 'Sem papel',
  others: 'Outros',
  ownersOnly: 'Só proprietários',
  searchEncounters: 'Encontro ou lugar',
  searchWorlds: 'Nome do mundo',
  upcoming: 'Próximos',
  held: 'Já realizados',
  mayEnter: 'Podem entrar',
  insideCount: '{n} pessoas dentro',
  engine: 'Motor',
  openSheet: 'Abrir a ficha de {w}',
  closeSheet: 'Fechar a ficha',
  newEmpty: 'Criar um vazio',
  peopleInside: 'Pessoas dentro',
  engineLine: 'Motor atual {v}.',
  engineBehind: '{n} mundos podem ser atualizados.',
  worldByWorld: 'Ver mundo a mundo',
  more: 'Ver mais',
  tools: 'Ferramentas',
};

export const LIST_HEAD_UI: Readonly<Record<SupportedLocale, ListHeadWords>> = {
  es,
  en,
  ja,
  ko,
  'pt-br': ptBr,
};
