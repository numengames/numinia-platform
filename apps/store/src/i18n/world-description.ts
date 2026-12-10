/**
 * The words of a world's description (D-124, 2026-12-05): the section of the
 * world's page that shows it and the «Editar» of whoever runs the community
 * that keeps the world, five locales. The card is the line the lists show; the
 * description is the document in the community's archive. Both are written in
 * Spanish and in English — the other three locales read the English — so the
 * editor names both, as the community's cover does.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface WorldDescriptionWords {
  /** The page's section: about the world. */
  readonly title: string;
  /** Said to those who may write it, while the world has none. */
  readonly none: string;
  readonly edit: string;
  /** The button's accessible name; `{x}` is the world's name. */
  readonly editLabel: string;
  readonly form: string;
  readonly card: string;
  readonly description: string;
  readonly spanish: string;
  readonly english: string;
  readonly save: string;
  readonly cancel: string;
  readonly saving: string;
  readonly saved: string;
  readonly failed: string;
  readonly refused: string;
  readonly forbidden: string;
  readonly notConfigured: string;
  readonly notImplemented: string;
  readonly problemEmpty: string;
  readonly problemLong: string;
  /** Where the document lives, said under the form. */
  readonly archiveNote: string;
}

const ES: WorldDescriptionWords = {
  title: 'Sobre este mundo',
  none: 'Este mundo aún no tiene descripción.',
  edit: 'Editar',
  editLabel: 'Editar la descripción de {x}',
  form: 'La descripción del mundo',
  card: 'Tarjeta',
  description: 'Descripción',
  spanish: 'Español',
  english: 'English',
  save: 'Guardar',
  cancel: 'Cancelar',
  saving: 'Guardando…',
  saved: 'Guardado',
  failed: 'No se pudo guardar. Inténtalo de nuevo.',
  refused: 'Revisa los textos: algo no cabe.',
  forbidden: 'Solo quien gestiona la comunidad de este mundo puede editarlo.',
  notConfigured: 'Esta instalación no tiene dónde guardar la descripción.',
  notImplemented: 'Aquí todavía no se puede guardar la descripción.',
  problemEmpty: 'Escribe la tarjeta o la descripción.',
  problemLong: 'No cabe: acórtalo.',
  archiveNote: 'Se guarda en el archivo de la comunidad, en worlds/<mundo>/description.md.',
};

const EN: WorldDescriptionWords = {
  title: 'About this world',
  none: 'This world has no description yet.',
  edit: 'Edit',
  editLabel: 'Edit the description of {x}',
  form: 'The world’s description',
  card: 'Card',
  description: 'Description',
  spanish: 'Español',
  english: 'English',
  save: 'Save',
  cancel: 'Cancel',
  saving: 'Saving…',
  saved: 'Saved',
  failed: 'It could not be saved. Try again.',
  refused: 'Check the texts: something does not fit.',
  forbidden: 'Only whoever runs this world’s community may edit it.',
  notConfigured: 'This install has nowhere to save the description.',
  notImplemented: 'The description cannot be saved here yet.',
  problemEmpty: 'Write the card or the description.',
  problemLong: 'It does not fit: shorten it.',
  archiveNote: 'It is kept in the community’s archive, at worlds/<world>/description.md.',
};

const JA: WorldDescriptionWords = {
  ...EN,
  title: 'このワールドについて',
  none: 'このワールドにはまだ説明がありません。',
  edit: '編集',
  editLabel: '{x} の説明を編集',
  form: 'ワールドの説明',
  card: 'カード',
  description: '説明',
  save: '保存',
  cancel: 'キャンセル',
  saving: '保存中…',
  saved: '保存しました',
  failed: '保存できませんでした。もう一度お試しください。',
  refused: '文章を確認してください。収まらない箇所があります。',
  forbidden: 'このワールドのコミュニティを運営する人だけが編集できます。',
  notConfigured: 'この環境には説明の保存先がありません。',
  notImplemented: 'ここではまだ説明を保存できません。',
  problemEmpty: 'カードか説明を書いてください。',
  problemLong: '長すぎます。短くしてください。',
  archiveNote: 'コミュニティのアーカイブの worlds/<world>/description.md に保存されます。',
};

const KO: WorldDescriptionWords = {
  ...EN,
  title: '이 월드에 대하여',
  none: '이 월드에는 아직 설명이 없습니다.',
  edit: '편집',
  editLabel: '{x} 설명 편집',
  form: '월드 설명',
  card: '카드',
  description: '설명',
  save: '저장',
  cancel: '취소',
  saving: '저장 중…',
  saved: '저장했습니다',
  failed: '저장하지 못했습니다. 다시 시도하세요.',
  refused: '글을 확인하세요. 들어가지 않는 곳이 있습니다.',
  forbidden: '이 월드의 커뮤니티를 운영하는 사람만 편집할 수 있습니다.',
  notConfigured: '이 설치에는 설명을 저장할 곳이 없습니다.',
  notImplemented: '여기서는 아직 설명을 저장할 수 없습니다.',
  problemEmpty: '카드나 설명을 쓰세요.',
  problemLong: '너무 깁니다. 줄여 주세요.',
  archiveNote: '커뮤니티 아카이브의 worlds/<world>/description.md 에 저장됩니다.',
};

const PT_BR: WorldDescriptionWords = {
  ...EN,
  title: 'Sobre este mundo',
  none: 'Este mundo ainda não tem descrição.',
  edit: 'Editar',
  editLabel: 'Editar a descrição de {x}',
  form: 'A descrição do mundo',
  card: 'Cartão',
  description: 'Descrição',
  save: 'Salvar',
  cancel: 'Cancelar',
  saving: 'Salvando…',
  saved: 'Salvo',
  failed: 'Não foi possível salvar. Tente de novo.',
  refused: 'Confira os textos: algo não cabe.',
  forbidden: 'Só quem cuida da comunidade deste mundo pode editá-lo.',
  notConfigured: 'Esta instalação não tem onde salvar a descrição.',
  notImplemented: 'A descrição ainda não pode ser salva aqui.',
  problemEmpty: 'Escreva o cartão ou a descrição.',
  problemLong: 'Não cabe: encurte.',
  archiveNote: 'Fica no arquivo da comunidade, em worlds/<world>/description.md.',
};

export const WORLD_DESCRIPTION_UI: Readonly<Record<SupportedLocale, WorldDescriptionWords>> = {
  es: ES,
  en: EN,
  ja: JA,
  ko: KO,
  'pt-br': PT_BR,
};
