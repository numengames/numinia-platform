/**
 * The laboratory room's words (/lap/admin/lab/), in the five locales. The
 * room is for Oracles only; every phrase says what the lab answers and
 * promises nothing it does not do.
 */
import type { SupportedLocale } from '@numinia/domain';

export interface LabWords {
  readonly title: string;
  readonly intro: string;
  readonly reading: string;
  readonly forbidden: string;
  readonly failed: string;
  /** No laboratory configured on this platform yet. */
  readonly none: string;
  /** A laboratory is configured and does not answer. */
  readonly down: string;
  readonly downAddress: string;
  readonly worldTitle: string;
  readonly worldName: string;
  readonly worldState: string;
  readonly worldOn: string;
  readonly worldOff: string;
  readonly worldUnknown: string;
  readonly engine: string;
  readonly engineUnknown: string;
  readonly built: string;
  readonly notBuilt: string;
  readonly session: string;
  readonly sessionNone: string;
  readonly sessionSince: string;
  readonly openLab: string;
  readonly enterWorld: string;
  /** Appended to a link's accessible name: it opens another tool. */
  readonly newTab: string;
}

const es: LabWords = {
  title: 'Laboratorio',
  intro:
    'Donde se prueba el motor en el mundo de pruebas antes de llegar a los mundos de verdad. Solo administración.',
  reading: 'Leyendo el laboratorio…',
  forbidden: 'Solo el Oráculo',
  failed: 'No se ha podido leer el laboratorio. Vuelve a cargar la página.',
  none: 'Aún no hay laboratorio en la nube. Se está preparando una máquina de pruebas.',
  down: 'El laboratorio no responde ahora mismo. Recarga la página para volver a preguntarle.',
  downAddress: 'Dirección consultada',
  worldTitle: 'Mundo de pruebas',
  worldName: 'Nombre',
  worldState: 'Estado',
  worldOn: 'Encendido',
  worldOff: 'Apagado',
  worldUnknown: 'El laboratorio no dice nada de su mundo.',
  engine: 'Motor',
  engineUnknown: 'El laboratorio no dice qué versión lleva.',
  built: 'construida',
  notBuilt: 'sin construir',
  session: 'Sesión de pruebas',
  sessionNone: 'Ninguna abierta',
  sessionSince: 'Abierta desde {date}',
  openLab: 'Abrir el laboratorio',
  enterWorld: 'Entrar al mundo de pruebas',
  newTab: 'se abre en otra pestaña',
};

const en: LabWords = {
  title: 'Lab',
  intro:
    'Where the engine is tried in the test world before it reaches the real worlds. Administration only.',
  reading: 'Reading the lab…',
  forbidden: 'Only the Oracle',
  failed: 'The lab could not be read. Load the page again.',
  none: 'There is no lab in the cloud yet. A test machine is being prepared.',
  down: 'The lab does not answer right now. Load the page again to ask it once more.',
  downAddress: 'Address asked',
  worldTitle: 'Test world',
  worldName: 'Name',
  worldState: 'State',
  worldOn: 'Running',
  worldOff: 'Stopped',
  worldUnknown: 'The lab says nothing about its world.',
  engine: 'Engine',
  engineUnknown: 'The lab does not say which version it runs.',
  built: 'built',
  notBuilt: 'not built',
  session: 'Test session',
  sessionNone: 'None open',
  sessionSince: 'Open since {date}',
  openLab: 'Open the lab',
  enterWorld: 'Enter the test world',
  newTab: 'opens in a new tab',
};

const ja: LabWords = {
  title: 'ラボ',
  intro: '本番のワールドに届ける前に、テスト用ワールドでエンジンを試す場所です。管理者専用です。',
  reading: 'ラボを読み込み中…',
  forbidden: 'オラクルのみ',
  failed: 'ラボを読み込めませんでした。ページを再読み込みしてください。',
  none: 'クラウド上のラボはまだありません。テスト用のマシンを準備しています。',
  down: 'ラボは今応答していません。ページを再読み込みすると、もう一度問い合わせます。',
  downAddress: '問い合わせたアドレス',
  worldTitle: 'テスト用ワールド',
  worldName: '名前',
  worldState: '状態',
  worldOn: '稼働中',
  worldOff: '停止中',
  worldUnknown: 'ラボはワールドについて何も伝えていません。',
  engine: 'エンジン',
  engineUnknown: 'ラボはバージョンを伝えていません。',
  built: 'ビルド済み',
  notBuilt: '未ビルド',
  session: 'テストセッション',
  sessionNone: '開いているものはありません',
  sessionSince: '{date} から開いています',
  openLab: 'ラボを開く',
  enterWorld: 'テスト用ワールドに入る',
  newTab: '新しいタブで開きます',
};

const ko: LabWords = {
  title: '실험실',
  intro: '엔진이 실제 월드에 닿기 전에 테스트 월드에서 먼저 시험하는 곳입니다. 관리자 전용입니다.',
  reading: '실험실을 읽는 중…',
  forbidden: '오라클 전용',
  failed: '실험실을 읽지 못했습니다. 페이지를 다시 불러오세요.',
  none: '클라우드에는 아직 실험실이 없습니다. 테스트용 머신을 준비하고 있습니다.',
  down: '실험실이 지금 응답하지 않습니다. 페이지를 다시 불러오면 한 번 더 물어봅니다.',
  downAddress: '문의한 주소',
  worldTitle: '테스트 월드',
  worldName: '이름',
  worldState: '상태',
  worldOn: '실행 중',
  worldOff: '중지됨',
  worldUnknown: '실험실이 월드에 대해 아무 말도 하지 않습니다.',
  engine: '엔진',
  engineUnknown: '실험실이 버전을 알려 주지 않습니다.',
  built: '빌드됨',
  notBuilt: '빌드 안 됨',
  session: '테스트 세션',
  sessionNone: '열린 세션 없음',
  sessionSince: '{date}부터 열려 있음',
  openLab: '실험실 열기',
  enterWorld: '테스트 월드 입장',
  newTab: '새 탭에서 열림',
};

const ptBr: LabWords = {
  title: 'Laboratório',
  intro:
    'Onde o motor é testado no mundo de testes antes de chegar aos mundos de verdade. Somente administração.',
  reading: 'Lendo o laboratório…',
  forbidden: 'Somente o Oráculo',
  failed: 'Não foi possível ler o laboratório. Recarregue a página.',
  none: 'Ainda não há laboratório na nuvem. Uma máquina de testes está sendo preparada.',
  down: 'O laboratório não responde agora. Recarregue a página para perguntar de novo.',
  downAddress: 'Endereço consultado',
  worldTitle: 'Mundo de testes',
  worldName: 'Nome',
  worldState: 'Estado',
  worldOn: 'Ligado',
  worldOff: 'Desligado',
  worldUnknown: 'O laboratório não diz nada sobre o seu mundo.',
  engine: 'Motor',
  engineUnknown: 'O laboratório não diz qual versão está rodando.',
  built: 'compilada',
  notBuilt: 'não compilada',
  session: 'Sessão de testes',
  sessionNone: 'Nenhuma aberta',
  sessionSince: 'Aberta desde {date}',
  openLab: 'Abrir o laboratório',
  enterWorld: 'Entrar no mundo de testes',
  newTab: 'abre em outra aba',
};

export const LAB_UI: Readonly<Record<SupportedLocale, LabWords>> = {
  es,
  en,
  ja,
  ko,
  'pt-br': ptBr,
};
