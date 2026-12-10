/**
 * The house's room «Comunidades» (2026-12-01, local trial): every community of
 * the register, published or prepared, with the house's own editor of its
 * card and the form that opens a new one. Screen words only.
 */
import type { SupportedLocale } from '@numinia/domain';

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
  readonly id: string;
  readonly idHint: string;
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
    id: 'Identificador',
    idHint: 'Minúsculas, números y guiones; va en la dirección y no cambia después.',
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
    id: 'Id',
    idHint: 'Lowercase letters, digits and hyphens; it goes in the address and never changes.',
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
    id: 'ID',
    idHint: '小文字・数字・ハイフン。アドレスに使われ、後から変わりません。',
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
    id: 'ID',
    idHint: '소문자, 숫자, 하이픈. 주소에 쓰이며 나중에 바뀌지 않습니다.',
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
    id: 'Identificador',
    idHint: 'Minúsculas, números e hífens; vai no endereço e não muda depois.',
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
