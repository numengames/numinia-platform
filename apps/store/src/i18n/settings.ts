/**
 * Settings + Session strings (MISSION-010), five locales. The personal
 * settings are ONE page read top to bottom, no tabs: how others see you (with
 * its live preview), your notices, your account, privacy, and look and
 * language. Nothing promised that isn't built.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface SettingsMessages {
  readonly title: string;
  readonly intro: string;
  /** «Así te ven»: the live preview's label (the section itself is ProfileNameSection's). */
  readonly seenAs: string;
  readonly seenAsEmpty: string;
  readonly changeAvatar: string;
  readonly noticesTitle: string;
  readonly noticesText: string;
  readonly noticesLink: string;
  readonly accountTitle: string;
  readonly signedOut: string;
  readonly signedIn: string;
  readonly rank: string;
  readonly address: string;
  readonly signIn: string;
  readonly signOut: string;
  readonly permissions: string;
  readonly permissionsNote: string;
  readonly granted: string;
  readonly locked: string;
  readonly privacyTitle: string;
  readonly dataNote: string;
  readonly download: string;
  readonly downloadNote: string;
  readonly deleteTitle: string;
  readonly deleteText: string;
  readonly about: string;
  readonly version: string;
  readonly designSystem: string;
  readonly sourceData: string;
  /** «Aspecto e idioma»: day or night, then the language, each with «System» first. */
  readonly lookTitle: string;
  readonly lookText: string;
  readonly modeTitle: string;
  readonly languageTitle: string;
  readonly sidebar: string;
  readonly sidebarNote: string;
  /** The sign-in door's meta description (SessionPage.astro). */
  readonly sessionIntro: string;
}

