/**
 * The words of «Tu agenda»' community overlay (2026-12-12), in five locales:
 * a voluntary picker of communities whose public encounters are laid over the
 * person's own. `{n}` and `{name}` are filled by `fill()`.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface AgendaOverlayMessages {
  /** The fold's summary and the group's name. */
  readonly label: string;
  readonly hint: string;
  /** The submit button. */
  readonly apply: string;
  /** Beside a community: how many encounters are coming. `{n}` */
  readonly coming: string;
  readonly noneComing: string;
  /** The chips of what is chosen; `{name}` is the community. */
  readonly chosen: string;
  readonly remove: string;
  readonly clear: string;
  /** Over the overlaid list: what these are. */
  readonly overTitle: string;
  readonly overNote: string;
  /** Chosen, but nothing coming. */
  readonly overEmpty: string;
  /** Nothing of your own and something laid over. */
  readonly onlyOver: string;
}

const ES: AgendaOverlayMessages = {
  label: 'Calendarios de comunidades',
  hint: 'Elige comunidades para ver sus encuentros públicos junto a los tuyos. No te apunta a nada, solo vale en esta vista y no se guarda: queda en la dirección de la página.',
  apply: 'Mostrar',
  coming: '{n} por venir',
  noneComing: 'ninguno por venir',
  chosen: 'Mostrando: {name}',
  remove: 'Quitar {name}',
  clear: 'Quitar todas',
  overTitle: 'De las comunidades que has elegido',
  overNote: 'Públicos y solo para mirar: no estás apuntado.',
  overEmpty: 'Las comunidades elegidas no tienen encuentros por venir.',
  onlyOver:
    'Todavía no vas a ningún encuentro; aquí tienes los de las comunidades que has elegido.',
};
const EN: AgendaOverlayMessages = {
  label: 'Community calendars',
  hint: 'Choose communities to see their public encounters beside yours. It signs you up to nothing, only applies to this view, and is not stored: it stays in the page’s address.',
  apply: 'Show',
  coming: '{n} coming',
  noneComing: 'none coming',
  chosen: 'Showing: {name}',
  remove: 'Remove {name}',
  clear: 'Remove all',
  overTitle: 'From the communities you chose',
  overNote: 'Public and for looking only: you are not signed up.',
  overEmpty: 'The communities you chose have no encounters coming.',
  onlyOver: 'You are not going to any encounter yet; here are those of the communities you chose.',
};
const JA: AgendaOverlayMessages = {
  label: 'コミュニティのカレンダー',
  hint: 'コミュニティを選ぶと、その公開イベントが自分の予定と並んで表示されます。参加登録はされず、この画面だけに適用されます。選択は保存されず、ページのアドレスにだけ残ります。',
  apply: '表示',
  coming: '今後 {n} 件',
  noneComing: '今後の予定なし',
  chosen: '表示中: {name}',
  remove: '{name} を外す',
  clear: 'すべて外す',
  overTitle: '選んだコミュニティから',
  overNote: '公開情報で、閲覧のみです。参加登録はされていません。',
  overEmpty: '選んだコミュニティに今後のイベントはありません。',
  onlyOver: 'まだ参加するイベントはありません。選んだコミュニティのイベントを表示しています。',
};
const KO: AgendaOverlayMessages = {
  label: '커뮤니티 캘린더',
  hint: '커뮤니티를 고르면 공개 모임이 내 일정 옆에 표시됩니다. 참가 신청은 되지 않으며 이 화면에서만 적용됩니다. 선택은 저장되지 않고 페이지 주소에만 남습니다.',
  apply: '표시',
  coming: '예정 {n}개',
  noneComing: '예정 없음',
  chosen: '표시 중: {name}',
  remove: '{name} 빼기',
  clear: '모두 빼기',
  overTitle: '선택한 커뮤니티의 모임',
  overNote: '공개 정보이며 보기 전용입니다. 참가 신청은 되어 있지 않습니다.',
  overEmpty: '선택한 커뮤니티에 예정된 모임이 없습니다.',
  onlyOver: '아직 참가하는 모임이 없습니다. 선택한 커뮤니티의 모임을 보여 드립니다.',
};
const PT_BR: AgendaOverlayMessages = {
  label: 'Calendários de comunidades',
  hint: 'Escolha comunidades para ver seus encontros públicos junto aos seus. Não inscreve você em nada, vale só nesta tela e não fica guardado: está no endereço da página.',
  apply: 'Mostrar',
  coming: '{n} por vir',
  noneComing: 'nenhum por vir',
  chosen: 'Mostrando: {name}',
  remove: 'Remover {name}',
  clear: 'Remover todas',
  overTitle: 'Das comunidades que você escolheu',
  overNote: 'Públicos e só para ver: você não está inscrito.',
  overEmpty: 'As comunidades escolhidas não têm encontros por vir.',
  onlyOver: 'Você ainda não vai a nenhum encontro; aqui estão os das comunidades que escolheu.',
};

export const AGENDA_OVERLAY_UI: Readonly<Record<SupportedLocale, AgendaOverlayMessages>> = {
  es: ES,
  en: EN,
  ja: JA,
  ko: KO,
  'pt-br': PT_BR,
};
