/**
 * The words of a community's face, edited by whoever runs it (2026-12-04):
 * its name, its cities, what it does, its kind, its summary, its links and
 * its logo. Ajustes › General («La portada») and the «Editar» of the cover, five
 * locales. A community is «comunidad»; what it does, its kind and its summary
 * are written in Spanish and in English, and the other three locales read
 * the English, so the editors name both.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface CommunityFaceWords {
  readonly title: string;
  /** The community's name, written once for every language. */
  readonly name: string;
  /** Its cities: «ciudades» on screen. */
  readonly places: string;
  readonly does: string;
  readonly kind: string;
  readonly summary: string;
  readonly links: string;
  readonly linkLabel: string;
  readonly linkHref: string;
  readonly addLink: string;
  /** `{label}`: the accessible name of a link's remove button. */
  readonly removeLink: string;
  readonly spanish: string;
  readonly english: string;
  readonly logo: string;
  readonly uploadLogo: string;
  readonly changeLogo: string;
  readonly removeLogo: string;
  readonly preview: string;
  readonly edit: string;
  readonly save: string;
  readonly cancel: string;
  readonly saving: string;
  readonly saved: string;
  readonly failed: string;
  readonly logoType: string;
  readonly logoSize: string;
  readonly logoFailed: string;
  readonly refused: string;
  /** Beside a required text left empty. */
  readonly problemEmpty: string;
  /** Under the cities when none is chosen. */
  readonly problemPlaces: string;
  /** Under a link that lacks its name or whose address is not an https one. */
  readonly problemLink: string;
  /** The heading of the cover while it is being edited. */
  readonly editTitle: string;
  /** The switch that says which language the texts are written in. */
  readonly textsIn: string;
  /** A dot on a language whose texts have something wrong. */
  readonly langProblem: string;
  /** The «zona delicada» at the foot of the editor: only an Oracle sees it. */
  readonly dangerTitle: string;
  readonly dangerIntro: string;
  readonly visibilityTitle: string;
  readonly visibilityPublished: string;
  readonly visibilityPrepared: string;
  readonly publish: string;
  readonly unpublish: string;
  /** Closing (D-131): the trash, then the erasing, then the books. `{trashDays}`, `{years}` and `{refundDays}` are filled from the named terms. */
  readonly closeTitle: string;
  readonly closeText: string;
  readonly closePhase1: string;
  readonly closePhase2: string;
  readonly closePhase3: string;
  /** Said under the phases: the terms are still to be confirmed. */
  readonly closeToConfirm: string;
  readonly closeButton: string;
  /** `{name}`. */
  readonly closeAsk: string;
  readonly closeDialog: string;
  /** `{id}`: what to type to confirm. */
  readonly closeType: string;
  readonly closeConfirm: string;
  readonly closing: string;
  readonly closeFailed: string;
  readonly closeNoTill: string;
  readonly trashTitle: string;
  /** `{date}`: when it is erased. */
  readonly trashText: string;
  /** `{date}`: the term that ran out. */
  readonly trashDue: string;
  readonly restoreButton: string;
  readonly restoring: string;
  readonly restoreFailed: string;
  readonly purgedTitle: string;
  /** `{date}`: until when the books stay locked. */
  readonly purgedText: string;
  /** `{amount}`: what is still to be sent back to whoever paid it. */
  readonly purgedRefund: string;
  readonly removeTitle: string;
  /** `{n}`: how many encounters go with it. */
  readonly removeText: string;
  readonly removeButton: string;
  /** `{name}`. */
  readonly removeAsk: string;
  readonly removeConfirm: string;
  readonly removing: string;
  readonly removeFailed: string;
  readonly founderLocked: string;
}

