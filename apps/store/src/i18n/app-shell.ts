/**
 * The words of the app shell (numinia.com v3, «La ciudad y tú»): the city's
 * rail on the left, yours on the right, their menus, the phone's header,
 * bottom bar and «Tú» sheet, and the folded footer. Plain Spanish first;
 * typed per locale, so a missing translation does not compile.
 *
 * Screen words: «comunidad», «encuentro» (never ritual on screen), «sede».
 * Words the site already says elsewhere are reused from where they live:
 * the legal links and the build line from CHROME_MESSAGES, the «n dentro
 * ahora» counts from COMMUNITIES_UI.
 */

import type { SupportedLocale } from '@numinia/domain';
import type { CityId, CreateId, YouId } from '../lib/app-nav';

export interface AppShellMessages {
  /** The first stop of the keyboard: straight to the page. */
  readonly skip: string;
  /** The landmark of the page's one trail (place › tab › page). */
  readonly trail: string;
  /** The opening screen (the first page of a visit): its spoken name, the line
      it says at 3 s and the notice at 8 s. */
  readonly opening: { readonly label: string; readonly preparing: string; readonly slow: string };
  /** The left rail's landmark and its navigation. */
  readonly cityRail: string;
  readonly cityNav: string;
  /** The right rail's landmark and its navigation («Lo tuyo»). */
  readonly youRail: string;
  readonly youNav: string;
  /** Each rail's fold button: fold, unfold. */
  readonly foldCity: string;
  readonly unfoldCity: string;
  readonly foldYou: string;
  readonly unfoldYou: string;
  readonly search: string;
  readonly city: Readonly<Record<CityId, string>>;
  readonly you: Readonly<Record<YouId, string>>;
  /** «Ahora en la ciudad»: the worlds with people in and the next encounter. */
  readonly nowInCity: string;
  /** The live dot's spoken name (someone is inside a world now). */
  readonly liveDot: string;
  /** The bell's dot spoken name (something new in Avisos). */
  readonly noticesDot: string;
  /** The left rail's foot. */
  readonly how: string;
  readonly open: string;
  readonly back: string;
  readonly support: string;
  readonly footerSites: string;
  readonly footerLegal: string;
  readonly archive: string;
  /** The right rail's head, signed out: «Tú · Entrar». */
  readonly youWord: string;
  readonly enter: string;
  /** The strip of places (2026-12-01): the city, you, each community of yours. */
  readonly strip: {
    readonly label: string;
    readonly city: string;
    readonly you: string;
    readonly more: string;
    readonly game: string;
    readonly later: string;
    readonly account: string;
    readonly house: string;
    /** A folder of squares with no name of its own (2026-12-03). */
    readonly folder: string;
    /** The question a folder's rename asks. */
    readonly folderName: string;
  };
  /** The door's full name (pages reuse it). */
  readonly signIn: string;
  /** The phone sheet's door: «Entrar · sin contraseña». */
  readonly signInSheet: string;
  /** Signed out, under the right rail's places. */
  readonly signedOutLine: string;
  /** The face button's spoken name and the menu it opens. */
  readonly account: string;
  readonly faceMenu: string;
  readonly rankLine: string;
  readonly panels: string;
  readonly face: {
    readonly profile: string;
    readonly balance: string;
    readonly panels: string;
    readonly signOut: string;
  };
  /** «Crear», the twin of «Buscar». */
  readonly create: string;
  readonly createItems: Readonly<
    Record<CreateId, { readonly title: string; readonly what: string; readonly tile: string }>
  >;
  /** The right rail's foot. */
  readonly settings: string;
  readonly appearance: string;
  readonly system: string;
  readonly night: string;
  readonly day: string;
  readonly signOut: string;
  /** The phone: the bottom bar, its «Tú», and the sheet. */
  readonly phoneNav: string;
  readonly bazaar: string;
  readonly sheetClose: string;
  readonly sheetCard: string;
  readonly sheetSettings: string;
  /** The landmark of the page's one trail (place › tab › page). */
  readonly trail: string;
  /** The strip of places: the city, you, «+» and each community of yours. */
  readonly strip: {
    readonly label: string;
    readonly city: string;
    readonly you: string;
    readonly more: string;
    /** A folder of squares with no name of its own. */
    readonly folder: string;
    /** The question a folder's rename asks. */
    readonly folderName: string;
  };
  /** The words of the one menu beside the strip (lib/place-menu.ts). */
  readonly menu: {
    readonly city: string;
    readonly community: string;
    readonly account: string;
    readonly platform: string;
    readonly platformManage: string;
    readonly game: string;
    readonly videogame: string;
    readonly rpg: string;
    readonly search: string;
    readonly summary: string;
    readonly cover: string;
    readonly members: string;
    readonly people: string;
    readonly venues: string;
    readonly agents: string;
    readonly rules: string;
    readonly balance: string;
    readonly createWhat: string;
    readonly runs: string;
    readonly asOracle: string;
    readonly census: string;
    readonly prices: string;
    readonly assets: string;
    readonly servers: string;
  };
}

