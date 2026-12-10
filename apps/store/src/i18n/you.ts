/**
 * The words of your own area's three rooms as they were redrawn on 2026-12-02:
 * the summary (who you are, your rank, your role in each community, your
 * numbers), your balance in three tabs, and the settings in three tabs.
 * Five locales; «comunidad», never «organización».
 */

import type { SupportedLocale } from '@numinia/domain';

export interface YouMessages {
  readonly overview: {
    /** `{name}` is the name the person shows. */
    readonly hello: string;
    readonly helloPlain: string;
    readonly intro: string;
    readonly rankTitle: string;
    /** `{n}` and `{max}`. */
    readonly level: string;
    readonly ladder: string;
    readonly yours: string;
    readonly rolesTitle: string;
    readonly roles: { readonly admin: string; readonly member: string; readonly follow: string };
    readonly rolesEmpty: string;
    readonly rolesDoor: string;
    readonly numbersTitle: string;
    /** The way to the whole city's figures. */
    readonly cityFigures: string;
    readonly numbers: {
      readonly communities: string;
      readonly encounters: string;
      readonly worlds: string;
      readonly balance: string;
    };
    readonly lootTitle: string;
    readonly lootEmpty: string;
    readonly signedOut: string;
  };
  readonly balance: {
    readonly title: string;
    readonly lead: string;
    readonly tabs: { readonly balance: string; readonly usage: string; readonly invoices: string };
    readonly recent: string;
    readonly seeAll: string;
    readonly inviteTitle: string;
    readonly inviteText: string;
    readonly invoicesTitle: string;
    readonly invoicesEmpty: string;
    /** `{vat}`. */
    readonly vat: string;
    readonly invoiceByMail: string;
    readonly invoicesLimit: string;
    readonly billingTitle: string;
    readonly billingText: string;
  };
  readonly settings: {
    readonly intro: string;
    readonly seenAs: string;
    readonly seenAsEmpty: string;
    readonly changeAvatar: string;
    readonly lookTitle: string;
    readonly lookText: string;
    readonly modeTitle: string;
    readonly languageTitle: string;
    readonly noticesTitle: string;
    readonly noticesText: string;
    readonly accountTitle: string;
    readonly privacyTitle: string;
    readonly download: string;
    readonly downloadNote: string;
    readonly deleteTitle: string;
    readonly deleteText: string;
  };
  readonly belong: {
    readonly leave: string;
    readonly leaveSure: string;
    readonly left: string;
    readonly leaveFailed: string;
  };
  /** One screen per thing: the same list, all of them or only yours. */
  readonly own: {
    readonly switchLabel: string;
    readonly allCommunities: string;
    readonly mineCommunities: string;
    readonly allWorlds: string;
    readonly mineWorlds: string;
    readonly manage: string;
    readonly yoursMark: string;
    /** The filter's group that narrows a list by what you are in each community. */
    readonly roleFilter: string;
    readonly emptyCommunities: string;
    readonly seeAllCommunities: string;
    readonly openOne: string;
  };
  readonly character: { readonly title: string; readonly text: string; readonly door: string };
}

