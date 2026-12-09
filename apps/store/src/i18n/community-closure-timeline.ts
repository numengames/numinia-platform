/**
 * The words of the timeline shown before a community is closed (D-131, 2026-12-09), five
 * locales: what happens to each kind of data at each stage, why, and the legal basis. The table
 * they hang on, and the dates, are `lib/closure-timeline.ts`; the screen is
 * `components/communities/closure-stepper.ts`.
 *
 * Written in plain words for players: short sentences, «comunidad», «encuentros». Spanish and
 * English are the careful ones; ja, ko and pt-BR are a translation of the English that a native
 * reader has not checked yet. The laws keep their Spanish names in every language (they live in
 * the table, not here), and every legal line says it is still to be confirmed with the
 * accountant and the lawyer. Placeholders: `{date}`, `{trashDays}`, `{years}`, `{refundDays}`.
 */

import type { SupportedLocale } from '@numinia/domain';
import type { ClosureTimelineWords } from '../lib/closure-timeline';

const ES: ClosureTimelineWords = {
  stepOf: 'Paso {n} de {total}',
  back: 'Atrás',
  next: 'Siguiente',
  progress: 'Etapas del cierre',
  allTitle: 'Todo el camino, de un vistazo',
  lastLead:
    'Último paso. Ya has visto qué pasa con cada cosa y por qué. Si estás de acuerdo, escribe el id y confirma.',
  whyLabel: 'Por qué',
  legalLabel: 'Base legal',
  toConfirm: 'por confirmar con gestoría y abogado',
  openCondition: 'solo si el saldo cuenta como dinero electrónico; es una duda abierta',
  pendingLabel: 'Pendiente',
  reversibleLabel: 'Se puede deshacer',
  finalLabel: 'No se puede deshacer',
  effects: {
    hidden: 'Se oculta',
    kept: 'Se conserva',
    refused: 'Sin recargas',
    reversible: 'Recuperable',
    erased: 'Se borra',
    refunded: 'Se devuelve',
    notRefunded: 'No se devuelve',
    locked: 'Bloqueada',
    untouched: 'No se toca',
    destroyed: 'Se destruye',
  },
  kinds: {
    page: 'Página y logo',
    people: 'Personas',
    encounters: 'Encuentros',
    agents: 'IAs y sus llaves',
    settings: 'Ajustes y normas',
    balance: 'Saldo',
    books: 'Contabilidad',
    logs: 'Registros de actividad',
    archive: 'Archivo',
  },
  stages: {
    today: {
      title: 'Hoy',
      short: 'Hoy',
      when: 'Al confirmar, el {date}.',
      summary: 'Su página se oculta. No se borra nada.',
      why: 'Cerrar es un primer paso que se puede deshacer. Por eso hoy no se borra nada.',
    },
    trash: {
      title: 'Días 1–{trashDays}: en la papelera',
      short: 'Papelera',
      when: 'Hasta el {date}.',
      summary: 'Puedes recuperarla cuando quieras. Sigue sin borrarse nada.',
      why: 'Un error o un cambio de idea no cuesta nada: dentro de este plazo la comunidad vuelve como estaba.',
    },
    night: {
      title: 'La noche del {date}',
      short: 'Borrado',
      when: 'De madrugada, en el cierre de la noche, cuando acaba la papelera.',
      summary: 'Se borran las personas y el contenido. Se devuelve el saldo que se pagó.',
      why: 'Pasado el plazo, nadie debe seguir guardando datos de personas que ya no hacen falta. Y el dinero que pagaron las personas vuelve a ellas.',
    },
    books: {
      title: 'Hasta el {date}',
      short: 'Bloqueo',
      when: 'Durante {years} años desde la noche del borrado.',
      summary: 'Solo queda la contabilidad, bloqueada.',
      why: 'La ley obliga a guardar los libros y los justificantes durante un tiempo. Se guardan bloqueados: solo se abren si hace falta por impuestos o por una reclamación legal, y nadie los usa para otra cosa.',
    },
    after: {
      title: 'Después',
      short: 'Después',
      when: 'A partir del {date}.',
      summary: 'Se destruye la contabilidad.',
      why: 'Cuando acaba el plazo legal, ya no hay motivo para guardar nada.',
    },
  },
  items: {
    'today.page':
      'Su página, su portada y su logo dejan de verse. La comunidad pasa a «preparada»: solo la ve la casa.',
    'today.people':
      'Las personas con sus roles, los encuentros, las IAs de la comunidad con sus llaves y los ajustes siguen donde estaban. Eso sí, la comunidad desaparece de las listas de la gente.',
    'today.balance':
      'No se puede recargar saldo. Lo que hay se queda como está. Si tiene mundos, se siguen cobrando los días que se usen (esto está por revisar).',
    'trash.restore':
      'Quien sea dueño de la comunidad, o la casa, puede pulsar «Recuperar». Su página vuelve a verse y todo sigue en su sitio. Pasados {trashDays} días ya no se puede.',
    'trash.balance': 'El saldo sigue ahí, sin recargas, hasta la noche del borrado.',
    'night.page': 'Se borran la ficha, la portada y el logo de la comunidad.',
    'night.people':
      'Se borran las personas de la comunidad: miembros, roles, quienes la seguían y las peticiones para unirse.',
    'night.encounters':
      'Se borran los encuentros y la lista de quienes iban a ir. Las fichas de los encuentros en el registro de la casa se quitan aparte, con «Retirar del registro».',
    'night.agents': 'Se borran las IAs de la comunidad y sus llaves de acceso. Dejan de funcionar.',
    'night.settings':
      'Se borran los ajustes, las normas y los sitios donde estaban colocados sus mundos.',
    'night.refund':
      'Por cada recarga que se pagó con tarjeta se hace una orden de devolución por lo que quede de ella, a la tarjeta que pagó. Debería llegar en unos {refundDays} días hábiles. Hoy las órdenes solo se apuntan: enviarlas a Stripe todavía no está hecho.',
    'night.gifts': 'El saldo que regaló la casa no se devuelve: nadie lo pagó.',
    'books.ledger':
      'La contabilidad no se borra: las recargas, las facturas, el nombre del perfil y los registros de los mundos. Se guardan bloqueadas. Solo se abren para una reclamación de impuestos o legal; nadie las usa para nada más.',
    'books.logs':
      'Los registros de actividad (quién hizo qué en la comunidad) hoy se conservan, con las carteras de quien actuó. Si hay que borrarlos antes es una duda abierta para el abogado.',
    'books.archive':
      'El archivo de la comunidad (su repositorio en la forja) hoy el cierre no lo toca. Qué hacer con él está pendiente.',
    'after.books':
      'Se destruye la contabilidad bloqueada. Hoy es un paso a mano: nadie lo hace solo todavía.',
  },
};

