/** The words of the laboratory's «Infrastructure» room (/lap/admin/lab/infraestructura/), in the five locales. */
import type { SupportedLocale } from '@numinia/domain';
import type { ServiceId, SpenderKind } from '../lib/lab-machines';

export interface LabMachineWords {
  readonly allUp: string;
  readonly oneDown: string;
  /** {n} */
  readonly manyDown: string;
  readonly again: string;
  readonly copy: string;
  readonly copied: string;
  readonly byHand: string;
  /** {what}, {time}. */
  readonly notice: string;
  /** {name}, {port}. */
  readonly noticeOne: string;
  readonly search: string;
  readonly noMatch: string;
  readonly columns: Readonly<Record<'name' | 'is' | 'why' | 'state', string>>;
  readonly kinds: Readonly<Record<'service' | 'computer' | 'mind' | 'device', string>>;
  readonly services: Readonly<Record<ServiceId, readonly [name: string, why: string]>>;
  readonly up: string;
  readonly down: string;
  readonly open: string;
  readonly load: string;
  readonly loadWhy: string;
  readonly loadOpen: string;
  readonly measures: Readonly<Record<'cpu' | 'memory' | 'graphics', string>>;
  readonly minds: Readonly<Record<string, string>>;
  readonly mindWhy: string;
  readonly mindOpen: string;
  /** {n}: a whole percentage. */
  readonly left: string;
  readonly deck: string;
  readonly deckWhy: string;
  readonly handhelds: string;
  readonly handheldsWhy: string;
  readonly look: string;
  readonly notLooked: string;
  /** {n} */
  readonly cable: string;
  /** {n}: the ceiling. */
  readonly cap: string;
  readonly whatIsLeft: string;
  readonly stale: string;
  readonly unread: string;
  /** {time} */
  readonly readAt: string;
  readonly who: string;
  readonly spenders: Readonly<Record<SpenderKind, string>>;
  /** {threads}, {gb}. */
  readonly spends: string;
  readonly spans: Readonly<Record<'session' | 'week' | 'other', string>>;
  /** {date} */
  readonly renews: string;
  /** {n} in the first three; {calls} and {tokens} in `worked`. */
  readonly used: string;
  readonly expected: string;
  readonly perDay: string;
  readonly today: string;
  readonly worked: string;
  readonly idle: string;
  readonly spending: string;
  readonly readingSpend: string;
  readonly absent: string;
}

const es: LabMachineWords = {
  allUp: 'Todo responde.',
  oneDown: 'Un servicio no responde.',
  manyDown: '{n} servicios no responden.',
  again: 'Volver a mirar',
  copy: 'Copiar aviso',
  copied: 'Aviso copiado',
  byHand: 'No se ha podido copiar. Cópialo de aquí:',
  notice: 'Desde «Infraestructura» no responde: {what}. Hora: {time}. ¿Lo miras?',
  noticeOne: '{name} (puerto {port})',
  search: 'Buscar un servicio o un aparato…',
  noMatch: 'No hay nada con ese nombre en Infraestructura.',
  columns: { name: 'Nombre', is: 'Qué es', why: 'Para qué', state: 'Estado' },
  kinds: {
    service: 'Servicio',
    computer: 'Este ordenador',
    mind: 'Inteligencia artificial',
    device: 'Aparato',
  },
  services: {
    platform: ['La plataforma', 'Entrar en numinia.com en local.'],
    workshop: ['El taller', 'Lo que alimenta esta sala.'],
    range: ['Campo de pruebas', 'El mundo donde se prueba el motor.'],
    tessera: ['Tessera', 'La comunidad de prueba.'],
    forge: ['La forja', 'Los repositorios en local.'],
  },
  up: 'Responde',
  down: 'No responde',
  open: 'Abrir',
  load: 'Carga',
  loadWhy: 'Procesador, memoria y gráfica.',
  loadOpen: 'Quién la gasta',
  measures: { cpu: 'Procesador', memory: 'Memoria', graphics: 'Gráfica' },
  minds: { anthropic: 'Claude', 'openai-codex': 'ChatGPT y Codex' },
  mindWhy: 'Lo que queda de la suscripción.',
  mindOpen: 'Ver consumo',
  left: 'Queda {n} %',
  deck: 'Botonera Tessera',
  deckWhy: 'Instalar, mesas y ayuda.',
  handhelds: 'Móvil y gafas',
  handheldsWhy: 'Se buscan al empezar una prueba.',
  look: 'Buscar',
  notLooked: 'Sin buscar',
  cable: 'Por cable: {n}',
  cap: 'la raya es el tope, {n} %',
  whatIsLeft: 'lo que queda',
  stale: 'La última lectura es vieja: puede no valer ya.',
  unread: 'No se puede leer ahora.',
  readAt: 'Leído: {time}',
  who: 'Quién la gasta',
  spenders: {
    chat: 'Chats y agentes',
    hermes: 'Servicio de agentes',
    apps: 'Programas abiertos',
    deck: 'Botonera',
    servers: 'Servidores sueltos',
    short: 'Órdenes cortas',
    others: 'Otros procesos del sistema',
  },
  spends: 'Hilos: {threads} · {gb} GB',
  spans: { session: 'Esta sesión', week: 'Esta semana', other: 'Otro plazo' },
  renews: 'Se renueva el {date}',
  used: 'Gastado: {n} %',
  expected: 'Por el tiempo pasado tocaría: {n} %',
  perDay: 'Hasta la renovación caben {n} puntos al día',
  today: 'Hoy',
  worked: '{calls} llamadas · {tokens} tokens escritos',
  idle: 'Hoy no ha trabajado.',
  spending: 'Consumo de inteligencia artificial',
  readingSpend: 'Leyendo el consumo…',
  absent: 'Esto no está en Infraestructura.',
};

