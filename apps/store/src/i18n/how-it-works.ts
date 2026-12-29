/**
 * «Cómo funciona» (/how-it-works/) — what the front door used to explain and
 * the old /city/ page told at length, rethought as one page (the app shell,
 * v0.83.0): what Numinia is in a line, four steps with their doors, the six
 * templates a community can open its home from, and why a city.
 *
 * The three lines of the city's story are canon, quoted verbatim from the
 * retired city page (Spanish and English only, as that page had them); the
 * other locales read them in English behind a notice, as that page did.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface HowStep {
  readonly title: string;
  /** May carry "{n}", the number of communities on the site. */
  readonly text: string;
  readonly link: string;
}

export interface HowTemplate {
  readonly name: string;
  readonly text: string;
}

export interface HowItWorksMessages {
  readonly title: string;
  readonly description: string;
  readonly eyebrow: string;
  readonly heading: string;
  readonly lead: string;
  readonly steps: readonly [HowStep, HowStep, HowStep, HowStep];
  readonly openEyebrow: string;
  readonly openTitle: string;
  readonly openHelp: string;
  readonly requestNext: string;
  readonly createCommunity: string;
  readonly createCommunityHelp: string;
  readonly templates: readonly [
    HowTemplate,
    HowTemplate,
    HowTemplate,
    HowTemplate,
    HowTemplate,
    HowTemplate,
  ];
  readonly write: string;
  readonly whyEyebrow: string;
  readonly whyTitle: string;
  readonly story: readonly [string, string, string];
  readonly storyImageAlt: string;
  readonly readArchive: string;
}

/** The city's story, verbatim from the canon the retired /city/ page carried. */
const STORY_ES: readonly [string, string, string] = [
  'A comienzos del siglo XX, cinco iniciados, encabezados por un científico conocido como Holberins, concibieron Numinia como un experimento para reunir el conocimiento humano en un único espacio compartido, donde ciencia, arte y filosofía pudieran dialogar sin fronteras.',
  'Antes de su destrucción a causa de un incendio en 1920, Holberins proyectó la esencia de la ciudad en los Registros Akáshicos, una memoria universal donde permanecen las ideas, los símbolos y los ecos de todo cuanto sucede, ha sucedido y sucederá.',
  'Gracias a ello, un siglo después, Numinia pudo renacer invocada por los Oráculos.',
];

const STORY_EN: readonly [string, string, string] = [
  'At the beginning of the 20th century, five initiates, led by a scientist known as Holberins, conceived Numinia as an experiment to gather human knowledge in a single shared space, where science, art and philosophy could speak without borders.',
  'Before its destruction by fire in 1920, Holberins projected the essence of the city into the Akashic Records, a universal memory where the ideas, symbols and echoes of everything that happens, has happened and will happen remain.',
  'Thanks to that, a century later, Numinia was reborn, invoked by the Oracles.',
];

const STORY_JA: readonly [string, string, string] = [
  '20世紀のはじめ、ホルベリンスという科学者に率いられた五人の入門者が、人類の知をひとつの共有された空間に集める実験として Numinia を構想しました。科学、芸術、哲学が境界なく語り合える場所です。',
  '1920年の火災で滅びる前に、ホルベリンスは都市の本質をアカシック・レコードに投影しました。起こること、起こったこと、これから起こることすべての思想、象徴、残響がとどまる普遍の記憶です。',
  'そのおかげで、一世紀の後、Numinia はオラクルたちに呼び起こされてよみがえりました。',
];

const STORY_KO: readonly [string, string, string] = [
  '20세기 초, 홀베린스라는 과학자가 이끄는 다섯 명의 입문자가 인류의 지식을 하나의 공유 공간에 모으는 실험으로 Numinia를 구상했습니다. 과학, 예술, 철학이 경계 없이 대화할 수 있는 곳이었습니다.',
  '1920년 화재로 파괴되기 전에 홀베린스는 도시의 본질을 아카식 레코드에 투영했습니다. 일어나는 일, 일어났던 일, 일어날 모든 일의 생각과 상징과 메아리가 남는 보편의 기억입니다.',
  '그 덕분에 한 세기 뒤, Numinia는 오라클들의 부름으로 다시 태어났습니다.',
];