const EN: ClosureTimelineWords = {
  stepOf: 'Step {n} of {total}',
  back: 'Back',
  next: 'Next',
  progress: 'Stages of the closing',
  allTitle: 'The whole path at a glance',
  lastLead:
    'Last step. You have seen what happens to each thing and why. If you agree, type the id and confirm.',
  whyLabel: 'Why',
  legalLabel: 'Legal basis',
  toConfirm: 'still to be confirmed with the accountant and the lawyer',
  openCondition: 'only if the balance counts as electronic money; this is an open question',
  pendingLabel: 'Pending',
  reversibleLabel: 'Can be undone',
  finalLabel: 'Cannot be undone',
  effects: {
    hidden: 'Hidden',
    kept: 'Kept',
    refused: 'No top-ups',
    reversible: 'Recoverable',
    erased: 'Erased',
    refunded: 'Refunded',
    notRefunded: 'Not refunded',
    locked: 'Locked',
    untouched: 'Not touched',
    destroyed: 'Destroyed',
  },
  kinds: {
    page: 'Page and logo',
    people: 'People',
    encounters: 'Encounters',
    agents: 'AIs and their keys',
    settings: 'Settings and rules',
    balance: 'Balance',
    books: 'Books',
    logs: 'Activity logs',
    archive: 'Archive',
  },
  stages: {
    today: {
      title: 'Today',
      short: 'Today',
      when: 'When you confirm, on {date}.',
      summary: 'Its page is hidden. Nothing is erased.',
      why: 'Closing is a first step that can be undone. That is why nothing is erased today.',
    },
    trash: {
      title: 'Days 1–{trashDays}: in the trash',
      short: 'Trash',
      when: 'Until {date}.',
      summary: 'You can take it back whenever you want. Still nothing is erased.',
      why: 'A mistake or a change of mind costs nothing: within this term the community comes back as it was.',
    },
    night: {
      title: 'The night of {date}',
      short: 'Erasing',
      when: 'In the small hours, in the nightly close, when the trash runs out.',
      summary: 'People and content are erased. The balance that was paid is sent back.',
      why: 'Once the term is over, nobody should keep people’s data that is no longer needed. And the money people paid goes back to them.',
    },
    books: {
      title: 'Until {date}',
      short: 'Locked',
      when: 'For {years} years from the night of the erasing.',
      summary: 'Only the books remain, locked.',
      why: 'The law requires keeping the books and their receipts for a time. They are kept locked: opened only if needed for taxes or a legal claim, and nobody uses them for anything else.',
    },
    after: {
      title: 'After',
      short: 'After',
      when: 'From {date} on.',
      summary: 'The books are destroyed.',
      why: 'When the legal term is over, there is no reason to keep anything.',
    },
  },
  items: {
    'today.page':
      'Its page, cover and logo stop showing. The community becomes «prepared»: only the house sees it.',
    'today.people':
      'People and their roles, encounters, the community’s AIs with their keys and the settings stay where they were. But the community disappears from people’s lists.',
    'today.balance':
      'Nobody can top up. What is there stays as it is. If it has worlds, they are still charged for the days they are used (this is to be reviewed).',
    'trash.restore':
      'Whoever owns the community, or the house, can press «Take it back». Its page shows again and everything is where it was. After {trashDays} days it is no longer possible.',
    'trash.balance': 'The balance is still there, with no top-ups, until the night of the erasing.',
    'night.page': 'The community’s card, cover and logo are erased.',
    'night.people':
      'The community’s people are erased: members, roles, its followers and the requests to join.',
    'night.encounters':
      'The encounters and the list of who was going are erased. The encounters’ cards in the house’s register are removed separately, with «Remove from the register».',
    'night.agents': 'The community’s AIs and their access keys are erased. They stop working.',
    'night.settings':
      'The settings, the rules and the places where its worlds were set are erased.',
    'night.refund':
      'For each top-up paid by card, a refund order is made for what is left of it, to the card that paid. It should arrive in about {refundDays} business days. Today the orders are only recorded: sending them to Stripe is not done yet.',
    'night.gifts': 'The balance the house gave is not refunded: nobody paid for it.',
    'books.ledger':
      'The books are not erased: the top-ups, the invoices, the profile’s name and the worlds’ records. They are kept locked. They are opened only for a tax or legal claim; nobody uses them for anything else.',
    'books.logs':
      'The activity logs (who did what in the community) are kept today, with the wallets of whoever acted. Whether they must be erased earlier is an open question for the lawyer.',
    'books.archive':
      'The community’s archive (its repository in the forge) is not touched by the closing today. What to do with it is pending.',
    'after.books':
      'The locked books are destroyed. Today this is a manual step: nobody does it automatically yet.',
  },
};

