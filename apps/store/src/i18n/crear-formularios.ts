/** The words of the three «create» screens (a gathering, a world, a community), in five locales. */
import type { SupportedLocale } from '@numinia/domain';

export interface CreateEncounterMessages {
  readonly title: string;
  readonly question: string;
  readonly start: string;
  readonly hearing: string;
  readonly review: string;
  readonly story: string;
  readonly name: string;
  readonly repeats: string;
  readonly repeatsNo: string;
  readonly where: string;
  /** `{w}` the world's name. */
  readonly inWorld: string;
  readonly place: string;
  readonly ends: string;
  readonly submit: string;
  readonly accept: string;
  readonly draft: string;
  readonly canAdd: string;
  readonly adds: readonly string[];
  readonly back: string;
  readonly later: string;
  readonly noneLead: string;
  readonly seeCommunities: string;
  readonly doorLead: string;
  readonly cancel: string;
}

/** /crear/encuentro/. */
export const CREATE_ENCOUNTER_UI: Readonly<Record<SupportedLocale, CreateEncounterMessages>> = {
  es: {
    title: 'Crear encuentro',
    question: '¿Qué encuentro quieres convocar? Cuéntamelo: qué es, cuándo y dónde.',
    start: 'Cuéntalo o escríbelo. Lo demás se puede añadir después.',
    hearing: 'Di qué es, cuándo y dónde. Con eso basta.',
    review: 'Revisa lo que he entendido.',
    story: 'De qué va',
    name: 'Nombre',
    repeats: 'Se repite',
    repeatsNo: 'No',
    where: 'Dónde',
    inWorld: 'En Numinia · {w}',
    place: 'Dirección o enlace',
    ends: 'Decir cuándo acaba',
    submit: 'Ver cómo queda',
    accept: 'Aceptar y ver cómo queda',
    draft: 'Borrador · solo lo ves tú hasta que lo publiques.',
    canAdd: 'Puedes añadir',
    adds: [
      'Otra fecha',
      'Sitio en persona',
      'Cartel',
      'Ponentes',
      'Entradas',
      'Patrocinadores',
      'Otras comunidades',
    ],
    back: 'Atrás',
    later: 'Seguir después',
    noneLead:
      'Todavía no puedes convocar en ninguna comunidad. Los encuentros los publica quien tiene ese permiso en su comunidad.',
    seeCommunities: 'Ver comunidades',
    doorLead: 'Entra para convocar en tu comunidad.',
    cancel: 'Cancelar',
  },
  en: {
    title: 'Create a gathering',
    question: 'What gathering do you want to call? Tell me what it is, when and where.',
    start: 'Tell it or type it. The rest can be added later.',
    hearing: 'Say what it is, when and where. That is enough.',
    review: 'Check what I understood.',
    story: 'What it is about',
    name: 'Name',
    repeats: 'Repeats',
    repeatsNo: 'No',
    where: 'Where',
    inWorld: 'In Numinia · {w}',
    place: 'Address or link',
    ends: 'Say when it ends',
    submit: 'See how it looks',
    accept: 'Accept and see how it looks',
    draft: 'Draft · only you see it until you publish it.',
    canAdd: 'You can add',
    adds: [
      'Another date',
      'A place in person',
      'Poster',
      'Speakers',
      'Tickets',
      'Sponsors',
      'Other communities',
    ],
    back: 'Back',
    later: 'Continue later',
    noneLead:
      'You cannot call a gathering in any community yet. Gatherings are published by whoever has that permission in their community.',
    seeCommunities: 'See communities',
    doorLead: 'Sign in to call a gathering in your community.',
    cancel: 'Cancel',
  },
  ja: {
    title: '集まりを作成',
    question: 'どんな集まりを開きますか？内容、日時、場所を教えてください。',
    start: '話すか入力してください。残りは後から追加できます。',
    hearing: '内容、日時、場所を話してください。それで十分です。',
    review: '読み取った内容を確認してください。',
    story: '内容',
    name: '名前',
    repeats: '繰り返し',
    repeatsNo: 'なし',
    where: '場所',
    inWorld: 'Numiniaで · {w}',
    place: '住所またはリンク',
    ends: '終了日時を入れる',
    submit: '仕上がりを見る',
    accept: '承認して仕上がりを見る',
    draft: '下書き · 公開するまで自分だけに表示されます。',
    canAdd: '追加できるもの',
    adds: [
      '別の日付',
      '対面の場所',
      'ポスター',
      '登壇者',
      'チケット',
      'スポンサー',
      'ほかのコミュニティ',
    ],
    back: '戻る',
    later: '後で続ける',
    noneLead:
      'まだどのコミュニティでも集まりを開けません。集まりは、コミュニティでその権限を持つ人が公開します。',
    seeCommunities: 'コミュニティを見る',
    doorLead: 'ログインして、あなたのコミュニティで集まりを開きましょう。',
    cancel: 'キャンセル',
  },
  ko: {
    title: '모임 만들기',
    question: '어떤 모임을 열고 싶나요? 무엇인지, 언제, 어디서인지 알려 주세요.',
    start: '말하거나 입력하세요. 나머지는 나중에 추가할 수 있습니다.',
    hearing: '무엇인지, 언제, 어디서인지 말하세요. 그걸로 충분합니다.',
    review: '이해한 내용을 확인하세요.',
    story: '내용',
    name: '이름',
    repeats: '반복',
    repeatsNo: '안 함',
    where: '장소',
    inWorld: 'Numinia에서 · {w}',
    place: '주소 또는 링크',
    ends: '끝나는 때 입력',
    submit: '어떻게 보이는지 보기',
    accept: '수락하고 결과 보기',
    draft: '초안 · 게시할 때까지 나만 볼 수 있습니다.',
    canAdd: '추가할 수 있는 것',
    adds: ['다른 날짜', '대면 장소', '포스터', '연사', '입장권', '후원사', '다른 커뮤니티'],
    back: '뒤로',
    later: '나중에 계속',
    noneLead:
      '아직 어떤 커뮤니티에서도 모임을 열 수 없습니다. 모임은 커뮤니티에서 그 권한이 있는 사람이 게시합니다.',
    seeCommunities: '커뮤니티 보기',
    doorLead: '로그인하고 내 커뮤니티에서 모임을 여세요.',
    cancel: '취소',
  },
  'pt-br': {
    title: 'Criar encontro',
    question: 'Que encontro você quer convocar? Conte o que é, quando e onde.',
    start: 'Conte ou escreva. O resto pode ser acrescentado depois.',
    hearing: 'Diga o que é, quando e onde. Isso basta.',
    review: 'Confira o que entendi.',
    story: 'Sobre o quê',
    name: 'Nome',
    repeats: 'Repete',
    repeatsNo: 'Não',
    where: 'Onde',
    inWorld: 'Em Numinia · {w}',
    place: 'Endereço ou link',
    ends: 'Dizer quando acaba',
    submit: 'Ver como fica',
    accept: 'Aceitar e ver como fica',
    draft: 'Rascunho · só você vê até publicar.',
    canAdd: 'Você pode acrescentar',
    adds: [
      'Outra data',
      'Lugar presencial',
      'Cartaz',
      'Palestrantes',
      'Ingressos',
      'Patrocinadores',
      'Outras comunidades',
    ],
    back: 'Voltar',
    later: 'Continuar depois',
    noneLead:
      'Você ainda não pode convocar em nenhuma comunidade. Os encontros são publicados por quem tem essa permissão na comunidade.',
    seeCommunities: 'Ver comunidades',
    doorLead: 'Entre para convocar na sua comunidade.',
    cancel: 'Cancelar',
  },
};

