/** The words of the laboratory's «Test» room (/lap/admin/lab/probar/), in the five locales. */
import type { SupportedLocale } from '@numinia/domain';
import type { SessionDevice, SessionKind } from '../lib/lab-sessions';

export type TestKind = SessionKind | 'archive' | 'ai';

export interface LabTestWords {
  /** At most 11 words. */
  readonly phrase: string;
  readonly start: string;
  /** What the sphere does: {what}, {where}. */
  readonly startWith: string;
  readonly startAt: string;
  readonly search: string;
  readonly searchOne: string;
  readonly add: string;
  readonly test: string;
  readonly finding: string;
  readonly screen: string;
  readonly voice: string;
  readonly kinds: Readonly<Record<TestKind, string>>;
  readonly kindLines: Readonly<Record<TestKind, string>>;
  readonly devices: Readonly<Record<SessionDevice, string>>;
  /** {who}, {where}. */
  readonly madeBy: string;
  readonly madeByAgent: string;
  readonly madeOn: string;
  readonly minutes: string;
  readonly under: string;
  readonly found: { readonly none: string; readonly one: string; readonly many: string };
  readonly unsolved: string;
  readonly groups: { readonly is: string; readonly tested: string; readonly who: string };
  readonly person: string;
  readonly agent: string;
  readonly columns: Readonly<
    Record<
      | 'test'
      | 'finding'
      | 'who'
      | 'where'
      | 'when'
      | 'length'
      | 'found'
      | 'mission'
      | 'state'
      | 'minute'
      | 'is',
      string
    >
  >;
  readonly missions: { readonly none: string; readonly doing: string; readonly done: string };
  readonly states: { readonly open: string; readonly check: string; readonly solved: string };
  readonly verdicts: { readonly pasa: string; readonly en_parte: string; readonly no_pasa: string };
  readonly untested: string;
  readonly month: string;
  readonly previous: string;
  readonly next: string;
  readonly today: string;
  readonly tests: { readonly one: string; readonly many: string };
  readonly dayNone: string;
  readonly open: string;
  readonly empty: string;
  readonly partial: string;
  readonly back: string;
  readonly which: string;
  readonly choose: string;
  readonly chosen: string;
  readonly where: string;
  readonly who: string;
  readonly inWorkshop: string;
  readonly newTab: string;
  readonly recording: string;
  readonly done: string;
  readonly mark: string;
  readonly stop: string;
  readonly said: string;
  readonly saidNone: string;
  readonly diary: string;
  readonly hear: string;
  readonly noVoice: string;
  readonly createMission: string;
  readonly see: string;
  readonly read: string;
  readonly shot: string;
  readonly gone: string;
  readonly compare: string;
  readonly compareLine: string;
  readonly asked: string;
  readonly answer: string;
  readonly prefer: string;
  readonly whichModels: string;
  readonly another: string;
  readonly compareNew: string;
  readonly noAnswers: string;
  readonly saving: string;
  readonly safe: string;
  readonly missing: string;
  readonly missingLine: string;
  readonly retry: string;
}

