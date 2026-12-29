/**
 * The house's room «Comunidades» (2026-12-01, local trial): every community of
 * the register, published or prepared, with the house's own editor of its
 * card and the form that opens a new one. Screen words only.
 */
import type { SupportedLocale } from '@numinia/domain';
import type { CommunityForm } from '../lib/community-form';

export interface HouseCommunitiesMessages {
  readonly title: string;
  readonly intro: string;
  readonly add: string;
  readonly edit: string;
  readonly view: string;
  readonly panel: string;
  readonly published: string;
  readonly prepared: string;
  readonly newTitle: string;
  readonly editTitle: string;
  /** A new community's address: it comes from the name and never changes. */
  readonly address: string;
  readonly addressHint: string;
  /** Under a new community's name: everything else is filled in on its cover. */
  readonly later: string;
  /** Step 1's optional website: what NWOS reads to prepare the card. */
  readonly web: string;
  readonly webHint: string;
  readonly webBad: string;
  readonly webShort: string;
  /** Step 1's form (lib/community-form.ts): its question, and each form's name and one line. */
  readonly formLegend: string;
  readonly forms: Readonly<Record<CommunityForm, { readonly name: string; readonly say: string }>>;
  /** Founding, step by step: the steps, what each one says, its buttons. */
  readonly stepName: string;
  readonly stepOwner: string;
  readonly stepFound: string;
  readonly stepOf: string;
  readonly sayName: string;
  readonly sayOwner: string;
  readonly next: string;
  readonly back: string;
  readonly found: string;
  /** The founding screen: its tasks as they go, then the community's road. */
  readonly foundingTitle: string;
  readonly taskOwnerOracle: string;
  readonly taskOwnerOutside: string;
  readonly taskCard: string;
  readonly taskArchive: string;
  readonly archiveLater: string;
  readonly foundedTitle: string;
  readonly foundedSay: string;
  readonly roadTitle: string;
  readonly mFounded: string;
  readonly mOwner: string;
  readonly mOwnerWaiting: string;
  readonly mOwnerLater: string;
  readonly mNwos: string;
  readonly mWorld: string;
  readonly mAi: string;
  readonly mInvite: string;
  readonly complete: string;
  readonly retry: string;
  readonly name: string;
  readonly kindEs: string;
  readonly kindEn: string;
  readonly places: string;
  readonly summaryEs: string;
  readonly summaryEn: string;
  readonly links: string;
  readonly linksHint: string;
  readonly visibility: string;
  readonly save: string;
  readonly cancel: string;
  readonly saved: string;
  readonly localOnly: string;
  readonly empty: string;
  /** «Quién la lleva»: who runs a community the house prepared. */
  readonly owner: string;
  readonly ownerOracle: string;
  readonly ownerOutside: string;
  readonly ownerLater: string;
  readonly oracleLabel: string;
  readonly emailLabel: string;
  readonly makeLink: string;
  readonly linkFor: string;
  readonly copyLink: string;
  readonly copied: string;
  readonly revoke: string;
  readonly inviteAgain: string;
  readonly openUntil: string;
  readonly invRevoked: string;
  readonly invExpired: string;
  readonly invAccepted: string;
  readonly heldByOracle: string;
  readonly needsOwner: string;
  readonly ownerFailed: string;
  readonly done: string;
  readonly inviteFailed: string;
}