export interface CreateWorldMessages {
  readonly title: string;
  readonly question: string;
  readonly start: string;
  readonly hearing: string;
  readonly review: string;
  readonly story: string;
  readonly name: string;
  readonly whose: string;
  readonly you: string;
  readonly youText: string;
  readonly person: string;
  readonly community: string;
  readonly youLead: string;
  readonly houseLead: string;
  readonly balance: string;
  readonly choose: string;
  readonly chosen: string;
  readonly other: string;
  readonly pickOne: string;
  readonly technical: string;
  readonly doneTitle: string;
  readonly doneLead: string;
  readonly world: string;
  readonly private: string;
  readonly ordered: string;
  readonly toWorlds: string;
  readonly enter: string;
  /** `{o}` the owner's name. */
  readonly homeFailed: string;
  readonly nameFailed: string;
  readonly lineFailed: string;
  readonly noneLead: string;
  readonly leadLead: string;
  readonly doorLead: string;
  readonly own: string;
  readonly ownText: string;
  readonly toCreate: string;
  readonly doorText: string;
  /** `{b}` the balance. */
  readonly withBalance: string;
  readonly noBalance: string;
  readonly createMine: string;
  readonly addBalance: string;
  readonly seeWorlds: string;
  readonly manage: string;
}

/** /lap/admin/worlds/. */
export const CREATE_WORLD_UI: Readonly<Record<SupportedLocale, CreateWorldMessages>> = {
  es: {
    title: 'Crear mundo',
    question: '¿Qué mundo quieres crear? Cuéntame qué sitio es y para qué.',
    start: 'Cuéntalo o escríbelo. Lo demás se puede cambiar después.',
    hearing: 'Di qué sitio es y de quién. Con eso basta.',
    review: 'Revisa lo que he entendido.',
    story: 'Frase',
    name: 'Nombre',
    whose: '¿De quién será?',
    you: 'Tú',
    youText: 'Un mundo solo tuyo.',
    person: 'Persona',
    community: 'Comunidad',
    youLead: 'La llevas tú.',
    houseLead: 'La gestionas como Oráculo.',
    balance: 'Saldo',
    choose: 'Elegir',
    chosen: 'Elegida',
    other: 'Todas las comunidades',
    pickOne: 'Elige una comunidad',
    technical: 'Dirección, servidor y motor',
    doneTitle: 'Ya tienes tu mundo',
    doneLead: 'Esta es su carta.',
    world: 'Mundo',
    private: 'Privado',
    ordered: 'En camino',
    toWorlds: 'Ir a Mundos',
    enter: 'Encender y entrar',
    homeFailed:
      'El mundo está creado, pero no se ha podido poner a nombre de {o}. Hazlo desde Mundos.',
    nameFailed: 'El nombre no se ha guardado. Cámbialo desde Mundos.',
    lineFailed:
      'La frase no se ha guardado todavía. Escríbela en la ficha del mundo cuando esté listo.',
    noneLead: 'No llevas ninguna comunidad, pero puedes tener el tuyo.',
    leadLead:
      'Hoy los mundos de las comunidades los crean los Oráculos. También podrás tener el tuyo.',
    doorLead: 'Entra y crea tu propio mundo.',
    own: 'Tu propio mundo',
    ownText: 'Solo tuyo: tú decides quién entra.',
    toCreate: 'Por crear',
    doorText: 'Un espacio 3D tuyo, para enseñar, jugar o reunirte.',
    withBalance: 'Será solo tuyo y tú decides quién entra. Tienes saldo: {b}',
    noBalance: 'Será solo tuyo y tú decides quién entra. Para empezar necesitas saldo.',
    createMine: 'Crear mi mundo',
    addBalance: 'Añadir saldo',
    seeWorlds: 'Ver mundos',
    manage: 'Gestionar los mundos',
  },
  en: {
    title: 'Create a world',
    question: 'What world do you want to create? Tell me what place it is and what for.',
    start: 'Tell it or type it. The rest can be changed later.',
    hearing: 'Say what place it is and whose. That is enough.',
    review: 'Check what I understood.',
    story: 'Line',
    name: 'Name',
    whose: 'Whose will it be?',
    you: 'You',
    youText: 'A world of your own.',
    person: 'Person',
    community: 'Community',
    youLead: 'You run it.',
    houseLead: 'You manage it as an Oracle.',
    balance: 'Balance',
    choose: 'Choose',
    chosen: 'Chosen',
    other: 'All communities',
    pickOne: 'Choose a community',
    technical: 'Address, server and engine',
    doneTitle: 'Your world is here',
    doneLead: 'This is its card.',
    world: 'World',
    private: 'Private',
    ordered: 'On its way',
    toWorlds: 'Go to Worlds',
    enter: 'Turn on and enter',
    homeFailed: 'The world is created, but it could not be placed with {o}. Do it from Worlds.',
    nameFailed: 'The name was not saved. Change it from Worlds.',
    lineFailed: 'The line is not saved yet. Write it on the world’s page once it is ready.',
    noneLead: 'You do not run a community, but you can have your own.',
    leadLead:
      'Today the Oracles create the worlds of communities. You will be able to have your own too.',
    doorLead: 'Sign in and create your own world.',
    own: 'Your own world',
    ownText: 'Only yours: you decide who comes in.',
    toCreate: 'To create',
    doorText: 'A 3D space of yours, to show, play or meet.',
    withBalance: 'It will be only yours and you decide who comes in. Your balance: {b}',
    noBalance: 'It will be only yours and you decide who comes in. You need balance to start.',
    createMine: 'Create my world',
    addBalance: 'Add balance',
    seeWorlds: 'See worlds',
    manage: 'Manage the worlds',
  },
  ja: {
    title: 'ワールドを作成',
    question: 'どんなワールドを作りますか？どんな場所で、何のためか教えてください。',
    start: '話すか入力してください。残りは後から変更できます。',
    hearing: 'どんな場所で、誰のものか話してください。それで十分です。',
    review: '読み取った内容を確認してください。',
    story: 'ひとこと',
    name: '名前',
    whose: '誰のものにしますか？',
    you: 'あなた',
    youText: 'あなただけのワールド。',
    person: '個人',
    community: 'コミュニティ',
    youLead: 'あなたが運営しています。',
    houseLead: 'オラクルとして管理しています。',
    balance: '残高',
    choose: '選ぶ',
    chosen: '選択済み',
    other: 'すべてのコミュニティ',
    pickOne: 'コミュニティを選んでください',
    technical: 'アドレス、サーバー、エンジン',
    doneTitle: 'ワールドができました',
    doneLead: 'これがそのカードです。',
    world: 'ワールド',
    private: '非公開',
    ordered: '準備中',
    toWorlds: 'ワールド一覧へ',
    enter: '起動して入る',
    homeFailed:
      'ワールドは作成されましたが、{o}のものにできませんでした。ワールド一覧から設定してください。',
    nameFailed: '名前を保存できませんでした。ワールド一覧から変更してください。',
    lineFailed:
      'ひとことはまだ保存されていません。準備ができたらワールドのページに書いてください。',
    noneLead: 'コミュニティを運営していなくても、自分のワールドを持てます。',
    leadLead:
      '現在、コミュニティのワールドはオラクルが作成します。自分のワールドも持てるようになります。',
    doorLead: 'ログインして自分のワールドを作りましょう。',
    own: '自分のワールド',
    ownText: 'あなただけのもの、誰が入れるかはあなたが決めます。',
    toCreate: '未作成',
    doorText: '見せる、遊ぶ、集まるための、あなたの3D空間。',
    withBalance: 'あなただけのもので、誰が入れるかはあなたが決めます。残高：{b}',
    noBalance: 'あなただけのもので、誰が入れるかはあなたが決めます。始めるには残高が必要です。',
    createMine: '自分のワールドを作成',
    addBalance: '残高を追加',
    seeWorlds: 'ワールドを見る',
    manage: 'ワールドを管理',
  },
  ko: {
    title: '월드 만들기',
    question: '어떤 월드를 만들고 싶나요? 어떤 곳이고 무엇을 위한 곳인지 알려 주세요.',
    start: '말하거나 입력하세요. 나머지는 나중에 바꿀 수 있습니다.',
    hearing: '어떤 곳이고 누구의 것인지 말하세요. 그걸로 충분합니다.',
    review: '이해한 내용을 확인하세요.',
    story: '한 줄 소개',
    name: '이름',
    whose: '누구의 것이 될까요?',
    you: '나',
    youText: '나만의 월드.',
    person: '개인',
    community: '커뮤니티',
    youLead: '내가 운영합니다.',
    houseLead: '오라클로서 관리합니다.',
    balance: '잔액',
    choose: '선택',
    chosen: '선택됨',
    other: '모든 커뮤니티',
    pickOne: '커뮤니티를 선택하세요',
    technical: '주소, 서버, 엔진',
    doneTitle: '월드가 생겼습니다',
    doneLead: '이것이 월드의 카드입니다.',
    world: '월드',
    private: '비공개',
    ordered: '준비 중',
    toWorlds: '월드로 가기',
    enter: '켜고 들어가기',
    homeFailed: '월드는 만들어졌지만 {o}의 것으로 지정하지 못했습니다. 월드에서 지정하세요.',
    nameFailed: '이름이 저장되지 않았습니다. 월드에서 바꾸세요.',
    lineFailed: '한 줄 소개는 아직 저장되지 않았습니다. 준비되면 월드 페이지에 적으세요.',
    noneLead: '커뮤니티를 운영하지 않아도 나만의 월드를 가질 수 있습니다.',
    leadLead: '지금은 오라클이 커뮤니티의 월드를 만듭니다. 나만의 월드도 가질 수 있게 됩니다.',
    doorLead: '로그인하고 나만의 월드를 만드세요.',
    own: '나만의 월드',
    ownText: '오직 나의 것, 누가 들어올지 내가 정합니다.',
    toCreate: '만들기 전',
    doorText: '보여 주고, 놀고, 모이는 나만의 3D 공간.',
    withBalance: '오직 나의 것이며 누가 들어올지 내가 정합니다. 잔액: {b}',
    noBalance: '오직 나의 것이며 누가 들어올지 내가 정합니다. 시작하려면 잔액이 필요합니다.',
    createMine: '내 월드 만들기',
    addBalance: '잔액 추가',
    seeWorlds: '월드 보기',
    manage: '월드 관리',
  },
  'pt-br': {
    title: 'Criar mundo',
    question: 'Que mundo você quer criar? Conte que lugar é e para quê.',
    start: 'Conte ou escreva. O resto pode ser mudado depois.',
    hearing: 'Diga que lugar é e de quem. Isso basta.',
    review: 'Confira o que entendi.',
    story: 'Frase',
    name: 'Nome',
    whose: 'De quem será?',
    you: 'Você',
    youText: 'Um mundo só seu.',
    person: 'Pessoa',
    community: 'Comunidade',
    youLead: 'Você cuida dela.',
    houseLead: 'Você a administra como Oráculo.',
    balance: 'Saldo',
    choose: 'Escolher',
    chosen: 'Escolhida',
    other: 'Todas as comunidades',
    pickOne: 'Escolha uma comunidade',
    technical: 'Endereço, servidor e motor',
    doneTitle: 'Seu mundo está pronto',
    doneLead: 'Esta é a carta dele.',
    world: 'Mundo',
    private: 'Privado',
    ordered: 'A caminho',
    toWorlds: 'Ir para Mundos',
    enter: 'Ligar e entrar',
    homeFailed:
      'O mundo foi criado, mas não foi possível colocá-lo em nome de {o}. Faça isso em Mundos.',
    nameFailed: 'O nome não foi salvo. Mude-o em Mundos.',
    lineFailed: 'A frase ainda não foi salva. Escreva-a na página do mundo quando estiver pronto.',
    noneLead: 'Você não cuida de nenhuma comunidade, mas pode ter o seu.',
    leadLead:
      'Hoje os mundos das comunidades são criados pelos Oráculos. Você também poderá ter o seu.',
    doorLead: 'Entre e crie seu próprio mundo.',
    own: 'Seu próprio mundo',
    ownText: 'Só seu: você decide quem entra.',
    toCreate: 'A criar',
    doorText: 'Um espaço 3D seu, para mostrar, jogar ou se reunir.',
    withBalance: 'Será só seu e você decide quem entra. Seu saldo: {b}',
    noBalance: 'Será só seu e você decide quem entra. Para começar, você precisa de saldo.',
    createMine: 'Criar meu mundo',
    addBalance: 'Adicionar saldo',
    seeWorlds: 'Ver mundos',
    manage: 'Gerenciar os mundos',
  },
};

