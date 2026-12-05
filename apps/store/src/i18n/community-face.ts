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
};

export const COMMUNITY_FACE_UI: Readonly<Record<SupportedLocale, CommunityFaceWords>> = {
  es: ES,
  en: EN,
  ja: JA,
  ko: KO,
  'pt-br': PT_BR,
};
