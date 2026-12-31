/**
 * The prices screen (components/lap/admin/AdminPricesPage.astro) in the five UI
 * languages: the list of sizes, working out a cost and preparing a change. The
 * calculator's own words stay in prices.ts, and the rules in sight in saldo.ts.
 * `{name}` placeholders are filled by `fill()`.
 */
import type { SupportedLocale } from '@numinia/domain';

/** What the island that prepares a change says, besides prices.ts. */
export interface PricesChangeWords {
  readonly size: string;
  readonly now: string;
  readonly proposal: string;
  readonly effect: string;
  readonly income: string;
  readonly spending: string;
  readonly profit: string;
  readonly net: string;
  readonly whole: string;
}

export interface PricesScreenWords {
  readonly phrase: string;
  readonly door: string;
  readonly kind: string;
  readonly search: string;
  readonly noResults: string;
  readonly none: string;
  readonly perDay: string;
  readonly off: string;
  readonly perMonth: string;
  readonly colRunning: string;
  readonly colStopped: string;
  readonly colMonth: string;
  readonly validity: string;
  readonly inForce: string;
  readonly scheduled: string;
  readonly before: string;
  readonly cost: string;
  readonly ask: string;
  readonly story: string;
  readonly days: string;
  readonly choose: string;
  readonly work: string;
  readonly answer: string;
  readonly missing: string;
  readonly create: string;
  readonly month: string;
  readonly prepare: string;
  /** The way back from preparing a change: nothing of it is kept. */
  readonly cancelChange: string;
  readonly change: PricesChangeWords;
}

