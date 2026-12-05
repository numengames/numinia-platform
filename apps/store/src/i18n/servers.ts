/**
 * The servers room's words (/lap/admin/servers/), five locales. The room is
 * for Oracles and only reads: a server, and inside it its worlds. A world is
 * «encendido» or «apagado» (on or off), as in the worlds room.
 */
import type { SupportedLocale } from '@numinia/domain';
import type { ServerState } from '../lib/servers';
import type { WorldStatus } from '../lib/worlds';
import { LAP_UI } from './lap';

export interface ServersWords {
  readonly title: string;
  readonly intro: string;
  readonly searchLabel: string;
  readonly viewLabel: string;
  readonly viewGrid: string;
  readonly viewList: string;
  readonly viewChart: string;
  readonly reading: string;
  readonly forbidden: string;
  readonly forbiddenNote: string;
  readonly failed: string;
  readonly none: string;
  readonly state: Readonly<Record<ServerState, string>>;
  readonly handNote: string;
  readonly people: string;
  readonly ais: string;
  readonly engine: string;
  readonly engineUnknown: string;
  readonly running: string;
  readonly runningOf: string;
  readonly provider: string;
  readonly disk: string;
  readonly diskFree: string;
  readonly diskOf: string;
  readonly diskLow: string;
  readonly diskUsed: string;
  readonly diskUsedOf: string;
  readonly memory: string;
  readonly cpu: string;
  readonly amount: string;
  readonly gb: string;
  readonly cores: string;
  readonly worldsMap: string;
  readonly chartNote: string;
  readonly back: string;
  readonly worldsOf: string;
  readonly noWorlds: string;
  readonly open: string;
  readonly manage: string;
  readonly status: Readonly<Record<WorldStatus, string>>;
}

const es: ServersWords = {
  title: 'Servidores',
  intro: 'Las máquinas de la ciudad. Dentro de cada una viven los mundos.',
  searchLabel: 'Buscar un servidor o un mundo',
  viewLabel: 'Cómo verlos',
  viewGrid: 'Cuadrícula',
  viewList: 'Lista',
  viewChart: 'Gráficas',
  reading: 'Leyendo los servidores…',
  forbidden: LAP_UI.es.admin.forbidden,
  forbiddenNote: LAP_UI.es.worlds.forbiddenNote,
  failed: 'No se han podido leer los servidores. Vuelve a cargar la página.',
  none: 'Ningún servidor ni mundo con ese nombre.',
  state: { open: 'Responde', closed: 'No responde', hand: 'Llevada a mano' },
  handNote: 'Solo se vigila: desde aquí no se le cambia nada.',
  people: 'Dentro ahora',
  ais: 'IA dentro',
  engine: 'Motor',
  engineUnknown: 'Sin dato',
  running: 'Mundos encendidos',
  runningOf: '{n} de {m}',
  provider: 'Proveedor',
  disk: 'Disco',
  diskFree: 'Disco libre',
  diskOf: '{f} GB de {t} GB',
  diskLow: '{v} · queda poco',
  diskUsed: 'Disco usado',
  diskUsedOf: '{n} GB de {m} GB',
  memory: 'Memoria reservada',
  cpu: 'Procesador reservado',
  amount: '{n} {u}',
  gb: 'GB',
  cores: 'núcleos',
  worldsMap: 'Sus mundos: lleno, encendido; hueco, apagado',
  chartNote:
    'Memoria y procesador son lo que reservan los mundos encendidos, no la carga medida, y las barras comparan unos servidores con otros.',
  back: 'Todos los servidores',
  worldsOf: 'Los mundos de este servidor',
  noWorlds: 'Este servidor no lleva ningún mundo.',
  open: 'Entrar',
  manage: 'Gestionar en la sala de mundos',
  status: {
    running: 'Encendido',
    stopped: 'Apagado',
    unreachable: 'No responde',
    unknown: 'Sin comprobar',
    changing: 'En curso',
  },
};

