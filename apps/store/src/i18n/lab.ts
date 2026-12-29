/**
 * The laboratory room's words (/lap/admin/lab/), in the five locales. The
 * room is for Oracles only; every phrase says what the lab answers and
 * promises nothing it does not do.
 */
import type { SupportedLocale } from '@numinia/domain';
import type { LabDestination, LabSectionKey } from '../lib/lab';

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
  /** The five sections, as the one navigation row names them. */
  readonly sections: Readonly<Record<LabSectionKey, string>>;
  /** One sentence under the row, for each place the room can be. */
  readonly phrases: Readonly<Record<LabDestination, string>>;
  readonly listen: string;
  readonly search: string;
  readonly components: string;
  readonly review: string;
  readonly missionBook: string;
  /** Title of the frame; {section} is the chosen section's name. */
  readonly frameTitle: string;
  /** Header sentence, notice title, what stays open, and the button that asks again. */
  readonly downPhrase: string;
  readonly downTitle: string;
  readonly downStill: string;
  readonly retry: string;
  /** The QA bar, shown while a platform QA session is running in the lab. */
  readonly qaRecording: string;
  /** {n} is the number of clicks recorded. */
  readonly qaClicks: string;
  readonly qaVoiceOn: string;
  readonly qaVoiceOff: string;
  /** {db} is the voice level in dB, shown beside «with voice». */
  readonly qaLevel: string;
  /** Warnings under the QA bar: the voice is not being recorded / it is recorded too quietly. */
  readonly qaVoiceLost: string;
  readonly qaVoiceLow: string;
  readonly qaStop: string;
  /** After «stop»: the lab is writing the session into its journal. */
  readonly qaClosing: string;
  readonly qaDone: string;
  /** The stop did not go through; the lab's own reason, when it gives one, follows. */
  readonly qaFailed: string;
}

const es: LabWords = {
  title: 'Laboratorio',
  intro:
    'Donde se prueban el motor, en el mundo de pruebas, y la plataforma, en su gemelo local, antes de llegar a lo de verdad. Solo administración.',
  reading: 'Leyendo el laboratorio…',
  forbidden: 'Solo el Oráculo',
  failed: 'No se ha podido leer el laboratorio. Vuelve a cargar la página.',
  none: 'Aún no hay laboratorio en la nube. Se está preparando una máquina de pruebas.',
  down: 'El laboratorio no responde ahora mismo. Recarga la página para volver a preguntarle.',
  downAddress: 'Dirección consultada',
  worldTitle: 'Mundo de pruebas',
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
  sections: {
    hoy: 'Hoy',
    probar: 'Probar',
    misiones: 'Misiones',
    biblioteca: 'Biblioteca',
    infraestructura: 'Infraestructura',
  },
  phrases: {
    hoy: 'Lo que pide tu atención.',
    probar: 'Probar y dejar constancia.',
    misiones: 'Lo que hay que hacer y lo hecho.',
    biblioteca: 'Todo lo que se puede ver y leer.',
    infraestructura: 'Dónde corre todo.',
    componentes: 'Las piezas de la plataforma, una a una.',
    revisar: 'Los cambios que esperan tu decisión.',
  },
  listen: 'Escuchar',
  search: 'Buscar',
  components: 'Componentes',
  review: 'Revisar un cambio',
  missionBook: 'Libro de misiones',
  frameTitle: 'Taller: {section}',
  downPhrase: 'El taller no responde.',
  downTitle: 'No puedo leer el taller de este PC',
  downStill: 'Misiones, Componentes y Revisar siguen abiertos.',
  retry: 'Volver a mirar',
  qaRecording: 'QA grabando',
  qaClicks: 'clics: {n}',
  qaVoiceOn: 'con voz',
  qaVoiceOff: 'sin voz',
  qaLevel: 'nivel {db} dB',
  qaVoiceLost: 'La voz no se está grabando',
  qaVoiceLow: 'Voz muy baja: acerca el micrófono',
  qaStop: 'Parar la QA',
  qaClosing: 'Publicando en el diario…',
  qaDone: 'Publicada',
  qaFailed: 'No se ha podido parar la QA.',
};

