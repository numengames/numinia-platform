/**
 * The words of the laboratory's «Missions» room, in the five locales. A mission's own title, text and
 * steps come from the workshop's book, in the language they were written in.
 */
import type { SupportedLocale } from '@numinia/domain';
import type { MissionState } from '../lib/lab-missions';

export interface LabMissionsWords {
  /** The head of the open ones, by state: one, several. */
  readonly head: Readonly<
    Record<Exclude<MissionState, 'done' | 'closed'>, readonly [string, string]>
  >;
  readonly headEnd: string;
  readonly closedHead: string;
  readonly progress: string;
  readonly openNow: string;
  readonly closedOnes: string;
  readonly goesBy: string;
  readonly stoppedAt: string;
  readonly seeClosed: string;
  readonly lastOne: string;
  readonly since: string;
  readonly yourTurn: string;
  readonly closesWhen: string;
  readonly unread: string;
  readonly reviewFirst: string;
  readonly search: string;
  readonly mission: string;
  readonly change: string;
  readonly columns: {
    readonly name: string;
    readonly what: string;
    readonly state: string;
    readonly detail: string;
  };
  readonly states: Readonly<Record<MissionState, string>>;
  /** The same states over a group of missions. */
  readonly groups: Readonly<Record<MissionState, string>>;
  readonly stateGroup: string;
  readonly areaGroup: string;
  readonly areas: Readonly<Record<string, string>>;
  readonly review: string;
  readonly changeText: string;
  readonly agentOne: string;
  readonly agentMany: string;
  readonly next: string;
  readonly place: string;
  readonly none: string;
  readonly noResults: string;
  /** Under the list: how many the book has and how many of the done ones are in it. */
  readonly recent: string;

  readonly calendar: string;
  readonly doneOne: string;
  readonly doneMany: string;
  readonly dayNone: string;
  readonly previous: string;
  readonly following: string;
  readonly today: string;

  readonly back: string;
  readonly makeFirst: string;
  readonly searchIn: string;
  readonly inBook: string;
  readonly missing: string;
  readonly emptyMission: string;
  readonly kindGroup: string;
  readonly kinds: {
    readonly step: string;
    readonly check: string;
    readonly finding: string;
    readonly agent: string;
    readonly depends: string;
  };
  readonly when: string;
  readonly checkDone: string;
  readonly checkOpen: string;
  readonly works: string;
  readonly before: string;
  readonly waits: string;
}

const es: LabMissionsWords = {
  head: {
    waiting: ['{n} te espera', '{n} te esperan'],
    running: ['{n} en marcha', '{n} en marcha'],
    review: ['{n} en revisión', '{n} en revisión'],
    todo: ['{n} por hacer', '{n} por hacer'],
    paused: ['{n} parada', '{n} paradas'],
  },
  headEnd: '.',
  closedHead: '{n} misiones hechas.',
  progress: 'Avance',
  openNow: 'Abiertas',
  closedOnes: 'Cerradas',
  goesBy: 'Va por: {stage}, {n} de 4',
  stoppedAt: 'Parada en: {stage}, {n} de 4',
  seeClosed: 'Ver las cerradas',
  lastOne: 'Ver la última',
  since: 'Desde {when}',
  yourTurn: 'Te toca',
  closesWhen: 'Se cierra cuando',
  unread: 'No se ha podido leer el libro de misiones.',
  reviewFirst: 'Revisar la primera',
  search: 'Buscar una misión',
  mission: 'Misión',
  change: 'Cambio',
  columns: { name: 'Misión', what: 'Para qué', state: 'Estado', detail: 'Detalle' },
  states: {
    waiting: 'Te espera',
    running: 'En marcha',
    review: 'En revisión',
    todo: 'Por hacer',
    paused: 'Parada',
    done: 'Hecha',
    closed: 'Sin completar o archivada',
  },
  groups: {
    waiting: 'Te esperan',
    running: 'En marcha',
    review: 'En revisión',
    todo: 'Por hacer',
    paused: 'Paradas',
    done: 'Hechas',
    closed: 'Sin completar o archivadas',
  },
  stateGroup: 'Estado',
  areaGroup: 'Área',
  areas: {
    archivo: 'Archivo',
    assets: 'Assets',
    maquinas: 'Máquinas',
    motor: 'Motor',
    plataforma: 'Plataforma',
    taller: 'Taller',
  },
  review: 'Revisar',
  changeText: 'Mira el antes y el después.',
  agentOne: '1 agente',
  agentMany: '{n} agentes',
  next: 'La siguiente',
  place: 'Puesto {n}',
  none: 'No hay misiones abiertas.',
  noResults: 'Ninguna misión con este filtro. Hay {n} sin él.',
  recent:
    'El libro tiene {total}. De las hechas, aquí están las {n} últimas; todas, en el calendario. El buscador mira en todo el libro.',
  calendar: 'Hechas, por día',
  doneOne: '1 hecha',
  doneMany: '{n} hechas',
  dayNone: 'Ninguna hecha',
  previous: 'Mes anterior',
  following: 'Mes siguiente',
  today: 'Hoy',
  back: 'Volver a Misiones',
  makeFirst: 'Ponerla la primera',
  searchIn: 'Buscar en esta misión',
  inBook: 'Abrir en el Libro',
  missing: 'Esta misión no está en el libro.',
  emptyMission: 'El libro no guarda nada más de esta misión.',
  kindGroup: 'Qué es',
  kinds: {
    step: 'Paso',
    check: 'Hecha cuando',
    finding: 'Hallazgo',
    agent: 'Agente',
    depends: 'Misión',
  },
  when: 'Cuándo',
  checkDone: 'Cumplido',
  checkOpen: 'Sin cumplir',
  works: 'Trabaja en ella',
  before: 'Va antes',
  waits: 'Te espera: {what}',
};

