/** Words of «this page is not here» and its doors. */
import type { SupportedLocale } from '@numinia/domain';

export interface GoneWords {
  readonly now: string;
  readonly nowLine: string;
  readonly enter: string;
  readonly communitiesLine: string;
  readonly explore: string;
  readonly calendar: string;
  readonly calendarLine: string;
  readonly see: string;
  readonly invitationGone: string;
  /** What the three doors are. */
  readonly city: string;
}

export const GONE_UI: Readonly<Record<SupportedLocale, GoneWords>> = {
  es: {
    city: 'La ciudad',
    now: 'Ahora',
    nowLine: 'Lo que está pasando.',
    enter: 'Entrar',
    communitiesLine: 'Encuentra la tuya.',
    explore: 'Explorar',
    calendar: 'Calendario',
    calendarLine: 'Los próximos encuentros.',
    see: 'Ver',
    invitationGone: 'Esta invitación ya no vale',
  },
  en: {
    city: 'The city',
    now: 'Now',
    nowLine: 'What is happening.',
    enter: 'Enter',
    communitiesLine: 'Find yours.',
    explore: 'Explore',
    calendar: 'Calendar',
    calendarLine: 'The coming encounters.',
    see: 'See',
    invitationGone: 'This invitation no longer holds',
  },
  ja: {
    city: '都市',
    now: 'いま',
    nowLine: 'いま起きていること。',
    enter: '入る',
    communitiesLine: 'あなたの居場所を。',
    explore: '探す',
    calendar: 'カレンダー',
    calendarLine: '今後の集まり。',
    see: '見る',
    invitationGone: 'この招待は無効です',
  },
  ko: {
    city: '도시',
    now: '지금',
    nowLine: '지금 일어나는 일.',
    enter: '들어가기',
    communitiesLine: '내 커뮤니티 찾기.',
    explore: '둘러보기',
    calendar: '캘린더',
    calendarLine: '다가오는 만남.',
    see: '보기',
    invitationGone: '이 초대는 더 이상 유효하지 않습니다',
  },
  'pt-br': {
    city: 'A cidade',
    now: 'Agora',
    nowLine: 'O que está acontecendo.',
    enter: 'Entrar',
    communitiesLine: 'Encontre a sua.',
    explore: 'Explorar',
    calendar: 'Calendário',
    calendarLine: 'Os próximos encontros.',
    see: 'Ver',
    invitationGone: 'Este convite não vale mais',
  },
};