const en: LabWords = {
  title: 'Lab',
  intro:
    'Where the engine is tried in the test world, and the platform in its local twin, before either reaches the real thing. Administration only.',
  reading: 'Reading the lab…',
  forbidden: 'Only the Oracle',
  failed: 'The lab could not be read. Load the page again.',
  none: 'There is no lab in the cloud yet. A test machine is being prepared.',
  down: 'The lab does not answer right now. Load the page again to ask it once more.',
  downAddress: 'Address asked',
  worldTitle: 'Test world',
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
  sections: {
    hoy: 'Today',
    probar: 'Test',
    misiones: 'Missions',
    biblioteca: 'Library',
    infraestructura: 'Infrastructure',
  },
  phrases: {
    hoy: 'What needs your attention.',
    probar: 'Test it and keep a record.',
    misiones: 'What is to do and what is done.',
    biblioteca: 'Everything there is to see and read.',
    infraestructura: 'Where everything runs.',
    componentes: 'The pieces of the platform, one by one.',
    revisar: 'The changes waiting for your decision.',
  },
  listen: 'Listen',
  search: 'Search',
  components: 'Components',
  review: 'Review a change',
  missionBook: 'Mission book',
  frameTitle: 'Workshop: {section}',
  downPhrase: 'The workshop does not answer.',
  downTitle: 'I cannot read the workshop on this PC',
  downStill: 'Missions, Components and Review stay open.',
  retry: 'Look again',
  qaRecording: 'QA recording',
  qaClicks: 'clicks: {n}',
  qaVoiceOn: 'with voice',
  qaVoiceOff: 'no voice',
  qaLevel: 'level {db} dB',
  qaVoiceLost: 'The voice is not being recorded',
  qaVoiceLow: 'Voice too quiet: move closer to the microphone',
  qaStop: 'Stop the QA',
  qaClosing: 'Publishing to the journal…',
  qaDone: 'Published',
  qaFailed: 'The QA could not be stopped.',
};

const ja: LabWords = {
  title: 'ラボ',
  intro:
    '本番に届ける前に、エンジンはテスト用ワールドで、プラットフォームはローカルの複製で試す場所です。管理者専用です。',
  reading: 'ラボを読み込み中…',
  forbidden: 'オラクルのみ',
  failed: 'ラボを読み込めませんでした。ページを再読み込みしてください。',
  none: 'クラウド上のラボはまだありません。テスト用のマシンを準備しています。',
  down: 'ラボは今応答していません。ページを再読み込みすると、もう一度問い合わせます。',
  downAddress: '問い合わせたアドレス',
  worldTitle: 'テスト用ワールド',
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
  sections: {
    hoy: '今日',
    probar: 'テスト',
    misiones: 'ミッション',
    biblioteca: 'ライブラリ',
    infraestructura: 'インフラ',
  },
  phrases: {
    hoy: 'いま対応が必要なもの。',
    probar: '試して、記録を残します。',
    misiones: 'これからすることと、終えたこと。',
    biblioteca: '見て読めるものすべて。',
    infraestructura: 'すべてが動いている場所。',
    componentes: 'プラットフォームの部品を一つずつ。',
    revisar: '判断を待っている変更。',
  },
  listen: '聴く',
  search: '検索',
  components: 'コンポーネント',
  review: '変更を確認',
  missionBook: 'ミッションブック',
  frameTitle: 'ワークショップ：{section}',
  downPhrase: 'ワークショップが応答していません。',
  downTitle: 'この PC のワークショップを読み込めません',
  downStill: 'ミッション、コンポーネント、確認は引き続き使えます。',
  retry: 'もう一度確認',
  qaRecording: 'QA 録画中',
  qaClicks: 'クリック: {n}',
  qaVoiceOn: '音声あり',
  qaVoiceOff: '音声なし',
  qaLevel: 'レベル {db} dB',
  qaVoiceLost: '音声が録音されていません',
  qaVoiceLow: '音声が小さすぎます。マイクに近づけてください',
  qaStop: 'QA を停止',
  qaClosing: '日誌に公開中…',
  qaDone: '公開しました',
  qaFailed: 'QA を停止できませんでした。',
};