const JA: ClosureTimelineWords = {
  ...EN,
  stepOf: 'ステップ {n} / {total}',
  back: '戻る',
  next: '次へ',
  progress: '閉鎖の段階',
  allTitle: '全体の流れ',
  lastLead:
    '最後のステップです。何がいつ、なぜ起こるかを見てきました。同意するなら、IDを入力して確定してください。',
  whyLabel: 'なぜ',
  legalLabel: '法的根拠',
  toConfirm: '税理士と弁護士に確認中',
  openCondition: '残高が電子マネーに当たる場合のみ。未解決の問題です',
  pendingLabel: '未対応',
  reversibleLabel: '元に戻せます',
  finalLabel: '元に戻せません',
  effects: {
    hidden: '非表示',
    kept: '保管',
    refused: 'チャージ不可',
    reversible: '復元できる',
    erased: '削除',
    refunded: '返金',
    notRefunded: '返金なし',
    locked: 'ロック',
    untouched: '手を付けない',
    destroyed: '破棄',
  },
  kinds: {
    page: 'ページとロゴ',
    people: 'メンバー',
    encounters: '集まり',
    agents: 'AIとそのキー',
    settings: '設定とルール',
    balance: '残高',
    books: '帳簿',
    logs: '活動ログ',
    archive: 'アーカイブ',
  },
  stages: {
    today: {
      title: '今日',
      short: '今日',
      when: '確定した日：{date}。',
      summary: 'ページは非表示になります。何も削除されません。',
      why: '閉鎖は元に戻せる最初の一歩です。だから今日は何も削除されません。',
    },
    trash: {
      title: '{trashDays}日間：ごみ箱',
      short: 'ごみ箱',
      when: '{date}まで。',
      summary: 'いつでも元に戻せます。まだ何も削除されません。',
      why: '間違いや気が変わっても、費用はかかりません。この期間内ならコミュニティは元の状態に戻ります。',
    },
    night: {
      title: '{date}の夜',
      short: '削除',
      when: '夜間締めの未明、ごみ箱の期間が終わったとき。',
      summary: 'メンバーとコンテンツが削除されます。支払われた残高は返金されます。',
      why: '期間が過ぎたら、不要になった個人のデータを誰も持ち続けるべきではありません。また、人々が支払ったお金は本人に戻ります。',
    },
    books: {
      title: '{date}まで',
      short: 'ロック',
      when: '削除の夜から {years} 年間。',
      summary: '帳簿だけが、ロックされて残ります。',
      why: '法律は、帳簿と証憑を一定期間保管するよう求めています。帳簿はロックして保管され、税金や法的な請求に必要なときだけ開かれ、ほかの目的には使われません。',
    },
    after: {
      title: 'その後',
      short: 'その後',
      when: '{date}以降。',
      summary: '帳簿が破棄されます。',
      why: '法定の期間が終われば、保管する理由はありません。',
    },
  },
  items: {
    'today.page':
      'ページ、表紙、ロゴが表示されなくなります。コミュニティは「準備中」になり、運営だけが見られます。',
    'today.people':
      'メンバーとその役割、集まり、コミュニティのAIとそのキー、設定はそのまま残ります。ただし、コミュニティは人々のリストから消えます。',
    'today.balance':
      'チャージはできません。今ある残高はそのままです。ワールドがある場合、使った日数分は引き続き課金されます（要見直し）。',
    'trash.restore':
      'コミュニティのオーナー、または運営が「元に戻す」を押せます。ページは再び表示され、すべて元の場所にあります。{trashDays}日を過ぎると戻せません。',
    'trash.balance': '残高は、削除の夜までそのままです。チャージはできません。',
    'night.page': 'コミュニティのカード、表紙、ロゴが削除されます。',
    'night.people':
      'コミュニティのメンバーが削除されます：メンバー、役割、フォロワー、参加リクエスト。',
    'night.encounters':
      '集まりと参加予定者のリストが削除されます。運営の登録簿にある集まりのカードは、「登録から外す」で別に取り除きます。',
    'night.agents': 'コミュニティのAIとそのアクセスキーが削除されます。動かなくなります。',
    'night.settings': '設定、ルール、ワールドを置いていた場所が削除されます。',
    'night.refund':
      'カードで支払われた各チャージについて、残った分の返金指示が作られ、支払ったカードに戻されます。到着まで営業日で約 {refundDays} 日です。今のところ指示は記録されるだけで、Stripe への送信はまだ実装されていません。',
    'night.gifts': '運営が贈った残高は返金されません。誰も支払っていないからです。',
    'books.ledger':
      '帳簿は削除されません：チャージ、請求書、プロフィール名、ワールドの記録。ロックして保管されます。税金や法的な請求のときだけ開かれ、ほかの目的には使われません。',
    'books.logs':
      '活動ログ（コミュニティで誰が何をしたか）は、現在、操作した人のウォレットとともに保管されています。それより前に削除すべきかどうかは、弁護士への未解決の問いです。',
    'books.archive':
      'コミュニティのアーカイブ（フォージ内のリポジトリ）は、現在、閉鎖では手を付けません。どうするかは未定です。',
    'after.books':
      'ロックされた帳簿が破棄されます。現在は手作業のステップで、自動では行われません。',
  },
};

