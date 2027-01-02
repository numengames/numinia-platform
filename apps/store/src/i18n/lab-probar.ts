/** The words of the laboratory's «Test» room (/lap/admin/lab/probar/), in the five locales. */
import type { SupportedLocale } from '@numinia/domain';
import type { SessionDevice, SessionKind } from '../lib/lab-sessions';

export type TestKind = SessionKind | 'archive' | 'ai';

export interface LabTestWords {
  /** At most 11 words. */
  readonly phrase: string;
  readonly start: string;
  /** The sphere, and what it opens. */
  readonly doQa: string;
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
  /** The short name of each device: the filter, the cards and the calendar's badges. */
  readonly deviceShort: Readonly<Record<SessionDevice, string>>;
  /** {found}, {n}: how many of a test's findings are already missions. */
  readonly alreadyMissions: string;
  readonly unreviewed: string;
  /** «Yours» with nothing in it. */
  readonly mineEmpty: string;
  /** The missions that came out of the tests. */
  readonly out: {
    readonly title: string;
    readonly mission: string;
    readonly from: string;
    /** {at}. */
    readonly minute: string;
    readonly doing: string;
    readonly check: string;
    readonly solved: string;
  };
  readonly minutes: string;
  readonly under: string;
  readonly found: { readonly none: string; readonly one: string; readonly many: string };
  readonly unsolved: string;
  readonly groups: {
    readonly is: string;
    readonly tested: string;
    readonly who: string;
    readonly device: string;
  };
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
  /** One test, open. */
  readonly sheet: {
    readonly processing: string;
    readonly failed: string;
    readonly ready: string;
    readonly steps: readonly [string, string, string, string];
    /** {n}, {total}. */
    readonly progress: string;
    readonly leave: string;
    readonly failedLine: string;
    readonly learnings: string;
    readonly preparing: string;
    readonly none: string;
    readonly captures: string;
    readonly video: string;
    readonly media: string;
    readonly mediaFailed: string;
    readonly noPicture: string;
    readonly check: string;
    readonly route: string;
    readonly clicks: string;
    readonly click: string;
    /** {time}. */
    readonly load: string;
    readonly unmeasured: string;
    readonly stale: string;
    readonly fault: string;
    readonly learning: string;
    readonly marks: string;
    readonly rig: string;
    readonly device: string;
    readonly graphics: string;
    readonly fps: string;
    readonly worst: string;
    readonly copy: string;
    readonly copied: string;
    readonly copyFailed: string;
  };
}