const en: LabMissionsWords = {
  head: {
    waiting: ['{n} waiting for you', '{n} waiting for you'],
    running: ['{n} under way', '{n} under way'],
    review: ['{n} in review', '{n} in review'],
    todo: ['{n} to do', '{n} to do'],
    paused: ['{n} stopped', '{n} stopped'],
  },
  headEnd: '.',
  closedHead: '{n} missions done.',
  progress: 'Progress',
  openNow: 'Open',
  closedOnes: 'Closed',
  goesBy: 'Now at: {stage}, {n} of 4',
  stoppedAt: 'Stopped at: {stage}, {n} of 4',
  seeClosed: 'See the closed ones',
  lastOne: 'See the last one',
  since: 'Since {when}',
  yourTurn: 'Your turn',
  closesWhen: 'It closes when',
  unread: 'The mission book could not be read.',
  reviewFirst: 'Review the first one',
  search: 'Search for a mission',
  mission: 'Mission',
  change: 'Change',
  columns: { name: 'Mission', what: 'What for', state: 'State', detail: 'Detail' },
  states: {
    waiting: 'Waiting for you',
    running: 'Under way',
    review: 'In review',
    todo: 'To do',
    paused: 'Stopped',
    done: 'Done',
    closed: 'Not completed or archived',
  },
  groups: {
    waiting: 'Waiting for you',
    running: 'Under way',
    review: 'In review',
    todo: 'To do',
    paused: 'Paused',
    done: 'Done',
    closed: 'Not completed or archived',
  },
  stateGroup: 'State',
  areaGroup: 'Area',
  areas: {
    archivo: 'Archive',
    assets: 'Assets',
    maquinas: 'Machines',
    motor: 'Engine',
    plataforma: 'Platform',
    taller: 'Workshop',
  },
  review: 'Review',
  changeText: 'See the before and the after.',
  agentOne: '1 agent',
  agentMany: '{n} agents',
  next: 'The next one',
  place: 'Place {n}',
  none: 'There are no open missions.',
  noResults: 'No mission with this filter. There are {n} without it.',
  recent:
    'The book has {total}. Of the done ones, the last {n} are here; all of them, in the calendar. The search reads the whole book.',
  calendar: 'Done, by day',
  doneOne: '1 done',
  doneMany: '{n} done',
  dayNone: 'None done',
  previous: 'Previous month',
  following: 'Next month',
  today: 'Today',
  back: 'Back to Missions',
  makeFirst: 'Put it first',
  searchIn: 'Search in this mission',
  inBook: 'Open in the Book',
  missing: 'This mission is not in the book.',
  emptyMission: 'The book keeps nothing else about this mission.',
  kindGroup: 'What it is',
  kinds: {
    step: 'Step',
    check: 'Done when',
    finding: 'Finding',
    agent: 'Agent',
    depends: 'Mission',
  },
  when: 'When',
  checkDone: 'Met',
  checkOpen: 'Not met',
  works: 'Works on it',
  before: 'Comes before',
  waits: 'Waiting for you: {what}',
};