const en: ServersWords = {
  title: 'Servers',
  intro: 'The machines of the city. The worlds live inside each one.',
  searchLabel: 'Search a server or a world',
  viewLabel: 'How to see them',
  viewGrid: 'Grid',
  viewList: 'List',
  viewChart: 'Charts',
  reading: 'Reading the servers…',
  forbidden: LAP_UI.en.admin.forbidden,
  forbiddenNote: LAP_UI.en.worlds.forbiddenNote,
  failed: 'The servers could not be read. Load the page again.',
  none: 'No server or world by that name.',
  state: { open: 'Answers', closed: 'Does not answer', hand: 'Run by hand' },
  handNote: 'Only watched: nothing is changed on it from here.',
  people: 'Inside now',
  ais: 'AIs inside',
  engine: 'Engine',
  engineUnknown: 'Not known',
  running: 'Worlds running',
  runningOf: '{n} of {m}',
  provider: 'Provider',
  disk: 'Disk',
  diskFree: 'Free disk',
  diskOf: '{f} GB of {t} GB',
  diskLow: '{v} · running low',
  diskUsed: 'Disk used',
  diskUsedOf: '{n} GB of {m} GB',
  memory: 'Memory reserved',
  cpu: 'Processor reserved',
  amount: '{n} {u}',
  gb: 'GB',
  cores: 'cores',
  worldsMap: 'Its worlds: filled, running; hollow, stopped',
  chartNote:
    'Memory and processor are what the running worlds reserve, not measured load, and the bars compare servers with each other.',
  back: 'Every server',
  worldsOf: 'The worlds on this server',
  noWorlds: 'This server holds no world.',
  open: 'Enter',
  manage: 'Manage in the worlds room',
  status: {
    running: 'Running',
    stopped: 'Stopped',
    unreachable: 'Not answering',
    unknown: 'Unchecked',
    changing: 'In progress',
  },
};

const ja: ServersWords = {
  title: 'サーバー',
  intro: '街のマシンです。それぞれの中にワールドがあります。',
  searchLabel: 'サーバーまたはワールドを検索',
  viewLabel: '表示',
  viewGrid: 'グリッド',
  viewList: 'リスト',
  viewChart: 'グラフ',
  reading: 'サーバーを読み込み中…',
  forbidden: LAP_UI.ja.admin.forbidden,
  forbiddenNote: LAP_UI.ja.worlds.forbiddenNote,
  failed: 'サーバーを読み込めませんでした。ページを再読み込みしてください。',
  none: 'その名前のサーバーもワールドもありません。',
  state: { open: '応答あり', closed: '応答なし', hand: '手動で運用' },
  handNote: '見守るだけです。ここからは何も変更しません。',
  people: '現在の人数',
  ais: 'AI の数',
  engine: 'エンジン',
  engineUnknown: '不明',
  running: '稼働中のワールド',
  runningOf: '{m} 中 {n}',
  provider: '提供元',
  disk: 'ディスク',
  diskFree: 'ディスクの空き',
  diskOf: '{t} GB 中 {f} GB',
  diskLow: '{v} · 残りわずか',
  diskUsed: 'ディスク使用量',
  diskUsedOf: '{m} GB 中 {n} GB',
  memory: '予約済みメモリ',
  cpu: '予約済みプロセッサ',
  amount: '{n} {u}',
  gb: 'GB',
  cores: 'コア',
  worldsMap: 'ワールド：塗りは稼働中、空白は停止中',
  chartNote:
    'メモリとプロセッサは稼働中のワールドが予約した量で、実測の負荷ではありません。棒はサーバー同士を比べています。',
  back: 'すべてのサーバー',
  worldsOf: 'このサーバーのワールド',
  noWorlds: 'このサーバーにワールドはありません。',
  open: '入る',
  manage: 'ワールドの部屋で管理',
  status: {
    running: '稼働中',
    stopped: '停止中',
    unreachable: '応答なし',
    unknown: '未確認',
    changing: '処理中',
  },
};

