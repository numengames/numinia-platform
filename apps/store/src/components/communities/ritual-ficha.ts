import type { Ficha, SupportedLocale } from '@numinia/domain';
import { CARD_UI } from '../../i18n/card';
import { COMMUNITIES_UI } from '../../i18n/communities';
import { CREAR_ENCUENTRO_UI } from '../../i18n/crear-encuentro';
import { localeHref } from '../../lib/app-nav';
import { pick, pickList, ritualStartMs, type Community, type Ritual } from '../../lib/communities';

const starts = { es: 'Empieza', en: 'Starts', ja: '開始', ko: '시작', 'pt-br': 'Início' };
const ends = { es: 'Termina', en: 'Ends', ja: '終了', ko: '종료', 'pt-br': 'Fim' };
const where = { es: 'Lugar', en: 'Place', ja: '場所', ko: '장소', 'pt-br': 'Local' };
const organizer = {
  es: 'Organiza',
  en: 'Organizer',
  ja: '主催',
  ko: '주최',
  'pt-br': 'Organização',
};
export const unavailable = {
  es: 'Este encuentro no está disponible.',
  en: 'This encounter is unavailable.',
  ja: 'この集まりは表示できません。',
  ko: '이 모임을 표시할 수 없습니다.',
  'pt-br': 'Este encontro não está disponível.',
};

/** Project public encounter fields only. Never serialize a desk row or the viewer’s permissions. */
export function ritualFicha(
  ritual: Ritual,
  community: Community,
  locale: SupportedLocale,
  cancelled: boolean,
) {
  const ui = COMMUNITIES_UI[locale];
  const words = CREAR_ENCUENTRO_UI[locale];
  const name = pick(ritual.title, locale);
  const place = pick(ritual.where, locale);
  const note = ritual.note ? pick(ritual.note, locale) : '';
  const programme = ritual.programme ? pickList(ritual.programme, locale) : [];
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    ...(!ritual.allDay && { timeStyle: 'short' }),
    timeZone: 'UTC',
  });
  const stamp = (value: string) => date.format(new Date(value)) + (ritual.allDay ? '' : ' UTC');
  const mode = ritual.mode ? ui.modes[ritual.mode] : ui.howToAnnounce;
  const status = cancelled
    ? words.cancelled
    : ritual.status === 'held'
      ? ui.heldChip
      : Date.now() >= ritualStartMs(ritual)
        ? ui.liveNowTitle
        : ui.nextRitual;
  const brief = note.split(/\s+/).length;
  const summary =
    brief >= 7 && brief <= 14
      ? note
      : `${ritual.city ? ui.cityKeeps : ui.organisedBy} ${community.name} · ${place}`;
  const ficha: Ficha = {
    family: 'activities-events',
    type: 'encounter',
    id: ritual.id,
    name,
    status,
    summary,
    aliases: [],
    version: '',
    updated: '',
    authorship: '',
    owner: '',
    licence: { spdx: 'NOASSERTION', holder: '', permission: 'pending' },
    digitalSourceType: 'human',
    previewKind: 'none',
    epistemic: summary === note ? '' : note,
    pragmatic: cancelled ? '' : ui.addNote,
    audience: cancelled ? [] : [ui.anyone],
    ownRows: [
      { label: starts, value: stamp(ritual.start) },
      { label: ends, value: stamp(ritual.end) },
      { label: where, value: place },
      { label: organizer, value: community.name },
    ],
    relations: [
      {
        verb: 'belongs-to',
        items: [
          {
            id: community.id,
            name: community.name,
            type: words.community,
            href: localeHref(locale, `/communities/${community.id}/`),
          },
        ],
      },
    ],
  };
  const rawText = JSON.stringify(
    {
      id: ritual.id,
      title: name,
      community: community.id,
      organizer: community.name,
      start: ritual.start,
      end: ritual.end,
      allDay: ritual.allDay,
      mode: ritual.mode,
      where: place,
      status: cancelled ? 'cancelled' : ritual.status,
      city: ritual.city,
      note: note || undefined,
      programme,
      source: ritual.source,
    },
    null,
    2,
  );
  return { ficha, mode, programme, rawText, typeLabel: CARD_UI[locale].encounter };
}
