/** Visible texts of «Adventures» and of one adventure's page, in the five UI languages. */
import type { SupportedLocale } from '@numinia/domain';

export interface AventurasWords {
  readonly title: string;
  readonly phrase: string;
  readonly one: string;
  readonly start: string;
  readonly resume: string;
  readonly search: string;
  readonly searchOne: string;
  readonly season: string;
  readonly duration: string;
  readonly reward: string;
  readonly progress: string;
  readonly access: string;
  readonly open: string;
  readonly withPass: string;
  readonly yours: string;
  readonly todo: string;
  readonly done: string;
  readonly blocked: string;
  readonly before: string;
  readonly goesBefore: string;
  readonly goTo: string;
  readonly needFirst: string;
  readonly closed: string;
  readonly seeOpen: string;
  readonly none: string;
  readonly seeWorlds: string;
  readonly unknown: string;
  readonly seeAll: string;
  readonly passKind: string;
  readonly passText: string;
  readonly get: string;
  readonly enter: string;
  readonly again: string;
  readonly kind: string;
  readonly puzzle: string;
  readonly rewardKind: string;
  readonly awaits: string;
  readonly freeTag: string;
  readonly have: string;
  readonly second: string;
  readonly nextOne: string;
  readonly inside: string;
}

export const AVENTURAS_UI: Readonly<Record<SupportedLocale, AventurasWords>> = {
  es: {
    title: 'Aventuras',
    phrase: 'Elige una puerta y juega.',
    one: 'Aventura',
    start: 'Empezar',
    resume: 'Seguir donde lo dejaste',
    search: 'Buscar una aventura',
    searchOne: 'Buscar en esta aventura',
    season: 'Temporada',
    duration: 'Duración',
    reward: 'Lo que ganas',
    progress: 'Tu avance',
    access: 'Acceso',
    open: 'Abierta',
    withPass: 'Con pase',
    yours: 'Tu avance',
    todo: 'Por hacer',
    done: 'Hecha',
    blocked: 'Te falta otra antes',
    before: 'Antes: {name}',
    goesBefore: 'Va antes',
    goTo: 'Ir a {name}',
    needFirst: 'Para entrar aquí, antes tienes que hacer {name}.',
    closed: 'Esta puerta sigue en la niebla.',
    seeOpen: 'Ver las abiertas',
    none: 'Ahora mismo no hay aventuras abiertas.',
    seeWorlds: 'Ver los mundos',
    unknown: 'No encontramos esta aventura.',
    seeAll: 'Ver las aventuras',
    passKind: 'Pase',
    passText: 'Abre El Velo y las recompensas con pase.',
    get: 'Conseguir',
    enter: 'Entrar',
    again: 'Volver a jugar',
    kind: 'Tipo',
    puzzle: 'Enigma',
    rewardKind: 'Recompensa',
    awaits: 'Lo que te espera',
    freeTag: 'Gratis',
    have: 'La tienes',
    second: 'Segundo sello',
    nextOne: 'La siguiente',
    inside: 'Lo que hay dentro',
  },
  en: {
    title: 'Adventures',
    phrase: 'Pick a door and play.',
    one: 'Adventure',
    start: 'Start',
    resume: 'Pick up where you left off',
    search: 'Search an adventure',
    searchOne: 'Search this adventure',
    season: 'Season',
    duration: 'Duration',
    reward: 'What you win',
    progress: 'Your progress',
    access: 'Access',
    open: 'Open',
    withPass: 'With pass',
    yours: 'Your progress',
    todo: 'To do',
    done: 'Done',
    blocked: 'Another comes first',
    before: 'First: {name}',
    goesBefore: 'Comes first',
    goTo: 'Go to {name}',
    needFirst: 'Before you enter here, you have to do {name}.',
    closed: 'This door is still in the fog.',
    seeOpen: 'See the open ones',
    none: 'There are no open adventures right now.',
    seeWorlds: 'See the worlds',
    unknown: 'We cannot find this adventure.',
    seeAll: 'See the adventures',
    passKind: 'Pass',
    passText: 'Opens The Veil and the pass rewards.',
    get: 'Get it',
    enter: 'Enter',
    again: 'Play again',
    kind: 'Kind',
    puzzle: 'Puzzle',
    rewardKind: 'Reward',
    awaits: 'What awaits you',
    freeTag: 'Free',
    have: 'You have it',
    second: 'Second seal',
    nextOne: 'The next one',
    inside: 'What is inside',
  },
  ja: {
    title: '冒険',
    phrase: '扉を選んで遊ぼう。',
    one: '冒険',
    start: 'はじめる',
    resume: '続きから遊ぶ',
    search: '冒険を検索',
    searchOne: 'この冒険を検索',
    season: 'シーズン',
    duration: '所要時間',
    reward: '獲得できるもの',
    progress: '進み具合',
    access: 'アクセス',
    open: '開放中',
    withPass: 'パス限定',
    yours: '進み具合',
    todo: '未クリア',
    done: 'クリア済み',
    blocked: '先に別の冒険が必要',
    before: '先に：{name}',
    goesBefore: '先に遊ぶ',
    goTo: '{name}へ',
    needFirst: 'ここに入るには、先に{name}をクリアしてください。',
    closed: 'この扉はまだ霧の中です。',
    seeOpen: '開いている冒険を見る',
    none: '今は開いている冒険がありません。',
    seeWorlds: 'ワールドを見る',
    unknown: 'この冒険は見つかりません。',
    seeAll: '冒険一覧を見る',
    passKind: 'パス',
    passText: '「ヴェール」とパス限定の報酬が開きます。',
    get: '手に入れる',
    enter: '入る',
    again: 'もう一度遊ぶ',
    kind: '種類',
    puzzle: 'パズル',
    rewardKind: '報酬',
    awaits: '待っているもの',
    freeTag: '無料',
    have: '獲得済み',
    second: '二つ目の印章',
    nextOne: '次の冒険',
    inside: '中にあるもの',
  },
  ko: {
    title: '모험',
    phrase: '문을 골라 플레이하세요.',
    one: '모험',
    start: '시작하기',
    resume: '이어서 하기',
    search: '모험 검색',
    searchOne: '이 모험에서 검색',
    season: '시즌',
    duration: '소요 시간',
    reward: '얻는 것',
    progress: '진행 상황',
    access: '접근',
    open: '열림',
    withPass: '패스 필요',
    yours: '진행 상황',
    todo: '할 일',
    done: '완료',
    blocked: '먼저 할 것이 있음',
    before: '먼저: {name}',
    goesBefore: '먼저 하기',
    goTo: '{name}(으)로 가기',
    needFirst: '여기에 들어가려면 먼저 {name}을(를) 해야 합니다.',
    closed: '이 문은 아직 안개 속에 있습니다.',
    seeOpen: '열린 모험 보기',
    none: '지금은 열린 모험이 없습니다.',
    seeWorlds: '월드 보기',
    unknown: '이 모험을 찾을 수 없습니다.',
    seeAll: '모험 목록 보기',
    passKind: '패스',
    passText: '베일과 패스 보상을 엽니다.',
    get: '받기',
    enter: '들어가기',
    again: '다시 플레이',
    kind: '종류',
    puzzle: '퍼즐',
    rewardKind: '보상',
    awaits: '기다리는 것',
    freeTag: '무료',
    have: '보유 중',
    second: '두 번째 인장',
    nextOne: '다음 모험',
    inside: '안에 있는 것',
  },
  'pt-br': {
    title: 'Aventuras',
    phrase: 'Escolha uma porta e jogue.',
    one: 'Aventura',
    start: 'Começar',
    resume: 'Continuar de onde parou',
    search: 'Buscar uma aventura',
    searchOne: 'Buscar nesta aventura',
    season: 'Temporada',
    duration: 'Duração',
    reward: 'O que você ganha',
    progress: 'Seu avanço',
    access: 'Acesso',
    open: 'Aberta',
    withPass: 'Com passe',
    yours: 'Seu avanço',
    todo: 'Por fazer',
    done: 'Feita',
    blocked: 'Falta outra antes',
    before: 'Antes: {name}',
    goesBefore: 'Vem antes',
    goTo: 'Ir para {name}',
    needFirst: 'Para entrar aqui, antes você precisa fazer {name}.',
    closed: 'Esta porta continua na névoa.',
    seeOpen: 'Ver as abertas',
    none: 'No momento não há aventuras abertas.',
    seeWorlds: 'Ver os mundos',
    unknown: 'Não encontramos esta aventura.',
    seeAll: 'Ver as aventuras',
    passKind: 'Passe',
    passText: 'Abre O Véu e as recompensas com passe.',
    get: 'Conseguir',
    enter: 'Entrar',
    again: 'Jogar de novo',
    kind: 'Tipo',
    puzzle: 'Enigma',
    rewardKind: 'Recompensa',
    awaits: 'O que te espera',
    freeTag: 'Grátis',
    have: 'Você tem',
    second: 'Segundo selo',
    nextOne: 'A próxima',
    inside: 'O que há dentro',
  },
};