const ES: CommunityFaceWords = {
  title: 'La portada de la comunidad',
  name: 'Nombre',
  places: 'Ciudades',
  does: 'Qué hace',
  kind: 'Tipo',
  summary: 'Resumen',
  links: 'Enlaces',
  linkLabel: 'Nombre',
  linkHref: 'Dirección (https://)',
  addLink: 'Añadir enlace',
  removeLink: 'Quitar el enlace {label}',
  spanish: 'Español',
  english: 'English',
  logo: 'Logo',
  uploadLogo: 'Subir logo',
  changeLogo: 'Cambiar logo',
  removeLogo: 'Quitar logo',
  preview: 'Así se verá',
  edit: 'Editar',
  save: 'Guardar',
  cancel: 'Cancelar',
  saving: 'Guardando…',
  saved: 'Guardado',
  failed: 'No se ha podido guardar. Inténtalo de nuevo.',
  logoType: 'El logo ha de ser un PNG, JPEG o WebP.',
  logoSize: 'El logo pesa más de 200 KB.',
  logoFailed: 'No se ha podido subir el logo.',
  refused: 'Revisa los textos y los enlaces: algo no cabe.',
  problemEmpty: 'Escribe algo aquí.',
  problemPlaces: 'Elige al menos una ciudad.',
  problemLink: 'Cada enlace lleva un nombre y una dirección que empieza por https://.',
  editTitle: 'Editar la comunidad',
  textsIn: 'Textos en',
  langProblem: 'Falta algo en este idioma',
  dangerTitle: 'Zona delicada',
  dangerIntro:
    'Lo que se hace aquí cambia la comunidad para todo el mundo. Solo lo ven los Oráculos.',
  visibilityTitle: 'Visibilidad',
  visibilityPublished: 'Publicada: su portada sale en la ciudad y cualquiera la ve.',
  visibilityPrepared: 'Preparada: no sale en la ciudad; solo la casa la ve.',
  publish: 'Publicar',
  unpublish: 'Pasar a preparada',
  closeTitle: 'Cerrar esta comunidad',
  closeText: 'Cerrar una comunidad tiene tres fases:',
  closePhase1:
    'Papelera, {trashDays} días: su página deja de verse, pero puedes recuperarla cuando quieras dentro de ese plazo.',
  closePhase2:
    'Después se borran la página, las personas y el contenido, y se devuelve el saldo pagado a quien pagó cada recarga (lo regalado no se devuelve; la devolución llega en unos {refundDays} días hábiles).',
  closePhase3: 'La contabilidad se guarda bloqueada {years} años y luego se destruye.',
  closeToConfirm: 'Estos plazos están por confirmar con la gestoría y el abogado.',
  closeButton: 'Cerrar la comunidad',
  closeAsk: '¿Cerrar {name}?',
  closeDialog:
    'Irá a la papelera {trashDays} días y su página dejará de verse. Dentro de ese plazo puedes recuperarla; después se borra.',
  closeType: 'Para confirmarlo, escribe {id}',
  closeConfirm: 'Sí, cerrarla',
  closing: 'Cerrando…',
  closeFailed: 'No se ha podido cerrar. Inténtalo de nuevo.',
  closeNoTill: 'La caja no responde: ahora no se puede cerrar ni recuperar.',
  trashTitle: 'En la papelera',
  trashText:
    'Cerrada. Se borrará el {date}; hasta entonces puedes recuperarla. Su página no se ve.',
  trashDue:
    'Su plazo en la papelera terminó el {date}: se borra en el próximo cierre de la noche y ya no se puede recuperar.',
  restoreButton: 'Recuperar',
  restoring: 'Recuperando…',
  restoreFailed: 'No se ha podido recuperar. Inténtalo de nuevo.',
  purgedTitle: 'Borrada',
  purgedText:
    'Se han borrado su página, sus personas y su contenido. La contabilidad queda bloqueada hasta el {date} y luego se destruye (plazo por confirmar con la gestoría y el abogado).',
  purgedRefund: 'Saldo por devolver a quien lo pagó: {amount}.',
  removeTitle: 'Retirar del registro',
  removeText:
    'Quita su ficha del registro: su portada y sus encuentros ({n}). Su archivo no se toca. No se puede deshacer desde aquí.',
  removeButton: 'Retirar del registro',
  removeAsk: '¿Retirar {name} del registro?',
  removeConfirm: 'Sí, retirarla',
  removing: 'Retirando…',
  removeFailed: 'No se ha podido retirar. Inténtalo de nuevo.',
  founderLocked: 'La comunidad que fundó la ciudad no se puede ocultar ni cerrar.',
};

