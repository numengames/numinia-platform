/**
 * The words of a community's own calendar (/communities/<id>/encuentros/,
 * 2026-12-12), five locales. Castilian is the master; the other four are
 * working translations, to be read over by a native speaker.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface CommunityCalendarMessages {
  /** `{x}`: the community's name. */
  readonly title: string;
  /** `{x}`: the community's name. */
  readonly lead: string;
  /** The door on the cover. */
  readonly door: string;
  /** The honest line when it has no encounter at all. */
  readonly none: string;
  readonly subscribe: string;
  readonly back: string;
  /** The prepared community's note, for whoever runs it. */
  readonly prepared: string;
}

export const COMMUNITY_CALENDAR_UI: Readonly<Record<SupportedLocale, CommunityCalendarMessages>> = {
  es: {
    title: 'Encuentros de {x}',
    lead: 'El calendario de {x}: solo sus encuentros públicos.',
    door: 'Calendario de encuentros',
    none: 'Todavía no hay encuentros de esta comunidad.',
    subscribe: 'Suscribirse (.ics)',
    back: 'Volver a la comunidad',
    prepared: 'Privada, no publicada: solo la ve quien la lleva.',
  },
  en: {
    title: '{x} encounters',
    lead: '{x}’s calendar: its public encounters only.',
    door: 'Encounter calendar',
    none: 'This community has no encounters yet.',
    subscribe: 'Subscribe (.ics)',
    back: 'Back to the community',
    prepared: 'Private, not published: only whoever runs it sees it.',
  },
  ja: {
    title: '{x}の集まり',
    lead: '{x}のカレンダー：公開されている集まりのみ。',
    door: '集まりのカレンダー',
    none: 'このコミュニティにはまだ集まりがありません。',
    subscribe: '購読する (.ics)',
    back: 'コミュニティに戻る',
    prepared: '非公開：運営者だけが見られます。',
  },
  ko: {
    title: '{x}의 모임',
    lead: '{x}의 캘린더: 공개 모임만 보여 줍니다.',
    door: '모임 캘린더',
    none: '이 커뮤니티에는 아직 모임이 없습니다.',
    subscribe: '구독하기 (.ics)',
    back: '커뮤니티로 돌아가기',
    prepared: '비공개: 운영하는 사람만 볼 수 있습니다.',
  },
  'pt-br': {
    title: 'Encontros de {x}',
    lead: 'O calendário de {x}: só os encontros públicos.',
    door: 'Calendário de encontros',
    none: 'Esta comunidade ainda não tem encontros.',
    subscribe: 'Assinar (.ics)',
    back: 'Voltar à comunidade',
    prepared: 'Privada, não publicada: só quem a conduz a vê.',
  },
};