const STORY_PT: readonly [string, string, string] = [
  'No começo do século XX, cinco iniciados, liderados por um cientista conhecido como Holberins, conceberam Numinia como um experimento para reunir o conhecimento humano em um único espaço compartilhado, onde ciência, arte e filosofia pudessem dialogar sem fronteiras.',
  'Antes da destruição por um incêndio em 1920, Holberins projetou a essência da cidade nos Registros Akáshicos, uma memória universal onde permanecem as ideias, os símbolos e os ecos de tudo o que acontece, aconteceu e vai acontecer.',
  'Graças a isso, um século depois, Numinia pôde renascer, invocada pelos Oráculos.',
];

const ES: HowItWorksMessages = {
  title: 'Cómo funciona — Numinia',
  description:
    'Numinia es una ciudad en 3D donde tu comunidad tiene sede: encuéntrala, entra en su sede, ven a sus encuentros y llévate lo vuestro.',
  eyebrow: 'Cómo funciona',
  heading: 'Una ciudad en 3D donde tu comunidad tiene sede.',
  lead: 'Un congreso, un aula, un equipo o un grupo de amigos: cada uno tiene en Numinia su sitio en 3D, su calendario y su archivo.',
  steps: [
    {
      title: 'Encuentra tu comunidad',
      text: '{n} ya están aquí. Busca por nombre o por ciudad.',
      link: 'Explorar las comunidades →',
    },
    {
      title: 'Entra en su sede',
      text: 'Un mundo 3D que se abre en el navegador, también en el móvil. Sin instalar nada.',
      link: 'Ver qué pasa ahora →',
    },
    {
      title: 'Ven a sus encuentros',
      text: 'Sus reuniones, en persona o en línea. Te las llevas a tu calendario.',
      link: 'Calendario →',
    },
    {
      title: 'Llévate lo vuestro',
      text: 'Todo lo que hacéis son ficheros vuestros. Os los lleváis cuando queráis.',
      link: 'El Bazar →',
    },
  ],
  openEyebrow: 'Para comunidades',
  openTitle: 'Solicitar una sede',
  openHelp:
    'Cuéntanos qué hace tu comunidad y qué tipo de sede necesita. Puedes elegir una de las plantillas de abajo.',
  requestNext: 'Te responderemos por correo para hablar de los siguientes pasos.',
  createCommunity: 'Crear comunidad',
  createCommunityHelp: 'Abre el formulario de alta de la comunidad.',
  templates: [
    { name: 'Aula', text: 'Gradas, pizarra y salas de grupo.' },
    { name: 'Auditorio', text: 'Escenario, butacas y un vestíbulo.' },
    { name: 'Sala de equipo', text: 'Mesa de decisión y archivo a la vista.' },
    { name: 'Aventura', text: 'Una sala de enigmas para equipos.' },
    { name: 'Galería', text: 'Paredes para colgar y una inauguración.' },
    { name: 'Festival', text: 'Un escenario y sitio para la gente.' },
  ],
  write: 'Abrir correo',
  whyEyebrow: 'La ciudad',
  whyTitle: 'Por qué una ciudad',
  story: STORY_ES,
  storyImageAlt: 'Un globo suspendido sobre el gran tablero del Complejo Bildung',
  readArchive: 'Lee su historia en el Archivo',
};

const EN: HowItWorksMessages = {
  title: 'How it works — Numinia',
  description:
    'Numinia is a 3D city where your community has a home: find it, enter its home, come to its gatherings and take what is yours.',
  eyebrow: 'How it works',
  heading: 'A 3D city where your community has a home.',
  lead: 'A conference, a classroom, a team or a group of friends: each has in Numinia its own 3D place, its calendar and its archive.',
  steps: [
    {
      title: 'Find your community',
      text: '{n} are already here. Search by name or by city.',
      link: 'Explore the communities →',
    },
    {
      title: 'Enter its home',
      text: 'A 3D world that opens in the browser, on your phone too. Nothing to install.',
      link: 'See what is on now →',
    },
    {
      title: 'Come to its gatherings',
      text: 'Its gatherings, in person or online. Take them to your calendar.',
      link: 'Calendar →',
    },
    {
      title: 'Take what is yours',
      text: 'Everything you make is files of your own. Take them with you whenever you want.',
      link: 'The Bazaar →',
    },
  ],
  openEyebrow: 'For communities',
  openTitle: 'Request a community home',
  openHelp:
    'Tell us what your community does and what kind of home it needs. You can choose a template below.',
  requestNext: 'We’ll reply by email to discuss the next steps.',
  createCommunity: 'Create a community',
  createCommunityHelp: 'Open the new community form.',
  templates: [
    { name: 'Classroom', text: 'Tiers, a board and breakout rooms.' },
    { name: 'Auditorium', text: 'A stage, seats and a lobby.' },
    { name: 'Team room', text: 'A decision table and the archive in sight.' },
    { name: 'Adventure', text: 'An escape room for teams.' },
    { name: 'Gallery', text: 'Walls to hang on and an opening.' },
    { name: 'Festival', text: 'A stage and room for the crowd.' },
  ],
  write: 'Open email',
  whyEyebrow: 'The city',
  whyTitle: 'Why a city',
  story: STORY_EN,
  storyImageAlt: 'A globe suspended above the great board of the Bildung Complex',
  readArchive: 'Read its story in the Archive',
};