export const LAB_TEST_UI: Readonly<Record<SupportedLocale, LabTestWords>> = {
  es: {
    phrase: 'Lo que pruebas, lo que pasó y lo que hay que arreglar.',
    doQa: 'Hacer QA',
    start: 'Empezar',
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
    devices: {
      computer: 'en ordenador',
      phone: 'en el móvil',
      headset: 'con gafas',
      ar: 'con gafas AR',
    },
    deviceShort: { computer: 'PC', headset: 'Gafas', phone: 'Móvil', ar: 'AR' },
    alreadyMissions: '{found} · {n} ya son misión',
    unreviewed: '{found} · sin revisar',
    mineEmpty: 'Aún no has hecho ninguna prueba.',
    out: {
      title: 'Misiones que han salido',
      mission: 'Misión',
      from: 'Viene de',
      minute: 'minuto {at}',
      doing: 'En curso',
      check: 'Arreglada · falta tu sí',
      solved: 'Resuelta',
    },
    minutes: '{n} min',
    under: 'menos de 1 min',
    found: { none: 'Sin hallazgos', one: '1 hallazgo', many: '{n} hallazgos' },
    unsolved: '{n} sin resolver',
    groups: { is: 'Qué es', tested: 'Qué se probó', who: 'Quién', device: 'Aparato' },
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
    sheet: {
      processing: 'Procesando',
      failed: 'Falta el análisis',
      ready: 'Sesión lista',
      steps: [
        'Guardar el audio y el recorrido',
        'Organizar las capturas',
        'Transcribir la voz',
        'Extraer aprendizajes',
      ],
      progress: '{n} de {total} pasos completados',
      leave: 'La grabación ha terminado. Puedes salir y volver desde el diario.',
      failedLine: 'No se pudo completar el análisis. La grabación sigue disponible.',
      learnings: 'Qué pasó y dónde',
      preparing: 'Se preparan a partir de la transcripción.',
      none: 'Nada anotado.',
      captures: 'Capturas y voz',
      video: 'Vídeo y voz',
      media: 'Imagen y voz',
      mediaFailed: 'No se ha podido cargar.',
      noPicture: 'Sin imagen de este momento.',
      check: 'Qué comprobar',
      route: 'Recorrido',
      clicks: 'Clics',
      click: 'Clic',
      load: 'Tiempo de carga · {time}',
      unmeasured: 'sin medir',
      stale: 'No se ha podido actualizar.',
      fault: 'Fallo',
      learning: 'Aprendizaje',
      marks: 'Marcas de la sesión',
      rig: 'Dónde y cómo se probó',
      device: 'Aparato',
      graphics: 'Gráficos',
      fps: 'Fotogramas por segundo',
      worst: 'Peor cuadro',
      copy: 'Copiar este instante',
      copied: 'Copiado.',
      copyFailed: 'No se ha podido copiar.',
    },
  },
  en: {
    phrase: 'What you try, what happened and what needs fixing.',
    doQa: 'Run QA',
    start: 'Start',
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
    devices: {
      computer: 'on a computer',
      phone: 'on a phone',
      headset: 'with a headset',
      ar: 'with AR glasses',
    },
    deviceShort: { computer: 'PC', headset: 'Headset', phone: 'Phone', ar: 'AR' },
    alreadyMissions: '{found} · {n} already missions',
    unreviewed: '{found} · not reviewed',
    mineEmpty: 'You have not run a test yet.',
    out: {
      title: 'Missions that came out',
      mission: 'Mission',
      from: 'Comes from',
      minute: 'minute {at}',
      doing: 'In progress',
      check: 'Fixed · needs your yes',
      solved: 'Solved',
    },
    minutes: '{n} min',
    under: 'under 1 min',
    found: { none: 'No findings', one: '1 finding', many: '{n} findings' },
    unsolved: '{n} unsolved',
    groups: { is: 'What it is', tested: 'What was tested', who: 'Who', device: 'Device' },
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
    sheet: {
      processing: 'Processing',
      failed: 'Analysis missing',
      ready: 'Session ready',
      steps: [
        'Save sound and route',
        'Order the pictures',
        'Write down the voice',
        'Draw the learnings',
      ],
      progress: '{n} of {total} steps done',
      leave: 'The recording is over. You can leave and come back from the journal.',
      failedLine: 'The analysis could not be completed. The recording is still there.',
      learnings: 'What happened and where',
      preparing: 'They are drawn from what was said.',
      none: 'Nothing noted.',
      captures: 'Pictures and voice',
      video: 'Video and voice',
      media: 'Picture and voice',
      mediaFailed: 'It could not be loaded.',
      noPicture: 'No picture of this moment.',
      check: 'What to check',
      route: 'Route',
      clicks: 'Clicks',
      click: 'Click',
      load: 'Loading time · {time}',
      unmeasured: 'not measured',
      stale: 'It could not be updated.',
      fault: 'Fault',
      learning: 'Learning',
      marks: 'Marks of the session',
      rig: 'Where and how it was tested',
      device: 'Device',
      graphics: 'Graphics',
      fps: 'Frames per second',
      worst: 'Worst frame',
      copy: 'Copy this moment',
      copied: 'Copied.',
      copyFailed: 'It could not be copied.',
    },
  },
  ja: {
    phrase: '試したこと、起きたこと、直すこと。',
    doQa: 'QAする',
    start: '始める',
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
    devices: {
      computer: 'パソコン',
      phone: 'スマートフォン',
      headset: 'ヘッドセット',
      ar: 'ARグラス',
    },
    deviceShort: { computer: 'PC', headset: 'ヘッドセット', phone: 'スマホ', ar: 'AR' },
    alreadyMissions: '{found}・{n} 件はミッション化済み',
    unreviewed: '{found}・未確認',
    mineEmpty: 'まだテストをしていません。',
    out: {
      title: '生まれたミッション',
      mission: 'ミッション',
      from: '元のテスト',
      minute: '{at} 時点',
      doing: '進行中',
      check: '修正済み・あなたの承認待ち',
      solved: '解決済み',
    },
    minutes: '{n} 分',
    under: '1 分未満',
    found: { none: '発見なし', one: '発見 1 件', many: '発見 {n} 件' },
    unsolved: '未解決 {n} 件',
    groups: { is: '種類', tested: 'テスト対象', who: '実施者', device: '端末' },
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
    sheet: {
      processing: '処理中',
      failed: '分析がありません',
      ready: 'セッション完了',
      steps: ['音声と経路を保存', '画像を整理', '音声を文字に起こす', '学びを抽出'],
      progress: '{total}手順中{n}完了',
      leave: '録画は終了しました。離れても日誌から戻れます。',
      failedLine: '分析を完了できませんでした。録画は残っています。',
      learnings: '何がどこで起きたか',
      preparing: '話した内容から作成されます。',
      none: '記録はありません。',
      captures: '画像と音声',
      video: '動画と音声',
      media: '映像と音声',
      mediaFailed: '読み込めませんでした。',
      noPicture: 'この時点の画像はありません。',
      check: '確認すること',
      route: '経路',
      clicks: 'クリック',
      click: 'クリック',
      load: '読み込み時間 · {time}',
      unmeasured: '未計測',
      stale: '更新できませんでした。',
      fault: '不具合',
      learning: '学び',
      marks: 'セッションの目印',
      rig: 'テストした場所と環境',
      device: '端末',
      graphics: 'グラフィックス',
      fps: 'フレームレート（fps）',
      worst: '最も遅いフレーム',
      copy: 'この瞬間をコピー',
      copied: 'コピーしました。',
      copyFailed: 'コピーできませんでした。',
    },
  },
  ko: {
    phrase: '시험한 것, 일어난 일, 고칠 것.',
    doQa: 'QA 하기',
    start: '시작',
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
    devices: { computer: '컴퓨터', phone: '휴대폰', headset: '헤드셋', ar: 'AR 안경' },
    deviceShort: { computer: 'PC', headset: '헤드셋', phone: '휴대폰', ar: 'AR' },
    alreadyMissions: '{found} · {n}건은 이미 미션',
    unreviewed: '{found} · 검토 전',
    mineEmpty: '아직 진행한 테스트가 없습니다.',
    out: {
      title: '나온 미션',
      mission: '미션',
      from: '출처',
      minute: '{at} 시점',
      doing: '진행 중',
      check: '수정됨 · 승인 대기',
      solved: '해결됨',
    },
    minutes: '{n}분',
    under: '1분 미만',
    found: { none: '발견 없음', one: '발견 1건', many: '발견 {n}건' },
    unsolved: '미해결 {n}건',
    groups: { is: '종류', tested: '테스트 대상', who: '진행자', device: '기기' },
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
    sheet: {
      processing: '처리 중',
      failed: '분석 없음',
      ready: '세션 준비됨',
      steps: ['음성과 경로 저장', '이미지 정리', '음성 받아쓰기', '배운 점 추출'],
      progress: '{total}단계 중 {n}단계 완료',
      leave: '녹화가 끝났습니다. 나갔다가 일지에서 다시 올 수 있습니다.',
      failedLine: '분석을 마치지 못했습니다. 녹화는 남아 있습니다.',
      learnings: '무슨 일이 어디서 있었는지',
      preparing: '말한 내용에서 준비됩니다.',
      none: '기록된 내용이 없습니다.',
      captures: '이미지와 음성',
      video: '영상과 음성',
      media: '화면과 음성',
      mediaFailed: '불러오지 못했습니다.',
      noPicture: '이 순간의 이미지가 없습니다.',
      check: '확인할 것',
      route: '경로',
      clicks: '클릭',
      click: '클릭',
      load: '로딩 시간 · {time}',
      unmeasured: '측정 안 함',
      stale: '업데이트하지 못했습니다.',
      fault: '결함',
      learning: '배운 점',
      marks: '세션 표시',
      rig: '테스트한 장소와 방법',
      device: '기기',
      graphics: '그래픽',
      fps: '초당 프레임(fps)',
      worst: '가장 느린 프레임',
      copy: '이 순간 복사',
      copied: '복사했습니다.',
      copyFailed: '복사하지 못했습니다.',
    },
  },
  'pt-br': {
    phrase: 'O que você testa, o que houve e o que corrigir.',
    doQa: 'Fazer QA',
    start: 'Começar',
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
    devices: {
      computer: 'no computador',
      phone: 'no celular',
      headset: 'com óculos',
      ar: 'com óculos AR',
    },
    deviceShort: { computer: 'PC', headset: 'Óculos', phone: 'Celular', ar: 'AR' },
    alreadyMissions: '{found} · {n} já são missão',
    unreviewed: '{found} · sem revisar',
    mineEmpty: 'Você ainda não fez nenhum teste.',
    out: {
      title: 'Missões que surgiram',
      mission: 'Missão',
      from: 'Vem de',
      minute: 'minuto {at}',
      doing: 'Em andamento',
      check: 'Corrigida · falta o seu sim',
      solved: 'Resolvida',
    },
    minutes: '{n} min',
    under: 'menos de 1 min',
    found: { none: 'Sem achados', one: '1 achado', many: '{n} achados' },
    unsolved: '{n} sem resolver',
    groups: { is: 'O que é', tested: 'O que foi testado', who: 'Quem', device: 'Aparelho' },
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
    sheet: {
      processing: 'Processando',
      failed: 'Falta a análise',
      ready: 'Sessão pronta',
      steps: [
        'Guardar o áudio e o percurso',
        'Organizar as capturas',
        'Transcrever a voz',
        'Extrair aprendizados',
      ],
      progress: '{n} de {total} passos concluídos',
      leave: 'A gravação terminou. Você pode sair e voltar pelo diário.',
      failedLine: 'Não foi possível concluir a análise. A gravação continua disponível.',
      learnings: 'O que aconteceu e onde',
      preparing: 'São preparados a partir da transcrição.',
      none: 'Nada anotado.',
      captures: 'Capturas e voz',
      video: 'Vídeo e voz',
      media: 'Imagem e voz',
      mediaFailed: 'Não foi possível carregar.',
      noPicture: 'Sem imagem deste momento.',
      check: 'O que verificar',
      route: 'Percurso',
      clicks: 'Cliques',
      click: 'Clique',
      load: 'Tempo de carga · {time}',
      unmeasured: 'sem medir',
      stale: 'Não foi possível atualizar.',
      fault: 'Falha',
      learning: 'Aprendizado',
      marks: 'Marcas da sessão',
      rig: 'Onde e como foi testado',
      device: 'Aparelho',
      graphics: 'Gráficos',
      fps: 'Quadros por segundo',
      worst: 'Pior quadro',
      copy: 'Copiar este instante',
      copied: 'Copiado.',
      copyFailed: 'Não foi possível copiar.',
    },
  },
};