const en: LabMachineWords = {
  allUp: 'Everything answers.',
  oneDown: 'One service does not answer.',
  manyDown: '{n} services do not answer.',
  again: 'Look again',
  copy: 'Copy notice',
  copied: 'Notice copied',
  byHand: 'It could not be copied. Copy it from here:',
  notice: 'From «Infrastructure», no answer from: {what}. Time: {time}. Can you look?',
  noticeOne: '{name} (port {port})',
  search: 'Search for a service or a device…',
  noMatch: 'Nothing in Infrastructure has that name.',
  columns: { name: 'Name', is: 'What it is', why: 'What for', state: 'State' },
  kinds: {
    service: 'Service',
    computer: 'This computer',
    mind: 'Artificial intelligence',
    device: 'Device',
  },
  services: {
    platform: ['The platform', 'Entering numinia.com locally.'],
    workshop: ['The workshop', 'What feeds this room.'],
    range: ['Test range', 'The world where the engine is tested.'],
    tessera: ['Tessera', 'The test community.'],
    forge: ['The forge', 'The local repositories.'],
  },
  up: 'Answers',
  down: 'No answer',
  open: 'Open',
  load: 'Load',
  loadWhy: 'Processor, memory and graphics.',
  loadOpen: 'Who spends it',
  measures: { cpu: 'Processor', memory: 'Memory', graphics: 'Graphics' },
  minds: { anthropic: 'Claude', 'openai-codex': 'ChatGPT and Codex' },
  mindWhy: 'What is left of the subscription.',
  mindOpen: 'See usage',
  left: '{n}% left',
  deck: 'Tessera button deck',
  deckWhy: 'Install, boards and help.',
  handhelds: 'Phone and headset',
  handheldsWhy: 'They are looked for when a test starts.',
  look: 'Look for them',
  notLooked: 'Not looked for',
  cable: 'By cable: {n}',
  cap: 'the line is the ceiling, {n}%',
  whatIsLeft: 'what is left',
  stale: 'The last reading is old: it may no longer hold.',
  unread: 'It cannot be read right now.',
  readAt: 'Read: {time}',
  who: 'Who spends it',
  spenders: {
    chat: 'Chats and agents',
    hermes: 'Agent service',
    apps: 'Open programs',
    deck: 'Button deck',
    servers: 'Loose servers',
    short: 'Short commands',
    others: 'Other system processes',
  },
  spends: 'Threads: {threads} · {gb} GB',
  spans: { session: 'This session', week: 'This week', other: 'Another period' },
  renews: 'Renews on {date}',
  used: 'Used: {n}%',
  expected: 'For the time gone by it would be: {n}%',
  perDay: 'Until it renews, {n} points a day fit',
  today: 'Today',
  worked: '{calls} calls · {tokens} tokens written',
  idle: 'It has not worked today.',
  spending: 'Artificial intelligence usage',
  readingSpend: 'Reading the usage…',
  absent: 'This is not in Infrastructure.',
};