export const YOU_UI: Readonly<Record<SupportedLocale, YouMessages>> = {
  es: {
    overview: {
      hello: 'Hola, {name}',
      helloPlain: 'Tu resumen',
      intro: 'Quién eres aquí, qué papel tienes en cada comunidad y qué llevas.',
      rankTitle: 'Tu rango en la ciudad',
      level: 'nivel {n} de {max}',
      ladder: 'Ver todos los rangos',
      yours: 'el tuyo',
      rolesTitle: 'Tu papel en cada comunidad',
      roles: { admin: 'La llevas', member: 'Miembro', follow: 'La sigues' },
      rolesEmpty: 'Todavía no estás en ninguna comunidad.',
      rolesDoor: 'Ver comunidades',
      numbersTitle: 'Tus números',
      cityFigures: 'Las cifras de toda la ciudad',
      numbers: {
        communities: 'Comunidades',
        encounters: 'Encuentros apuntados',
        worlds: 'Mundos',
        balance: 'Saldo',
      },
      lootTitle: 'Botín',
      lootEmpty: 'Todavía no has ganado nada. Lo que ganes en el juego aparecerá aquí.',
      signedOut: 'Entra para ver tu rango, tus comunidades y tus números.',
    },
    balance: {
      title: 'Tu saldo',
      lead: 'El tuyo, personal. El de cada comunidad está en su panel.',
      tabs: { balance: 'Saldo', usage: 'Consumo', invoices: 'Facturas' },
      recent: 'Últimos movimientos',
      seeAll: 'Ver todos en «Consumo»',
      inviteTitle: 'Invita y gana saldo',
      inviteText:
        'Todavía no está abierto. Cuando lo esté, aquí tendrás tu enlace de invitación y el saldo que hayáis ganado.',
      invoicesTitle: 'Tus facturas',
      invoicesEmpty: 'Todavía no has hecho ninguna recarga.',
      vat: 'IVA {vat}',
      invoiceByMail:
        'La factura de cada recarga te llega por correo al pagar. Descargarla desde aquí todavía no es posible.',
      invoicesLimit: 'Salen las recargas que hay entre tus últimos 100 movimientos.',
      billingTitle: 'Datos de facturación',
      billingText:
        'El nombre, el NIF y la dirección de tus facturas se piden al pagar cada recarga. Guardarlos aquí todavía no es posible.',
    },
    settings: {
      intro:
        'Cómo te ven los demás, el aspecto y el idioma, tus avisos, tu cuenta y lo que guardamos de ti.',
      seenAs: 'Así te ven',
      seenAsEmpty: 'Sin nombre: te ven como una dirección abreviada.',
      changeAvatar: 'Cambiar avatar',
      lookTitle: 'Aspecto e idioma',
      lookText:
        '«Sistema» sigue lo que diga tu dispositivo. Si no lo sabemos, Numinia se abre de noche y en inglés.',
      modeTitle: 'Día o noche',
      languageTitle: 'Idioma',
      noticesTitle: 'Avisos',
      noticesText:
        'Hoy te avisamos solo aquí dentro, en la campana. Elegir qué te avisa y recibirlo por correo todavía no es posible.',
      accountTitle: 'Tu cuenta',
      privacyTitle: 'Privacidad',
      download: 'Descargar mis datos',
      downloadNote:
        'Un archivo con lo que esta plataforma guarda de ti: tu nombre publicado, tus comunidades, tus mundos, tus encuentros apuntados y tus movimientos de saldo.',
      deleteTitle: 'Borrar mi cuenta',
      deleteText:
        'Puedes dejar de mostrar tu nombre arriba, en «Cómo te ven los demás». Borrar la cuenta entera desde aquí todavía no es posible.',
    },
    belong: {
      leave: 'Salir',
      leaveSure: '¿Seguro? Salir',
      left: 'Has salido de la comunidad.',
      leaveFailed:
        'No se ha podido salir. Si eres su único superadministrador, antes tiene que haber otro.',
    },
    own: {
      switchLabel: 'Cuáles ver',
      allCommunities: 'Todas',
      mineCommunities: 'Tuyas',
      allWorlds: 'Todos',
      mineWorlds: 'Tuyos',
      manage: 'Ajustes',
      yoursMark: 'Tuyo',
      roleFilter: 'Tu papel',
      emptyCommunities: 'Todavía no tienes ninguna comunidad.',
      seeAllCommunities: 'Ver todas',
      openOne: 'Abrir una',
    },
    character: {
      title: 'Tu personaje',
      text: 'Tu ficha del juego de rol.',
      door: 'Abrir la ficha',
    },
  },
  en: {
    overview: {
      hello: 'Hello, {name}',
      helloPlain: 'Your summary',
      intro: 'Who you are here, your role in each community and what you carry.',
      rankTitle: 'Your rank in the city',
      level: 'level {n} of {max}',
      ladder: 'See every rank',
      yours: 'yours',
      rolesTitle: 'Your role in each community',
      roles: { admin: 'You run it', member: 'Member', follow: 'You follow it' },
      rolesEmpty: 'You are not in any community yet.',
      rolesDoor: 'See communities',
      numbersTitle: 'Your numbers',
      cityFigures: "The whole city's figures",
      numbers: {
        communities: 'Communities',
        encounters: 'Encounters joined',
        worlds: 'Worlds',
        balance: 'Balance',
      },
      lootTitle: 'Loot',
      lootEmpty: 'You have not won anything yet. What you win in the game will show here.',
      signedOut: 'Sign in to see your rank, your communities and your numbers.',
    },
    balance: {
      title: 'Your balance',
      lead: "Yours, personal. Each community's is in its panel.",
      tabs: { balance: 'Balance', usage: 'Usage', invoices: 'Invoices' },
      recent: 'Latest movements',
      seeAll: 'See all in “Usage”',
      inviteTitle: 'Invite and earn balance',
      inviteText:
        'Not open yet. When it is, your invitation link and the balance you earned will be here.',
      invoicesTitle: 'Your invoices',
      invoicesEmpty: 'You have not topped up yet.',
      vat: 'VAT {vat}',
      invoiceByMail:
        'The invoice of each top-up reaches you by e-mail when you pay. Downloading it from here is not possible yet.',
      invoicesLimit: 'These are the top-ups among your last 100 movements.',
      billingTitle: 'Billing details',
      billingText:
        'The name, tax number and address on your invoices are asked for at each payment. Keeping them here is not possible yet.',
    },
    settings: {
      intro:
        'How others see you, the look and the language, your notices, your account and what we keep about you.',
      seenAs: 'How you are seen',
      seenAsEmpty: 'No name: you are seen as a shortened address.',
      changeAvatar: 'Change avatar',
      lookTitle: 'Look and language',
      lookText:
        '“System” follows what your device says. When we cannot tell, Numinia opens at night and in English.',
      modeTitle: 'Day or night',
      languageTitle: 'Language',
      noticesTitle: 'Notices',
      noticesText:
        'Today we only notify you in here, on the bell. Choosing what notifies you and getting it by e-mail is not possible yet.',
      accountTitle: 'Your account',
      privacyTitle: 'Privacy',
      download: 'Download my data',
      downloadNote:
        'A file with what this platform keeps about you: your published name, your communities, your worlds, the encounters you joined and your balance movements.',
      deleteTitle: 'Delete my account',
      deleteText:
        'You can stop showing your name above, in the profile. Deleting the whole account from here is not possible yet.',
    },
    belong: {
      leave: 'Leave',
      leaveSure: 'Sure? Leave',
      left: 'You left the community.',
      leaveFailed: 'Could not leave. If you are its only owner, there must be another one first.',
    },
    own: {
      switchLabel: 'Which to see',
      allCommunities: 'All',
      mineCommunities: 'Yours',
      allWorlds: 'All',
      mineWorlds: 'Yours',
      manage: 'Manage',
      yoursMark: 'Yours',
      roleFilter: 'Your role',
      emptyCommunities: 'You have no community yet.',
      seeAllCommunities: 'See all',
      openOne: 'Open one',
    },
    character: {
      title: 'Your character',
      text: 'Your sheet in the role-playing game.',
      door: 'Open the sheet',
    },
  },
  ja: {
    overview: {
      hello: 'こんにちは、{name}',
      helloPlain: 'あなたの概要',
      intro: 'ここでのあなた、各コミュニティでの役割、持っているもの。',
      rankTitle: '都市でのランク',
      level: 'レベル {n} / {max}',
      ladder: 'すべてのランクを見る',
      yours: 'あなた',
      rolesTitle: '各コミュニティでの役割',
      roles: { admin: '運営', member: 'メンバー', follow: 'フォロー中' },
      rolesEmpty: 'まだどのコミュニティにも入っていません。',
      rolesDoor: 'コミュニティを見る',
      numbersTitle: 'あなたの数字',
      cityFigures: '都市全体の数字',
      numbers: {
        communities: 'コミュニティ',
        encounters: '参加予定の集い',
        worlds: 'ワールド',
        balance: '残高',
      },
      lootTitle: '戦利品',
      lootEmpty: 'まだ何も獲得していません。ゲームで得たものはここに表示されます。',
      signedOut: 'ログインすると、ランク、コミュニティ、数字が表示されます。',
    },
    balance: {
      title: 'あなたの残高',
      lead: 'あなた個人の残高です。各コミュニティの残高はそのパネルにあります。',
      tabs: { balance: '残高', usage: '利用状況', invoices: '請求書' },
      recent: '最近の取引',
      seeAll: '「利用状況」ですべて見る',
      inviteTitle: '招待して残高を得る',
      inviteText: 'まだ始まっていません。始まると、招待リンクと得た残高がここに表示されます。',
      invoicesTitle: 'あなたの請求書',
      invoicesEmpty: 'まだチャージしていません。',
      vat: '付加価値税 {vat}',
      invoiceByMail:
        '各チャージの請求書は支払い時にメールで届きます。ここからのダウンロードはまだできません。',
      invoicesLimit: '直近100件の取引に含まれるチャージを表示しています。',
      billingTitle: '請求先情報',
      billingText:
        '請求書の名前、納税者番号、住所は支払いのたびに入力します。ここに保存することはまだできません。',
    },
    settings: {
      intro: '他の人からの見え方、通知、アカウント、保存している情報。',
      seenAs: 'このように表示されます',
      seenAsEmpty: '名前なし：短縮アドレスで表示されます。',
      changeAvatar: 'アバターを変更',
      lookTitle: '外観と言語',
      lookText:
        '「システム」は端末の設定に従います。分からない場合、Numinia は夜モード・英語で開きます。',
      modeTitle: '昼または夜',
      languageTitle: '言語',
      noticesTitle: '通知',
      noticesText:
        '現在、通知はこの中のベルにのみ届きます。通知内容の選択やメールでの受信はまだできません。',
      accountTitle: 'あなたのアカウント',
      privacyTitle: 'プライバシー',
      download: 'データをダウンロード',
      downloadNote:
        'このプラットフォームが保存しているあなたの情報：公開名、コミュニティ、ワールド、参加予定の集い、残高の取引。',
      deleteTitle: 'アカウントを削除',
      deleteText:
        '上のプロフィールで名前の表示をやめることができます。ここからアカウント全体を削除することはまだできません。',
    },
    belong: {
      leave: '退出',
      leaveSure: '本当に退出しますか？',
      left: 'コミュニティを退出しました。',
      leaveFailed: '退出できませんでした。唯一の所有者の場合は、先に別の所有者が必要です。',
    },
    own: {
      switchLabel: '表示する範囲',
      allCommunities: 'すべて',
      mineCommunities: 'あなたの',
      allWorlds: 'すべて',
      mineWorlds: 'あなたの',
      manage: '管理',
      yoursMark: 'あなたの',
      roleFilter: 'あなたの役割',
      emptyCommunities: 'まだコミュニティがありません。',
      seeAllCommunities: 'すべて見る',
      openOne: '開設する',
    },
    character: {
      title: 'あなたのキャラクター',
      text: 'ロールプレイングゲームのシート。',
      door: 'シートを開く',
    },
  },
  ko: {
    overview: {
      hello: '안녕하세요, {name}',
      helloPlain: '내 요약',
      intro: '여기서의 나, 각 커뮤니티에서의 역할, 가지고 있는 것.',
      rankTitle: '도시에서의 등급',
      level: '레벨 {n} / {max}',
      ladder: '모든 등급 보기',
      yours: '내 등급',
      rolesTitle: '각 커뮤니티에서의 역할',
      roles: { admin: '운영 중', member: '구성원', follow: '팔로우 중' },
      rolesEmpty: '아직 어떤 커뮤니티에도 속해 있지 않습니다.',
      rolesDoor: '커뮤니티 보기',
      numbersTitle: '내 숫자',
      cityFigures: '도시 전체의 숫자',
      numbers: {
        communities: '커뮤니티',
        encounters: '참가 신청한 모임',
        worlds: '월드',
        balance: '잔액',
      },
      lootTitle: '전리품',
      lootEmpty: '아직 얻은 것이 없습니다. 게임에서 얻은 것은 여기에 표시됩니다.',
      signedOut: '로그인하면 등급, 커뮤니티, 숫자를 볼 수 있습니다.',
    },
    balance: {
      title: '내 잔액',
      lead: '내 개인 잔액입니다. 각 커뮤니티의 잔액은 해당 패널에 있습니다.',
      tabs: { balance: '잔액', usage: '사용량', invoices: '청구서' },
      recent: '최근 거래',
      seeAll: '「사용량」에서 모두 보기',
      inviteTitle: '초대하고 잔액 받기',
      inviteText: '아직 열리지 않았습니다. 열리면 초대 링크와 받은 잔액이 여기에 표시됩니다.',
      invoicesTitle: '내 청구서',
      invoicesEmpty: '아직 충전한 적이 없습니다.',
      vat: '부가세 {vat}',
      invoiceByMail:
        '각 충전의 청구서는 결제 시 이메일로 전송됩니다. 여기에서 내려받기는 아직 불가능합니다.',
      invoicesLimit: '최근 100건의 거래에 포함된 충전을 표시합니다.',
      billingTitle: '청구 정보',
      billingText:
        '청구서의 이름, 납세자 번호, 주소는 결제할 때마다 입력합니다. 여기에 저장하는 것은 아직 불가능합니다.',
    },
    settings: {
      intro: '다른 사람에게 보이는 모습, 알림, 계정, 보관하는 정보.',
      seenAs: '이렇게 보입니다',
      seenAsEmpty: '이름 없음: 축약된 주소로 보입니다.',
      changeAvatar: '아바타 변경',
      lookTitle: '모양과 언어',
      lookText:
        '「시스템」은 기기의 설정을 따릅니다. 알 수 없으면 Numinia는 야간 모드와 영어로 열립니다.',
      modeTitle: '낮 또는 밤',
      languageTitle: '언어',
      noticesTitle: '알림',
      noticesText:
        '지금은 이 안의 종 아이콘으로만 알려 드립니다. 알림 종류 선택과 이메일 수신은 아직 불가능합니다.',
      accountTitle: '내 계정',
      privacyTitle: '개인정보',
      download: '내 데이터 내려받기',
      downloadNote:
        '이 플랫폼이 보관하는 내 정보: 공개 이름, 커뮤니티, 월드, 참가 신청한 모임, 잔액 거래.',
      deleteTitle: '계정 삭제',
      deleteText:
        '위 프로필에서 이름 표시를 중단할 수 있습니다. 여기에서 계정 전체를 삭제하는 것은 아직 불가능합니다.',
    },
    belong: {
      leave: '나가기',
      leaveSure: '정말 나가시겠습니까?',
      left: '커뮤니티에서 나갔습니다.',
      leaveFailed: '나갈 수 없습니다. 유일한 소유자라면 먼저 다른 소유자가 있어야 합니다.',
    },
    own: {
      switchLabel: '표시 범위',
      allCommunities: '전체',
      mineCommunities: '내 것',
      allWorlds: '전체',
      mineWorlds: '내 것',
      manage: '관리',
      yoursMark: '내 것',
      roleFilter: '내 역할',
      emptyCommunities: '아직 커뮤니티가 없습니다.',
      seeAllCommunities: '전체 보기',
      openOne: '새로 열기',
    },
    character: { title: '내 캐릭터', text: '롤플레잉 게임의 시트.', door: '시트 열기' },
  },
  'pt-br': {
    overview: {
      hello: 'Olá, {name}',
      helloPlain: 'Seu resumo',
      intro: 'Quem você é aqui, seu papel em cada comunidade e o que você carrega.',
      rankTitle: 'Seu rank na cidade',
      level: 'nível {n} de {max}',
      ladder: 'Ver todos os ranks',
      yours: 'o seu',
      rolesTitle: 'Seu papel em cada comunidade',
      roles: { admin: 'Você conduz', member: 'Membro', follow: 'Você segue' },
      rolesEmpty: 'Você ainda não está em nenhuma comunidade.',
      rolesDoor: 'Ver comunidades',
      numbersTitle: 'Seus números',
      cityFigures: 'Os números de toda a cidade',
      numbers: {
        communities: 'Comunidades',
        encounters: 'Encontros confirmados',
        worlds: 'Mundos',
        balance: 'Saldo',
      },
      lootTitle: 'Espólio',
      lootEmpty: 'Você ainda não ganhou nada. O que ganhar no jogo aparecerá aqui.',
      signedOut: 'Entre para ver seu rank, suas comunidades e seus números.',
    },
    balance: {
      title: 'Seu saldo',
      lead: 'O seu, pessoal. O de cada comunidade está no painel dela.',
      tabs: { balance: 'Saldo', usage: 'Consumo', invoices: 'Faturas' },
      recent: 'Últimos movimentos',
      seeAll: 'Ver todos em “Consumo”',
      inviteTitle: 'Convide e ganhe saldo',
      inviteText:
        'Ainda não está aberto. Quando estiver, aqui ficarão seu link de convite e o saldo que vocês ganharam.',
      invoicesTitle: 'Suas faturas',
      invoicesEmpty: 'Você ainda não fez nenhuma recarga.',
      vat: 'IVA {vat}',
      invoiceByMail:
        'A fatura de cada recarga chega por e-mail ao pagar. Baixá-la daqui ainda não é possível.',
      invoicesLimit: 'Aparecem as recargas que estão entre seus últimos 100 movimentos.',
      billingTitle: 'Dados de faturamento',
      billingText:
        'O nome, o número fiscal e o endereço das suas faturas são pedidos a cada pagamento. Guardá-los aqui ainda não é possível.',
    },
    settings: {
      intro: 'Como veem você, seus avisos, sua conta e o que guardamos sobre você.',
      seenAs: 'É assim que veem você',
      seenAsEmpty: 'Sem nome: veem você como um endereço abreviado.',
      changeAvatar: 'Trocar avatar',
      lookTitle: 'Aparência e idioma',
      lookText:
        '«Sistema» segue o que o seu dispositivo diz. Se não soubermos, Numinia abre no modo noite e em inglês.',
      modeTitle: 'Dia ou noite',
      languageTitle: 'Idioma',
      noticesTitle: 'Avisos',
      noticesText:
        'Hoje avisamos você só aqui dentro, no sino. Escolher o que avisa e receber por e-mail ainda não é possível.',
      accountTitle: 'Sua conta',
      privacyTitle: 'Privacidade',
      download: 'Baixar meus dados',
      downloadNote:
        'Um arquivo com o que esta plataforma guarda sobre você: seu nome publicado, suas comunidades, seus mundos, os encontros confirmados e os movimentos do saldo.',
      deleteTitle: 'Excluir minha conta',
      deleteText:
        'Você pode deixar de mostrar seu nome acima, no perfil. Excluir a conta inteira daqui ainda não é possível.',
    },
    belong: {
      leave: 'Sair',
      leaveSure: 'Tem certeza? Sair',
      left: 'Você saiu da comunidade.',
      leaveFailed: 'Não foi possível sair. Se você é o único titular, antes precisa haver outro.',
    },
    own: {
      switchLabel: 'Quais ver',
      allCommunities: 'Todas',
      mineCommunities: 'Suas',
      allWorlds: 'Todos',
      mineWorlds: 'Seus',
      manage: 'Gerenciar',
      yoursMark: 'Seu',
      roleFilter: 'Seu papel',
      emptyCommunities: 'Você ainda não tem nenhuma comunidade.',
      seeAllCommunities: 'Ver todas',
      openOne: 'Abrir uma',
    },
    character: {
      title: 'Seu personagem',
      text: 'Sua ficha do jogo de RPG.',
      door: 'Abrir a ficha',
    },
  },
};
