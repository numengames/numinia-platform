/** The words of «Ahora»: the list of what is happening and what concerns you, five locales. */
import type { SupportedLocale } from '@numinia/domain';

type Key =
  | 'phrase'
  | 'yours'
  | 'who'
  | 'forYou'
  | 'what'
  | 'encounter'
  | 'world'
  | 'community'
  | 'news'
  | 'welcome'
  | 'request'
  | 'first'
  | 'welcomeText'
  | 'nextText'
  | 'onText'
  | 'aliveText'
  | 'newsText'
  | 'going'
  | 'there'
  | 'decide'
  | 'answered'
  | 'item'
  | 'notice'
  | 'date'
  | 'actions'
  | 'view'
  | 'enter'
  | 'search'
  | 'quiet'
  | 'done'
  | 'all'
  | 'settings';

type Words = Readonly<Record<Key, string>>;

export const NOW_LIST_UI: Readonly<Record<SupportedLocale, Words>> = {
  es: {
    phrase: 'Esto es lo que está pasando ahora.',
    yours: 'Lo que te toca a ti.',
    who: 'De quién',
    forYou: 'Para ti',
    what: 'Qué es',
    encounter: 'Encuentro',
    world: 'Mundo',
    community: 'Comunidad',
    news: 'Novedad',
    welcome: 'Bienvenida',
    request: 'Solicitud',
    first: '¿Primera vez aquí?',
    welcomeText: 'Qué es Numinia y cómo se entra.',
    nextText: 'Próximo encuentro.',
    onText: 'Encendido: se puede entrar.',
    aliveText: 'Con actividad estos días.',
    newsText: 'Lo último que ha cambiado en Numinia.',
    going: 'Para ti · vas a ir.',
    there: 'Para ti · entra a saludar.',
    decide: 'Para ti · decide si entra en tu comunidad.',
    answered: 'Para ti · respuesta a tu petición.',
    item: 'Qué pasa',
    notice: 'Aviso',
    date: 'Fecha',
    actions: 'Qué hacer',
    view: 'Ver',
    enter: 'Entrar',
    search: 'Buscar',
    quiet: 'Ahora mismo no hay encuentros ni mundos abiertos.',
    done: 'Estás al día. Aquí saldrá lo que te toque.',
    all: 'Ver todo lo que pasa',
    settings: 'Ajustes de avisos',
  },
  en: {
    phrase: 'This is what is happening now.',
    yours: 'What concerns you.',
    who: 'Whose',
    forYou: 'For you',
    what: 'What it is',
    encounter: 'Encounter',
    world: 'World',
    community: 'Community',
    news: 'Update',
    welcome: 'Welcome',
    request: 'Request',
    first: 'First time here?',
    welcomeText: 'What Numinia is and how to get in.',
    nextText: 'Upcoming encounter.',
    onText: 'On: you can go in.',
    aliveText: 'Active these days.',
    newsText: 'The latest change in Numinia.',
    going: 'For you · you are going.',
    there: 'For you · go and say hello.',
    decide: 'For you · decide whether they join your community.',
    answered: 'For you · an answer to your request.',
    item: 'What is happening',
    notice: 'Notice',
    date: 'Date',
    actions: 'What to do',
    view: 'View',
    enter: 'Enter',
    search: 'Search',
    quiet: 'There are no encounters or open worlds right now.',
    done: 'You are up to date. What concerns you will show here.',
    all: 'See everything happening',
    settings: 'Notice settings',
  },
  ja: {
    phrase: 'いま起きていることです。',
    yours: 'あなたに関係すること。',
    who: 'だれの',
    forYou: 'あなた向け',
    what: '種類',
    encounter: '集まり',
    world: 'ワールド',
    community: 'コミュニティ',
    news: '更新',
    welcome: 'ようこそ',
    request: '申請',
    first: 'はじめてですか？',
    welcomeText: 'Numiniaとは何か、入り方。',
    nextText: '次の集まり。',
    onText: '稼働中：入れます。',
    aliveText: '最近活動があります。',
    newsText: 'Numiniaの最新の変更。',
    going: 'あなた向け · 参加予定です。',
    there: 'あなた向け · あいさつに行きましょう。',
    decide: 'あなた向け · 参加を認めるか決めてください。',
    answered: 'あなた向け · 申請への回答です。',
    item: 'できごと',
    notice: '通知',
    date: '日付',
    actions: '操作',
    view: '見る',
    enter: '入る',
    search: '検索',
    quiet: 'いまは集まりも開いているワールドもありません。',
    done: 'すべて確認済みです。あなたに関係することはここに表示されます。',
    all: 'すべてのできごとを見る',
    settings: '通知設定',
  },
  ko: {
    phrase: '지금 일어나고 있는 일입니다.',
    yours: '나와 관련된 일.',
    who: '대상',
    forYou: '나에게',
    what: '종류',
    encounter: '모임',
    world: '월드',
    community: '커뮤니티',
    news: '새 소식',
    welcome: '환영',
    request: '요청',
    first: '처음이신가요?',
    welcomeText: 'Numinia란 무엇이며 어떻게 들어가는지.',
    nextText: '다가오는 모임.',
    onText: '켜짐: 들어갈 수 있습니다.',
    aliveText: '요즘 활동 중입니다.',
    newsText: 'Numinia의 최신 변경 사항.',
    going: '나에게 · 참석 예정입니다.',
    there: '나에게 · 가서 인사해 보세요.',
    decide: '나에게 · 커뮤니티 가입을 결정해 주세요.',
    answered: '나에게 · 요청에 대한 답변입니다.',
    item: '소식',
    notice: '알림',
    date: '날짜',
    actions: '할 일',
    view: '보기',
    enter: '들어가기',
    search: '검색',
    quiet: '지금은 모임도 열린 월드도 없습니다.',
    done: '모두 확인했습니다. 나와 관련된 일은 여기에 표시됩니다.',
    all: '모든 소식 보기',
    settings: '알림 설정',
  },
  'pt-br': {
    phrase: 'É isto que está acontecendo agora.',
    yours: 'O que cabe a você.',
    who: 'De quem',
    forYou: 'Para você',
    what: 'O que é',
    encounter: 'Encontro',
    world: 'Mundo',
    community: 'Comunidade',
    news: 'Novidade',
    welcome: 'Boas-vindas',
    request: 'Pedido',
    first: 'Primeira vez aqui?',
    welcomeText: 'O que é Numinia e como entrar.',
    nextText: 'Próximo encontro.',
    onText: 'Ligado: dá para entrar.',
    aliveText: 'Com atividade nestes dias.',
    newsText: 'A última mudança em Numinia.',
    going: 'Para você · você vai.',
    there: 'Para você · entre para dar um oi.',
    decide: 'Para você · decida se entra na sua comunidade.',
    answered: 'Para você · resposta ao seu pedido.',
    item: 'O que acontece',
    notice: 'Aviso',
    date: 'Data',
    actions: 'O que fazer',
    view: 'Ver',
    enter: 'Entrar',
    search: 'Buscar',
    quiet: 'Agora não há encontros nem mundos abertos.',
    done: 'Você está em dia. Aqui aparece o que couber a você.',
    all: 'Ver tudo o que acontece',
    settings: 'Ajustes de avisos',
  },
};