const ja: LabMachineWords = {
  allUp: 'すべて応答しています。',
  oneDown: '1 つのサービスが応答しません。',
  manyDown: '{n} つのサービスが応答しません。',
  again: 'もう一度確認',
  copy: '連絡文をコピー',
  copied: 'コピーしました',
  byHand: 'コピーできませんでした。ここからコピーしてください：',
  notice: '「インフラ」で応答なし：{what}。時刻：{time}。確認をお願いします。',
  noticeOne: '{name}（ポート {port}）',
  search: 'サービスや機器を検索…',
  noMatch: 'その名前のものはインフラにありません。',
  columns: { name: '名前', is: '種類', why: '用途', state: '状態' },
  kinds: { service: 'サービス', computer: 'このパソコン', mind: '人工知能', device: '機器' },
  services: {
    platform: ['プラットフォーム', 'ローカルの numinia.com に入る。'],
    workshop: ['工房', 'この部屋の情報源。'],
    range: ['試験場', 'エンジンを試すワールド。'],
    tessera: ['Tessera', 'テスト用コミュニティ。'],
    forge: ['フォージ', 'ローカルのリポジトリ。'],
  },
  up: '応答あり',
  down: '応答なし',
  open: '開く',
  load: '負荷',
  loadWhy: 'プロセッサ、メモリ、グラフィック。',
  loadOpen: '使用元を見る',
  measures: { cpu: 'プロセッサ', memory: 'メモリ', graphics: 'グラフィック' },
  minds: { anthropic: 'Claude', 'openai-codex': 'ChatGPT と Codex' },
  mindWhy: 'サブスクリプションの残り。',
  mindOpen: '使用量を見る',
  left: '残り {n}%',
  deck: 'Tessera ボタンデッキ',
  deckWhy: 'インストール、ボード、ヘルプ。',
  handhelds: 'スマホとヘッドセット',
  handheldsWhy: 'テスト開始時に探します。',
  look: '探す',
  notLooked: '未確認',
  cable: 'ケーブル接続：{n}',
  cap: '線は上限 {n}%',
  whatIsLeft: '残り',
  stale: '最後の読み取りが古く、今は違うかもしれません。',
  unread: '今は読み取れません。',
  readAt: '読み取り：{time}',
  who: '使用元',
  spenders: {
    chat: 'チャットとエージェント',
    hermes: 'エージェントサービス',
    apps: '開いているアプリ',
    deck: 'ボタンデッキ',
    servers: '単独のサーバー',
    short: '短いコマンド',
    others: 'その他のシステムプロセス',
  },
  spends: '{threads} スレッド · {gb} GB',
  spans: { session: 'このセッション', week: '今週', other: '別の期間' },
  renews: '{date} に更新',
  used: '使用済み：{n}%',
  expected: '経過時間からの目安：{n}%',
  perDay: '更新まで 1 日 {n} ポイント使えます',
  today: '今日',
  worked: '呼び出し {calls} 回・出力 {tokens} トークン',
  idle: '今日は動いていません。',
  spending: '人工知能の使用量',
  readingSpend: '使用量を読み込み中…',
  absent: 'これはインフラにありません。',
};

const ko: LabMachineWords = {
  allUp: '모두 응답합니다.',
  oneDown: '서비스 하나가 응답하지 않습니다.',
  manyDown: '서비스 {n}개가 응답하지 않습니다.',
  again: '다시 확인',
  copy: '알림 복사',
  copied: '알림을 복사했습니다',
  byHand: '복사하지 못했습니다. 여기서 복사하세요:',
  notice: '«인프라»에서 응답 없음: {what}. 시각: {time}. 확인해 주시겠어요?',
  noticeOne: '{name} (포트 {port})',
  search: '서비스나 기기 검색…',
  noMatch: '인프라에 그런 이름이 없습니다.',
  columns: { name: '이름', is: '종류', why: '용도', state: '상태' },
  kinds: { service: '서비스', computer: '이 컴퓨터', mind: '인공지능', device: '기기' },
  services: {
    platform: ['플랫폼', '로컬 numinia.com에 들어가기.'],
    workshop: ['작업장', '이 방에 정보를 주는 곳.'],
    range: ['시험장', '엔진을 시험하는 월드.'],
    tessera: ['Tessera', '시험용 커뮤니티.'],
    forge: ['포지', '로컬 저장소.'],
  },
  up: '응답함',
  down: '응답 없음',
  open: '열기',
  load: '부하',
  loadWhy: '프로세서, 메모리, 그래픽.',
  loadOpen: '누가 쓰는지 보기',
  measures: { cpu: '프로세서', memory: '메모리', graphics: '그래픽' },
  minds: { anthropic: 'Claude', 'openai-codex': 'ChatGPT와 Codex' },
  mindWhy: '구독에서 남은 양.',
  mindOpen: '사용량 보기',
  left: '{n}% 남음',
  deck: 'Tessera 버튼 덱',
  deckWhy: '설치, 보드, 도움말.',
  handhelds: '휴대폰과 헤드셋',
  handheldsWhy: '시험을 시작할 때 찾습니다.',
  look: '찾기',
  notLooked: '찾지 않음',
  cable: '케이블 연결: {n}',
  cap: '선은 상한 {n}%',
  whatIsLeft: '남은 양',
  stale: '마지막 측정이 오래되어 지금과 다를 수 있습니다.',
  unread: '지금은 읽을 수 없습니다.',
  readAt: '읽은 시각: {time}',
  who: '누가 쓰는지',
  spenders: {
    chat: '채팅과 에이전트',
    hermes: '에이전트 서비스',
    apps: '열린 프로그램',
    deck: '버튼 덱',
    servers: '개별 서버',
    short: '짧은 명령',
    others: '기타 시스템 프로세스',
  },
  spends: '스레드 {threads} · {gb} GB',
  spans: { session: '이번 세션', week: '이번 주', other: '다른 기간' },
  renews: '{date}에 갱신',
  used: '사용함: {n}%',
  expected: '지난 시간 기준 예상: {n}%',
  perDay: '갱신까지 하루 {n}포인트 사용 가능',
  today: '오늘',
  worked: '호출 {calls}회 · 출력 토큰 {tokens}개',
  idle: '오늘은 작업하지 않았습니다.',
  spending: '인공지능 사용량',
  readingSpend: '사용량을 읽는 중…',
  absent: '인프라에 없는 항목입니다.',
};

