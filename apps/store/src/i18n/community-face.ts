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
  readonly deleteTitle: string;
  /** `{n}`: how many encounters go with it. */
  readonly deleteText: string;
  readonly deleteButton: string;
  /** `{name}`. */
  readonly deleteAsk: string;
  /** `{id}`: what to type to confirm. */
  readonly deleteType: string;
  readonly deleteConfirm: string;
  readonly deleting: string;
  readonly deleteFailed: string;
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
  deleteTitle: 'Eliminar esta comunidad',
  deleteText:
    'Se borra su ficha del registro: su portada, su sitio en las listas y en los menús, y sus encuentros ({n}). Su archivo y su saldo no se tocan. No se puede deshacer desde aquí.',
  deleteButton: 'Eliminar comunidad',
  deleteAsk: '¿Eliminar {name}?',
  deleteType: 'Para confirmarlo, escribe {id}',
  deleteConfirm: 'Sí, eliminarla',
  deleting: 'Eliminando…',
  deleteFailed: 'No se ha podido eliminar. Inténtalo de nuevo.',
  founderLocked: 'La comunidad que fundó la ciudad no se puede ocultar ni eliminar.',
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
  deleteTitle: 'Delete this community',
  deleteText:
    'Its card leaves the register: its cover, its place in the lists and menus, and its encounters ({n}). Its archive and its balance are not touched. It cannot be undone from here.',
  deleteButton: 'Delete community',
  deleteAsk: 'Delete {name}?',
  deleteType: 'To confirm, type {id}',
  deleteConfirm: 'Yes, delete it',
  deleting: 'Deleting…',
  deleteFailed: 'It could not be deleted. Try again.',
  founderLocked: 'The community that founded the city cannot be hidden or deleted.',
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
  deleteTitle: 'このコミュニティを削除',
  deleteText:
    '登録からカードが消えます：表紙、一覧とメニューの項目、集まり（{n} 件）。アーカイブと残高はそのままです。ここからは元に戻せません。',
  deleteButton: 'コミュニティを削除',
  deleteAsk: '{name} を削除しますか？',
  deleteType: '確認のため {id} と入力してください',
  deleteConfirm: 'はい、削除する',
  deleting: '削除中…',
  deleteFailed: '削除できませんでした。もう一度お試しください。',
  founderLocked: '街を創設したコミュニティは非公開にも削除にもできません。',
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
  deleteTitle: '이 커뮤니티 삭제',
  deleteText:
    '등록부에서 카드가 지워집니다: 표지, 목록과 메뉴의 자리, 모임({n}개). 아카이브와 잔액은 그대로입니다. 여기서는 되돌릴 수 없습니다.',
  deleteButton: '커뮤니티 삭제',
  deleteAsk: '{name}을(를) 삭제할까요?',
  deleteType: '확인하려면 {id} 을(를) 입력하세요',
  deleteConfirm: '네, 삭제합니다',
  deleting: '삭제 중…',
  deleteFailed: '삭제하지 못했습니다. 다시 시도하세요.',
  founderLocked: '도시를 세운 커뮤니티는 숨기거나 삭제할 수 없습니다.',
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
  deleteTitle: 'Excluir esta comunidade',
  deleteText:
    'A ficha sai do registro: a capa, o lugar nas listas e nos menus, e os encontros ({n}). O arquivo e o saldo não mudam. Não dá para desfazer daqui.',
  deleteButton: 'Excluir comunidade',
  deleteAsk: 'Excluir {name}?',
  deleteType: 'Para confirmar, digite {id}',
  deleteConfirm: 'Sim, excluir',
  deleting: 'Excluindo…',
  deleteFailed: 'Não foi possível excluir. Tente de novo.',
  founderLocked: 'A comunidade que fundou a cidade não pode ser ocultada nem excluída.',
};

export const COMMUNITY_FACE_UI: Readonly<Record<SupportedLocale, CommunityFaceWords>> = {
  es: ES,
  en: EN,
  ja: JA,
  ko: KO,
  'pt-br': PT_BR,
};
