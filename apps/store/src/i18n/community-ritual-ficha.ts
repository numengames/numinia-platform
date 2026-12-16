/**
 * Community and Ritual Ficha i18n — labels for community and encounter sheets.
 *
 * These labels extend the base Ficha UI with type-specific strings for
 * communities (family: Agents) and rituals/encounters (family: Activities & Events).
 */

import type { SupportedLocale } from '@numinia/domain';

/** Labels for community-specific ficha fields. */
export interface CommunityFichaUI {
  readonly typeCommunity: string;
  readonly typeFestival: string;
  readonly typeConference: string;
  readonly typeAssociation: string;
  readonly statusFounder: string;
  readonly statusOpened: string;
  readonly upcomingEncounters: string;
  readonly heldEncounters: string;
  readonly places: string;
  readonly homeWorld: string;
  readonly homeInProgress: string;
  readonly homeToOpen: string;
  readonly operator: string;
  readonly none: string;
  /** Block section titles */
  readonly blockEncounters: string;
  readonly blockPeople: string;
  readonly blockWorlds: string;
  readonly blockRules: string;
  readonly blockDetails: string;
  /** Actions */
  readonly follow: string;
  readonly unfollow: string;
  readonly edit: string;
}

/** Labels for ritual/encounter-specific ficha fields. */
export interface RitualFichaUI {
  readonly typeEncounter: string;
  readonly statusUpcoming: string;
  readonly statusHeld: string;
  readonly statusCancelled: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly duration: string;
  readonly dayOne: string;
  readonly dayMany: string;
  readonly location: string;
  readonly mode: string;
  readonly modeInPerson: string;
  readonly modeOnline: string;
  readonly modeMixed: string;
  readonly programme: string;
  readonly organizedBy: string;
  readonly occursIn: string;
  readonly ofTheCity: string;
  /** Block section titles */
  readonly blockWhenWhere: string;
  readonly blockProgramme: string;
  readonly blockAfter: string;
  /** Actions */
  readonly join: string;
  readonly addToCalendar: string;
  readonly share: string;
  readonly cancel: string;
  readonly held: string;
  readonly cancelled: string;
}

const communityEs: CommunityFichaUI = {
  typeCommunity: 'Comunidad',
  typeFestival: 'Festival',
  typeConference: 'Conferencia',
  typeAssociation: 'Asociación',
  statusFounder: 'Fundadora',
  statusOpened: 'Abierta',
  upcomingEncounters: 'Próximos encuentros',
  heldEncounters: 'Encuentros celebrados',
  places: 'Lugares',
  homeWorld: 'Sede',
  homeInProgress: 'En construcción',
  homeToOpen: 'Por abrir',
  operator: 'Operador',
  none: 'Ninguno',
  blockEncounters: 'Encuentros',
  blockPeople: 'Gente',
  blockWorlds: 'Mundos',
  blockRules: 'Normas',
  blockDetails: 'Detalles',
  follow: 'Seguir',
  unfollow: 'Dejar de seguir',
  edit: 'Editar',
};

const communityEn: CommunityFichaUI = {
  typeCommunity: 'Community',
  typeFestival: 'Festival',
  typeConference: 'Conference',
  typeAssociation: 'Association',
  statusFounder: 'Founder',
  statusOpened: 'Opened',
  upcomingEncounters: 'Upcoming encounters',
  heldEncounters: 'Held encounters',
  places: 'Places',
  homeWorld: 'Home',
  homeInProgress: 'Under construction',
  homeToOpen: 'To open',
  operator: 'Operator',
  none: 'None',
  blockEncounters: 'Encounters',
  blockPeople: 'People',
  blockWorlds: 'Worlds',
  blockRules: 'Rules',
  blockDetails: 'Details',
  follow: 'Follow',
  unfollow: 'Unfollow',
  edit: 'Edit',
};

