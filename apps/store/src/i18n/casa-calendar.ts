/** The home calendar's own words; what the home writes in its file is shown as written. */
import type { SupportedLocale } from '@numinia/domain';

export interface CasaCalendarMessages {
  eyebrow: string;
  title: string;
  desc: string;
  figures: string;
  next30: string;
  thisMonth: string;
  birthdays: string;
  noted: string;
  overdue: string;
  birthday: string;
  encounter: string;
  care: string;
  renewal: string;
  upcoming: string;
  birthdayOf: string;
  turns: string;
  everyOne: string;
  everyMany: string;
  once: string;
  expires: string;
  due: string;
  emptyDay: string;
  emptyMonth: string;
}

export const CASA_CALENDAR_UI: Record<SupportedLocale, CasaCalendarMessages> = {
  es: {
    eyebrow: 'Encuentros',
    title: 'El calendario de la casa',
    desc: 'Los cumpleaños, que vuelven cada año, los días que la casa se reúne para algo y los cuidados y renovaciones de lo que hay en ella, de sus animales y de sus vehículos. Todo vive en casa.',
    figures: 'El calendario en cifras',
    next30: 'en los próximos 30 días',
    thisMonth: 'este mes',
    birthdays: 'cumpleaños',
    noted: 'encuentros apuntados',
    overdue: 'cuidados que tocan ya',
    birthday: 'Cumpleaños',
    encounter: 'Encuentro de la casa',
    care: 'Cuidado',
    renewal: 'Renovación',
    upcoming: 'Lo próximo',
    birthdayOf: 'Cumpleaños de {who}',
    turns: 'Cumple {n} años',
    everyOne: 'Cada mes',
    everyMany: 'Cada {n} meses',
    once: 'Una vez',
    expires: 'Vence',
    due: 'Toca ya: tenía que hacerse',
    emptyDay: 'Sin citas este día',
    emptyMonth: 'Sin citas este mes',
  },
  en: {
    eyebrow: 'Gatherings',
    title: 'The home calendar',
    desc: 'Birthdays, which come back every year, the days the home meets, and the care and renewals of its things, animals and vehicles. It all lives at home.',
    figures: 'The calendar in figures',
    next30: 'in the next 30 days',
    thisMonth: 'this month',
    birthdays: 'birthdays',
    noted: 'gatherings noted',
    overdue: 'care due now',
    birthday: 'Birthday',
    encounter: 'Home gathering',
    care: 'Care',
    renewal: 'Renewal',
    upcoming: 'Coming up',
    birthdayOf: '{who}’s birthday',
    turns: 'Turns {n}',
    everyOne: 'Every month',
    everyMany: 'Every {n} months',
    once: 'Once',
    expires: 'Expires',
    due: 'Due now: it should have been done',
    emptyDay: 'Nothing this day',
    emptyMonth: 'Nothing this month',
  },
  ja: {
    eyebrow: '集まり',
    title: '家のカレンダー',
    desc: '毎年めぐる誕生日、家で集まる日、家の物・動物・乗り物の手入れと更新。すべて家の中にあります。',
    figures: 'カレンダーの数字',
    next30: '今後30日間',
    thisMonth: '今月',
    birthdays: '誕生日',
    noted: '登録した集まり',
    overdue: '今すぐ必要な手入れ',
    birthday: '誕生日',
    encounter: '家の集まり',
    care: '手入れ',
    renewal: '更新',
    upcoming: 'これからの予定',
    birthdayOf: '{who}の誕生日',
    turns: '{n}歳になります',
    everyOne: '毎月',
    everyMany: '{n}か月ごと',
    once: '一度だけ',
    expires: '期限',
    due: '期限切れ：対応が必要です',
    emptyDay: 'この日の予定はありません',
    emptyMonth: '今月の予定はありません',
  },
  ko: {
    eyebrow: '모임',
    title: '우리 집 달력',
    desc: '해마다 돌아오는 생일, 집에서 모이는 날, 집의 물건과 동물과 탈것의 관리와 갱신. 모두 집에 있습니다.',
    figures: '숫자로 보는 달력',
    next30: '앞으로 30일',
    thisMonth: '이번 달',
    birthdays: '생일',
    noted: '적어 둔 모임',
    overdue: '지금 해야 할 관리',
    birthday: '생일',
    encounter: '집 모임',
    care: '관리',
    renewal: '갱신',
    upcoming: '다가오는 일정',
    birthdayOf: '{who}의 생일',
    turns: '{n}세가 됩니다',
    everyOne: '매달',
    everyMany: '{n}개월마다',
    once: '한 번',
    expires: '만료',
    due: '지났습니다: 지금 해야 합니다',
    emptyDay: '이날은 일정이 없습니다',
    emptyMonth: '이번 달에는 일정이 없습니다',
  },
  'pt-br': {
    eyebrow: 'Encontros',
    title: 'O calendário da casa',
    desc: 'Os aniversários, que voltam todo ano, os dias em que a casa se reúne e os cuidados e renovações do que há nela, dos animais e dos veículos. Tudo fica em casa.',
    figures: 'O calendário em números',
    next30: 'nos próximos 30 dias',
    thisMonth: 'este mês',
    birthdays: 'aniversários',
    noted: 'encontros anotados',
    overdue: 'cuidados para fazer já',
    birthday: 'Aniversário',
    encounter: 'Encontro da casa',
    care: 'Cuidado',
    renewal: 'Renovação',
    upcoming: 'A seguir',
    birthdayOf: 'Aniversário de {who}',
    turns: 'Faz {n} anos',
    everyOne: 'Todo mês',
    everyMany: 'A cada {n} meses',
    once: 'Uma vez',
    expires: 'Vence',
    due: 'Atrasado: já devia ter sido feito',
    emptyDay: 'Sem compromissos neste dia',
    emptyMonth: 'Sem compromissos neste mês',
  },
};