const JA: HowItWorksMessages = {
  title: '仕組み — Numinia',
  description:
    'Numinia は、あなたのコミュニティが拠点を持つ 3D の都市です。コミュニティを見つけ、拠点に入り、集まりに参加し、自分たちのものを持ち帰りましょう。',
  eyebrow: '仕組み',
  heading: 'あなたのコミュニティが拠点を持つ 3D の都市。',
  lead: 'カンファレンス、教室、チーム、友人のグループ。それぞれが Numinia に、自分たちの 3D の場所、カレンダー、アーカイブを持ちます。',
  steps: [
    {
      title: 'コミュニティを見つける',
      text: 'すでに {n} のコミュニティがここにいます。名前や都市で検索できます。',
      link: 'コミュニティを見る →',
    },
    {
      title: '拠点に入る',
      text: 'ブラウザで開く 3D のワールド。スマートフォンでも。インストール不要。',
      link: 'いま起きていることを見る →',
    },
    {
      title: '集まりに参加する',
      text: '対面でもオンラインでも、その集まりをあなたのカレンダーに。',
      link: 'カレンダー →',
    },
    {
      title: '自分たちのものを持ち帰る',
      text: '作ったものはすべて自分たちのファイル。いつでも持ち帰れます。',
      link: 'バザール →',
    },
  ],
  openEyebrow: 'コミュニティのために',
  openTitle: 'コミュニティの拠点を申し込む',
  openHelp:
    'コミュニティの活動と、必要な拠点について教えてください。下のテンプレートから選ぶこともできます。',
  requestNext: '次の手順についてはメールでご案内します。',
  createCommunity: 'コミュニティを作成',
  createCommunityHelp: '新しいコミュニティの登録フォームを開きます。',
  templates: [
    { name: '教室', text: '階段席、黒板、グループ用の部屋。' },
    { name: '講堂', text: 'ステージ、客席、ロビー。' },
    { name: 'チームルーム', text: '意思決定のテーブルと、見えるところにあるアーカイブ。' },
    { name: 'アドベンチャー', text: 'チームで挑む謎解きの部屋。' },
    { name: 'ギャラリー', text: '作品を掛ける壁とオープニング。' },
    { name: 'フェスティバル', text: 'ステージと、人が集まる場所。' },
  ],
  write: 'メールを開く',
  whyEyebrow: '都市',
  whyTitle: 'なぜ都市なのか',
  story: STORY_JA,
  storyImageAlt: 'ビルドゥング・コンプレックスの大きな盤の上に浮かぶ球体',
  readArchive: 'アーカイブでその歴史を読む',
};