const communityJa: CommunityFichaUI = {
  typeCommunity: 'コミュニティ',
  typeFestival: 'フェスティバル',
  typeConference: 'カンファレンス',
  typeAssociation: '協会',
  statusFounder: '創設者',
  statusOpened: '開設済み',
  upcomingEncounters: '今後のミーティング',
  heldEncounters: '開催済みミーティング',
  places: '場所',
  homeWorld: 'ホーム',
  homeInProgress: '建設中',
  homeToOpen: '開設予定',
  operator: 'オペレーター',
  none: 'なし',
  blockEncounters: 'ミーティング',
  blockPeople: '人々',
  blockWorlds: 'ワールド',
  blockRules: 'ルール',
  blockDetails: '詳細',
  follow: 'フォロー',
  unfollow: 'フォロー解除',
  edit: '編集',
};

const communityKo: CommunityFichaUI = {
  typeCommunity: '커뮤니티',
  typeFestival: '페스티벌',
  typeConference: '컨퍼런스',
  typeAssociation: '협회',
  statusFounder: '설립자',
  statusOpened: '개설됨',
  upcomingEncounters: '다가오는 만남',
  heldEncounters: '개최된 만남',
  places: '장소',
  homeWorld: '홈',
  homeInProgress: '건설 중',
  homeToOpen: '개설 예정',
  operator: '운영자',
  none: '없음',
  blockEncounters: '만남',
  blockPeople: '사람들',
  blockWorlds: '월드',
  blockRules: '규칙',
  blockDetails: '세부 정보',
  follow: '팔로우',
  unfollow: '언팔로우',
  edit: '편집',
};

const communityPtBr: CommunityFichaUI = {
  typeCommunity: 'Comunidade',
  typeFestival: 'Festival',
  typeConference: 'Conferência',
  typeAssociation: 'Associação',
  statusFounder: 'Fundadora',
  statusOpened: 'Aberta',
  upcomingEncounters: 'Próximos encontros',
  heldEncounters: 'Encontros realizados',
  places: 'Lugares',
  homeWorld: 'Sede',
  homeInProgress: 'Em construção',
  homeToOpen: 'A abrir',
  operator: 'Operador',
  none: 'Nenhum',
  blockEncounters: 'Encontros',
  blockPeople: 'Pessoas',
  blockWorlds: 'Mundos',
  blockRules: 'Regras',
  blockDetails: 'Detalhes',
  follow: 'Seguir',
  unfollow: 'Deixar de seguir',
  edit: 'Editar',
};

const ritualEs: RitualFichaUI = {
  typeEncounter: 'Encuentro',
  statusUpcoming: 'Próximo',
  statusHeld: 'Celebrado',
  statusCancelled: 'Cancelado',
  startsAt: 'Empieza',
  endsAt: 'Termina',
  duration: 'Duración',
  dayOne: '1 día',
  dayMany: '{n} días',
  location: 'Lugar',
  mode: 'Modalidad',
  modeInPerson: 'Presencial',
  modeOnline: 'En línea',
  modeMixed: 'Mixto',
  programme: 'Programa',
  organizedBy: 'Organiza',
  occursIn: 'Ocurre en',
  ofTheCity: 'De la ciudad',
  blockWhenWhere: 'Cuándo y dónde',
  blockProgramme: 'Programa',
  blockAfter: 'Después',
  join: 'Apuntarme',
  addToCalendar: 'A mi calendario',
  share: 'Compartir',
  cancel: 'Cancelar',
  held: 'Ya celebrado',
  cancelled: 'Cancelado',
};