const ptBr: LabMissionsWords = {
  head: {
    waiting: ['{n} espera você', '{n} esperam você'],
    running: ['{n} em andamento', '{n} em andamento'],
    review: ['{n} em revisão', '{n} em revisão'],
    todo: ['{n} a fazer', '{n} a fazer'],
    paused: ['{n} parada', '{n} paradas'],
  },
  headEnd: '.',
  closedHead: '{n} missões feitas.',
  progress: 'Progresso',
  openNow: 'Abertas',
  closedOnes: 'Fechadas',
  goesBy: 'Está em: {stage}, {n} de 4',
  stoppedAt: 'Parada em: {stage}, {n} de 4',
  seeClosed: 'Ver as fechadas',
  lastOne: 'Ver a última',
  since: 'Desde {when}',
  yourTurn: 'Sua vez',
  closesWhen: 'Fecha quando',
  unread: 'Não foi possível ler o livro de missões.',
  reviewFirst: 'Revisar a primeira',
  search: 'Buscar uma missão',
  mission: 'Missão',
  change: 'Mudança',
  columns: { name: 'Missão', what: 'Para quê', state: 'Estado', detail: 'Detalhe' },
  states: {
    waiting: 'Espera por você',
    running: 'Em andamento',
    review: 'Em revisão',
    todo: 'A fazer',
    paused: 'Parada',
    done: 'Feita',
    closed: 'Não concluída ou arquivada',
  },
  groups: {
    waiting: 'Esperam você',
    running: 'Em andamento',
    review: 'Em revisão',
    todo: 'A fazer',
    paused: 'Paradas',
    done: 'Concluídas',
    closed: 'Não concluídas ou arquivadas',
  },
  stateGroup: 'Estado',
  areaGroup: 'Área',
  areas: {
    archivo: 'Arquivo',
    assets: 'Assets',
    maquinas: 'Máquinas',
    motor: 'Motor',
    plataforma: 'Plataforma',
    taller: 'Oficina',
  },
  review: 'Revisar',
  changeText: 'Veja o antes e o depois.',
  agentOne: '1 agente',
  agentMany: '{n} agentes',
  next: 'A próxima',
  place: 'Posição {n}',
  none: 'Não há missões abertas.',
  noResults: 'Nenhuma missão com este filtro. Há {n} sem ele.',
  recent:
    'O livro tem {total}. Das feitas, aqui estão as {n} últimas; todas, no calendário. A busca lê o livro inteiro.',
  calendar: 'Feitas, por dia',
  doneOne: '1 feita',
  doneMany: '{n} feitas',
  dayNone: 'Nenhuma feita',
  previous: 'Mês anterior',
  following: 'Próximo mês',
  today: 'Hoje',
  back: 'Voltar a Missões',
  makeFirst: 'Colocar em primeiro',
  searchIn: 'Buscar nesta missão',
  inBook: 'Abrir no Livro',
  missing: 'Esta missão não está no livro.',
  emptyMission: 'O livro não guarda mais nada desta missão.',
  kindGroup: 'O que é',
  kinds: {
    step: 'Passo',
    check: 'Feita quando',
    finding: 'Achado',
    agent: 'Agente',
    depends: 'Missão',
  },
  when: 'Quando',
  checkDone: 'Cumprido',
  checkOpen: 'Não cumprido',
  works: 'Trabalha nela',
  before: 'Vem antes',
  waits: 'Espera por você: {what}',
};

const ja: LabMissionsWords = {
  head: {
    waiting: ['あなた待ち{n}件', 'あなた待ち{n}件'],
    running: ['進行中{n}件', '進行中{n}件'],
    review: ['確認中{n}件', '確認中{n}件'],
    todo: ['これから{n}件', 'これから{n}件'],
    paused: ['停止中{n}件', '停止中{n}件'],
  },
  headEnd: '。',
  closedHead: '完了したミッションは{n}件。',
  progress: '進み具合',
  openNow: '進行分',
  closedOnes: '終了分',
  goesBy: '現在：{stage}（4段階中{n}）',
  stoppedAt: '停止：{stage}（4段階中{n}）',
  seeClosed: '終了分を見る',
  lastOne: '最新の1件を見る',
  since: '{when}から',
  yourTurn: 'あなたの番',
  closesWhen: '終了の条件',
  unread: 'ミッションの本を読み込めませんでした。',
  reviewFirst: '最初の1件を確認する',
  search: 'ミッションを検索',
  mission: 'ミッション',
  change: '変更',
  columns: { name: 'ミッション', what: '目的', state: '状態', detail: '詳細' },
  states: {
    waiting: 'あなた待ち',
    running: '進行中',
    review: '確認中',
    todo: 'これから',
    paused: '停止中',
    done: '完了',
    closed: '未完了またはアーカイブ済み',
  },
  groups: {
    waiting: 'あなた待ち',
    running: '進行中',
    review: '確認中',
    todo: 'これから',
    paused: '停止中',
    done: '完了',
    closed: '未完了またはアーカイブ済み',
  },
  stateGroup: '状態',
  areaGroup: '分野',
  areas: {
    archivo: 'アーカイブ',
    assets: 'アセット',
    maquinas: 'マシン',
    motor: 'エンジン',
    plataforma: 'プラットフォーム',
    taller: '工房',
  },
  review: '確認する',
  changeText: '変更前と変更後を見てください。',
  agentOne: 'エージェント1体',
  agentMany: 'エージェント{n}体',
  next: '次の1件',
  place: '{n}番目',
  none: '開いているミッションはありません。',
  noResults: 'このフィルターに合うミッションはありません。外すと{n}件あります。',
  recent:
    'ブックには{total}件あります。完了したもののうち、ここにあるのは最新の{n}件で、すべてはカレンダーにあります。検索はブック全体を調べます。',
  calendar: '日ごとの完了',
  doneOne: '1件完了',
  doneMany: '{n}件完了',
  dayNone: '完了なし',
  previous: '前の月',
  following: '次の月',
  today: '今日',
  back: 'ミッションに戻る',
  makeFirst: '最初にする',
  searchIn: 'このミッション内を検索',
  inBook: '本で開く',
  missing: 'このミッションは本にありません。',
  emptyMission: 'このミッションについて、本にはこれ以上の記録がありません。',
  kindGroup: '種類',
  kinds: {
    step: '手順',
    check: '完了の条件',
    finding: '発見',
    agent: 'エージェント',
    depends: 'ミッション',
  },
  when: '日時',
  checkDone: '達成',
  checkOpen: '未達成',
  works: '担当',
  before: '先に行うもの',
  waits: 'あなた待ち：{what}',
};