const EN: CommunityFaceWords = {
  title: 'The community’s cover',
  name: 'Name',
  places: 'Cities',
  does: 'What it does',
  kind: 'Kind',
  summary: 'Summary',
  links: 'Links',
  linkLabel: 'Name',
  linkHref: 'Address (https://)',
  addLink: 'Add a link',
  removeLink: 'Remove the link {label}',
  spanish: 'Español',
  english: 'English',
  logo: 'Logo',
  uploadLogo: 'Upload a logo',
  changeLogo: 'Change logo',
  removeLogo: 'Remove logo',
  preview: 'How it will look',
  edit: 'Edit',
  save: 'Save',
  cancel: 'Cancel',
  saving: 'Saving…',
  saved: 'Saved',
  failed: 'It could not be saved. Try again.',
  logoType: 'The logo must be a PNG, JPEG or WebP.',
  logoSize: 'The logo weighs more than 200 KB.',
  logoFailed: 'The logo could not be uploaded.',
  refused: 'Check the texts and the links: something does not fit.',
  problemEmpty: 'Write something here.',
  problemPlaces: 'Choose at least one city.',
  problemLink: 'Each link needs a name and an address that starts with https://.',
  editTitle: 'Edit the community',
  textsIn: 'Texts in',
  langProblem: 'Something is missing in this language',
  dangerTitle: 'Danger zone',
  dangerIntro: 'What is done here changes the community for everyone. Only Oracles see it.',
  visibilityTitle: 'Visibility',
  visibilityPublished: 'Published: its cover shows in the city and anyone sees it.',
  visibilityPrepared: 'Prepared: it does not show in the city; only the house sees it.',
  publish: 'Publish',
  unpublish: 'Make it prepared',
  closeTitle: 'Close this community',
  closeText: 'Closing a community has three phases:',
  closePhase1:
    'Trash, {trashDays} days: its page stops showing, but you can take it back at any time within that term.',
  closePhase2:
    'Then its page, its people and its content are erased, and the paid balance goes back to whoever paid each top-up (what was given is not given back; the refund takes about {refundDays} business days).',
  closePhase3: 'The books are kept locked for {years} years and then destroyed.',
  closeToConfirm: 'These terms are still to be confirmed with the accountant and the lawyer.',
  closeButton: 'Close the community',
  closeAsk: 'Close {name}?',
  closeDialog:
    'It goes to the trash for {trashDays} days and its page stops showing. Within that term you can take it back; after it, it is erased.',
  closeType: 'To confirm, type {id}',
  closeConfirm: 'Yes, close it',
  closing: 'Closing…',
  closeFailed: 'It could not be closed. Try again.',
  closeNoTill: 'The till does not answer: it cannot be closed or taken back now.',
  trashTitle: 'In the trash',
  trashText:
    'Closed. It will be erased on {date}; until then you can take it back. Its page is not shown.',
  trashDue:
    'Its term in the trash ended on {date}: it is erased at the next nightly close and can no longer be taken back.',
  restoreButton: 'Take it back',
  restoring: 'Taking it back…',
  restoreFailed: 'It could not be taken back. Try again.',
  purgedTitle: 'Erased',
  purgedText:
    'Its page, its people and its content have been erased. The books stay locked until {date} and are then destroyed (term to be confirmed with the accountant and the lawyer).',
  purgedRefund: 'Balance still to be sent back to whoever paid it: {amount}.',
  removeTitle: 'Remove from the register',
  removeText:
    'Takes its card out of the register: its cover and its encounters ({n}). Its archive is not touched. It cannot be undone from here.',
  removeButton: 'Remove from the register',
  removeAsk: 'Remove {name} from the register?',
  removeConfirm: 'Yes, remove it',
  removing: 'Removing…',
  removeFailed: 'It could not be removed. Try again.',
  founderLocked: 'The community that founded the city cannot be hidden or closed.',
};

