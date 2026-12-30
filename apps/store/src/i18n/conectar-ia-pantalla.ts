/**
 * «Conectar una IA» (/conectar-ia/): the words of its screens, in the five UI languages. The
 * refusals, and the choice between a new AI and one already connected, stay in conectar-ia.ts.
 */
import type { SupportedLocale } from '@numinia/domain';

export interface ConectarIaPantallaMessages {
  /** Opened by hand: the address to paste. */
  readonly guideTitle: string;
  readonly guidePhrase: string;
  readonly copy: string;
  readonly copied: string;
  readonly back: string;
  /** An AI asks. */
  readonly title: string;
  readonly phrase: string;
  readonly phraseOut: string;
  readonly phraseNone: string;
  readonly who: string;
  readonly returns: string;
  readonly which: string;
  readonly communityKind: string;
  readonly yours: string;
  readonly asHouse: string;
  readonly choose: string;
  readonly chosen: string;
  readonly name: string;
  readonly role: string;
  readonly can: string;
  readonly canText: string;
  /** The chosen role does not let it in. */
  readonly canNotText: string;
  /** The till did not say what the roles give. */
  readonly canIfText: string;
  readonly doneNoEntryTitle: string;
  readonly doneNoEntryPhrase: string;
  /** The link to its page. */
  readonly sheet: string;
  readonly cannot: string;
  readonly cannotText: string;
  readonly hear: string;
  readonly hearText: string;
  readonly answer: string;
  readonly answerHouse: string;
  readonly cancel: string;
  readonly signIn: string;
  readonly noneText: string;
  readonly close: string;
  readonly communities: string;
  /** Connected. */
  readonly doneTitle: string;
  readonly donePhrase: string;
  readonly aiKind: string;
  readonly active: string;
  /** `{role}` and `{hear}`: what was granted, on its card. */
  readonly doneText: string;
  readonly members: string;
  readonly returnToAi: string;
  /** The link is not whole. */
  readonly badTitle: string;
  readonly badPhrase: string;
  /** Not allowed. */
  readonly deniedTitle: string;
  readonly deniedPhrase: string;
}

export const CONECTAR_IA_PANTALLA_UI: Readonly<
  Record<SupportedLocale, ConectarIaPantallaMessages>