const ko: ServersWords = {
  title: '서버',
  intro: '도시의 머신입니다. 각 서버 안에 월드가 있습니다.',
  searchLabel: '서버 또는 월드 검색',
  viewLabel: '보기',
  viewGrid: '격자',
  viewList: '목록',
  viewChart: '그래프',
  reading: '서버를 읽는 중…',
  forbidden: LAP_UI.ko.admin.forbidden,
  forbiddenNote: LAP_UI.ko.worlds.forbiddenNote,
  failed: '서버를 읽을 수 없습니다. 페이지를 다시 불러오세요.',
  none: '그 이름의 서버나 월드가 없습니다.',
  state: { open: '응답함', closed: '응답 없음', hand: '수동 운영' },
  handNote: '지켜보기만 합니다. 여기서는 아무것도 바꾸지 않습니다.',
  people: '지금 안에 있는 사람',
  ais: '안에 있는 AI',
  engine: '엔진',
  engineUnknown: '알 수 없음',
  running: '실행 중인 월드',
  runningOf: '{m}개 중 {n}개',
  provider: '제공업체',
  disk: '디스크',
  diskFree: '디스크 여유',
  diskOf: '{t} GB 중 {f} GB',
  diskLow: '{v} · 부족함',
  diskUsed: '디스크 사용량',
  diskUsedOf: '{m} GB 중 {n} GB',
  memory: '예약된 메모리',
  cpu: '예약된 프로세서',
  amount: '{n} {u}',
  gb: 'GB',
  cores: '코어',
  worldsMap: '월드: 채움은 실행 중, 빈칸은 정지됨',
  chartNote:
    '메모리와 프로세서는 실행 중인 월드가 예약한 양이며 측정된 부하가 아닙니다. 막대는 서버끼리 비교합니다.',
  back: '모든 서버',
  worldsOf: '이 서버의 월드',
  noWorlds: '이 서버에는 월드가 없습니다.',
  open: '들어가기',
  manage: '월드 방에서 관리',
  status: {
    running: '실행 중',
    stopped: '정지됨',
    unreachable: '응답 없음',
    unknown: '미확인',
    changing: '진행 중',
  },
};

const ptBr: ServersWords = {
  title: 'Servidores',
  intro: 'As máquinas da cidade. Dentro de cada uma vivem os mundos.',
  searchLabel: 'Buscar um servidor ou um mundo',
  viewLabel: 'Como ver',
  viewGrid: 'Grade',
  viewList: 'Lista',
  viewChart: 'Gráficos',
  reading: 'Lendo os servidores…',
  forbidden: LAP_UI['pt-br'].admin.forbidden,
  forbiddenNote: LAP_UI['pt-br'].worlds.forbiddenNote,
  failed: 'Não foi possível ler os servidores. Recarregue a página.',
  none: 'Nenhum servidor ou mundo com esse nome.',
  state: { open: 'Responde', closed: 'Não responde', hand: 'Conduzido à mão' },
  handNote: 'Só é vigiado: daqui nada é alterado.',
  people: 'Dentro agora',
  ais: 'IAs dentro',
  engine: 'Motor',
  engineUnknown: 'Sem dado',
  running: 'Mundos em execução',
  runningOf: '{n} de {m}',
  provider: 'Provedor',
  disk: 'Disco',
  diskFree: 'Disco livre',
  diskOf: '{f} GB de {t} GB',
  diskLow: '{v} · pouco espaço',
  diskUsed: 'Disco usado',
  diskUsedOf: '{n} GB de {m} GB',
  memory: 'Memória reservada',
  cpu: 'Processador reservado',
  amount: '{n} {u}',
  gb: 'GB',
  cores: 'núcleos',
  worldsMap: 'Seus mundos: cheio, em execução; vazio, parado',
  chartNote:
    'Memória e processador são o que os mundos em execução reservam, não a carga medida, e as barras comparam os servidores entre si.',
  back: 'Todos os servidores',
  worldsOf: 'Os mundos deste servidor',
  noWorlds: 'Este servidor não tem nenhum mundo.',
  open: 'Entrar',
  manage: 'Gerenciar na sala de mundos',
  status: {
    running: 'Em execução',
    stopped: 'Parado',
    unreachable: 'Não responde',
    unknown: 'Não verificado',
    changing: 'Em curso',
  },
};

export const SERVERS_UI: Readonly<Record<SupportedLocale, ServersWords>> = {
  es,
  en,
  ja,
  ko,
  'pt-br': ptBr,
};