const ko: LabMissionsWords = {
  head: {
    waiting: ['나를 기다림 {n}개', '나를 기다림 {n}개'],
    running: ['진행 중 {n}개', '진행 중 {n}개'],
    review: ['검토 중 {n}개', '검토 중 {n}개'],
    todo: ['할 일 {n}개', '할 일 {n}개'],
    paused: ['멈춤 {n}개', '멈춤 {n}개'],
  },
  headEnd: '.',
  closedHead: '완료된 미션 {n}개.',
  progress: '진행',
  openNow: '열림',
  closedOnes: '닫힘',
  goesBy: '현재: {stage}, 4단계 중 {n}',
  stoppedAt: '멈춤: {stage}, 4단계 중 {n}',
  seeClosed: '닫힌 미션 보기',
  lastOne: '마지막 미션 보기',
  since: '{when}부터',
  yourTurn: '내 차례',
  closesWhen: '닫히는 조건',
  unread: '미션 책을 읽지 못했습니다.',
  reviewFirst: '첫 번째 검토',
  search: '미션 검색',
  mission: '미션',
  change: '변경',
  columns: { name: '미션', what: '목적', state: '상태', detail: '상세' },
  states: {
    waiting: '당신을 기다림',
    running: '진행 중',
    review: '검토 중',
    todo: '할 일',
    paused: '멈춤',
    done: '완료',
    closed: '미완료 또는 보관됨',
  },
  groups: {
    waiting: '나를 기다림',
    running: '진행 중',
    review: '검토 중',
    todo: '할 일',
    paused: '멈춤',
    done: '완료',
    closed: '미완료 또는 보관됨',
  },
  stateGroup: '상태',
  areaGroup: '분야',
  areas: {
    archivo: '아카이브',
    assets: '에셋',
    maquinas: '기기',
    motor: '엔진',
    plataforma: '플랫폼',
    taller: '작업실',
  },
  review: '검토',
  changeText: '변경 전과 후를 보세요.',
  agentOne: '에이전트 1개',
  agentMany: '에이전트 {n}개',
  next: '다음 차례',
  place: '{n}번째',
  none: '열린 미션이 없습니다.',
  noResults: '이 필터에 맞는 미션이 없습니다. 필터 없이는 {n}개가 있습니다.',
  recent:
    '책에는 {total}개가 있습니다. 완료된 것 중 최근 {n}개가 여기 있고, 전체는 달력에 있습니다. 검색은 책 전체를 봅니다.',
  calendar: '날짜별 완료',
  doneOne: '1개 완료',
  doneMany: '{n}개 완료',
  dayNone: '완료 없음',
  previous: '이전 달',
  following: '다음 달',
  today: '오늘',
  back: '미션으로 돌아가기',
  makeFirst: '첫 번째로 두기',
  searchIn: '이 미션에서 검색',
  inBook: '책에서 열기',
  missing: '이 미션은 책에 없습니다.',
  emptyMission: '이 미션에 대해 책에 더 남은 기록이 없습니다.',
  kindGroup: '종류',
  kinds: { step: '단계', check: '완료 조건', finding: '발견', agent: '에이전트', depends: '미션' },
  when: '언제',
  checkDone: '충족',
  checkOpen: '미충족',
  works: '담당',
  before: '먼저 할 것',
  waits: '당신을 기다림: {what}',
};

export const LAB_MISSIONS_UI: Readonly<Record<SupportedLocale, LabMissionsWords>> = {
  es,
  en,
  ja,
  ko,
  'pt-br': ptBr,
};