const ritualEn: RitualFichaUI = {
  typeEncounter: 'Encounter',
  statusUpcoming: 'Upcoming',
  statusHeld: 'Held',
  statusCancelled: 'Cancelled',
  startsAt: 'Starts',
  endsAt: 'Ends',
  duration: 'Duration',
  dayOne: '1 day',
  dayMany: '{n} days',
  location: 'Location',
  mode: 'Mode',
  modeInPerson: 'In person',
  modeOnline: 'Online',
  modeMixed: 'Mixed',
  programme: 'Programme',
  organizedBy: 'Organized by',
  occursIn: 'Occurs in',
  ofTheCity: "City's own",
  blockWhenWhere: 'When & where',
  blockProgramme: 'Programme',
  blockAfter: 'After',
  join: 'Join',
  addToCalendar: 'Add to calendar',
  share: 'Share',
  cancel: 'Cancel',
  held: 'Already held',
  cancelled: 'Cancelled',
};

const ritualJa: RitualFichaUI = {
  typeEncounter: 'ミーティング',
  statusUpcoming: '今後',
  statusHeld: '開催済み',
  statusCancelled: 'キャンセル',
  startsAt: '開始',
  endsAt: '終了',
  duration: '期間',
  dayOne: '1日',
  dayMany: '{n}日',
  location: '場所',
  mode: 'モード',
  modeInPerson: '対面',
  modeOnline: 'オンライン',
  modeMixed: 'ハイブリッド',
  programme: 'プログラム',
  organizedBy: '主催',
  occursIn: '開催場所',
  ofTheCity: '街のイベント',
  blockWhenWhere: 'いつ・どこで',
  blockProgramme: 'プログラム',
  blockAfter: '終了後',
  join: '参加',
  addToCalendar: 'カレンダーに追加',
  share: '共有',
  cancel: 'キャンセル',
  held: '終了済み',
  cancelled: 'キャンセル済み',
};

const ritualKo: RitualFichaUI = {
  typeEncounter: '만남',
  statusUpcoming: '예정',
  statusHeld: '개최됨',
  statusCancelled: '취소됨',
  startsAt: '시작',
  endsAt: '종료',
  duration: '기간',
  dayOne: '1일',
  dayMany: '{n}일',
  location: '장소',
  mode: '방식',
  modeInPerson: '대면',
  modeOnline: '온라인',
  modeMixed: '하이브리드',
  programme: '프로그램',
  organizedBy: '주최',
  occursIn: '개최 장소',
  ofTheCity: '도시 이벤트',
  blockWhenWhere: '언제 & 어디서',
  blockProgramme: '프로그램',
  blockAfter: '종료 후',
  join: '참가',
  addToCalendar: '캘린더에 추가',
  share: '공유',
  cancel: '취소',
  held: '종료됨',
  cancelled: '취소됨',
};

const ritualPtBr: RitualFichaUI = {
  typeEncounter: 'Encontro',
  statusUpcoming: 'Próximo',
  statusHeld: 'Realizado',
  statusCancelled: 'Cancelado',
  startsAt: 'Começa',
  endsAt: 'Termina',
  duration: 'Duração',
  dayOne: '1 dia',
  dayMany: '{n} dias',
  location: 'Local',
  mode: 'Modalidade',
  modeInPerson: 'Presencial',
  modeOnline: 'Online',
  modeMixed: 'Misto',
  programme: 'Programa',
  organizedBy: 'Organizado por',
  occursIn: 'Ocorre em',
  ofTheCity: 'Da cidade',
  blockWhenWhere: 'Quando e onde',
  blockProgramme: 'Programa',
  blockAfter: 'Depois',
  join: 'Participar',
  addToCalendar: 'Adicionar ao calendário',
  share: 'Compartilhar',
  cancel: 'Cancelar',
  held: 'Já realizado',
  cancelled: 'Cancelado',
};

export const COMMUNITY_FICHA_UI: Record<SupportedLocale, CommunityFichaUI> = {
  es: communityEs,
  en: communityEn,
  ja: communityJa,
  ko: communityKo,
  'pt-br': communityPtBr,
};

export const RITUAL_FICHA_UI: Record<SupportedLocale, RitualFichaUI> = {
  es: ritualEs,
  en: ritualEn,
  ja: ritualJa,
  ko: ritualKo,
  'pt-br': ritualPtBr,
};