const JA: CommunityFaceWords = {
  ...EN,
  title: 'コミュニティの表紙',
  name: '名前',
  places: '都市',
  does: '何をしているか',
  kind: '種類',
  summary: '概要',
  links: 'リンク',
  linkLabel: '名前',
  linkHref: 'アドレス (https://)',
  addLink: 'リンクを追加',
  removeLink: 'リンク {label} を削除',
  logo: 'ロゴ',
  uploadLogo: 'ロゴをアップロード',
  changeLogo: 'ロゴを変更',
  removeLogo: 'ロゴを削除',
  preview: '表示イメージ',
  edit: '編集',
  save: '保存',
  cancel: 'キャンセル',
  saving: '保存中…',
  saved: '保存しました',
  failed: '保存できませんでした。もう一度お試しください。',
  logoType: 'ロゴは PNG、JPEG、WebP にしてください。',
  logoSize: 'ロゴが 200 KB を超えています。',
  logoFailed: 'ロゴをアップロードできませんでした。',
  refused: 'テキストとリンクを確認してください。',
  problemEmpty: 'ここに入力してください。',
  problemPlaces: '都市を少なくとも1つ選んでください。',
  problemLink: 'リンクには名前と、https:// で始まるアドレスが必要です。',
  editTitle: 'コミュニティを編集',
  textsIn: 'テキストの言語',
  langProblem: 'この言語に未入力があります',
  dangerTitle: '危険な操作',
  dangerIntro: 'ここでの操作は全員にとってコミュニティを変えます。オラクルだけに表示されます。',
  visibilityTitle: '公開範囲',
  visibilityPublished: '公開中：表紙が街に表示され、誰でも見られます。',
  visibilityPrepared: '準備中：街には表示されず、運営だけが見られます。',
  publish: '公開する',
  unpublish: '準備中に戻す',
  closeTitle: 'このコミュニティを閉鎖',
  closeText: 'コミュニティの閉鎖には3つの段階があります：',
  closePhase1:
    'ごみ箱、{trashDays} 日間：ページは表示されなくなりますが、この期間内ならいつでも元に戻せます。',
  closePhase2:
    'その後、ページ、メンバー、コンテンツが削除され、支払われた残高は各チャージを支払った人に返金されます（贈られた分は返金されません。返金には約 {refundDays} 営業日かかります）。',
  closePhase3: '帳簿は {years} 年間ロックして保管され、その後破棄されます。',
  closeToConfirm: 'これらの期間は、税理士と弁護士に確認中です。',
  closeButton: 'コミュニティを閉鎖',
  closeAsk: '{name} を閉鎖しますか？',
  closeDialog:
    '{trashDays} 日間ごみ箱に入り、ページは表示されなくなります。この期間内なら元に戻せます。過ぎると削除されます。',
  closeType: '確認のため {id} と入力してください',
  closeConfirm: 'はい、閉鎖する',
  closing: '閉鎖中…',
  closeFailed: '閉鎖できませんでした。もう一度お試しください。',
  closeNoTill: 'レジが応答しません。今は閉鎖も復元もできません。',
  trashTitle: 'ごみ箱の中',
  trashText: '閉鎖済み。{date} に削除されます。それまでは元に戻せます。ページは表示されません。',
  trashDue: 'ごみ箱の期間は {date} に終了しました。次の夜間締めで削除され、元に戻せません。',
  restoreButton: '元に戻す',
  restoring: '元に戻しています…',
  restoreFailed: '元に戻せませんでした。もう一度お試しください。',
  purgedTitle: '削除済み',
  purgedText:
    'ページ、メンバー、コンテンツは削除されました。帳簿は {date} までロックされ、その後破棄されます（期間は税理士と弁護士に確認中）。',
  purgedRefund: '支払った人に返金予定の残高：{amount}。',
  removeTitle: '登録から外す',
  removeText:
    '登録からカードを外します：表紙と集まり（{n} 件）。アーカイブはそのままです。ここからは元に戻せません。',
  removeButton: '登録から外す',
  removeAsk: '{name} を登録から外しますか？',
  removeConfirm: 'はい、外す',
  removing: '外しています…',
  removeFailed: '外せませんでした。もう一度お試しください。',
  founderLocked: '街を創設したコミュニティは非公開にも閉鎖にもできません。',
};

