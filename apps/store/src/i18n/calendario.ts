/** The words the one calendar adds, for the city's and for a community's (five locales). */
import type { SupportedLocale } from '@numinia/domain';

export interface CalendarioMessages {
  readonly title: string;
  readonly phraseCommunity: string;
  readonly kind: string;
  readonly calendar: string;
  readonly calendars: string;
  readonly meetings: string;
  readonly when: string;
  readonly coming: string;
  readonly past: string;
  readonly next: string;
  readonly subscribe: string;
  readonly nextMonth: string;
  readonly running: string;
  readonly soonMark: string;
  readonly pastMark: string;
  readonly mineEmpty: string;
  readonly liveFailed: string;
  readonly mineFailed: string;
}

export const CALENDARIO_UI: Readonly<Record<SupportedLocale, CalendarioMessages>> = {
  es: {
    title: 'Calendario',
    phraseCommunity: 'Qué pasa en esta comunidad y cuándo.',
    kind: 'Encuentro',
    calendar: 'Calendario',
    calendars: 'Calendarios',
    meetings: 'Encuentros',
    when: 'Cuándo',
    coming: 'Próximos',
    past: 'Ya pasaron',
    next: 'Lo próximo',
    subscribe: 'Suscribirme',
    nextMonth: 'Ver el mes siguiente',
    running: 'En curso',
    soonMark: 'Próximo',
    pastMark: 'Pasado',
    mineEmpty: 'Todavía no te has apuntado a ningún encuentro.',
    liveFailed: 'No se han podido leer los encuentros publicados desde la ciudad.',
    mineFailed: 'No se ha podido leer a qué te has apuntado.',
  },
  en: {
    title: 'Calendar',
    phraseCommunity: 'What happens in this community, and when.',
    kind: 'Gathering',
    calendar: 'Calendar',
    calendars: 'Calendars',
    meetings: 'Gatherings',
    when: 'When',
    coming: 'Coming',
    past: 'Past',
    next: 'Coming up',
    subscribe: 'Subscribe',
    nextMonth: 'See next month',
    running: 'On now',
    soonMark: 'Coming',
    pastMark: 'Past',
    mineEmpty: 'You have not signed up to any gathering yet.',
    liveFailed: 'The gatherings published from the city could not be read.',
    mineFailed: 'What you signed up to could not be read.',
  },
  ja: {
    title: 'カレンダー',
    phraseCommunity: 'このコミュニティで、いつ何があるか。',
    kind: '集まり',
    calendar: 'カレンダー',
    calendars: 'カレンダー',
    meetings: '集まり',
    when: '時期',
    coming: 'これから',
    past: '終了',
    next: 'これからの予定',
    subscribe: '購読する',
    nextMonth: '翌月を見る',
    running: '開催中',
    soonMark: '開催予定',
    pastMark: '終了',
    mineEmpty: 'まだ参加予定の集まりはありません。',
    liveFailed: '街から公開された集まりを読み込めませんでした。',
    mineFailed: '参加予定を読み込めませんでした。',
  },
  ko: {
    title: '캘린더',
    phraseCommunity: '이 커뮤니티에서 언제 무엇이 열리는지.',
    kind: '모임',
    calendar: '캘린더',
    calendars: '캘린더',
    meetings: '모임',
    when: '시기',
    coming: '예정',
    past: '지난 모임',
    next: '다가오는 일정',
    subscribe: '구독하기',
    nextMonth: '다음 달 보기',
    running: '진행 중',
    soonMark: '예정',
    pastMark: '종료',
    mineEmpty: '아직 참여 신청한 모임이 없습니다.',
    liveFailed: '도시에서 공개한 모임을 읽지 못했습니다.',
    mineFailed: '참여 신청 내역을 읽지 못했습니다.',
  },
  'pt-br': {
    title: 'Calendário',
    phraseCommunity: 'O que acontece nesta comunidade e quando.',
    kind: 'Encontro',
    calendar: 'Calendário',
    calendars: 'Calendários',
    meetings: 'Encontros',
    when: 'Quando',
    coming: 'Próximos',
    past: 'Já passaram',
    next: 'O que vem aí',
    subscribe: 'Assinar',
    nextMonth: 'Ver o mês seguinte',
    running: 'Em andamento',
    soonMark: 'Próximo',
    pastMark: 'Encerrado',
    mineEmpty: 'Você ainda não se inscreveu em nenhum encontro.',
    liveFailed: 'Não foi possível ler os encontros publicados pela cidade.',
    mineFailed: 'Não foi possível ler suas inscrições.',
  },
};