export const PRICES_SCREEN_UI: Readonly<Record<SupportedLocale, PricesScreenWords>> = {
  es: {
    phrase: 'Pagas por cada mundo y cada día.',
    door: 'Entra con tu cuenta para ver los precios.',
    kind: 'Tamaño de mundo',
    search: 'Buscar un tamaño',
    noResults: 'Ningún tamaño coincide.',
    none: 'Ahora mismo no hay ninguna tarifa que enseñar.',
    perDay: '{v} al día',
    off: '{v} apagado',
    perMonth: '{v} al mes',
    colRunning: 'Encendido / día',
    colStopped: 'Apagado / día',
    colMonth: 'Al mes, siempre encendido',
    validity: 'Vigencia',
    inForce: 'En vigor',
    scheduled: 'Programadas',
    before: 'Anteriores',
    cost: '¿Cuánto me costaría?',
    ask: '¿Qué quieres hacer? Te digo lo que cuesta.',
    story: 'Qué quieres hacer',
    days: 'Días encendido al mes',
    choose: 'Elige un tamaño',
    work: 'Hacer la cuenta',
    answer: 'Serían unos {t} al mes: {r} los días encendido y {s} los días apagado.',
    missing: 'Elige un tamaño y escribe cuántos días, de 0 a 30.',
    create: 'Crear mundo',
    month: 'Precios sin IVA. Un mes son 30 días.',
    prepare: 'Preparar un cambio',
    cancelChange: 'Cancelar cambios',
    change: {
      size: 'Tamaño',
      now: 'Ahora',
      proposal: 'Propuesta',
      effect: 'Qué pasaría',
      income: 'Ingresos',
      spending: 'Gastos',
      profit: 'Beneficio',
      net: 'Precios sin IVA.',
      whole: 'El cálculo entero, las reglas y el historial',
    },
  },
  en: {
    phrase: 'You pay for each world and each day.',
    door: 'Sign in with your account to see the prices.',
    kind: 'World size',
    search: 'Search for a size',
    noResults: 'No size matches.',
    none: 'There is no tariff to show right now.',
    perDay: '{v} a day',
    off: '{v} off',
    perMonth: '{v} a month',
    colRunning: 'On / day',
    colStopped: 'Off / day',
    colMonth: 'A month, always on',
    validity: 'Validity',
    inForce: 'In force',
    scheduled: 'Scheduled',
    before: 'Earlier',
    cost: 'What would it cost me?',
    ask: 'What do you want to do? I will tell you what it costs.',
    story: 'What you want to do',
    days: 'Days on in a month',
    choose: 'Choose a size',
    work: 'Work it out',
    answer: 'It would be about {t} a month: {r} for the days on and {s} for the days off.',
    missing: 'Choose a size and write how many days, from 0 to 30.',
    create: 'Create a world',
    month: 'Prices without VAT. A month is 30 days.',
    prepare: 'Prepare a change',
    cancelChange: 'Discard changes',
    change: {
      size: 'Size',
      now: 'Now',
      proposal: 'Proposal',
      effect: 'What would happen',
      income: 'Income',
      spending: 'Spending',
      profit: 'Profit',
      net: 'Prices without VAT.',
      whole: 'The whole calculation, the rules and the history',
    },
  },
  ja: {
    phrase: 'ワールドごと、日ごとに支払います。',
    door: '料金を見るには、アカウントでログインしてください。',
    kind: 'ワールドのサイズ',
    search: 'サイズを検索',
    noResults: '一致するサイズはありません。',
    none: '現在、表示できる料金はありません。',
    perDay: '1日 {v}',
    off: '停止中 {v}',
    perMonth: '月 {v}',
    colRunning: '稼働 / 日',
    colStopped: '停止 / 日',
    colMonth: '常時稼働の1か月',
    validity: '適用状況',
    inForce: '適用中',
    scheduled: '予定',
    before: '以前',
    cost: 'いくらかかりますか？',
    ask: '何をしたいですか？費用をお伝えします。',
    story: 'したいこと',
    days: '1か月の稼働日数',
    choose: 'サイズを選択',
    work: '計算する',
    answer: '月におよそ{t}です。稼働日が{r}、停止日が{s}です。',
    missing: 'サイズを選び、日数を0から30で入力してください。',
    create: 'ワールドを作る',
    month: '価格は税抜です。1か月は30日で計算します。',
    prepare: '変更を準備する',
    cancelChange: '変更を取り消す',
    change: {
      size: 'サイズ',
      now: '現在',
      proposal: '提案',
      effect: 'どうなるか',
      income: '収入',
      spending: '支出',
      profit: '利益',
      net: '価格は税抜です。',
      whole: '計算の全体、ルール、履歴',
    },
  },
  ko: {
    phrase: '월드마다, 하루마다 지불합니다.',
    door: '요금을 보려면 계정으로 로그인하세요.',
    kind: '월드 크기',
    search: '크기 검색',
    noResults: '일치하는 크기가 없습니다.',
    none: '지금은 보여 드릴 요금이 없습니다.',
    perDay: '하루 {v}',
    off: '꺼짐 {v}',
    perMonth: '한 달 {v}',
    colRunning: '켜짐 / 일',
    colStopped: '꺼짐 / 일',
    colMonth: '항상 켜 둔 한 달',
    validity: '적용 상태',
    inForce: '적용 중',
    scheduled: '예정',
    before: '이전',
    cost: '비용이 얼마나 들까요?',
    ask: '무엇을 하고 싶으세요? 비용을 알려 드릴게요.',
    story: '하고 싶은 것',
    days: '한 달에 켜 두는 날',
    choose: '크기 선택',
    work: '계산하기',
    answer: '한 달에 약 {t}입니다. 켜진 날 {r}, 꺼진 날 {s}입니다.',
    missing: '크기를 고르고 날짜 수를 0에서 30 사이로 입력하세요.',
    create: '월드 만들기',
    month: '부가세 별도 가격입니다. 한 달은 30일입니다.',
    prepare: '변경 준비',
    cancelChange: '변경 취소',
    change: {
      size: '크기',
      now: '현재',
      proposal: '제안',
      effect: '어떻게 될까',
      income: '수입',
      spending: '지출',
      profit: '이익',
      net: '부가세 별도 가격입니다.',
      whole: '전체 계산, 규칙, 기록',
    },
  },
  'pt-br': {
    phrase: 'Você paga por cada mundo e cada dia.',
    door: 'Entre com sua conta para ver os preços.',
    kind: 'Tamanho de mundo',
    search: 'Buscar um tamanho',
    noResults: 'Nenhum tamanho corresponde.',
    none: 'No momento não há nenhuma tarifa para mostrar.',
    perDay: '{v} por dia',
    off: '{v} desligado',
    perMonth: '{v} por mês',
    colRunning: 'Ligado / dia',
    colStopped: 'Desligado / dia',
    colMonth: 'Por mês, sempre ligado',
    validity: 'Vigência',
    inForce: 'Em vigor',
    scheduled: 'Programadas',
    before: 'Anteriores',
    cost: 'Quanto me custaria?',
    ask: 'O que você quer fazer? Eu digo quanto custa.',
    story: 'O que você quer fazer',
    days: 'Dias ligado por mês',
    choose: 'Escolha um tamanho',
    work: 'Fazer a conta',
    answer: 'Seriam uns {t} por mês: {r} os dias ligado e {s} os dias desligado.',
    missing: 'Escolha um tamanho e escreva quantos dias, de 0 a 30.',
    create: 'Criar mundo',
    month: 'Preços sem IVA. Um mês são 30 dias.',
    prepare: 'Preparar uma mudança',
    cancelChange: 'Cancelar mudanças',
    change: {
      size: 'Tamanho',
      now: 'Agora',
      proposal: 'Proposta',
      effect: 'O que aconteceria',
      income: 'Receitas',
      spending: 'Gastos',
      profit: 'Lucro',
      net: 'Preços sem IVA.',
      whole: 'O cálculo inteiro, as regras e o histórico',
    },
  },
};