export const APP_SHELL_UI: Readonly<Record<SupportedLocale, AppShellMessages>> = {
  es: {
    skip: 'Saltar al contenido',
    trail: 'Ruta',
    opening: {
      label: 'Abriendo Numinia',
      preparing: 'Preparando la plataforma…',
      slow: 'Tarda más de lo normal. Sigue cargando.',
    },
    cityRail: 'La ciudad',
    cityNav: 'Lugares de la ciudad',
    youRail: 'Tú',
    youNav: 'Lo tuyo',
    foldCity: 'Plegar la barra de la ciudad',
    unfoldCity: 'Desplegar la barra de la ciudad',
    foldYou: 'Plegar tu barra',
    unfoldYou: 'Desplegar tu barra',
    search: 'Buscar en la ciudad',
    city: {
      now: 'Ahora',
      communities: 'Comunidades',
      encounters: 'Encuentros',
      worlds: 'Mundos',
      bazaar: 'Bazar',
    },
    you: {
      notices: 'Avisos',
      'your-communities': 'Tus comunidades',
      agenda: 'Tu agenda',
      worlds: 'Tus mundos',
      balance: 'Tu saldo',
      loot: 'Tu botín',
    },
    nowInCity: 'Ahora en la ciudad',
    liveDot: 'Hay gente dentro ahora',
    noticesDot: 'Hay algo nuevo',
    how: 'Cómo funciona',
    open: 'Abre la sede de tu comunidad',
    back: 'Invítanos a un café',
    support: 'Ayuda',
    footerSites: 'Numen Games',
    footerLegal: 'Términos y políticas',
    archive: 'El Archivo',
    youWord: 'Tú',
    enter: 'Entrar',
    strip: {
      label: 'Tus sitios',
      city: 'Numinia, la ciudad',
      you: 'Tú',
      more: 'Buscar o abrir una comunidad',
      game: 'El juego',
      later: 'más adelante',
      account: 'Tu cuenta',
      house: 'Numen Games · la casa',
      folder: 'Carpeta',
      folderName: 'Nombre de la carpeta (vacío: sin nombre)',
    },
    signIn: 'Iniciar sesión',
    signInSheet: 'Entrar · sin contraseña',
    signedOutLine: 'Tu ficha, tu agenda, tus comunidades… viven en esta barra. Entra y se llenan.',
    account: 'Tu menú',
    faceMenu: 'Tu menú',
    rankLine: 'Rango',
    panels: 'Paneles',
    face: {
      profile: 'Tu cuenta',
      balance: 'Tu saldo',
      panels: 'Tus paneles',
      signOut: 'Cerrar sesión',
    },
    create: 'Crear',
    createItems: {
      community: {
        title: 'Una comunidad',
        what: 'Ábrele sede a la tuya.',
        tile: 'Comunidad',
      },
      encounter: {
        title: 'Un encuentro',
        what: 'Para una comunidad que llevas: día, sitio, en persona o en su mundo.',
        tile: 'Encuentro',
      },
      world: {
        title: 'Un mundo',
        what: 'En la sala de mundos del LAP; hoy la abre un Oráculo.',
        tile: 'Mundo',
      },
    },
    settings: 'Ajustes',
    appearance: 'Aspecto',
    system: 'Sistema',
    night: 'Noche',
    day: 'Día',
    signOut: 'Cerrar sesión',
    phoneNav: 'Numinia',
    bazaar: 'Bazar',
    sheetClose: 'Cerrar',
    sheetCard: 'Tu ficha',
    sheetSettings: 'Ajustes · aspecto e idioma',
    trail: 'Ruta',
    strip: {
      label: 'Tus sitios',
      city: 'Numinia, la ciudad',
      you: 'Tú',
      more: 'Crear',
      folder: 'Carpeta',
      folderName: 'Nombre de la carpeta (vacío: sin nombre)',
    },
    menu: {
      city: 'La ciudad',
      community: 'Comunidad',
      account: 'Tu cuenta',
      platform: 'La plataforma',
      platformManage: 'Gestión',
      game: 'El juego',
      videogame: 'Videojuego',
      rpg: 'Juego de rol',
      search: 'Buscar',
      summary: 'Resumen',
      cover: 'Portada',
      members: 'Miembros',
      people: 'Gente',
      venues: 'Sedes',
      agents: 'Agentes',
      rules: 'Normas',
      balance: 'Saldo',
      createWhat: 'Qué quieres crear',
      runs: 'La llevas tú',
      asOracle: 'Como Oráculo',
      census: 'Censo',
      prices: 'Precios',
      assets: 'Assets',
      servers: 'Servidores',
    },
  },
  en: {
    skip: 'Skip to content',
    trail: 'Breadcrumb',
    opening: {
      label: 'Opening Numinia',
      preparing: 'Getting the platform ready…',
      slow: 'This is taking longer than usual. Still loading.',
    },
    cityRail: 'The city',
    cityNav: "The city's places",
    youRail: 'You',
    youNav: 'Yours',
    foldCity: "Fold the city's bar",
    unfoldCity: "Unfold the city's bar",
    foldYou: 'Fold your bar',
    unfoldYou: 'Unfold your bar',
    search: 'Search the city',
    city: {
      now: 'Now',
      communities: 'Communities',
      encounters: 'Gatherings',
      worlds: 'Worlds',
      bazaar: 'Bazaar',
    },
    you: {
      notices: 'Notices',
      'your-communities': 'Your communities',
      agenda: 'Your agenda',
      worlds: 'Your worlds',
      balance: 'Your balance',
      loot: 'Your loot',
    },
    nowInCity: 'Now in the city',
    liveDot: 'People are inside now',
    noticesDot: 'Something new',
    how: 'How it works',
    open: "Open your community's home",
    back: 'Buy us a coffee',
    support: 'Help',
    footerSites: 'Numen Games',
    footerLegal: 'Terms and policies',
    archive: 'The Archive',
    youWord: 'You',
    enter: 'Sign in',
    strip: {
      label: 'Your places',
      city: 'Numinia, the city',
      you: 'You',
      more: 'Find or open a community',
      game: 'The game',
      later: 'later',
      account: 'Your account',
      house: 'Numen Games · the house',
      folder: 'Folder',
      folderName: 'Folder name (empty: no name)',
    },
    signIn: 'Sign in',
    signInSheet: 'Sign in · no password',
    signedOutLine:
      'Your card, your agenda, your communities… live in this bar. Sign in and they fill up.',
    account: 'Your menu',
    faceMenu: 'Your menu',
    rankLine: 'Rank',
    panels: 'Panels',
    face: {
      profile: 'Your account',
      balance: 'Your balance',
      panels: 'Your panels',
      signOut: 'Sign out',
    },
    create: 'Create',
    createItems: {
      community: {
        title: 'A community',
        what: 'Open a home for yours.',
        tile: 'Community',
      },
      encounter: {
        title: 'A gathering',
        what: 'For a community you run: day, place, in person or in its world.',
        tile: 'Gathering',
      },
      world: {
        title: 'A world',
        what: 'In the LAP’s worlds room; for now an Oracle opens it.',
        tile: 'World',
      },
    },
    settings: 'Settings',
    appearance: 'Appearance',
    system: 'System',
    night: 'Night',
    day: 'Day',
    signOut: 'Sign out',
    phoneNav: 'Numinia',
    bazaar: 'Bazaar',
    sheetClose: 'Close',
    sheetCard: 'Your card',
    sheetSettings: 'Settings · appearance and language',
    trail: 'Breadcrumb',
    strip: {
      label: 'Your places',
      city: 'Numinia, the city',
      you: 'You',
      more: 'Create',
      folder: 'Folder',
      folderName: 'Folder name (empty: no name)',
    },
    menu: {
      city: 'The city',
      community: 'Community',
      account: 'Your account',
      platform: 'The platform',
      platformManage: 'Admin',
      game: 'The game',
      videogame: 'Video game',
      rpg: 'Role-playing game',
      search: 'Search',
      summary: 'Overview',
      cover: 'Cover',
      members: 'Members',
      people: 'People',
      venues: 'Venues',
      agents: 'Agents',
      rules: 'Rules',
      balance: 'Balance',
      createWhat: 'What to create',
      runs: 'You run it',
      asOracle: 'As an Oracle',
      census: 'Census',
      prices: 'Prices',
      assets: 'Assets',
      servers: 'Servers',
    },
  },
  ja: {
    skip: '本文へスキップ',
    trail: 'パンくずリスト',
    opening: {
      label: 'Numinia を開いています',
      preparing: 'プラットフォームを準備しています…',
      slow: 'いつもより時間がかかっています。読み込みを続けています。',
    },
    cityRail: '街',
    cityNav: '街の場所',
    youRail: 'あなた',
    youNav: 'あなたのもの',
    foldCity: '街のバーを折りたたむ',
    unfoldCity: '街のバーを展開する',
    foldYou: 'あなたのバーを折りたたむ',
    unfoldYou: 'あなたのバーを展開する',
    search: '街を検索',
    city: {
      now: 'いま',
      communities: 'コミュニティ',
      encounters: '集まり',
      worlds: 'ワールド',
      bazaar: 'バザール',
    },
    you: {
      notices: 'お知らせ',
      'your-communities': 'あなたのコミュニティ',
      agenda: 'あなたの予定',
      worlds: 'あなたのワールド',
      balance: '残高',
      loot: '戦利品',
    },
    nowInCity: 'いま街で',
    liveDot: 'いま中に人がいます',
    noticesDot: '新しいお知らせがあります',
    how: '使い方',
    open: 'コミュニティの拠点を開く',
    back: 'コーヒーをおごる',
    support: 'ヘルプ',
    footerSites: 'Numen Games',
    footerLegal: '規約とポリシー',
    archive: 'アーカイブ',
    youWord: 'あなた',
    enter: 'ログイン',
    strip: {
      label: 'あなたの場所',
      city: 'Numinia・街',
      you: 'あなた',
      more: 'コミュニティを探す・開く',
      game: 'ゲーム',
      later: '近日',
      account: 'アカウント',
      house: 'Numen Games・ハウス',
      folder: 'フォルダー',
      folderName: 'フォルダー名（空欄で名前なし）',
    },
    signIn: 'ログイン',
    signInSheet: 'ログイン・パスワード不要',
    signedOutLine:
      'あなたのカード、予定、コミュニティ…はこのバーにあります。ログインすると埋まります。',
    account: 'あなたのメニュー',
    faceMenu: 'あなたのメニュー',
    rankLine: 'ランク',
    panels: 'パネル',
    face: {
      profile: 'アカウント',
      balance: '残高',
      panels: 'あなたのパネル',
      signOut: 'ログアウト',
    },
    create: '作成',
    createItems: {
      community: {
        title: 'コミュニティ',
        what: 'あなたのコミュニティに拠点を開く。',
        tile: 'コミュニティ',
      },
      encounter: {
        title: '集まり',
        what: 'あなたが運営するコミュニティのために：日付、場所、対面かそのワールドで。',
        tile: '集まり',
      },
      world: {
        title: 'ワールド',
        what: 'LAPのワールドの部屋で。今はオラクルが開きます。',
        tile: 'ワールド',
      },
    },
    settings: '設定',
    appearance: '外観',
    system: 'システム',
    night: '夜',
    day: '昼',
    signOut: 'ログアウト',
    phoneNav: 'Numinia',
    bazaar: 'バザール',
    sheetClose: '閉じる',
    sheetCard: 'あなたのカード',
    sheetSettings: '設定・外観と言語',
    trail: 'パンくずリスト',
    strip: {
      label: 'あなたの場所',
      city: 'Numinia・街',
      you: 'あなた',
      more: '作成',
      folder: 'フォルダー',
      folderName: 'フォルダー名（空欄で名前なし）',
    },
    menu: {
      city: '街',
      community: 'コミュニティ',
      account: 'あなたのアカウント',
      platform: 'プラットフォーム',
      platformManage: '管理',
      game: 'ゲーム',
      videogame: 'ビデオゲーム',
      rpg: 'ロールプレイングゲーム',
      search: '検索',
      summary: '概要',
      cover: 'トップ',
      members: 'メンバー',
      people: 'メンバー',
      venues: '拠点',
      agents: 'エージェント',
      rules: 'ルール',
      balance: '残高',
      createWhat: '何を作りますか',
      runs: 'あなたが運営',
      asOracle: 'オラクルとして',
      census: '住民台帳',
      prices: '料金',
      assets: 'アセット',
      servers: 'サーバー',
    },
  },
  ko: {
    skip: '본문으로 건너뛰기',
    trail: '이동 경로',
    opening: {
      label: 'Numinia 여는 중',
      preparing: '플랫폼을 준비하는 중…',
      slow: '평소보다 오래 걸리고 있습니다. 계속 불러오는 중입니다.',
    },
    cityRail: '도시',
    cityNav: '도시의 장소',
    youRail: '나',
    youNav: '내 것',
    foldCity: '도시 바 접기',
    unfoldCity: '도시 바 펼치기',
    foldYou: '내 바 접기',
    unfoldYou: '내 바 펼치기',
    search: '도시에서 검색',
    city: {
      now: '지금',
      communities: '커뮤니티',
      encounters: '모임',
      worlds: '월드',
      bazaar: '바자르',
    },
    you: {
      notices: '알림',
      'your-communities': '내 커뮤니티',
      agenda: '내 일정',
      worlds: '내 월드',
      balance: '내 잔액',
      loot: '내 전리품',
    },
    nowInCity: '지금 도시에서',
    liveDot: '지금 안에 사람이 있어요',
    noticesDot: '새로운 알림이 있어요',
    how: '이용 방법',
    open: '커뮤니티의 거점 열기',
    back: '커피 한 잔 사 주기',
    support: '도움말',
    footerSites: 'Numen Games',
    footerLegal: '약관 및 정책',
    archive: '아카이브',
    youWord: '나',
    enter: '로그인',
    strip: {
      label: '내 장소',
      city: 'Numinia, 도시',
      you: '나',
      more: '커뮤니티 찾기·열기',
      game: '게임',
      later: '곧',
      account: '내 계정',
      house: 'Numen Games · 하우스',
      folder: '폴더',
      folderName: '폴더 이름 (비우면 이름 없음)',
    },
    signIn: '로그인',
    signInSheet: '로그인 · 비밀번호 없이',
    signedOutLine: '내 카드, 일정, 커뮤니티… 모두 이 바에 있어요. 로그인하면 채워집니다.',
    account: '내 메뉴',
    faceMenu: '내 메뉴',
    rankLine: '등급',
    panels: '패널',
    face: { profile: '내 계정', balance: '내 잔액', panels: '내 패널', signOut: '로그아웃' },
    create: '만들기',
    createItems: {
      community: {
        title: '커뮤니티',
        what: '내 커뮤니티의 거점을 엽니다.',
        tile: '커뮤니티',
      },
      encounter: {
        title: '모임',
        what: '내가 운영하는 커뮤니티를 위해: 날짜, 장소, 대면 또는 그 월드에서.',
        tile: '모임',
      },
      world: {
        title: '월드',
        what: 'LAP의 월드 방에서. 지금은 오라클이 엽니다.',
        tile: '월드',
      },
    },
    settings: '설정',
    appearance: '화면',
    system: '시스템',
    night: '밤',
    day: '낮',
    signOut: '로그아웃',
    phoneNav: 'Numinia',
    bazaar: '바자르',
    sheetClose: '닫기',
    sheetCard: '내 카드',
    sheetSettings: '설정 · 화면과 언어',
    trail: '이동 경로',
    strip: {
      label: '내 장소',
      city: 'Numinia, 도시',
      you: '나',
      more: '만들기',
      folder: '폴더',
      folderName: '폴더 이름 (비우면 이름 없음)',
    },
    menu: {
      city: '도시',
      community: '커뮤니티',
      account: '내 계정',
      platform: '플랫폼',
      platformManage: '관리',
      game: '게임',
      videogame: '비디오 게임',
      rpg: '롤플레잉 게임',
      search: '검색',
      summary: '개요',
      cover: '표지',
      members: '멤버',
      people: '사람들',
      venues: '거점',
      agents: '에이전트',
      rules: '규칙',
      balance: '잔액',
      createWhat: '무엇을 만들까요',
      runs: '내가 운영',
      asOracle: '오라클로서',
      census: '주민 명부',
      prices: '요금',
      assets: '에셋',
      servers: '서버',
    },
  },
  'pt-br': {
    skip: 'Pular para o conteúdo',
    trail: 'Trilha de navegação',
    opening: {
      label: 'Abrindo a Numinia',
      preparing: 'Preparando a plataforma…',
      slow: 'Está demorando mais que o normal. Ainda carregando.',
    },
    cityRail: 'A cidade',
    cityNav: 'Lugares da cidade',
    youRail: 'Você',
    youNav: 'O seu',
    foldCity: 'Recolher a barra da cidade',
    unfoldCity: 'Expandir a barra da cidade',
    foldYou: 'Recolher a sua barra',
    unfoldYou: 'Expandir a sua barra',
    search: 'Buscar na cidade',
    city: {
      now: 'Agora',
      communities: 'Comunidades',
      encounters: 'Encontros',
      worlds: 'Mundos',
      bazaar: 'Bazar',
    },
    you: {
      notices: 'Avisos',
      'your-communities': 'Suas comunidades',
      agenda: 'Sua agenda',
      worlds: 'Seus mundos',
      balance: 'Seu saldo',
      loot: 'Seu espólio',
    },
    nowInCity: 'Agora na cidade',
    liveDot: 'Há gente dentro agora',
    noticesDot: 'Há algo novo',
    how: 'Como funciona',
    open: 'Abra a sede da sua comunidade',
    back: 'Pague-nos um café',
    support: 'Ajuda',
    footerSites: 'Numen Games',
    footerLegal: 'Termos e políticas',
    archive: 'O Arquivo',
    youWord: 'Você',
    enter: 'Entrar',
    strip: {
      label: 'Seus lugares',
      city: 'Numinia, a cidade',
      you: 'Você',
      more: 'Buscar ou abrir uma comunidade',
      game: 'O jogo',
      later: 'mais adiante',
      account: 'Sua conta',
      house: 'Numen Games · a casa',
      folder: 'Pasta',
      folderName: 'Nome da pasta (vazio: sem nome)',
    },
    signIn: 'Entrar',
    signInSheet: 'Entrar · sem senha',
    signedOutLine:
      'Sua ficha, sua agenda, suas comunidades… vivem nesta barra. Entre e elas se enchem.',
    account: 'Seu menu',
    faceMenu: 'Seu menu',
    rankLine: 'Posto',
    panels: 'Painéis',
    face: {
      profile: 'Sua conta',
      balance: 'Seu saldo',
      panels: 'Seus painéis',
      signOut: 'Encerrar sessão',
    },
    create: 'Criar',
    createItems: {
      community: {
        title: 'Uma comunidade',
        what: 'Abra uma sede para a sua.',
        tile: 'Comunidade',
      },
      encounter: {
        title: 'Um encontro',
        what: 'Para uma comunidade que você lidera: dia, lugar, presencial ou no mundo dela.',
        tile: 'Encontro',
      },
      world: {
        title: 'Um mundo',
        what: 'Na sala de mundos do LAP; por enquanto, quem a abre é um Oráculo.',
        tile: 'Mundo',
      },
    },
    settings: 'Configurações',
    appearance: 'Aparência',
    system: 'Sistema',
    night: 'Noite',
    day: 'Dia',
    signOut: 'Encerrar sessão',
    phoneNav: 'Numinia',
    bazaar: 'Bazar',
    sheetClose: 'Fechar',
    sheetCard: 'Sua ficha',
    sheetSettings: 'Configurações · aparência e idioma',
    trail: 'Trilha de navegação',
    strip: {
      label: 'Seus lugares',
      city: 'Numinia, a cidade',
      you: 'Você',
      more: 'Criar',
      folder: 'Pasta',
      folderName: 'Nome da pasta (vazio: sem nome)',
    },
    menu: {
      city: 'A cidade',
      community: 'Comunidade',
      account: 'Sua conta',
      platform: 'A plataforma',
      platformManage: 'Gestão',
      game: 'O jogo',
      videogame: 'Videogame',
      rpg: 'Jogo de RPG',
      search: 'Buscar',
      summary: 'Resumo',
      cover: 'Capa',
      members: 'Membros',
      people: 'Pessoas',
      venues: 'Sedes',
      agents: 'Agentes',
      rules: 'Regras',
      balance: 'Saldo',
      createWhat: 'O que você quer criar',
      runs: 'Você a conduz',
      asOracle: 'Como Oráculo',
      census: 'Censo',
      prices: 'Preços',
      assets: 'Assets',
      servers: 'Servidores',
    },
  },
};