> = {
  es: {
    guideTitle: 'Conecta tu IA a Numinia',
    guidePhrase: 'Pega esta dirección en tu IA. Ella te traerá aquí para darle permiso.',
    copy: 'Copiar',
    copied: 'Copiada',
    back: 'Volver',
    title: 'Conectar tu IA',
    phrase: 'Elige dónde entra. Lo demás ya viene puesto.',
    phraseOut: 'Tu IA pide entrar en Numinia. Entra tú primero para darle permiso.',
    phraseNone: 'No llevas ninguna comunidad donde pueda entrar.',
    who: 'Quién lo pide',
    returns: 'Al terminar vuelves allí.',
    which: '¿En qué comunidad entra?',
    communityKind: 'Comunidad',
    yours: 'La llevas tú',
    asHouse: 'Como la casa',
    choose: 'Elegir',
    chosen: 'Elegida',
    name: 'Nombre de la IA',
    role: 'Papel',
    can: 'Podrá',
    canText:
      'Entrar en los mundos de la comunidad, moverse y hablar. Construir, solo si su papel lo permite.',
    canNotText: 'Con este papel no puede entrar en los mundos. Elige un papel que lo permita.',
    canIfText:
      'Entrar en los mundos de la comunidad, moverse y hablar, solo si su papel lo permite.',
    doneNoEntryTitle: 'Tu IA está conectada',
    doneNoEntryPhrase: 'Sale en Miembros. Con su papel no puede entrar en los mundos.',
    sheet: 'Ver su ficha',
    cannot: 'No podrá',
    cannotText:
      'Gastar saldo, encender o apagar mundos, ver datos de personas, cambiar papeles ni actuar fuera de esta comunidad.',
    hear: 'Oír lo que se habla cerca',
    hearText: 'Si lo activas, la empresa de tu IA recibe lo que lea del chat cercano.',
    answer: 'Tú respondes de esta IA. Se desconecta en su ficha.',
    answerHouse: 'La casa responde de esta IA. Se desconecta en su ficha.',
    cancel: 'Cancelar',
    signIn: 'Entrar',
    noneText: 'Pídeselo a quien lleva la tuya: puede conectarla desde Miembros.',
    close: 'Cerrar',
    communities: 'Ver comunidades',
    doneTitle: 'Tu IA ya está dentro',
    donePhrase: 'Esta es su carta. Sale en Miembros, con las personas.',
    aiKind: 'Agente de IA',
    active: 'Activo',
    doneText: 'Papel: {role}. Oír lo que se habla cerca: {hear}.',
    members: 'Ver Miembros',
    returnToAi: 'Volver a tu IA',
    badTitle: 'Este enlace no sirve',
    badPhrase: 'Vuelve a tu IA y pide conectar otra vez.',
    deniedTitle: 'No se ha conectado nada',
    deniedPhrase: 'Puedes cerrar esta pestaña.',
  },
  en: {
    guideTitle: 'Connect your AI to Numinia',
    guidePhrase: 'Paste this address in your AI. It will bring you here to give it permission.',
    copy: 'Copy',
    copied: 'Copied',
    back: 'Back',
    title: 'Connect your AI',
    phrase: 'Choose where it enters. The rest is already set.',
    phraseOut: 'Your AI asks to enter Numinia. Sign in first to give it permission.',
    phraseNone: 'You do not run any community it could enter.',
    who: 'Who is asking',
    returns: 'When you finish you go back there.',
    which: 'Which community does it enter?',
    communityKind: 'Community',
    yours: 'You run it',
    asHouse: 'As the house',
    choose: 'Choose',
    chosen: 'Chosen',
    name: 'Name of the AI',
    role: 'Role',
    can: 'It can',
    canText: 'Enter the community’s worlds, move and talk. Build, only if its role allows it.',
    canNotText: 'With this role it cannot enter the worlds. Choose a role that allows it.',
    canIfText: 'Enter the community’s worlds, move and talk, only if its role allows it.',
    doneNoEntryTitle: 'Your AI is connected',
    doneNoEntryPhrase: 'It shows in Members. With its role it cannot enter the worlds.',
    sheet: 'See its page',
    cannot: 'It cannot',
    cannotText:
      'Spend balance, switch worlds on or off, see people’s data, change roles or act outside this community.',
    hear: 'Hear what is said nearby',
    hearText: 'If you turn it on, the company behind your AI receives what it reads nearby.',
    answer: 'You answer for this AI. It is disconnected on its own page.',
    answerHouse: 'The house answers for this AI. It is disconnected on its own page.',
    cancel: 'Cancel',
    signIn: 'Sign in',
    noneText: 'Ask whoever runs yours: they can connect it from Members.',
    close: 'Close',
    communities: 'See communities',
    doneTitle: 'Your AI is in',
    donePhrase: 'This is its card. It shows in Members, with the people.',
    aiKind: 'AI agent',
    active: 'Active',
    doneText: 'Role: {role}. Hear what is said nearby: {hear}.',
    members: 'See Members',
    returnToAi: 'Back to your AI',
    badTitle: 'This link does not work',
    badPhrase: 'Go back to your AI and ask to connect again.',
    deniedTitle: 'Nothing was connected',
    deniedPhrase: 'You can close this tab.',
  },
  ja: {
    guideTitle: 'AIをヌミニアに接続',
    guidePhrase: 'このアドレスをAIに貼り付けてください。許可を与えるため、AIがここへ案内します。',
    copy: 'コピー',
    copied: 'コピーしました',
    back: '戻る',
    title: 'AIを接続',
    phrase: '入る場所を選んでください。ほかは設定済みです。',
    phraseOut: 'あなたのAIがヌミニアに入りたがっています。許可するには、先にログインしてください。',
    phraseNone: 'AIが入れるコミュニティを運営していません。',
    who: '依頼元',
    returns: '終わるとそこへ戻ります。',
    which: 'どのコミュニティに入りますか？',
    communityKind: 'コミュニティ',
    yours: 'あなたが運営',
    asHouse: '運営元として',
    choose: '選ぶ',
    chosen: '選択中',
    name: 'AIの名前',
    role: '役割',
    can: 'できること',
    canText: 'コミュニティのワールドに入り、動き、話すこと。建設は、役割が許す場合だけです。',
    canNotText: 'この役割ではワールドに入れません。入れる役割を選んでください。',
    canIfText: 'コミュニティのワールドに入り、動き、話すこと。役割が許す場合だけです。',
    doneNoEntryTitle: 'AIを接続しました',
    doneNoEntryPhrase: 'メンバーのページに表示されます。この役割ではワールドに入れません。',
    sheet: 'AIのページを見る',
    cannot: 'できないこと',
    cannotText:
      '残高を使うこと、ワールドの起動や停止、個人データの閲覧、役割の変更、このコミュニティの外での行動。',
    hear: '近くの会話を聞く',
    hearText: 'オンにすると、AIが読んだ近くのチャットがAIの提供会社に届きます。',
    answer: 'このAIの責任はあなたが負います。接続はAIのページで解除できます。',
    answerHouse: 'このAIの責任は運営元が負います。接続はAIのページで解除できます。',
    cancel: 'キャンセル',
    signIn: 'ログイン',
    noneText: 'あなたのコミュニティの運営者に頼んでください。メンバーのページから接続できます。',
    close: '閉じる',
    communities: 'コミュニティを見る',
    doneTitle: 'AIが入りました',
    donePhrase: 'これがAIのカードです。メンバーのページに、人と一緒に表示されます。',
    aiKind: 'AIエージェント',
    active: '有効',
    doneText: '役割：{role}。近くの会話を聞く：{hear}。',
    members: 'メンバーを見る',
    returnToAi: 'AIに戻る',
    badTitle: 'このリンクは使えません',
    badPhrase: 'AIに戻って、もう一度接続を頼んでください。',
    deniedTitle: '何も接続されていません',
    deniedPhrase: 'このタブを閉じてかまいません。',
  },
  ko: {
    guideTitle: 'AI를 누미니아에 연결하기',
    guidePhrase: '이 주소를 AI에 붙여 넣으세요. 권한을 줄 수 있도록 AI가 여기로 안내합니다.',
    copy: '복사',
    copied: '복사됨',
    back: '돌아가기',
    title: 'AI 연결하기',
    phrase: '들어갈 곳을 고르세요. 나머지는 이미 정해져 있습니다.',
    phraseOut: 'AI가 누미니아에 들어오려고 합니다. 권한을 주려면 먼저 로그인하세요.',
    phraseNone: 'AI가 들어갈 수 있는 커뮤니티를 운영하고 있지 않습니다.',
    who: '요청한 곳',
    returns: '끝나면 그곳으로 돌아갑니다.',
    which: '어느 커뮤니티에 들어가나요?',
    communityKind: '커뮤니티',
    yours: '내가 운영함',
    asHouse: '운영사 자격',
    choose: '선택',
    chosen: '선택됨',
    name: 'AI 이름',
    role: '역할',
    can: '할 수 있는 일',
    canText: '커뮤니티의 월드에 들어가고, 움직이고, 말하기. 짓기는 역할이 허용할 때만 가능합니다.',
    canNotText: '이 역할로는 월드에 들어갈 수 없습니다. 들어갈 수 있는 역할을 고르세요.',
    canIfText: '커뮤니티의 월드에 들어가고, 움직이고, 말하기. 역할이 허용할 때만 가능합니다.',
    doneNoEntryTitle: 'AI가 연결되었습니다',
    doneNoEntryPhrase: '멤버 페이지에 나옵니다. 이 역할로는 월드에 들어갈 수 없습니다.',
    sheet: 'AI 페이지 보기',
    cannot: '할 수 없는 일',
    cannotText:
      '잔액 쓰기, 월드 켜고 끄기, 사람들의 데이터 보기, 역할 바꾸기, 이 커뮤니티 밖에서 활동하기.',
    hear: '가까이에서 하는 말 듣기',
    hearText: '켜면 AI가 읽은 주변 채팅이 AI를 제공하는 회사에 전달됩니다.',
    answer: '이 AI의 책임은 당신에게 있습니다. 연결은 AI의 페이지에서 끊을 수 있습니다.',
    answerHouse: '이 AI의 책임은 운영사에 있습니다. 연결은 AI의 페이지에서 끊을 수 있습니다.',
    cancel: '취소',
    signIn: '로그인',
    noneText: '커뮤니티 운영자에게 부탁하세요. 멤버 페이지에서 연결할 수 있습니다.',
    close: '닫기',
    communities: '커뮤니티 보기',
    doneTitle: 'AI가 들어왔습니다',
    donePhrase: 'AI의 카드입니다. 멤버 페이지에 사람들과 함께 나옵니다.',
    aiKind: 'AI 에이전트',
    active: '활성',
    doneText: '역할: {role}. 가까이에서 하는 말 듣기: {hear}.',
    members: '멤버 보기',
    returnToAi: 'AI로 돌아가기',
    badTitle: '이 링크는 쓸 수 없습니다',
    badPhrase: 'AI로 돌아가 다시 연결을 요청하세요.',
    deniedTitle: '아무것도 연결되지 않았습니다',
    deniedPhrase: '이 탭을 닫아도 됩니다.',
  },
  'pt-br': {
    guideTitle: 'Conecte sua IA a Numinia',
    guidePhrase: 'Cole este endereço na sua IA. Ela trará você aqui para dar permissão.',
    copy: 'Copiar',
    copied: 'Copiado',
    back: 'Voltar',
    title: 'Conectar sua IA',
    phrase: 'Escolha onde ela entra. O resto já vem pronto.',
    phraseOut: 'Sua IA pede para entrar em Numinia. Entre você primeiro para dar permissão.',
    phraseNone: 'Você não administra nenhuma comunidade onde ela possa entrar.',
    who: 'Quem pede',
    returns: 'Ao terminar, você volta para lá.',
    which: 'Em qual comunidade ela entra?',
    communityKind: 'Comunidade',
    yours: 'Você administra',
    asHouse: 'Como a casa',
    choose: 'Escolher',
    chosen: 'Escolhida',
    name: 'Nome da IA',
    role: 'Papel',
    can: 'Poderá',
    canText:
      'Entrar nos mundos da comunidade, mover-se e falar. Construir, só se o papel dela permitir.',
    canNotText: 'Com este papel ela não pode entrar nos mundos. Escolha um papel que permita.',
    canIfText: 'Entrar nos mundos da comunidade, mover-se e falar, só se o papel dela permitir.',
    doneNoEntryTitle: 'Sua IA está conectada',
    doneNoEntryPhrase: 'Aparece em Membros. Com o papel dela, não pode entrar nos mundos.',
    sheet: 'Ver a ficha dela',
    cannot: 'Não poderá',
    cannotText:
      'Gastar saldo, ligar ou desligar mundos, ver dados de pessoas, mudar papéis nem agir fora desta comunidade.',
    hear: 'Ouvir o que se fala por perto',
    hearText: 'Se você ativar, a empresa da sua IA recebe o que ela ler do chat próximo.',
    answer: 'Você responde por esta IA. Ela é desconectada na própria ficha.',
    answerHouse: 'A casa responde por esta IA. Ela é desconectada na própria ficha.',
    cancel: 'Cancelar',
    signIn: 'Entrar',
    noneText: 'Peça a quem administra a sua: essa pessoa pode conectá-la em Membros.',
    close: 'Fechar',
    communities: 'Ver comunidades',
    doneTitle: 'Sua IA já está dentro',
    donePhrase: 'Esta é a carta dela. Aparece em Membros, com as pessoas.',
    aiKind: 'Agente de IA',
    active: 'Ativo',
    doneText: 'Papel: {role}. Ouvir o que se fala por perto: {hear}.',
    members: 'Ver Membros',
    returnToAi: 'Voltar para sua IA',
    badTitle: 'Este link não serve',
    badPhrase: 'Volte para sua IA e peça para conectar de novo.',
    deniedTitle: 'Nada foi conectado',
    deniedPhrase: 'Você pode fechar esta aba.',
  },
};
