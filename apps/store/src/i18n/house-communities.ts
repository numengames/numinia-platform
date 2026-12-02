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
  },
};