const KO: CommunityFaceWords = {
  ...EN,
  title: '커뮤니티 표지',
  name: '이름',
  places: '도시',
  does: '하는 일',
  kind: '유형',
  summary: '요약',
  links: '링크',
  linkLabel: '이름',
  linkHref: '주소 (https://)',
  addLink: '링크 추가',
  removeLink: '링크 {label} 삭제',
  logo: '로고',
  uploadLogo: '로고 올리기',
  changeLogo: '로고 바꾸기',
  removeLogo: '로고 지우기',
  preview: '이렇게 보입니다',
  edit: '편집',
  save: '저장',
  cancel: '취소',
  saving: '저장 중…',
  saved: '저장했습니다',
  failed: '저장하지 못했습니다. 다시 시도하세요.',
  logoType: '로고는 PNG, JPEG 또는 WebP여야 합니다.',
  logoSize: '로고가 200 KB를 넘습니다.',
  logoFailed: '로고를 올리지 못했습니다.',
  refused: '글과 링크를 확인하세요.',
  problemEmpty: '여기에 입력하세요.',
  problemPlaces: '도시를 하나 이상 고르세요.',
  problemLink: '링크에는 이름과 https:// 로 시작하는 주소가 필요합니다.',
  editTitle: '커뮤니티 편집',
  textsIn: '글의 언어',
  langProblem: '이 언어에 빠진 내용이 있습니다',
  dangerTitle: '위험 구역',
  dangerIntro: '여기서 하는 일은 모두에게 커뮤니티를 바꿉니다. 오라클만 봅니다.',
  visibilityTitle: '공개 범위',
  visibilityPublished: '공개됨: 표지가 도시에 보이고 누구나 봅니다.',
  visibilityPrepared: '준비 중: 도시에 보이지 않고 운영진만 봅니다.',
  publish: '공개하기',
  unpublish: '준비 중으로 돌리기',
  closeTitle: '이 커뮤니티 폐쇄',
  closeText: '커뮤니티 폐쇄는 세 단계입니다:',
  closePhase1:
    '휴지통, {trashDays}일: 페이지는 보이지 않게 되지만 이 기간 안에는 언제든 되돌릴 수 있습니다.',
  closePhase2:
    '그다음 페이지, 구성원, 콘텐츠가 삭제되고, 결제된 잔액은 각 충전을 결제한 사람에게 환불됩니다(선물로 받은 금액은 환불되지 않으며, 환불에는 영업일 약 {refundDays}일이 걸립니다).',
  closePhase3: '장부는 {years}년 동안 잠금 상태로 보관된 뒤 파기됩니다.',
  closeToConfirm: '이 기간들은 세무사와 변호사에게 확인할 예정입니다.',
  closeButton: '커뮤니티 폐쇄',
  closeAsk: '{name}을(를) 폐쇄할까요?',
  closeDialog:
    '{trashDays}일 동안 휴지통에 들어가며 페이지는 보이지 않게 됩니다. 이 기간 안에는 되돌릴 수 있고, 지나면 삭제됩니다.',
  closeType: '확인하려면 {id} 을(를) 입력하세요',
  closeConfirm: '네, 폐쇄합니다',
  closing: '폐쇄 중…',
  closeFailed: '폐쇄하지 못했습니다. 다시 시도하세요.',
  closeNoTill: '정산 창구가 응답하지 않습니다. 지금은 폐쇄도 복구도 할 수 없습니다.',
  trashTitle: '휴지통에 있음',
  trashText: '폐쇄됨. {date}에 삭제됩니다. 그때까지 되돌릴 수 있습니다. 페이지는 보이지 않습니다.',
  trashDue: '휴지통 기간이 {date}에 끝났습니다. 다음 야간 마감에 삭제되며 더는 되돌릴 수 없습니다.',
  restoreButton: '되돌리기',
  restoring: '되돌리는 중…',
  restoreFailed: '되돌리지 못했습니다. 다시 시도하세요.',
  purgedTitle: '삭제됨',
  purgedText:
    '페이지, 구성원, 콘텐츠가 삭제되었습니다. 장부는 {date}까지 잠겨 있다가 파기됩니다(기간은 세무사와 변호사에게 확인할 예정).',
  purgedRefund: '결제한 사람에게 돌려줄 잔액: {amount}.',
  removeTitle: '등록부에서 제거',
  removeText:
    '등록부에서 카드를 제거합니다: 표지와 모임({n}개). 아카이브는 그대로입니다. 여기서는 되돌릴 수 없습니다.',
  removeButton: '등록부에서 제거',
  removeAsk: '{name}을(를) 등록부에서 제거할까요?',
  removeConfirm: '네, 제거합니다',
  removing: '제거 중…',
  removeFailed: '제거하지 못했습니다. 다시 시도하세요.',
  founderLocked: '도시를 세운 커뮤니티는 숨기거나 폐쇄할 수 없습니다.',
};