const ko: LabWords = {
  title: '실험실',
  intro:
    '실제 환경에 닿기 전에 엔진은 테스트 월드에서, 플랫폼은 로컬 복제본에서 먼저 시험하는 곳입니다. 관리자 전용입니다.',
  reading: '실험실을 읽는 중…',
  forbidden: '오라클 전용',
  failed: '실험실을 읽지 못했습니다. 페이지를 다시 불러오세요.',
  none: '클라우드에는 아직 실험실이 없습니다. 테스트용 머신을 준비하고 있습니다.',
  down: '실험실이 지금 응답하지 않습니다. 페이지를 다시 불러오면 한 번 더 물어봅니다.',
  downAddress: '문의한 주소',
  worldTitle: '테스트 월드',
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
  sections: {
    hoy: '오늘',
    probar: '테스트',
    misiones: '미션',
    biblioteca: '자료실',
    infraestructura: '인프라',
  },
  phrases: {
    hoy: '지금 확인이 필요한 것.',
    probar: '시험하고 기록을 남깁니다.',
    misiones: '할 일과 끝낸 일.',
    biblioteca: '보고 읽을 수 있는 모든 것.',
    infraestructura: '모든 것이 돌아가는 곳.',
    componentes: '플랫폼의 구성 요소를 하나씩.',
    revisar: '결정을 기다리는 변경 사항.',
  },
  listen: '듣기',
  search: '검색',
  components: '컴포넌트',
  review: '변경 검토',
  missionBook: '미션 목록',
  frameTitle: '워크숍: {section}',
  downPhrase: '워크숍이 응답하지 않습니다.',
  downTitle: '이 PC의 워크숍을 읽을 수 없습니다',
  downStill: '미션, 컴포넌트, 검토는 계속 열려 있습니다.',
  retry: '다시 확인',
  qaRecording: 'QA 녹화 중',
  qaClicks: '클릭: {n}',
  qaVoiceOn: '음성 포함',
  qaVoiceOff: '음성 없음',
  qaLevel: '레벨 {db} dB',
  qaVoiceLost: '음성이 녹음되지 않고 있습니다',
  qaVoiceLow: '음성이 너무 작습니다. 마이크에 더 가까이 가세요',
  qaStop: 'QA 중지',
  qaClosing: '일지에 게시하는 중…',
  qaDone: '게시됨',
  qaFailed: 'QA를 중지하지 못했습니다.',
};

const ptBr: LabWords = {
  title: 'Laboratório',
  intro:
    'Onde o motor é testado no mundo de testes, e a plataforma no seu gêmeo local, antes de chegar ao que é de verdade. Somente administração.',
  reading: 'Lendo o laboratório…',
  forbidden: 'Somente o Oráculo',
  failed: 'Não foi possível ler o laboratório. Recarregue a página.',
  none: 'Ainda não há laboratório na nuvem. Uma máquina de testes está sendo preparada.',
  down: 'O laboratório não responde agora. Recarregue a página para perguntar de novo.',
  downAddress: 'Endereço consultado',
  worldTitle: 'Mundo de testes',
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
  sections: {
    hoy: 'Hoje',
    probar: 'Testar',
    misiones: 'Missões',
    biblioteca: 'Biblioteca',
    infraestructura: 'Infraestrutura',
  },
  phrases: {
    hoy: 'O que pede sua atenção.',
    probar: 'Testar e deixar registro.',
    misiones: 'O que há para fazer e o que foi feito.',
    biblioteca: 'Tudo o que se pode ver e ler.',
    infraestructura: 'Onde tudo roda.',
    componentes: 'As peças da plataforma, uma a uma.',
    revisar: 'As mudanças que esperam sua decisão.',
  },
  listen: 'Ouvir',
  search: 'Buscar',
  components: 'Componentes',
  review: 'Revisar uma mudança',
  missionBook: 'Livro de missões',
  frameTitle: 'Oficina: {section}',
  downPhrase: 'A oficina não responde.',
  downTitle: 'Não consigo ler a oficina deste PC',
  downStill: 'Missões, Componentes e Revisar continuam abertos.',
  retry: 'Olhar de novo',
  qaRecording: 'QA gravando',
  qaClicks: 'cliques: {n}',
  qaVoiceOn: 'com voz',
  qaVoiceOff: 'sem voz',
  qaLevel: 'nível {db} dB',
  qaVoiceLost: 'A voz não está sendo gravada',
  qaVoiceLow: 'Voz muito baixa: aproxime-se do microfone',
  qaStop: 'Parar a QA',
  qaClosing: 'Publicando no diário…',
  qaDone: 'Publicada',
  qaFailed: 'Não foi possível parar a QA.',
};

export const LAB_UI: Readonly<Record<SupportedLocale, LabWords>> = {
  es,
  en,
  ja,
  ko,
  'pt-br': ptBr,
};