export const SETTINGS_UI: Readonly<Record<SupportedLocale, SettingsMessages>> = {
  es: {
    title: 'Ajustes',
    intro:
      'Cómo te ven los demás, tus avisos, tu cuenta, lo que guardamos de ti y el aspecto y el idioma.',
    seenAs: 'Así te ven',
    seenAsEmpty: 'Sin nombre: te ven como una dirección abreviada.',
    changeAvatar: 'Cambiar avatar',
    noticesTitle: 'Avisos',
    noticesText:
      'Hoy te avisamos solo aquí dentro, en la campana. Elegir qué te avisa y recibirlo por correo todavía no es posible.',
    noticesLink: 'Ir a Avisos',
    accountTitle: 'Tu cuenta',
    signedOut: 'Estás recorriendo Numinia sin sesión. Al entrar serás nómada.',
    signedIn: 'Sesión verificada.',
    rank: 'Rango',
    address: 'Dirección',
    signIn: 'Entrar en Numinia',
    signOut: 'Cerrar sesión',
    permissions: 'Lo que permite tu rango',
    permissionsNote: 'Los rangos son acumulativos: cada uno conserva todo lo anterior.',
    granted: 'Disponible',
    locked: 'Aún no',
    privacyTitle: 'Privacidad',
    dataNote:
      'No guardamos tu ficha ni tu actividad en ningún servidor: tu ficha es un archivo tuyo y tus preferencias viven en este navegador. Solo si tú lo publicas, guardamos tu nombre y tu avatar para tus comunidades («Cómo te ven los demás», más arriba), hasta que dejes de mostrarlo.',
    download: 'Descargar mis datos',
    downloadNote:
      'Un archivo con lo que esta plataforma guarda de ti: tu nombre publicado, tus comunidades, tus mundos, tus encuentros apuntados y tus movimientos de saldo.',
    deleteTitle: 'Borrar mi cuenta',
    deleteText:
      'Puedes dejar de mostrar tu nombre arriba, en «Cómo te ven los demás». Borrar la cuenta entera desde aquí todavía no es posible.',
    about: 'Acerca de',
    version: 'Versión',
    designSystem: 'Sistema de diseño',
    sourceData: 'Repositorio de datos',
    lookTitle: 'Aspecto e idioma',
    lookText:
      '«Sistema» sigue lo que diga tu dispositivo: el día o la noche, y el idioma de tu navegador (inglés si no es uno de los nuestros).',
    modeTitle: 'Día o noche',
    languageTitle: 'Idioma',
    sidebar: 'Secciones del panel',
    sidebarNote: 'Oculta lo que no uses. Tu elección se queda en este navegador.',
    sessionIntro:
      'Entra con lo que ya tienes: una cuenta de Google, tu correo, una passkey o tu propia cartera.',
  },
  en: {
    title: 'Settings',
    intro:
      'How others see you, your notices, your account, what we keep about you, and the look and language.',
    seenAs: 'How you are seen',
    seenAsEmpty: 'No name: you are seen as a shortened address.',
    changeAvatar: 'Change avatar',
    noticesTitle: 'Notices',
    noticesText:
      'Today we only notify you in here, on the bell. Choosing what notifies you and getting it by e-mail is not possible yet.',
    noticesLink: 'Go to Notices',
    accountTitle: 'Your account',
    signedOut: 'You are walking Numinia with no session. Signing in makes you a Nomad.',
    signedIn: 'Session verified.',
    rank: 'Rank',
    address: 'Address',
    signIn: 'Enter Numinia',
    signOut: 'Sign out',
    permissions: 'What your rank allows',
    permissionsNote: 'Ranks are cumulative: each one keeps everything below it.',
    granted: 'Available',
    locked: 'Not yet',
    privacyTitle: 'Privacy',
    dataNote:
      'We keep neither your sheet nor your activity on any server: your sheet is a file you own and your preferences live in this browser. Only if you publish them do we keep your name and avatar for your communities («How others see you», above), until you stop showing them.',
    download: 'Download my data',
    downloadNote:
      'A file with what this platform keeps about you: your published name, your communities, your worlds, the encounters you joined and your balance movements.',
    deleteTitle: 'Delete my account',
    deleteText:
      'You can stop showing your name above, in «How others see you». Deleting the whole account from here is not possible yet.',
    about: 'About',
    version: 'Version',
    designSystem: 'Design system',
    sourceData: 'Data repository',
    lookTitle: 'Look and language',
    lookText:
      '«System» follows what your device says: day or night, and your browser’s language (English when it is not one of ours).',
    modeTitle: 'Day or night',
    languageTitle: 'Language',
    sidebar: 'Panel sections',
    sidebarNote: 'Hide what you do not use. Your choice stays in this browser.',
    sessionIntro:
      'Enter with what you already have: a Google account, your email, a passkey, or your own wallet.',
  },
  ja: {
    title: '設定',
    intro: 'ほかの人からの見え方、通知、アカウント、保存している情報、そして外観と言語。',
    seenAs: 'このように表示されます',
    seenAsEmpty: '名前なし：短縮アドレスで表示されます。',
    changeAvatar: 'アバターを変更',
    noticesTitle: '通知',
    noticesText:
      '現在、通知はこの中のベルにのみ届きます。通知内容の選択やメールでの受信はまだできません。',
    noticesLink: 'お知らせへ',
    accountTitle: 'あなたのアカウント',
    signedOut: 'セッションなしでヌミニアを歩いています。ログインするとノマドになります。',
    signedIn: 'セッションを確認しました。',
    rank: 'ランク',
    address: 'アドレス',
    signIn: 'ヌミニアに入る',
    signOut: 'サインアウト',
    permissions: 'あなたのランクでできること',
    permissionsNote: 'ランクは累積します。下位のものはすべて保持されます。',
    granted: '利用可能',
    locked: 'まだ',
    privacyTitle: 'プライバシー',
    dataNote:
      'シートも行動履歴もサーバーには保存しません。シートはあなたのファイルであり、設定はこのブラウザにあります。あなたが公開した場合に限り、名前とアバターをコミュニティのために保存します（上の「ほかの人からの見え方」）。表示をやめるまで保存されます。',
    download: 'データをダウンロード',
    downloadNote:
      'このプラットフォームが保存しているあなたの情報：公開名、コミュニティ、ワールド、参加予定の集い、残高の取引。',
    deleteTitle: 'アカウントを削除',
    deleteText:
      '上の「ほかの人からの見え方」で名前の表示をやめることができます。ここからアカウント全体を削除することはまだできません。',
    about: '情報',
    version: 'バージョン',
    designSystem: 'デザインシステム',
    sourceData: 'データリポジトリ',
    lookTitle: '外観と言語',
    lookText:
      '「システム」は端末の設定に従います。昼夜はそのまま、言語はブラウザの言語です（対応外の言語なら英語）。',
    modeTitle: '昼または夜',
    languageTitle: '言語',
    sidebar: 'パネルのセクション',
    sidebarNote: '使わないものは隠せます。設定はこのブラウザに残ります。',
    sessionIntro:
      'すでにお持ちのもので入れます:Googleアカウント、メール、パスキー、またはご自身のウォレット。',
  },
  ko: {
    title: '설정',
    intro: '다른 사람에게 보이는 모습, 알림, 계정, 보관하는 정보, 그리고 모양과 언어.',
    seenAs: '이렇게 보입니다',
    seenAsEmpty: '이름 없음: 축약된 주소로 보입니다.',
    changeAvatar: '아바타 변경',
    noticesTitle: '알림',
    noticesText:
      '지금은 이 안의 종 아이콘으로만 알려 드립니다. 알림 종류 선택과 이메일 수신은 아직 불가능합니다.',
    noticesLink: '알림으로 가기',
    accountTitle: '내 계정',
    signedOut: '세션 없이 누미니아를 걷고 있습니다. 로그인하면 노마드가 됩니다.',
    signedIn: '세션이 확인되었습니다.',
    rank: '랭크',
    address: '주소',
    signIn: '누미니아 입장',
    signOut: '로그아웃',
    permissions: '랭크가 허용하는 것',
    permissionsNote: '랭크는 누적됩니다. 각 단계는 아래의 모든 것을 유지합니다.',
    granted: '사용 가능',
    locked: '아직',
    privacyTitle: '개인정보',
    dataNote:
      '시트도 활동도 서버에 저장하지 않습니다. 시트는 당신의 파일이고, 설정은 이 브라우저에 있습니다. 직접 공개한 경우에만 커뮤니티를 위해 이름과 아바타를 보관합니다(위의 «다른 사람에게 보이는 모습»). 표시를 중단할 때까지 보관됩니다.',
    download: '내 데이터 내려받기',
    downloadNote:
      '이 플랫폼이 보관하는 내 정보: 공개 이름, 커뮤니티, 월드, 참가 신청한 모임, 잔액 거래.',
    deleteTitle: '계정 삭제',
    deleteText:
      '위의 «다른 사람에게 보이는 모습»에서 이름 표시를 중단할 수 있습니다. 여기에서 계정 전체를 삭제하는 것은 아직 불가능합니다.',
    about: '정보',
    version: '버전',
    designSystem: '디자인 시스템',
    sourceData: '데이터 저장소',
    lookTitle: '모양과 언어',
    lookText:
      '「시스템」은 기기의 설정을 따릅니다. 낮과 밤은 기기 설정대로, 언어는 브라우저의 언어입니다(지원하지 않는 언어면 영어).',
    modeTitle: '낮 또는 밤',
    languageTitle: '언어',
    sidebar: '패널 섹션',
    sidebarNote: '사용하지 않는 항목은 숨길 수 있습니다. 선택은 이 브라우저에 남습니다.',
    sessionIntro: '이미 가진 것으로 들어오세요: Google 계정, 이메일, 패스키, 또는 당신의 지갑.',
  },
  'pt-br': {
    title: 'Configurações',
    intro:
      'Como os outros veem você, seus avisos, sua conta, o que guardamos sobre você e a aparência e o idioma.',
    seenAs: 'É assim que veem você',
    seenAsEmpty: 'Sem nome: veem você como um endereço abreviado.',
    changeAvatar: 'Trocar avatar',
    noticesTitle: 'Avisos',
    noticesText:
      'Hoje avisamos você só aqui dentro, no sino. Escolher o que avisa e receber por e-mail ainda não é possível.',
    noticesLink: 'Ir para Avisos',
    accountTitle: 'Sua conta',
    signedOut: 'Você percorre Numinia sem sessão. Ao entrar, será nômade.',
    signedIn: 'Sessão verificada.',
    rank: 'Rank',
    address: 'Endereço',
    signIn: 'Entrar em Numinia',
    signOut: 'Sair',
    permissions: 'O que seu rank permite',
    permissionsNote: 'Os ranks são cumulativos: cada um mantém tudo o que vem antes.',
    granted: 'Disponível',
    locked: 'Ainda não',
    privacyTitle: 'Privacidade',
    dataNote:
      'Não guardamos sua ficha nem sua atividade em nenhum servidor: sua ficha é um arquivo seu e suas preferências vivem neste navegador. Só se você publicar, guardamos seu nome e seu avatar para as suas comunidades («Como os outros veem você», mais acima), até você deixar de mostrá-los.',
    download: 'Baixar meus dados',
    downloadNote:
      'Um arquivo com o que esta plataforma guarda sobre você: seu nome publicado, suas comunidades, seus mundos, os encontros confirmados e os movimentos do saldo.',
    deleteTitle: 'Excluir minha conta',
    deleteText:
      'Você pode deixar de mostrar seu nome acima, em «Como os outros veem você». Excluir a conta inteira daqui ainda não é possível.',
    about: 'Sobre',
    version: 'Versão',
    designSystem: 'Sistema de design',
    sourceData: 'Repositório de dados',
    lookTitle: 'Aparência e idioma',
    lookText:
      '«Sistema» segue o que o seu dispositivo diz: dia ou noite, e o idioma do seu navegador (inglês se não for um dos nossos).',
    modeTitle: 'Dia ou noite',
    languageTitle: 'Idioma',
    sidebar: 'Seções do painel',
    sidebarNote: 'Esconda o que não usar. Sua escolha fica neste navegador.',
    sessionIntro:
      'Entre com o que já tem: uma conta Google, seu e-mail, uma passkey ou sua própria carteira.',
  },
};