const KO: ClosureTimelineWords = {
  ...EN,
  stepOf: '{total}단계 중 {n}단계',
  back: '이전',
  next: '다음',
  progress: '폐쇄 단계',
  allTitle: '전체 흐름 한눈에 보기',
  lastLead:
    '마지막 단계입니다. 무엇이 언제, 왜 일어나는지 살펴보았습니다. 동의하면 id를 입력하고 확인하세요.',
  whyLabel: '이유',
  legalLabel: '법적 근거',
  toConfirm: '세무사와 변호사에게 확인 예정',
  openCondition: '잔액이 전자화폐에 해당하는 경우에만; 아직 열려 있는 문제입니다',
  pendingLabel: '미완료',
  reversibleLabel: '되돌릴 수 있음',
  finalLabel: '되돌릴 수 없음',
  effects: {
    hidden: '숨김',
    kept: '보관',
    refused: '충전 불가',
    reversible: '복구 가능',
    erased: '삭제',
    refunded: '환불',
    notRefunded: '환불 없음',
    locked: '잠금',
    untouched: '건드리지 않음',
    destroyed: '파기',
  },
  kinds: {
    page: '페이지와 로고',
    people: '구성원',
    encounters: '모임',
    agents: 'AI와 그 키',
    settings: '설정과 규칙',
    balance: '잔액',
    books: '장부',
    logs: '활동 기록',
    archive: '아카이브',
  },
  stages: {
    today: {
      title: '오늘',
      short: '오늘',
      when: '확인하는 날, {date}.',
      summary: '페이지가 숨겨집니다. 아무것도 삭제되지 않습니다.',
      why: '폐쇄는 되돌릴 수 있는 첫걸음입니다. 그래서 오늘은 아무것도 삭제되지 않습니다.',
    },
    trash: {
      title: '{trashDays}일간: 휴지통',
      short: '휴지통',
      when: '{date}까지.',
      summary: '언제든 되돌릴 수 있습니다. 아직 아무것도 삭제되지 않습니다.',
      why: '실수나 마음 변화에는 비용이 들지 않습니다. 이 기간 안에는 커뮤니티가 원래대로 돌아옵니다.',
    },
    night: {
      title: '{date}의 밤',
      short: '삭제',
      when: '새벽, 야간 마감에서, 휴지통 기간이 끝날 때.',
      summary: '구성원과 콘텐츠가 삭제됩니다. 결제된 잔액은 환불됩니다.',
      why: '기간이 지나면 더는 필요 없는 개인 데이터를 아무도 계속 가지고 있어서는 안 됩니다. 그리고 사람들이 낸 돈은 그들에게 돌아갑니다.',
    },
    books: {
      title: '{date}까지',
      short: '잠금',
      when: '삭제된 밤부터 {years}년 동안.',
      summary: '잠긴 장부만 남습니다.',
      why: '법은 장부와 증빙을 일정 기간 보관하도록 요구합니다. 장부는 잠근 채 보관되며, 세금이나 법적 청구에 필요할 때만 열리고 다른 용도로는 쓰이지 않습니다.',
    },
    after: {
      title: '그 이후',
      short: '이후',
      when: '{date}부터.',
      summary: '장부가 파기됩니다.',
      why: '법적 기간이 끝나면 더는 보관할 이유가 없습니다.',
    },
  },
  items: {
    'today.page':
      '페이지, 표지, 로고가 더는 보이지 않습니다. 커뮤니티는 «준비 중»이 되어 운영진만 볼 수 있습니다.',
    'today.people':
      '구성원과 역할, 모임, 커뮤니티의 AI와 그 키, 설정은 그대로 있습니다. 다만 커뮤니티는 사람들의 목록에서 사라집니다.',
    'today.balance':
      '충전할 수 없습니다. 있는 잔액은 그대로입니다. 월드가 있다면 사용한 날만큼은 계속 청구됩니다(검토 필요).',
    'trash.restore':
      '커뮤니티의 소유자나 운영진이 «되돌리기»를 누를 수 있습니다. 페이지가 다시 보이고 모든 것이 제자리에 있습니다. {trashDays}일이 지나면 할 수 없습니다.',
    'trash.balance': '잔액은 삭제의 밤까지 그대로 있으며 충전할 수 없습니다.',
    'night.page': '커뮤니티의 카드, 표지, 로고가 삭제됩니다.',
    'night.people': '커뮤니티의 구성원이 삭제됩니다: 구성원, 역할, 팔로워, 가입 요청.',
    'night.encounters':
      '모임과 참석 예정자 목록이 삭제됩니다. 운영진 등록부에 있는 모임 카드는 «등록부에서 제거»로 따로 제거합니다.',
    'night.agents': '커뮤니티의 AI와 접근 키가 삭제됩니다. 작동하지 않게 됩니다.',
    'night.settings': '설정, 규칙, 월드가 놓여 있던 자리가 삭제됩니다.',
    'night.refund':
      '카드로 결제한 충전마다, 남은 금액의 환불 지시가 만들어져 결제한 카드로 돌아갑니다. 영업일 약 {refundDays}일 안에 도착해야 합니다. 현재는 지시가 기록만 되며, Stripe로 보내는 것은 아직 구현되지 않았습니다.',
    'night.gifts': '운영진이 선물한 잔액은 환불되지 않습니다. 아무도 결제하지 않았기 때문입니다.',
    'books.ledger':
      '장부는 삭제되지 않습니다: 충전, 청구서, 프로필 이름, 월드 기록. 잠근 채 보관됩니다. 세금이나 법적 청구에만 열리며 다른 용도로는 쓰이지 않습니다.',
    'books.logs':
      '활동 기록(커뮤니티에서 누가 무엇을 했는지)은 현재 행동한 사람의 지갑 정보와 함께 보관됩니다. 더 일찍 삭제해야 하는지는 변호사에게 열려 있는 질문입니다.',
    'books.archive':
      '커뮤니티의 아카이브(포지의 저장소)는 현재 폐쇄 과정에서 건드리지 않습니다. 어떻게 할지는 미정입니다.',
    'after.books': '잠긴 장부가 파기됩니다. 현재는 수동 단계이며 자동으로 이루어지지 않습니다.',
  },
};