export interface CreateCommunityMessages {
  readonly lead: string;
  readonly logo: string;
  readonly optional: string;
  readonly logoBad: string;
  readonly logoFailed: string;
  readonly whoEnters: string;
  readonly open: string;
  readonly more: string;
  readonly doneTitle: string;
  readonly doneLead: string;
  readonly invite: string;
  readonly copy: string;
  readonly go: string;
  readonly bring: string;
  readonly bringLead: string;
  readonly back: string;
  readonly mail: string;
}

/** /communities/#nueva. */
export const CREATE_COMMUNITY_UI: Readonly<Record<SupportedLocale, CreateCommunityMessages>> = {
  es: {
    lead: 'Ponle nombre. Lo demás se puede cambiar después.',
    logo: 'Subir logo',
    optional: 'Opcional',
    logoBad: 'El logo tiene que ser PNG, JPG o WebP y pesar menos de 200 KB.',
    logoFailed:
      'La comunidad está creada, pero el logo no se ha guardado. Súbelo desde su portada.',
    whoEnters: 'Quién puede entrar',
    open: 'Abierta: cualquiera se une',
    more: 'Quién la lleva, web y tipo',
    doneTitle: 'Tu comunidad ya existe',
    doneLead: 'Invita a alguien o hazlo más tarde.',
    invite: 'Enlace de invitación',
    copy: 'Copiar enlace',
    go: 'Ir a la comunidad',
    bring: 'Trae tu comunidad',
    bringLead: 'Cuéntanos qué hacéis y quién lleva la comunidad.',
    back: 'Volver',
    mail: 'Abrir correo',
  },
  en: {
    lead: 'Give it a name. The rest can be changed later.',
    logo: 'Upload logo',
    optional: 'Optional',
    logoBad: 'The logo must be PNG, JPG or WebP and under 200 KB.',
    logoFailed: 'The community is created, but the logo was not saved. Upload it from its cover.',
    whoEnters: 'Who can come in',
    open: 'Open: anyone joins',
    more: 'Who runs it, website and type',
    doneTitle: 'Your community exists',
    doneLead: 'Invite someone, or do it later.',
    invite: 'Invitation link',
    copy: 'Copy link',
    go: 'Go to the community',
    bring: 'Bring your community',
    bringLead: 'Tell us what you do and who runs the community.',
    back: 'Back',
    mail: 'Open email',
  },
  ja: {
    lead: '名前を付けてください。残りは後から変更できます。',
    logo: 'ロゴをアップロード',
    optional: '任意',
    logoBad: 'ロゴはPNG、JPG、WebPで200 KB未満にしてください。',
    logoFailed:
      'コミュニティは作成されましたが、ロゴを保存できませんでした。表紙からアップロードしてください。',
    whoEnters: '参加できる人',
    open: '公開：誰でも参加できます',
    more: '運営者、ウェブサイト、種類',
    doneTitle: 'コミュニティができました',
    doneLead: '誰かを招待するか、後で招待してください。',
    invite: '招待リンク',
    copy: 'リンクをコピー',
    go: 'コミュニティへ',
    bring: 'コミュニティを連れてきてください',
    bringLead: '活動内容と、誰が運営しているかを教えてください。',
    back: '戻る',
    mail: 'メールを開く',
  },
  ko: {
    lead: '이름을 지어 주세요. 나머지는 나중에 바꿀 수 있습니다.',
    logo: '로고 올리기',
    optional: '선택 사항',
    logoBad: '로고는 PNG, JPG, WebP이고 200KB 미만이어야 합니다.',
    logoFailed: '커뮤니티는 만들어졌지만 로고가 저장되지 않았습니다. 표지에서 올려 주세요.',
    whoEnters: '들어올 수 있는 사람',
    open: '공개: 누구나 참여',
    more: '운영자, 웹사이트, 유형',
    doneTitle: '커뮤니티가 생겼습니다',
    doneLead: '누군가를 초대하거나 나중에 하세요.',
    invite: '초대 링크',
    copy: '링크 복사',
    go: '커뮤니티로 가기',
    bring: '커뮤니티를 데려오세요',
    bringLead: '무엇을 하는지, 누가 운영하는지 알려 주세요.',
    back: '돌아가기',
    mail: '메일 열기',
  },
  'pt-br': {
    lead: 'Dê um nome. O resto pode ser mudado depois.',
    logo: 'Enviar logo',
    optional: 'Opcional',
    logoBad: 'O logo precisa ser PNG, JPG ou WebP e ter menos de 200 KB.',
    logoFailed: 'A comunidade foi criada, mas o logo não foi salvo. Envie-o pela capa.',
    whoEnters: 'Quem pode entrar',
    open: 'Aberta: qualquer pessoa entra',
    more: 'Quem cuida, site e tipo',
    doneTitle: 'Sua comunidade já existe',
    doneLead: 'Convide alguém ou faça isso mais tarde.',
    invite: 'Link de convite',
    copy: 'Copiar link',
    go: 'Ir para a comunidade',
    bring: 'Traga sua comunidade',
    bringLead: 'Conte o que vocês fazem e quem cuida da comunidade.',
    back: 'Voltar',
    mail: 'Abrir e-mail',
  },
};