export const HOUSE_COMMUNITIES_UI: Record<SupportedLocale, HouseCommunitiesMessages> = {
  es: {
    title: 'Comunidades',
    intro:
      'Todas las comunidades del registro, publicadas o preparadas. Aquí se edita su ficha y se abre una nueva.',
    add: 'Nueva comunidad',
    edit: 'Editar',
    view: 'Ver',
    panel: 'Panel',
    published: 'Publicada',
    prepared: 'Preparada',
    newTitle: 'Nueva comunidad',
    editTitle: 'Editar comunidad',
    address: 'Su dirección',
    addressHint: 'Sale del nombre y no cambia después; el nombre sí podrás cambiarlo.',
    later: 'Lo demás (qué es, resumen, dónde se reúne) no hace falta: lo rellenas cuando quieras.',
    web: 'Su página web (opcional)',
    webHint:
      'Si tiene web, NWOS la lee y le prepara la ficha y los documentos para que los revises. Sin web, nace en blanco.',
    webBad: 'Esa dirección no parece una web. Prueba con algo como logia.org.',
    webShort: 'Su web',
    formLegend: '¿Qué forma tiene?',
    forms: {
      group: {
        name: 'Grupo',
        say: 'Gente que se reúne por algo que comparte: un meetup, un club, una afición',
      },
      event: { name: 'Evento o congreso', say: 'Una o dos ediciones al año' },
      company: { name: 'Empresa', say: 'Hace productos o servicios' },
      institution: { name: 'Institución', say: 'Escuela, ayuntamiento, fundación' },
      home: { name: 'Hogar', say: 'Una casa y la gente que vive en ella' },
    },
    stepName: 'Nombre',
    stepOwner: 'Quién la lleva',
    stepFound: 'Fundar',
    stepOf: 'Paso {n} de {m}',
    sayName:
      'Una comunidad es gente que ya se reúne y encuentra aquí su casa. Empieza por su nombre: con él nace su dirección.',
    sayOwner:
      'Toda comunidad acaba teniendo quien la lleve: un Oráculo desde hoy, o una persona de fuera a la que invitas con un enlace. Si aún no lo sabes, déjalo para más tarde.',
    next: 'Siguiente',
    back: 'Atrás',
    found: 'Fundar la comunidad',
    foundingTitle: 'Fundando {name}',
    taskOwnerOracle: '{oracle} queda al cargo',
    taskOwnerOutside: 'La invitación para quien la llevará',
    taskCard: 'Su ficha en el registro',
    taskArchive: 'Su archivo',
    archiveLater: 'Su archivo se hará más tarde',
    foundedTitle: '{name} ya está en Numinia',
    foundedSay: 'Su dirección',
    roadTitle: 'Su camino',
    mFounded: 'Fundada',
    mOwner: 'Alguien al cargo',
    mOwnerWaiting: 'Falta que acepte la invitación',
    mOwnerLater: 'Alguien al cargo, cuando lo decidas',
    mNwos: 'NWOS lee su web y le prepara la ficha para que la revises',
    mWorld: 'Su mundo en blanco, dormido hasta que alguien entre',
    mAi: 'Su IA, para contarle cómo imaginas ese mundo',
    mInvite: 'Invitar a su gente',
    complete: 'Ver su ficha',
    retry: 'Volver a intentar',
    name: 'Nombre',
    kindEs: 'Qué es (castellano)',
    kindEn: 'Qué es (inglés)',
    places: 'Dónde se reúne',
    summaryEs: 'Resumen (castellano)',
    summaryEn: 'Resumen (inglés)',
    links: 'Enlaces',
    linksHint: 'Uno por línea: texto | https://…',
    visibility: 'Publicada en la ciudad',
    save: 'Guardar',
    cancel: 'Cancelar',
    saved: 'Guardado.',
    localOnly:
      'Solo en la web local: guardar escribe la ficha en el registro y sale en el próximo PR.',
    empty: 'No se pudo leer el registro.',
    owner: 'Quién la lleva',
    ownerOracle: 'Un Oráculo',
    ownerOutside: 'Una persona de fuera',
    ownerLater: 'Más tarde',
    oracleLabel: 'Oráculo',
    emailLabel: 'Correo (opcional)',
    makeLink: 'Crear enlace',
    linkFor: 'Enlace para llevar {name}',
    copyLink: 'Copiar enlace',
    copied: 'Copiado',
    revoke: 'Anular',
    inviteAgain: 'Invitar de nuevo',
    openUntil: 'Invitación abierta hasta el {date}',
    invRevoked: 'Invitación anulada',
    invExpired: 'Invitación caducada',
    invAccepted: 'Invitación aceptada',
    heldByOracle: 'La lleva un Oráculo, de momento.',
    needsOwner: 'Una comunidad se publica cuando tiene quien la lleve.',
    ownerFailed:
      'La comunidad está guardada, pero no se pudo dejar a nadie al cargo. Ábrela y vuelve a probar.',
    done: 'Hecho',
    inviteFailed: 'No se pudo crear la invitación. Revisa el correo.',
  },
  en: {
    title: 'Communities',
    intro:
      'Every community of the register, published or prepared. Edit its card here, or open a new one.',
    add: 'New community',
    edit: 'Edit',
    view: 'View',
    panel: 'Panel',
    published: 'Published',
    prepared: 'Prepared',
    newTitle: 'New community',
    editTitle: 'Edit community',
    address: 'Its address',
    addressHint: 'It comes from the name and never changes; the name can change later.',
    later:
      'Everything else (what it is, summary, where it meets) is not needed: fill it in whenever you like.',
    web: 'Its website (optional)',
    webHint:
      'If it has a website, NWOS reads it and prepares its card and documents for you to review. Without one, it starts blank.',
    webBad: 'That does not look like a web address. Try something like logia.org.',
    webShort: 'Its website',
    formLegend: 'What shape is it?',
    forms: {
      group: {
        name: 'Group',
        say: 'People who meet over something they share: a meetup, a club, a hobby',
      },
      event: { name: 'Event or conference', say: 'One or two editions a year' },
      company: { name: 'Company', say: 'Makes products or services' },
      institution: { name: 'Institution', say: 'A school, a town hall, a foundation' },
      home: { name: 'Home', say: 'A house and the people who live in it' },
    },
    stepName: 'Name',
    stepOwner: 'Who runs it',
    stepFound: 'Found',
    stepOf: 'Step {n} of {m}',
    sayName:
      'A community is people who already meet and find their home here. Start with its name: its address is born from it.',
    sayOwner:
      'Every community ends up with someone who runs it: an Oracle from today, or someone from outside you invite with a link. If you do not know yet, leave it for later.',
    next: 'Next',
    back: 'Back',
    found: 'Found the community',
    foundingTitle: 'Founding {name}',
    taskOwnerOracle: '{oracle} is put in charge',
    taskOwnerOutside: 'The invitation for whoever will run it',
    taskCard: 'Its card in the register',
    taskArchive: 'Its archive',
    archiveLater: 'Its archive will be made later',
    foundedTitle: '{name} is now in Numinia',
    foundedSay: 'Its address',
    roadTitle: 'Its road',
    mFounded: 'Founded',
    mOwner: 'Someone in charge',
    mOwnerWaiting: 'Waiting for the invitation to be accepted',
    mOwnerLater: 'Someone in charge, when you decide',
    mNwos: 'NWOS reads its website and prepares its card for you to review',
    mWorld: 'Its blank world, asleep until someone walks in',
    mAi: 'Its AI, to tell it how you imagine that world',
    mInvite: 'Invite its people',
    complete: 'See its card',
    retry: 'Try again',
    name: 'Name',
    kindEs: 'What it is (Spanish)',
    kindEn: 'What it is (English)',
    places: 'Where it meets',
    summaryEs: 'Summary (Spanish)',
    summaryEn: 'Summary (English)',
    links: 'Links',
    linksHint: 'One per line: text | https://…',
    visibility: 'Published in the city',
    save: 'Save',
    cancel: 'Cancel',
    saved: 'Saved.',
    localOnly:
      'Local site only: saving writes the card into the register and ships with the next PR.',
    empty: 'The register could not be read.',
    owner: 'Who runs it',
    ownerOracle: 'An Oracle',
    ownerOutside: 'Someone from outside',
    ownerLater: 'Later',
    oracleLabel: 'Oracle',
    emailLabel: 'Email (optional)',
    makeLink: 'Create link',
    linkFor: 'Link to run {name}',
    copyLink: 'Copy link',
    copied: 'Copied',
    revoke: 'Withdraw',
    inviteAgain: 'Invite again',
    openUntil: 'Invitation open until {date}',
    invRevoked: 'Invitation withdrawn',
    invExpired: 'Invitation expired',
    invAccepted: 'Invitation accepted',
    heldByOracle: 'An Oracle runs it for now.',
    needsOwner: 'A community is published once someone runs it.',
    ownerFailed:
      'The community is saved, but nobody could be put in charge. Open it and try again.',
    done: 'Done',
    inviteFailed: 'The invitation could not be made. Check the email.',
  },
  ja: {
    title: 'コミュニティ',
    intro:
      '登録されたすべてのコミュニティ（公開・準備中）。ここでカードを編集し、新しいコミュニティを開きます。',
    add: '新しいコミュニティ',
    edit: '編集',
    view: '見る',
    panel: 'パネル',
    published: '公開',
    prepared: '準備中',
    newTitle: '新しいコミュニティ',
    editTitle: 'コミュニティを編集',
    address: 'アドレス',
    addressHint: '名前から作られ、後から変わりません。名前は後で変えられます。',
    later: 'そのほか（説明、概要、集まる場所）は必須ではありません。いつでも入力できます。',
    web: 'ウェブサイト（任意）',
    webHint:
      'ウェブサイトがあれば、NWOSが読み取り、カードと文書を用意します。あとで確認してください。なければ白紙から始まります。',
    webBad: 'ウェブのアドレスではないようです。logia.org のように入力してください。',
    webShort: 'ウェブサイト',
    formLegend: 'どんな形ですか？',
    forms: {
      group: { name: 'グループ', say: '共通の何かで集まる人たち：ミートアップ、クラブ、趣味' },
      event: { name: 'イベント・カンファレンス', say: '年に1〜2回の開催' },
      company: { name: '会社', say: '製品やサービスをつくる' },
      institution: { name: '機関', say: '学校、役所、財団' },
      home: { name: '家庭', say: '一つの家とそこに住む人たち' },
    },
    stepName: '名前',
    stepOwner: '運営する人',
    stepFound: '設立',
    stepOf: 'ステップ {n} / {m}',
    sayName:
      'コミュニティとは、すでに集まっている人たちがここに拠点を持つことです。まず名前から。アドレスは名前から生まれます。',
    sayOwner:
      'どのコミュニティにもいずれ運営する人が必要です。今日からオラクルが担うか、リンクで外部の人を招待します。まだ決まっていなければ、あとで構いません。',
    next: '次へ',
    back: '戻る',
    found: 'コミュニティを設立',
    foundingTitle: '{name} を設立中',
    taskOwnerOracle: '{oracle} が運営を担当',
    taskOwnerOutside: '運営する人への招待',
    taskCard: '登録へのカード',
    taskArchive: 'アーカイブ',
    archiveLater: 'アーカイブは後で作成されます',
    foundedTitle: '{name} が Numinia に誕生しました',
    foundedSay: 'アドレス',
    roadTitle: 'これからの道のり',
    mFounded: '設立',
    mOwner: '運営する人がいる',
    mOwnerWaiting: '招待の承認待ち',
    mOwnerLater: '運営する人（決まったら）',
    mNwos: 'NWOSがウェブサイトを読み、確認用のカードを用意',
    mWorld: '白紙のワールド、誰かが入るまで休止中',
    mAi: '思い描くワールドを語れるAI',
    mInvite: '仲間を招待',
    complete: 'カードを見る',
    retry: 'もう一度試す',
    name: '名前',
    kindEs: '説明（スペイン語）',
    kindEn: '説明（英語）',
    places: '集まる場所',
    summaryEs: '概要（スペイン語）',
    summaryEn: '概要（英語）',
    links: 'リンク',
    linksHint: '1行に1つ：テキスト | https://…',
    visibility: '街に公開',
    save: '保存',
    cancel: 'キャンセル',
    saved: '保存しました。',
    localOnly: 'ローカルのみ：保存すると登録に書き込まれ、次のPRで公開されます。',
    empty: '登録を読み込めませんでした。',
    owner: '運営する人',
    ownerOracle: 'オラクル',
    ownerOutside: '外部の人',
    ownerLater: 'あとで',
    oracleLabel: 'オラクル',
    emailLabel: 'メール（任意）',
    makeLink: 'リンクを作る',
    linkFor: '{name} を運営するためのリンク',
    copyLink: 'リンクをコピー',
    copied: 'コピーしました',
    revoke: '取り消す',
    inviteAgain: 'もう一度招待する',
    openUntil: '招待は {date} まで有効',
    invRevoked: '招待は取り消されました',
    invExpired: '招待の期限が切れました',
    invAccepted: '招待は承認されました',
    heldByOracle: '今のところオラクルが運営しています。',
    needsOwner: 'コミュニティは運営する人が決まってから公開されます。',
    ownerFailed:
      'コミュニティは保存されましたが、運営者を決められませんでした。開いてもう一度お試しください。',
    done: '完了',
    inviteFailed: '招待を作成できませんでした。メールをご確認ください。',
  },
  ko: {
    title: '커뮤니티',
    intro: '등록된 모든 커뮤니티(공개·준비 중). 여기서 카드를 편집하고 새 커뮤니티를 엽니다.',
    add: '새 커뮤니티',
    edit: '편집',
    view: '보기',
    panel: '패널',
    published: '공개',
    prepared: '준비 중',
    newTitle: '새 커뮤니티',
    editTitle: '커뮤니티 편집',
    address: '주소',
    addressHint: '이름에서 만들어지며 나중에 바뀌지 않습니다. 이름은 나중에 바꿀 수 있습니다.',
    later: '나머지(설명, 요약, 모이는 곳)는 필수가 아닙니다. 원할 때 채우면 됩니다.',
    web: '웹사이트 (선택)',
    webHint:
      '웹사이트가 있으면 NWOS가 읽고 카드와 문서를 준비해 검토할 수 있게 합니다. 없으면 빈 상태로 시작합니다.',
    webBad: '웹 주소가 아닌 것 같습니다. logia.org 처럼 입력해 보세요.',
    webShort: '웹사이트',
    formLegend: '어떤 형태인가요?',
    forms: {
      group: { name: '그룹', say: '공유하는 무언가로 모이는 사람들: 밋업, 클럽, 취미' },
      event: { name: '행사 또는 학회', say: '1년에 한두 번 열리는 행사' },
      company: { name: '회사', say: '제품이나 서비스를 만듭니다' },
      institution: { name: '기관', say: '학교, 시청, 재단' },
      home: { name: '가정', say: '한 집과 그 집에 사는 사람들' },
    },
    stepName: '이름',
    stepOwner: '운영하는 사람',
    stepFound: '창립',
    stepOf: '{m}단계 중 {n}단계',
    sayName:
      '커뮤니티는 이미 모이고 있는 사람들이 이곳에서 집을 찾는 것입니다. 이름부터 시작하세요. 주소는 이름에서 만들어집니다.',
    sayOwner:
      '모든 커뮤니티에는 결국 운영하는 사람이 있습니다. 오늘부터 오라클이 맡거나, 링크로 외부 사람을 초대합니다. 아직 모르겠다면 나중으로 미뤄도 됩니다.',
    next: '다음',
    back: '뒤로',
    found: '커뮤니티 창립',
    foundingTitle: '{name} 창립 중',
    taskOwnerOracle: '{oracle} 님이 운영을 맡습니다',
    taskOwnerOutside: '운영할 사람을 위한 초대',
    taskCard: '등록부의 카드',
    taskArchive: '아카이브',
    archiveLater: '아카이브는 나중에 만들어집니다',
    foundedTitle: '{name}이(가) Numinia에 생겼습니다',
    foundedSay: '주소',
    roadTitle: '앞으로의 길',
    mFounded: '창립',
    mOwner: '운영하는 사람',
    mOwnerWaiting: '초대 수락 대기 중',
    mOwnerLater: '운영하는 사람, 정해지면',
    mNwos: 'NWOS가 웹사이트를 읽고 검토할 카드를 준비',
    mWorld: '빈 월드, 누군가 들어올 때까지 잠든 상태',
    mAi: '상상하는 월드를 들려줄 AI',
    mInvite: '사람들 초대하기',
    complete: '카드 보기',
    retry: '다시 시도',
    name: '이름',
    kindEs: '설명 (스페인어)',
    kindEn: '설명 (영어)',
    places: '모이는 곳',
    summaryEs: '요약 (스페인어)',
    summaryEn: '요약 (영어)',
    links: '링크',
    linksHint: '한 줄에 하나: 텍스트 | https://…',
    visibility: '도시에 공개',
    save: '저장',
    cancel: '취소',
    saved: '저장했습니다.',
    localOnly: '로컬 사이트 전용: 저장하면 등록부에 기록되고 다음 PR로 나갑니다.',
    empty: '등록부를 읽을 수 없습니다.',
    owner: '운영하는 사람',
    ownerOracle: '오라클',
    ownerOutside: '외부 사람',
    ownerLater: '나중에',
    oracleLabel: '오라클',
    emailLabel: '이메일(선택)',
    makeLink: '링크 만들기',
    linkFor: '{name} 운영 링크',
    copyLink: '링크 복사',
    copied: '복사됨',
    revoke: '취소',
    inviteAgain: '다시 초대',
    openUntil: '초대는 {date}까지 유효합니다',
    invRevoked: '초대가 취소되었습니다',
    invExpired: '초대가 만료되었습니다',
    invAccepted: '초대가 수락되었습니다',
    heldByOracle: '지금은 오라클이 운영합니다.',
    needsOwner: '커뮤니티는 운영하는 사람이 생기면 공개됩니다.',
    ownerFailed: '커뮤니티는 저장되었지만 운영자를 정하지 못했습니다. 열어서 다시 시도하세요.',
    done: '완료',
    inviteFailed: '초대를 만들 수 없습니다. 이메일을 확인하세요.',
  },
  'pt-br': {
    title: 'Comunidades',
    intro:
      'Todas as comunidades do registro, publicadas ou preparadas. Aqui se edita a ficha e se abre uma nova.',
    add: 'Nova comunidade',
    edit: 'Editar',
    view: 'Ver',
    panel: 'Painel',
    published: 'Publicada',
    prepared: 'Preparada',
    newTitle: 'Nova comunidade',
    editTitle: 'Editar comunidade',
    address: 'Seu endereço',
    addressHint: 'Sai do nome e não muda depois; o nome você poderá mudar.',
    later: 'O resto (o que é, resumo, onde se reúne) não é necessário: preencha quando quiser.',
    web: 'Site (opcional)',
    webHint:
      'Se tiver site, o NWOS o lê e prepara a ficha e os documentos para você revisar. Sem site, ela nasce em branco.',
    webBad: 'Esse endereço não parece um site. Tente algo como logia.org.',
    webShort: 'Site',
    formLegend: 'Que forma tem?',
    forms: {
      group: {
        name: 'Grupo',
        say: 'Pessoas que se reúnem por algo em comum: um meetup, um clube, um hobby',
      },
      event: { name: 'Evento ou congresso', say: 'Uma ou duas edições por ano' },
      company: { name: 'Empresa', say: 'Faz produtos ou serviços' },
      institution: { name: 'Instituição', say: 'Escola, prefeitura, fundação' },
      home: { name: 'Lar', say: 'Uma casa e as pessoas que vivem nela' },
    },
    stepName: 'Nome',
    stepOwner: 'Quem a leva',
    stepFound: 'Fundar',
    stepOf: 'Passo {n} de {m}',
    sayName:
      'Uma comunidade é gente que já se reúne e encontra aqui a sua casa. Comece pelo nome: dele nasce o endereço.',
    sayOwner:
      'Toda comunidade acaba tendo quem a conduza: um Oráculo desde hoje, ou uma pessoa de fora que você convida com um link. Se ainda não sabe, deixe para depois.',
    next: 'Seguinte',
    back: 'Voltar',
    found: 'Fundar a comunidade',
    foundingTitle: 'Fundando {name}',
    taskOwnerOracle: '{oracle} fica no comando',
    taskOwnerOutside: 'O convite para quem vai levá-la',
    taskCard: 'A ficha no registro',
    taskArchive: 'O arquivo',
    archiveLater: 'O arquivo será feito mais tarde',
    foundedTitle: '{name} já está em Numinia',
    foundedSay: 'Seu endereço',
    roadTitle: 'Seu caminho',
    mFounded: 'Fundada',
    mOwner: 'Alguém no comando',
    mOwnerWaiting: 'Falta aceitar o convite',
    mOwnerLater: 'Alguém no comando, quando você decidir',
    mNwos: 'O NWOS lê o site e prepara a ficha para você revisar',
    mWorld: 'Seu mundo em branco, adormecido até alguém entrar',
    mAi: 'Sua IA, para contar como você imagina esse mundo',
    mInvite: 'Convidar sua gente',
    complete: 'Ver a ficha',
    retry: 'Tentar de novo',
    name: 'Nome',
    kindEs: 'O que é (espanhol)',
    kindEn: 'O que é (inglês)',
    places: 'Onde se reúne',
    summaryEs: 'Resumo (espanhol)',
    summaryEn: 'Resumo (inglês)',
    links: 'Links',
    linksHint: 'Um por linha: texto | https://…',
    visibility: 'Publicada na cidade',
    save: 'Salvar',
    cancel: 'Cancelar',
    saved: 'Salvo.',
    localOnly: 'Só no site local: salvar escreve a ficha no registro e sai no próximo PR.',
    empty: 'Não foi possível ler o registro.',
    owner: 'Quem a leva',
    ownerOracle: 'Um Oráculo',
    ownerOutside: 'Uma pessoa de fora',
    ownerLater: 'Mais tarde',
    oracleLabel: 'Oráculo',
    emailLabel: 'E-mail (opcional)',
    makeLink: 'Criar link',
    linkFor: 'Link para levar {name}',
    copyLink: 'Copiar link',
    copied: 'Copiado',
    revoke: 'Anular',
    inviteAgain: 'Convidar de novo',
    openUntil: 'Convite aberto até {date}',
    invRevoked: 'Convite anulado',
    invExpired: 'Convite expirado',
    invAccepted: 'Convite aceito',
    heldByOracle: 'Um Oráculo a leva, por enquanto.',
    needsOwner: 'Uma comunidade é publicada quando tem quem a leve.',
    ownerFailed:
      'A comunidade foi salva, mas ninguém pôde ser deixado no comando. Abra-a e tente de novo.',
    done: 'Pronto',
    inviteFailed: 'Não foi possível criar o convite. Confira o e-mail.',
  },
};