const PT_BR: CommunityFaceWords = {
  ...EN,
  title: 'A capa da comunidade',
  name: 'Nome',
  places: 'Cidades',
  does: 'O que faz',
  kind: 'Tipo',
  summary: 'Resumo',
  links: 'Links',
  linkLabel: 'Nome',
  linkHref: 'Endereço (https://)',
  addLink: 'Adicionar link',
  removeLink: 'Remover o link {label}',
  logo: 'Logo',
  uploadLogo: 'Enviar logo',
  changeLogo: 'Trocar logo',
  removeLogo: 'Remover logo',
  preview: 'Como vai ficar',
  edit: 'Editar',
  save: 'Salvar',
  cancel: 'Cancelar',
  saving: 'Salvando…',
  saved: 'Salvo',
  failed: 'Não foi possível salvar. Tente de novo.',
  logoType: 'O logo deve ser PNG, JPEG ou WebP.',
  logoSize: 'O logo pesa mais de 200 KB.',
  logoFailed: 'Não foi possível enviar o logo.',
  refused: 'Confira os textos e os links: algo não cabe.',
  problemEmpty: 'Escreva algo aqui.',
  problemPlaces: 'Escolha pelo menos uma cidade.',
  problemLink: 'Cada link precisa de um nome e de um endereço que comece com https://.',
  editTitle: 'Editar a comunidade',
  textsIn: 'Textos em',
  langProblem: 'Falta algo neste idioma',
  dangerTitle: 'Zona de perigo',
  dangerIntro: 'O que se faz aqui muda a comunidade para todos. Só os Oráculos veem.',
  visibilityTitle: 'Visibilidade',
  visibilityPublished: 'Publicada: a capa aparece na cidade e qualquer um a vê.',
  visibilityPrepared: 'Preparada: não aparece na cidade; só a casa a vê.',
  publish: 'Publicar',
  unpublish: 'Voltar a preparada',
  closeTitle: 'Encerrar esta comunidade',
  closeText: 'Encerrar uma comunidade tem três fases:',
  closePhase1:
    'Lixeira, {trashDays} dias: a página deixa de aparecer, mas você pode recuperá-la quando quiser dentro desse prazo.',
  closePhase2:
    'Depois, a página, as pessoas e o conteúdo são apagados, e o saldo pago volta para quem pagou cada recarga (o que foi dado de presente não volta; o reembolso leva cerca de {refundDays} dias úteis).',
  closePhase3: 'A contabilidade fica guardada, bloqueada, por {years} anos e depois é destruída.',
  closeToConfirm: 'Esses prazos ainda serão confirmados com a contabilidade e o advogado.',
  closeButton: 'Encerrar a comunidade',
  closeAsk: 'Encerrar {name}?',
  closeDialog:
    'Ela vai para a lixeira por {trashDays} dias e a página deixa de aparecer. Dentro desse prazo você pode recuperá-la; depois, ela é apagada.',
  closeType: 'Para confirmar, digite {id}',
  closeConfirm: 'Sim, encerrar',
  closing: 'Encerrando…',
  closeFailed: 'Não foi possível encerrar. Tente de novo.',
  closeNoTill: 'O caixa não responde: agora não dá para encerrar nem recuperar.',
  trashTitle: 'Na lixeira',
  trashText:
    'Encerrada. Será apagada em {date}; até lá você pode recuperá-la. A página não aparece.',
  trashDue:
    'O prazo na lixeira terminou em {date}: ela é apagada no próximo fechamento da noite e não dá mais para recuperar.',
  restoreButton: 'Recuperar',
  restoring: 'Recuperando…',
  restoreFailed: 'Não foi possível recuperar. Tente de novo.',
  purgedTitle: 'Apagada',
  purgedText:
    'A página, as pessoas e o conteúdo foram apagados. A contabilidade fica bloqueada até {date} e depois é destruída (prazo a confirmar com a contabilidade e o advogado).',
  purgedRefund: 'Saldo ainda a devolver a quem pagou: {amount}.',
  removeTitle: 'Retirar do registro',
  removeText:
    'Tira a ficha do registro: a capa e os encontros ({n}). O arquivo não é tocado. Não dá para desfazer daqui.',
  removeButton: 'Retirar do registro',
  removeAsk: 'Retirar {name} do registro?',
  removeConfirm: 'Sim, retirar',
  removing: 'Retirando…',
  removeFailed: 'Não foi possível retirar. Tente de novo.',
  founderLocked: 'A comunidade que fundou a cidade não pode ser ocultada nem encerrada.',
};

export const COMMUNITY_FACE_UI: Readonly<Record<SupportedLocale, CommunityFaceWords>> = {
  es: ES,
  en: EN,
  ja: JA,
  ko: KO,
  'pt-br': PT_BR,
};