export const LAB_TEST_UI: Readonly<Record<SupportedLocale, LabTestWords>> = {
  es: {
    phrase: 'Prueba, habla y queda apuntado.',
    start: 'Empezar',
    startWith: 'Empezar: {what}, {where}',
    startAt: 'Empezar en el taller',
    search: 'Buscar en las pruebas…',
    searchOne: 'Buscar en esta prueba…',
    add: 'Preparar otra prueba',
    test: 'Prueba',
    finding: 'Hallazgo',
    screen: 'Pantalla',
    voice: 'Voz',
    kinds: { platform: 'Plataforma', engine: 'Motor', archive: 'Archivo', ai: 'Inteligencias' },
    kindLines: {
      platform: 'Navegas y hablas.',
      engine: 'Una lista de pruebas, una a una.',
      archive: 'Lees y hablas.',
      ai: 'Dos modelos, la misma tarea.',
    },
    devices: { computer: 'en ordenador', phone: 'en el móvil', headset: 'con gafas' },
    madeBy: 'La hizo {who}, {where}.',
    madeByAgent: 'La hizo un agente, {who}, {where}.',
    madeOn: 'Hecha {where}.',
    minutes: '{n} min',
    under: 'menos de 1 min',
    found: { none: 'Sin hallazgos', one: '1 hallazgo', many: '{n} hallazgos' },
    unsolved: '{n} sin resolver',
    groups: { is: 'Qué es', tested: 'Qué se probó', who: 'Quién' },
    person: 'Una persona',
    agent: 'Un agente',
    columns: {
      test: 'Prueba',
      finding: 'Hallazgo',
      who: 'Quién',
      where: 'Dónde',
      when: 'Cuándo',
      length: 'Duración',
      found: 'Hallazgos',
      mission: 'Misión',
      state: 'Estado',
      minute: 'Minuto',
      is: 'Qué es',
    },
    missions: { none: 'Sin misión', doing: 'En marcha', done: 'Hecha' },
    states: { open: 'Abierto', check: 'Por comprobar', solved: 'Resuelto' },
    verdicts: { pasa: 'Pasa', en_parte: 'A medias', no_pasa: 'No pasa' },
    untested: 'Sin probar',
    month: 'Calendario',
    previous: 'Mes anterior',
    next: 'Mes siguiente',
    today: 'Hoy',
    tests: { one: '1 resultado', many: '{n} resultados' },
    dayNone: 'Nada este día.',
    open: 'Abrir',
    empty: 'Aún no hay pruebas en el diario.',
    partial: 'Falta alguna prueba: el taller no la ha entregado.',
    back: 'Volver',
    which: '¿Qué quieres probar?',
    choose: 'Elegir',
    chosen: 'Elegida',
    where: 'Dónde',
    who: 'Quién',
    inWorkshop: 'Se elige en el taller, que es quien graba.',
    newTab: 'se abre en otra pestaña',
    recording: 'Grabando',
    done: '{n} de {total} hechas',
    mark: 'Señalar',
    stop: 'Terminar QA',
    said: 'Lo que se dijo',
    saidNone: 'Aún no hay nada apuntado.',
    diary: 'Ver el diario',
    hear: 'Oír la grabación',
    noVoice: 'Sin grabación.',
    createMission: 'Crear misión',
    see: 'Ver',
    read: 'Leer',
    shot: 'Captura',
    gone: 'Esta prueba no está en el diario.',
    compare: '¿Cuál lo hace mejor?',
    compareLine: 'Usa respuestas guardadas, no gasta.',
    asked: 'Se les pidió',
    answer: 'Respuesta',
    prefer: 'Prefiero esta',
    whichModels: 'Ver qué modelos eran',
    another: 'Ver otra pareja',
    compareNew: 'Lanzar una comparación nueva',
    noAnswers: 'No hay respuestas guardadas que comparar.',
    saving: 'Guardando tu prueba…',
    safe: 'Tu prueba está a salvo',
    missing: 'Falta ponerla en el diario',
    missingLine: 'La grabación y el texto están guardados.',
    retry: 'Reintentar',
  },
  en: {
    phrase: 'Test, talk, and it is written down.',
    start: 'Start',
    startWith: 'Start: {what}, {where}',
    startAt: 'Start in the workshop',
    search: 'Search the tests…',
    searchOne: 'Search this test…',
    add: 'Prepare another test',
    test: 'Test',
    finding: 'Finding',
    screen: 'Screen',
    voice: 'Voice',
    kinds: { platform: 'Platform', engine: 'Engine', archive: 'Archive', ai: 'AI models' },
    kindLines: {
      platform: 'You browse and talk.',
      engine: 'A list of tests, one by one.',
      archive: 'You read and talk.',
      ai: 'Two models, the same task.',
    },
    devices: { computer: 'on a computer', phone: 'on a phone', headset: 'with a headset' },
    madeBy: 'Done by {who}, {where}.',
    madeByAgent: 'Done by an agent, {who}, {where}.',
    madeOn: 'Done {where}.',
    minutes: '{n} min',
    under: 'under 1 min',
    found: { none: 'No findings', one: '1 finding', many: '{n} findings' },
    unsolved: '{n} unsolved',
    groups: { is: 'What it is', tested: 'What was tested', who: 'Who' },
    person: 'A person',
    agent: 'An agent',
    columns: {
      test: 'Test',
      finding: 'Finding',
      who: 'Who',
      where: 'Where',
      when: 'When',
      length: 'Length',
      found: 'Findings',
      mission: 'Mission',
      state: 'State',
      minute: 'Minute',
      is: 'What it is',
    },
    missions: { none: 'No mission', doing: 'Under way', done: 'Done' },
    states: { open: 'Open', check: 'To be checked', solved: 'Solved' },
    verdicts: { pasa: 'Passes', en_parte: 'Partly', no_pasa: 'Fails' },
    untested: 'Not tested',
    month: 'Calendar',
    previous: 'Previous month',
    next: 'Next month',
    today: 'Today',
    tests: { one: '1 result', many: '{n} results' },
    dayNone: 'Nothing on this day.',
    open: 'Open',
    empty: 'There are no tests in the journal yet.',
    partial: 'Some test is missing: the workshop did not hand it over.',
    back: 'Back',
    which: 'What do you want to test?',
    choose: 'Choose',
    chosen: 'Chosen',
    where: 'Where',
    who: 'Who',
    inWorkshop: 'Chosen in the workshop, which does the recording.',
    newTab: 'opens in a new tab',
    recording: 'Recording',
    done: '{n} of {total} done',
    mark: 'Point out',
    stop: 'Finish the QA',
    said: 'What was said',
    saidNone: 'Nothing written down yet.',
    diary: 'See the journal',
    hear: 'Hear the recording',
    noVoice: 'No recording.',
    createMission: 'Create a mission',
    see: 'See',
    read: 'Read',
    shot: 'Capture',
    gone: 'This test is not in the journal.',
    compare: 'Which one does it better?',
    compareLine: 'It uses saved answers and costs nothing.',
    asked: 'They were asked',
    answer: 'Answer',
    prefer: 'I prefer this one',
    whichModels: 'See which models they were',
    another: 'See another pair',
    compareNew: 'Run a new comparison',
    noAnswers: 'There are no saved answers to compare.',
    saving: 'Saving your test…',
    safe: 'Your test is safe',
    missing: 'It is not in the journal yet',
    missingLine: 'The recording and the text are saved.',
    retry: 'Try again',
  },
  ja: {
    phrase: '試して話せば、記録に残ります。',
    start: '始める',
    startWith: '始める：{what}、{where}',
    startAt: '工房で始める',
    search: 'テストを検索…',
    searchOne: 'このテスト内を検索…',
    add: '別のテストを準備',
    test: 'テスト',
    finding: '発見',
    screen: '画面',
    voice: '音声',
    kinds: {
      platform: 'プラットフォーム',
      engine: 'エンジン',
      archive: 'アーカイブ',
      ai: 'AI モデル',
    },
    kindLines: {
      platform: '見て回りながら話します。',
      engine: 'テストの一覧を一つずつ。',
      archive: '読みながら話します。',
      ai: '二つのモデルに同じ課題。',
    },
    devices: { computer: 'パソコン', phone: 'スマートフォン', headset: 'ヘッドセット' },
    madeBy: '{who} が実施（{where}）。',
    madeByAgent: 'エージェント {who} が実施（{where}）。',
    madeOn: '実施環境：{where}。',
    minutes: '{n} 分',
    under: '1 分未満',
    found: { none: '発見なし', one: '発見 1 件', many: '発見 {n} 件' },
    unsolved: '未解決 {n} 件',
    groups: { is: '種類', tested: 'テスト対象', who: '実施者' },
    person: '人',
    agent: 'エージェント',
    columns: {
      test: 'テスト',
      finding: '発見',
      who: '実施者',
      where: '場所',
      when: '日時',
      length: '長さ',
      found: '発見',
      mission: 'ミッション',
      state: '状態',
      minute: '時刻',
      is: '種類',
    },
    missions: { none: 'ミッションなし', doing: '進行中', done: '完了' },
    states: { open: '未対応', check: '確認待ち', solved: '解決済み' },
    verdicts: { pasa: '合格', en_parte: '一部', no_pasa: '不合格' },
    untested: '未テスト',
    month: 'カレンダー',
    previous: '前の月',
    next: '次の月',
    today: '今日',
    tests: { one: '1 件', many: '{n} 件' },
    dayNone: 'この日は何もありません。',
    open: '開く',
    empty: '日誌にはまだテストがありません。',
    partial: '工房から届いていないテストがあります。',
    back: '戻る',
    which: '何をテストしますか？',
    choose: '選ぶ',
    chosen: '選択中',
    where: '場所',
    who: '実施者',
    inWorkshop: '録音を行う工房で選びます。',
    newTab: '新しいタブで開きます',
    recording: '録音中',
    done: '{total} 件中 {n} 件完了',
    mark: '指摘する',
    stop: 'QA を終える',
    said: '話した内容',
    saidNone: 'まだ記録はありません。',
    diary: '日誌を見る',
    hear: '録音を聞く',
    noVoice: '録音はありません。',
    createMission: 'ミッションを作成',
    see: '見る',
    read: '読む',
    shot: 'キャプチャ',
    gone: 'このテストは日誌にありません。',
    compare: 'どちらが上手ですか？',
    compareLine: '保存済みの回答を使うため、費用はかかりません。',
    asked: '依頼内容',
    answer: '回答',
    prefer: 'こちらを選ぶ',
    whichModels: 'どのモデルかを見る',
    another: '別の組を見る',
    compareNew: '新しい比較を実行',
    noAnswers: '比較できる保存済みの回答がありません。',
    saving: 'テストを保存しています…',
    safe: 'テストは無事です',
    missing: '日誌への登録が残っています',
    missingLine: '録音と文章は保存されています。',
    retry: '再試行',
  },
  ko: {
    phrase: '시험하고 말하면 기록으로 남습니다.',
    start: '시작',
    startWith: '시작: {what}, {where}',
    startAt: '작업실에서 시작',
    search: '테스트 검색…',
    searchOne: '이 테스트에서 검색…',
    add: '다른 테스트 준비',
    test: '테스트',
    finding: '발견',
    screen: '화면',
    voice: '음성',
    kinds: { platform: '플랫폼', engine: '엔진', archive: '아카이브', ai: 'AI 모델' },
    kindLines: {
      platform: '둘러보며 말합니다.',
      engine: '테스트 목록을 하나씩.',
      archive: '읽으며 말합니다.',
      ai: '두 모델, 같은 과제.',
    },
    devices: { computer: '컴퓨터', phone: '휴대폰', headset: '헤드셋' },
    madeBy: '{who} 님이 진행({where}).',
    madeByAgent: '에이전트 {who}이(가) 진행({where}).',
    madeOn: '진행 환경: {where}.',
    minutes: '{n}분',
    under: '1분 미만',
    found: { none: '발견 없음', one: '발견 1건', many: '발견 {n}건' },
    unsolved: '미해결 {n}건',
    groups: { is: '종류', tested: '테스트 대상', who: '진행자' },
    person: '사람',
    agent: '에이전트',
    columns: {
      test: '테스트',
      finding: '발견',
      who: '진행자',
      where: '위치',
      when: '일시',
      length: '길이',
      found: '발견',
      mission: '미션',
      state: '상태',
      minute: '시각',
      is: '종류',
    },
    missions: { none: '미션 없음', doing: '진행 중', done: '완료' },
    states: { open: '열림', check: '확인 대기', solved: '해결됨' },
    verdicts: { pasa: '통과', en_parte: '일부', no_pasa: '실패' },
    untested: '미시험',
    month: '달력',
    previous: '이전 달',
    next: '다음 달',
    today: '오늘',
    tests: { one: '결과 1건', many: '결과 {n}건' },
    dayNone: '이날은 없습니다.',
    open: '열기',
    empty: '일지에 아직 테스트가 없습니다.',
    partial: '작업실에서 받지 못한 테스트가 있습니다.',
    back: '뒤로',
    which: '무엇을 테스트할까요?',
    choose: '선택',
    chosen: '선택됨',
    where: '위치',
    who: '진행자',
    inWorkshop: '녹음을 맡는 작업실에서 고릅니다.',
    newTab: '새 탭에서 열림',
    recording: '녹음 중',
    done: '{total}건 중 {n}건 완료',
    mark: '짚기',
    stop: 'QA 끝내기',
    said: '말한 내용',
    saidNone: '아직 기록이 없습니다.',
    diary: '일지 보기',
    hear: '녹음 듣기',
    noVoice: '녹음이 없습니다.',
    createMission: '미션 만들기',
    see: '보기',
    read: '읽기',
    shot: '캡처',
    gone: '이 테스트는 일지에 없습니다.',
    compare: '어느 쪽이 더 잘하나요?',
    compareLine: '저장된 답변을 사용하므로 비용이 들지 않습니다.',
    asked: '요청 내용',
    answer: '답변',
    prefer: '이쪽이 좋아요',
    whichModels: '어떤 모델인지 보기',
    another: '다른 쌍 보기',
    compareNew: '새 비교 실행',
    noAnswers: '비교할 저장된 답변이 없습니다.',
    saving: '테스트를 저장하는 중…',
    safe: '테스트는 안전합니다',
    missing: '일지에 올리는 일이 남았습니다',
    missingLine: '녹음과 글은 저장되어 있습니다.',
    retry: '다시 시도',
  },
  'pt-br': {
    phrase: 'Teste, fale e fica anotado.',
    start: 'Começar',
    startWith: 'Começar: {what}, {where}',
    startAt: 'Começar na oficina',
    search: 'Buscar nos testes…',
    searchOne: 'Buscar neste teste…',
    add: 'Preparar outro teste',
    test: 'Teste',
    finding: 'Achado',
    screen: 'Tela',
    voice: 'Voz',
    kinds: { platform: 'Plataforma', engine: 'Motor', archive: 'Arquivo', ai: 'Inteligências' },
    kindLines: {
      platform: 'Você navega e fala.',
      engine: 'Uma lista de testes, um a um.',
      archive: 'Você lê e fala.',
      ai: 'Dois modelos, a mesma tarefa.',
    },
    devices: { computer: 'no computador', phone: 'no celular', headset: 'com óculos' },
    madeBy: 'Feito por {who}, {where}.',
    madeByAgent: 'Feito por um agente, {who}, {where}.',
    madeOn: 'Feito {where}.',
    minutes: '{n} min',
    under: 'menos de 1 min',
    found: { none: 'Sem achados', one: '1 achado', many: '{n} achados' },
    unsolved: '{n} sem resolver',
    groups: { is: 'O que é', tested: 'O que foi testado', who: 'Quem' },
    person: 'Uma pessoa',
    agent: 'Um agente',
    columns: {
      test: 'Teste',
      finding: 'Achado',
      who: 'Quem',
      where: 'Onde',
      when: 'Quando',
      length: 'Duração',
      found: 'Achados',
      mission: 'Missão',
      state: 'Estado',
      minute: 'Minuto',
      is: 'O que é',
    },
    missions: { none: 'Sem missão', doing: 'Em andamento', done: 'Feita' },
    states: { open: 'Aberto', check: 'A verificar', solved: 'Resolvido' },
    verdicts: { pasa: 'Passa', en_parte: 'Em parte', no_pasa: 'Não passa' },
    untested: 'Sem testar',
    month: 'Calendário',
    previous: 'Mês anterior',
    next: 'Próximo mês',
    today: 'Hoje',
    tests: { one: '1 resultado', many: '{n} resultados' },
    dayNone: 'Nada neste dia.',
    open: 'Abrir',
    empty: 'Ainda não há testes no diário.',
    partial: 'Falta algum teste: a oficina não o entregou.',
    back: 'Voltar',
    which: 'O que você quer testar?',
    choose: 'Escolher',
    chosen: 'Escolhido',
    where: 'Onde',
    who: 'Quem',
    inWorkshop: 'Escolhe-se na oficina, que é quem grava.',
    newTab: 'abre em outra aba',
    recording: 'Gravando',
    done: '{n} de {total} feitos',
    mark: 'Apontar',
    stop: 'Terminar o QA',
    said: 'O que foi dito',
    saidNone: 'Ainda não há nada anotado.',
    diary: 'Ver o diário',
    hear: 'Ouvir a gravação',
    noVoice: 'Sem gravação.',
    createMission: 'Criar missão',
    see: 'Ver',
    read: 'Ler',
    shot: 'Captura',
    gone: 'Este teste não está no diário.',
    compare: 'Qual faz melhor?',
    compareLine: 'Usa respostas guardadas, não gasta.',
    asked: 'Foi pedido a eles',
    answer: 'Resposta',
    prefer: 'Prefiro esta',
    whichModels: 'Ver quais modelos eram',
    another: 'Ver outro par',
    compareNew: 'Fazer uma comparação nova',
    noAnswers: 'Não há respostas guardadas para comparar.',
    saving: 'Guardando seu teste…',
    safe: 'Seu teste está a salvo',
    missing: 'Falta colocá-lo no diário',
    missingLine: 'A gravação e o texto estão guardados.',
    retry: 'Tentar de novo',
  },
};
