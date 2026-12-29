/**
 * The words of the laboratory's frame (the door, the workshop off, no lab in the cloud) and of its
 * «Today» room, in the five locales. What each thing is called and says comes from the workshop, in Spanish.
 */
import type { SupportedLocale } from '@numinia/domain';

export interface LabTodayWords {
  readonly doorSession: string;
  readonly doorRank: string;
  readonly cloud: string;
  readonly home: string;
  readonly off: string;
  readonly offText: string;
  readonly again: string;
  /** Beside «Today» in the row of rooms, for a screen reader. */
  readonly waitingCount: string;

  /** The head's phrase; `numbers[n]` writes a small figure in words, when the language does. */
  readonly numbers: readonly string[];
  readonly waitOne: string;
  readonly waitMany: string;
  readonly waitNone: string;
  readonly unread: string;
  readonly partial: string;
  readonly first: string;
  readonly start: string;
  readonly search: string;
  readonly searching: string;
  readonly searchFailed: string;
  readonly columns: {
    readonly name: string;
    readonly what: string;
    readonly state: string;
    readonly when: string;
  };
  readonly group: string;
  readonly filters: {
    readonly waiting: string;
    readonly running: string;
    readonly news: string;
  };
  readonly kinds: {
    readonly decision: string;
    readonly change: string;
    readonly fault: string;
    readonly mission: string;
    readonly news: string;
    readonly page: string;
  };
  readonly decisionText: string;
  readonly changeText: string;
  readonly validateText: string;
  readonly faultText: string;
  readonly port: string;
  readonly agentOne: string;
  readonly agentMany: string;
  readonly looseName: string;
  readonly looseText: string;
  readonly since: string;
  readonly acts: {
    readonly answer: string;
    readonly review: string;
    readonly see: string;
    readonly read: string;
    readonly open: string;
  };
  readonly empty: string;
}

