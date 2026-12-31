import type { SupportedLocale } from '@numinia/domain';

interface Words {
  readonly phrase: string;
  readonly search: string;
  readonly request: string;
  readonly create: string;
  readonly what: string;
  readonly name: string;
  readonly guide: string;
  readonly question: string;
  readonly help: string;
  readonly count: string;
  readonly facts: readonly string[];
  readonly lines: readonly string[];
  readonly why: string;
  readonly open: string;
  readonly write: string;
  readonly read: string;
  readonly data: string;
  readonly dataLine: string;
  readonly private: string;
  readonly requestLead: string;
  readonly template: string;
  readonly choose: string;
  readonly chosen: string;
  readonly mail: string;
  readonly reply: string;
}

export const HOW_CARDS: Record<SupportedLocale, Words> = {
  en: {
    phrase: 'A city in 3D where your community has a place.',
    search: 'What do you want to know?',
    request: 'Ask for a community',
    create: 'Create a community',
    what: 'What it is',
    name: 'Title',
    guide: 'Guide',
    question: 'Question',
    help: 'Help',
    count: '{n} communities',
    facts: ['No install', 'To your calendar', 'Whenever you like', 'To read'],
    lines: [
      'Search by name or city.',
      'It opens in the browser, on a phone too.',
      'In person or online.',
      'What you make are your files.',
      'The story of Numinia.',
    ],
    why: 'Why a city',
    open: 'Open',
    write: 'Write',
    read: 'Read',
    data: 'Your data',
    dataLine: 'See them, take them or delete them.',
    private: 'In private',
    requestLead: 'Tell us what it does and what place it needs.',
    template: 'Template',
    choose: 'Choose',
    chosen: 'Chosen',
    mail: 'Open email',
    reply: 'We will answer by email with the next steps.',
  },
  es: {
    phrase: 'Una ciudad en 3D donde tu comunidad tiene su sitio.',
    search: '¿Qué quieres saber?',
    request: 'Pedir una comunidad',
    create: 'Crear una comunidad',
    what: 'Qué es',
    name: 'Título',
    guide: 'Guía',
    question: 'Pregunta',
    help: 'Ayuda',
    count: '{n} comunidades',
    facts: ['Sin instalar nada', 'A tu calendario', 'Cuando queráis', 'Para leer'],
    lines: [
      'Busca por nombre o por ciudad.',
      'Se abre en el navegador, también en el móvil.',
      'En persona o en línea.',
      'Lo que hacéis son ficheros vuestros.',
      'La historia de Numinia.',
    ],
    why: 'Por qué una ciudad',
    open: 'Abrir',
    write: 'Escribir',
    read: 'Leer',
    data: 'Tus datos',
    dataLine: 'Consultarlos, llevártelos o borrarlos.',
    private: 'En privado',
    requestLead: 'Cuéntanos qué hace y qué sitio necesita.',
    template: 'Plantilla',
    choose: 'Elegir',
    chosen: 'Elegida',
    mail: 'Abrir correo',
    reply: 'Te responderemos por correo con los siguientes pasos.',
  },
  ja: {
    phrase: 'あなたのコミュニティの居場所がある3Dの街。',
    search: '何を知りたいですか？',
    request: 'コミュニティを申し込む',
    create: 'コミュニティを作る',
    what: '種類',
    name: 'タイトル',
    guide: 'ガイド',
    question: '質問',
    help: 'ヘルプ',
    count: '{n}のコミュニティ',
    facts: ['インストール不要', 'カレンダーへ', 'いつでも', '読み物'],
    lines: [
      '名前や都市で探せます。',
      'ブラウザで開きます。スマホでも。',
      '対面でもオンラインでも。',
      '作ったものはあなたのファイルです。',
      'Numiniaの物語。',
    ],
    why: 'なぜ街なのか',
    open: '開く',
    write: '書く',
    read: '読む',
    data: 'あなたのデータ',
    dataLine: '確認、持ち出し、削除ができます。',
    private: '非公開で',
    requestLead: '活動内容と必要な場所を教えてください。',
    template: 'テンプレート',
    choose: '選ぶ',
    chosen: '選択中',
    mail: 'メールを開く',
    reply: '次の手順をメールでお返事します。',
  },
  ko: {
    phrase: '당신의 커뮤니티가 자리 잡는 3D 도시.',
    search: '무엇이 궁금한가요?',
    request: '커뮤니티 신청하기',
    create: '커뮤니티 만들기',
    what: '종류',
    name: '제목',
    guide: '안내',
    question: '질문',
    help: '도움말',
    count: '커뮤니티 {n}개',
    facts: ['설치 없이', '내 캘린더로', '원할 때', '읽을거리'],
    lines: [
      '이름이나 도시로 찾으세요.',
      '브라우저에서 열리며 휴대폰에서도 됩니다.',
      '직접 만나거나 온라인으로.',
      '만든 것은 여러분의 파일입니다.',
      'Numinia의 이야기.',
    ],
    why: '왜 도시인가',
    open: '열기',
    write: '쓰기',
    read: '읽기',
    data: '내 데이터',
    dataLine: '확인하고, 가져가거나 삭제합니다.',
    private: '비공개로',
    requestLead: '어떤 활동을 하고 어떤 공간이 필요한지 알려 주세요.',
    template: '템플릿',
    choose: '선택',
    chosen: '선택됨',
    mail: '메일 열기',
    reply: '다음 단계를 메일로 알려 드립니다.',
  },
  'pt-br': {
    phrase: 'Uma cidade em 3D onde sua comunidade tem lugar.',
    search: 'O que você quer saber?',
    request: 'Pedir uma comunidade',
    create: 'Criar uma comunidade',
    what: 'O que é',
    name: 'Título',
    guide: 'Guia',
    question: 'Pergunta',
    help: 'Ajuda',
    count: '{n} comunidades',
    facts: ['Sem instalar nada', 'Na sua agenda', 'Quando quiserem', 'Para ler'],
    lines: [
      'Busque por nome ou cidade.',
      'Abre no navegador, no celular também.',
      'Presencial ou on-line.',
      'O que vocês fazem são arquivos seus.',
      'A história de Numinia.',
    ],
    why: 'Por que uma cidade',
    open: 'Abrir',
    write: 'Escrever',
    read: 'Ler',
    data: 'Seus dados',
    dataLine: 'Consultar, levar ou apagar.',
    private: 'Em privado',
    requestLead: 'Conte o que ela faz e de que lugar precisa.',
    template: 'Modelo',
    choose: 'Escolher',
    chosen: 'Escolhido',
    mail: 'Abrir e-mail',
    reply: 'Responderemos por e-mail com os próximos passos.',
  },
};