const KO: HowItWorksMessages = {
  title: '작동 방식 — Numinia',
  description:
    'Numinia는 당신의 커뮤니티가 거점을 갖는 3D 도시입니다. 커뮤니티를 찾고, 거점에 들어가고, 모임에 참여하고, 여러분의 것을 가져가세요.',
  eyebrow: '작동 방식',
  heading: '당신의 커뮤니티가 거점을 갖는 3D 도시.',
  lead: '컨퍼런스, 교실, 팀, 친구들의 모임. 각각은 Numinia에 자신만의 3D 공간, 달력, 아카이브를 갖습니다.',
  steps: [
    {
      title: '커뮤니티 찾기',
      text: '이미 {n}개 커뮤니티가 여기에 있습니다. 이름이나 도시로 검색하세요.',
      link: '커뮤니티 둘러보기 →',
    },
    {
      title: '거점에 들어가기',
      text: '브라우저에서 열리는 3D 월드. 휴대폰에서도. 설치할 것이 없습니다.',
      link: '지금 일어나는 일 보기 →',
    },
    {
      title: '모임에 참여하기',
      text: '대면이든 온라인이든, 그 모임을 당신의 달력에.',
      link: '달력 →',
    },
    {
      title: '여러분의 것을 가져가기',
      text: '여러분이 만드는 모든 것은 여러분의 파일입니다. 언제든 가져갈 수 있습니다.',
      link: '바자르 →',
    },
  ],
  openEyebrow: '커뮤니티를 위해',
  openTitle: '커뮤니티 거점 신청',
  openHelp:
    '커뮤니티의 활동과 어떤 거점이 필요한지 알려 주세요. 아래 템플릿 중에서 선택할 수 있습니다.',
  requestNext: '다음 단계는 이메일로 안내해 드립니다.',
  createCommunity: '커뮤니티 만들기',
  createCommunityHelp: '새 커뮤니티 등록 양식을 엽니다.',
  templates: [
    { name: '교실', text: '계단식 좌석, 칠판, 그룹 방.' },
    { name: '강당', text: '무대, 객석, 로비.' },
    { name: '팀 룸', text: '결정을 위한 테이블과 눈앞의 아카이브.' },
    { name: '어드벤처', text: '팀을 위한 수수께끼 방.' },
    { name: '갤러리', text: '작품을 거는 벽과 오프닝.' },
    { name: '페스티벌', text: '무대와 사람들을 위한 자리.' },
  ],
  write: '이메일 열기',
  whyEyebrow: '도시',
  whyTitle: '왜 도시인가',
  story: STORY_KO,
  storyImageAlt: '빌둥 콤플렉스의 거대한 판 위에 떠 있는 구체',
  readArchive: '아카이브에서 그 역사 읽기',
};

const PT_BR: HowItWorksMessages = {
  title: 'Como funciona — Numinia',
  description:
    'Numinia é uma cidade em 3D onde a sua comunidade tem sede: encontre-a, entre na sede, venha aos encontros e leve o que é de vocês.',
  eyebrow: 'Como funciona',
  heading: 'Uma cidade em 3D onde a sua comunidade tem sede.',
  lead: 'Um congresso, uma sala de aula, uma equipe ou um grupo de amigos: cada um tem na Numinia seu lugar em 3D, seu calendário e seu arquivo.',
  steps: [
    {
      title: 'Encontre a sua comunidade',
      text: '{n} já estão aqui. Busque por nome ou por cidade.',
      link: 'Explorar as comunidades →',
    },
    {
      title: 'Entre na sede',
      text: 'Um mundo 3D que abre no navegador, também no celular. Sem instalar nada.',
      link: 'Ver o que acontece agora →',
    },
    {
      title: 'Venha aos encontros',
      text: 'Os encontros, presenciais ou on-line. Leve-os para o seu calendário.',
      link: 'Calendário →',
    },
    {
      title: 'Leve o que é de vocês',
      text: 'Tudo o que vocês fazem são arquivos de vocês. Levem quando quiserem.',
      link: 'O Bazar →',
    },
  ],
  openEyebrow: 'Para comunidades',
  openTitle: 'Solicitar uma sede',
  openHelp:
    'Conte o que a sua comunidade faz e de que tipo de sede precisa. Você pode escolher um dos modelos abaixo.',
  requestNext: 'Responderemos por e-mail para conversar sobre os próximos passos.',
  createCommunity: 'Criar comunidade',
  createCommunityHelp: 'Abra o formulário de cadastro da comunidade.',
  templates: [
    { name: 'Sala de aula', text: 'Arquibancadas, quadro e salas de grupo.' },
    { name: 'Auditório', text: 'Palco, poltronas e um saguão.' },
    { name: 'Sala de equipe', text: 'Mesa de decisão e o arquivo à vista.' },
    { name: 'Aventura', text: 'Uma sala de enigmas para equipes.' },
    { name: 'Galeria', text: 'Paredes para pendurar e uma inauguração.' },
    { name: 'Festival', text: 'Um palco e lugar para o público.' },
  ],
  write: 'Abrir e-mail',
  whyEyebrow: 'A cidade',
  whyTitle: 'Por que uma cidade',
  story: STORY_PT,
  storyImageAlt: 'Um globo suspenso sobre o grande tabuleiro do Complexo Bildung',
  readArchive: 'Leia a história no Arquivo',
};

export const HOW_IT_WORKS: Readonly<Record<SupportedLocale, HowItWorksMessages>> = {
  es: ES,
  en: EN,
  ja: JA,
  ko: KO,
  'pt-br': PT_BR,
};