const es: LabTodayWords = {
  doorSession: 'Entra para ver esta sala.',
  doorRank: 'Esta sala es solo para los Oráculos.',
  cloud: 'El Laboratorio todavía no está en la nube.',
  home: 'Volver a Numinia',
  off: 'El taller no responde.',
  offText: 'No se puede leer el taller de este ordenador. Lo demás vuelve solo cuando responda.',
  again: 'Volver a mirar',
  waitingCount: '{n} te esperan',
  numbers: ['', '', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve'],
  waitOne: 'Una cosa te espera.',
  waitMany: '{n} cosas te esperan.',
  waitNone: 'No te espera nada.',
  unread: 'No se ha podido leer lo de hoy.',
  partial: 'El taller no ha podido leer una parte: aquí puede faltar algo.',
  first: 'Ver la primera',
  start: 'Empezar una prueba',
  search: 'Buscar en el Laboratorio',
  searching: 'Buscando en los cinco apartados…',
  searchFailed: 'No se ha podido buscar en los cinco apartados.',
  columns: { name: 'Nombre', what: 'Qué es', state: 'Estado', when: 'Cuándo' },
  group: 'Estado',
  filters: { waiting: 'Te espera', running: 'En marcha', news: 'Novedad' },
  kinds: {
    decision: 'Decisión',
    change: 'Cambio',
    fault: 'Fallo',
    mission: 'Misión',
    news: 'Novedad',
    page: 'Página',
  },
  decisionText: 'Espera tu respuesta.',
  changeText: 'Mira el antes y el después.',
  validateText: 'Espera tu visto bueno.',
  faultText: 'No responde.',
  port: 'Puerto {n}',
  agentOne: 'Un agente trabajando.',
  agentMany: '{n} agentes trabajando.',
  looseName: 'Encargos sin misión',
  looseText: 'En marcha ahora: {n}.',
  since: 'Desde {when}',
  acts: {
    answer: 'Responder',
    review: 'Revisar',
    see: 'Ver qué pasa',
    read: 'Leer',
    open: 'Abrir',
  },
  empty: 'No hay nada hoy.',
};

const en: LabTodayWords = {
  doorSession: 'Sign in to see this room.',
  doorRank: 'This room is only for Oracles.',
  cloud: 'The Lab is not in the cloud yet.',
  home: 'Back to Numinia',
  off: 'The workshop does not answer.',
  offText:
    'The workshop on this computer cannot be read. The rest comes back by itself when it answers.',
  again: 'Look again',
  waitingCount: '{n} waiting for you',
  numbers: ['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'],
  waitOne: 'One thing is waiting for you.',
  waitMany: '{n} things are waiting for you.',
  waitNone: 'Nothing is waiting for you.',
  unread: 'Today could not be read.',
  partial: 'The workshop could not read a part of it: something may be missing here.',
  first: 'See the first one',
  start: 'Start a test',
  search: 'Search the Lab',
  searching: 'Searching the five rooms…',
  searchFailed: 'The five rooms could not be searched.',
  columns: { name: 'Name', what: 'What it is', state: 'State', when: 'When' },
  group: 'State',
  filters: {
    waiting: 'Waiting for you',
    running: 'Under way',
    news: 'News',
  },
  kinds: {
    decision: 'Decision',
    change: 'Change',
    fault: 'Fault',
    mission: 'Mission',
    news: 'News',
    page: 'Page',
  },
  decisionText: 'It waits for your answer.',
  changeText: 'See the before and the after.',
  validateText: 'It waits for your approval.',
  faultText: 'It does not answer.',
  port: 'Port {n}',
  agentOne: 'One agent working.',
  agentMany: '{n} agents working.',
  looseName: 'Work without a mission',
  looseText: 'Under way now: {n}.',
  since: 'Since {when}',
  acts: {
    answer: 'Answer',
    review: 'Review',
    see: 'See what happens',
    read: 'Read',
    open: 'Open',
  },
  empty: 'There is nothing today.',
};

const ptBr: LabTodayWords = {
  doorSession: 'Entre para ver esta sala.',
  doorRank: 'Esta sala é só para os Oráculos.',
  cloud: 'O Laboratório ainda não está na nuvem.',
  home: 'Voltar a Numinia',
  off: 'A oficina não responde.',
  offText:
    'Não é possível ler a oficina deste computador. O resto volta sozinho quando ela responder.',
  again: 'Olhar de novo',
  waitingCount: '{n} esperam por você',
  numbers: ['', '', 'Duas', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove'],
  waitOne: 'Uma coisa espera por você.',
  waitMany: '{n} coisas esperam por você.',
  waitNone: 'Nada espera por você.',
  unread: 'Não foi possível ler o dia de hoje.',
  partial: 'A oficina não conseguiu ler uma parte: pode faltar algo aqui.',
  first: 'Ver a primeira',
  start: 'Começar um teste',
  search: 'Buscar no Laboratório',
  searching: 'Buscando nas cinco seções…',
  searchFailed: 'Não foi possível buscar nas cinco seções.',
  columns: { name: 'Nome', what: 'O que é', state: 'Estado', when: 'Quando' },
  group: 'Estado',
  filters: {
    waiting: 'Espera por você',
    running: 'Em andamento',
    news: 'Novidade',
  },
  kinds: {
    decision: 'Decisão',
    change: 'Mudança',
    fault: 'Falha',
    mission: 'Missão',
    news: 'Novidade',
    page: 'Página',
  },
  decisionText: 'Espera a sua resposta.',
  changeText: 'Veja o antes e o depois.',
  validateText: 'Espera a sua aprovação.',
  faultText: 'Não responde.',
  port: 'Porta {n}',
  agentOne: 'Um agente trabalhando.',
  agentMany: '{n} agentes trabalhando.',
  looseName: 'Tarefas sem missão',
  looseText: 'Em andamento agora: {n}.',
  since: 'Desde {when}',
  acts: {
    answer: 'Responder',
    review: 'Revisar',
    see: 'Ver o que acontece',
    read: 'Ler',
    open: 'Abrir',
  },
  empty: 'Não há nada hoje.',
};

const ja: LabTodayWords = {
  doorSession: 'この部屋を見るにはサインインしてください。',
  doorRank: 'この部屋はオラクル専用です。',
  cloud: 'ラボはまだクラウドにありません。',
  home: 'Numiniaに戻る',
  off: '工房が応答しません。',
  offText: 'このパソコンの工房を読み込めません。応答があれば、残りは自動で戻ります。',
  again: 'もう一度見る',
  waitingCount: '{n}件があなたを待っています',
  numbers: [],
  waitOne: '1件があなたを待っています。',
  waitMany: '{n}件があなたを待っています。',
  waitNone: '待っているものはありません。',
  unread: '今日の内容を読み込めませんでした。',
  partial: '工房が一部を読み込めませんでした。足りないものがあるかもしれません。',
  first: '最初の1件を見る',
  start: 'テストを始める',
  search: 'ラボ内を検索',
  searching: '5つの部屋を検索中…',
  searchFailed: '5つの部屋を検索できませんでした。',
  columns: { name: '名前', what: '種類', state: '状態', when: '日時' },
  group: '状態',
  filters: { waiting: 'あなた待ち', running: '進行中', news: 'お知らせ' },
  kinds: {
    decision: '決定',
    change: '変更',
    fault: '不具合',
    mission: 'ミッション',
    news: 'お知らせ',
    page: 'ページ',
  },
  decisionText: 'あなたの返事を待っています。',
  changeText: '変更前と変更後を見てください。',
  validateText: 'あなたの承認を待っています。',
  faultText: '応答がありません。',
  port: 'ポート {n}',
  agentOne: 'エージェント1体が作業中。',
  agentMany: 'エージェント{n}体が作業中。',
  looseName: 'ミッションのない作業',
  looseText: '現在進行中：{n}件。',
  since: '{when}から',
  acts: {
    answer: '答える',
    review: '確認する',
    see: '状況を見る',
    read: '読む',
    open: '開く',
  },
  empty: '今日は何もありません。',
};

const ko: LabTodayWords = {
  doorSession: '이 방을 보려면 로그인하세요.',
  doorRank: '이 방은 오라클 전용입니다.',
  cloud: '실험실은 아직 클라우드에 없습니다.',
  home: 'Numinia로 돌아가기',
  off: '작업실이 응답하지 않습니다.',
  offText: '이 컴퓨터의 작업실을 읽을 수 없습니다. 응답하면 나머지는 저절로 돌아옵니다.',
  again: '다시 보기',
  waitingCount: '{n}개가 당신을 기다립니다',
  numbers: [],
  waitOne: '한 가지가 당신을 기다립니다.',
  waitMany: '{n}가지가 당신을 기다립니다.',
  waitNone: '기다리는 것이 없습니다.',
  unread: '오늘 내용을 읽지 못했습니다.',
  partial: '작업실이 일부를 읽지 못했습니다. 빠진 것이 있을 수 있습니다.',
  first: '첫 번째 보기',
  start: '테스트 시작',
  search: '실험실에서 검색',
  searching: '다섯 방을 검색하는 중…',
  searchFailed: '다섯 방을 검색하지 못했습니다.',
  columns: { name: '이름', what: '종류', state: '상태', when: '언제' },
  group: '상태',
  filters: { waiting: '당신을 기다림', running: '진행 중', news: '소식' },
  kinds: {
    decision: '결정',
    change: '변경',
    fault: '오류',
    mission: '미션',
    news: '소식',
    page: '페이지',
  },
  decisionText: '당신의 답을 기다립니다.',
  changeText: '변경 전과 후를 보세요.',
  validateText: '당신의 승인을 기다립니다.',
  faultText: '응답하지 않습니다.',
  port: '포트 {n}',
  agentOne: '에이전트 하나가 작업 중.',
  agentMany: '에이전트 {n}개가 작업 중.',
  looseName: '미션 없는 작업',
  looseText: '지금 진행 중: {n}개.',
  since: '{when}부터',
  acts: {
    answer: '답하기',
    review: '검토',
    see: '상황 보기',
    read: '읽기',
    open: '열기',
  },
  empty: '오늘은 아무것도 없습니다.',
};

export const LAB_TODAY_UI: Readonly<Record<SupportedLocale, LabTodayWords>> = {
  es,
  en,
  ja,
  ko,
  'pt-br': ptBr,
};