const ptBr: LabMachineWords = {
  allUp: 'Tudo responde.',
  oneDown: 'Um serviço não responde.',
  manyDown: '{n} serviços não respondem.',
  again: 'Olhar de novo',
  copy: 'Copiar aviso',
  copied: 'Aviso copiado',
  byHand: 'Não foi possível copiar. Copie daqui:',
  notice: 'Em «Infraestrutura» não responde: {what}. Hora: {time}. Pode olhar?',
  noticeOne: '{name} (porta {port})',
  search: 'Buscar um serviço ou um aparelho…',
  noMatch: 'Não há nada com esse nome em Infraestrutura.',
  columns: { name: 'Nome', is: 'O que é', why: 'Para quê', state: 'Estado' },
  kinds: {
    service: 'Serviço',
    computer: 'Este computador',
    mind: 'Inteligência artificial',
    device: 'Aparelho',
  },
  services: {
    platform: ['A plataforma', 'Entrar no numinia.com local.'],
    workshop: ['A oficina', 'O que alimenta esta sala.'],
    range: ['Campo de testes', 'O mundo onde o motor é testado.'],
    tessera: ['Tessera', 'A comunidade de teste.'],
    forge: ['A forja', 'Os repositórios locais.'],
  },
  up: 'Responde',
  down: 'Não responde',
  open: 'Abrir',
  load: 'Carga',
  loadWhy: 'Processador, memória e placa de vídeo.',
  loadOpen: 'Quem gasta',
  measures: { cpu: 'Processador', memory: 'Memória', graphics: 'Placa de vídeo' },
  minds: { anthropic: 'Claude', 'openai-codex': 'ChatGPT e Codex' },
  mindWhy: 'O que resta da assinatura.',
  mindOpen: 'Ver consumo',
  left: 'Resta {n}%',
  deck: 'Botoneira Tessera',
  deckWhy: 'Instalar, mesas e ajuda.',
  handhelds: 'Celular e óculos',
  handheldsWhy: 'São procurados ao começar um teste.',
  look: 'Procurar',
  notLooked: 'Sem procurar',
  cable: 'Por cabo: {n}',
  cap: 'a linha é o teto, {n}%',
  whatIsLeft: 'o que resta',
  stale: 'A última leitura é antiga: pode já não valer.',
  unread: 'Não é possível ler agora.',
  readAt: 'Lido: {time}',
  who: 'Quem gasta',
  spenders: {
    chat: 'Chats e agentes',
    hermes: 'Serviço de agentes',
    apps: 'Programas abertos',
    deck: 'Botoneira',
    servers: 'Servidores avulsos',
    short: 'Comandos curtos',
    others: 'Outros processos do sistema',
  },
  spends: 'Threads: {threads} · {gb} GB',
  spans: { session: 'Esta sessão', week: 'Esta semana', other: 'Outro prazo' },
  renews: 'Renova em {date}',
  used: 'Gasto: {n}%',
  expected: 'Pelo tempo passado seria: {n}%',
  perDay: 'Até a renovação cabem {n} pontos por dia',
  today: 'Hoje',
  worked: '{calls} chamadas · {tokens} tokens escritos',
  idle: 'Hoje não trabalhou.',
  spending: 'Consumo de inteligência artificial',
  readingSpend: 'Lendo o consumo…',
  absent: 'Isto não está em Infraestrutura.',
};

export const LAB_MACHINES_UI: Readonly<Record<SupportedLocale, LabMachineWords>> = {
  es,
  en,
  ja,
  ko,
  'pt-br': ptBr,
};