const PT_BR: ClosureTimelineWords = {
  ...EN,
  stepOf: 'Passo {n} de {total}',
  back: 'Voltar',
  next: 'Próximo',
  progress: 'Etapas do encerramento',
  allTitle: 'O caminho todo, num relance',
  lastLead:
    'Último passo. Você viu o que acontece com cada coisa e por quê. Se estiver de acordo, digite o id e confirme.',
  whyLabel: 'Por quê',
  legalLabel: 'Base legal',
  toConfirm: 'ainda a confirmar com a contabilidade e o advogado',
  openCondition: 'só se o saldo contar como dinheiro eletrônico; é uma dúvida em aberto',
  pendingLabel: 'Pendente',
  reversibleLabel: 'Dá para desfazer',
  finalLabel: 'Não dá para desfazer',
  effects: {
    hidden: 'Fica oculto',
    kept: 'Fica guardado',
    refused: 'Sem recargas',
    reversible: 'Recuperável',
    erased: 'É apagado',
    refunded: 'É devolvido',
    notRefunded: 'Não é devolvido',
    locked: 'Bloqueada',
    untouched: 'Não é tocado',
    destroyed: 'É destruída',
  },
  kinds: {
    page: 'Página e logo',
    people: 'Pessoas',
    encounters: 'Encontros',
    agents: 'IAs e suas chaves',
    settings: 'Ajustes e regras',
    balance: 'Saldo',
    books: 'Contabilidade',
    logs: 'Registros de atividade',
    archive: 'Arquivo',
  },
  stages: {
    today: {
      title: 'Hoje',
      short: 'Hoje',
      when: 'Ao confirmar, em {date}.',
      summary: 'A página fica oculta. Nada é apagado.',
      why: 'Encerrar é um primeiro passo que dá para desfazer. Por isso, hoje nada é apagado.',
    },
    trash: {
      title: 'Dias 1–{trashDays}: na lixeira',
      short: 'Lixeira',
      when: 'Até {date}.',
      summary: 'Você pode recuperá-la quando quiser. Ainda nada é apagado.',
      why: 'Um erro ou uma mudança de ideia não custa nada: dentro desse prazo, a comunidade volta como estava.',
    },
    night: {
      title: 'A noite de {date}',
      short: 'Apagado',
      when: 'De madrugada, no fechamento da noite, quando a lixeira termina.',
      summary: 'As pessoas e o conteúdo são apagados. O saldo que foi pago é devolvido.',
      why: 'Passado o prazo, ninguém deve continuar guardando dados de pessoas que já não são necessários. E o dinheiro que as pessoas pagaram volta para elas.',
    },
    books: {
      title: 'Até {date}',
      short: 'Bloqueio',
      when: 'Durante {years} anos a partir da noite em que foi apagada.',
      summary: 'Só fica a contabilidade, bloqueada.',
      why: 'A lei obriga a guardar os livros e os comprovantes por um tempo. Ficam guardados bloqueados: só se abrem se for preciso por impostos ou por uma reclamação legal, e ninguém os usa para outra coisa.',
    },
    after: {
      title: 'Depois',
      short: 'Depois',
      when: 'A partir de {date}.',
      summary: 'A contabilidade é destruída.',
      why: 'Quando o prazo legal acaba, não há mais motivo para guardar nada.',
    },
  },
  items: {
    'today.page':
      'A página, a capa e o logo deixam de aparecer. A comunidade passa a «preparada»: só a casa a vê.',
    'today.people':
      'As pessoas com seus papéis, os encontros, as IAs da comunidade com suas chaves e os ajustes continuam onde estavam. Mas a comunidade some das listas das pessoas.',
    'today.balance':
      'Não dá para recarregar saldo. O que há fica como está. Se tiver mundos, eles continuam sendo cobrados pelos dias de uso (isso está para revisão).',
    'trash.restore':
      'Quem for dono da comunidade, ou a casa, pode apertar «Recuperar». A página volta a aparecer e tudo continua no lugar. Passados {trashDays} dias, não dá mais.',
    'trash.balance': 'O saldo continua lá, sem recargas, até a noite em que for apagada.',
    'night.page': 'A ficha, a capa e o logo da comunidade são apagados.',
    'night.people':
      'As pessoas da comunidade são apagadas: membros, papéis, quem a seguia e os pedidos para entrar.',
    'night.encounters':
      'Os encontros e a lista de quem ia são apagados. As fichas dos encontros no registro da casa são retiradas à parte, com «Retirar do registro».',
    'night.agents':
      'As IAs da comunidade e suas chaves de acesso são apagadas. Elas param de funcionar.',
    'night.settings':
      'Os ajustes, as regras e os lugares onde seus mundos estavam colocados são apagados.',
    'night.refund':
      'Para cada recarga paga com cartão, é feita uma ordem de devolução do que sobrou dela, para o cartão que pagou. Deve chegar em cerca de {refundDays} dias úteis. Hoje as ordens só são registradas: enviá-las ao Stripe ainda não está feito.',
    'night.gifts': 'O saldo que a casa deu de presente não é devolvido: ninguém o pagou.',
    'books.ledger':
      'A contabilidade não é apagada: as recargas, as faturas, o nome do perfil e os registros dos mundos. Ficam guardadas bloqueadas. Só se abrem para uma reclamação de impostos ou legal; ninguém as usa para mais nada.',
    'books.logs':
      'Os registros de atividade (quem fez o quê na comunidade) hoje são guardados, com as carteiras de quem agiu. Se devem ser apagados antes é uma dúvida em aberto para o advogado.',
    'books.archive':
      'O arquivo da comunidade (seu repositório na forja) hoje não é tocado pelo encerramento. O que fazer com ele está pendente.',
    'after.books':
      'A contabilidade bloqueada é destruída. Hoje é um passo manual: ninguém o faz sozinho ainda.',
  },
};

export const CLOSURE_TIMELINE_UI: Readonly<Record<SupportedLocale, ClosureTimelineWords>> = {
  es: ES,
  en: EN,
  ja: JA,
  ko: KO,
  'pt-br': PT_BR,
};
