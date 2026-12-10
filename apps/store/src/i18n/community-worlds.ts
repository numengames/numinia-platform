/**
 * The words of «Mundos» of a community (/communities/<id>/mundos/, 2026-12-04), five locales.
 * Castilian is the master: a community is «comunidad», its 3D place «mundo». The other
 * four are working translations, to be read over by a native speaker.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface CommunityWorldsMessages {
  /** `{x}`: the community's name. */
  readonly title: string;
  /** `{x}`: the community's name. */
  readonly lead: string;
  /** `{x}`: the community's name; the lead when it has more than one world. */
  readonly leadMany: string;
  /** `{x}`: the community's name; the lead when it has no world yet. */
  readonly leadNone: string;
  /** The honest state of a community with no world. */
  readonly noneTitle: string;
  /** `{x}`: the community's name. */
  readonly noneText: string;
  /** The link back to the community's page. */
  readonly noneBack: string;
  /** The link to the city's list of worlds. */
  readonly seeAll: string;
}

export const COMMUNITY_WORLDS_UI: Readonly<Record<SupportedLocale, CommunityWorldsMessages>> = {
  es: {
    title: 'Mundos de {x}',
    lead: 'El mundo de {x}: su espacio 3D. Se entra desde el navegador, también en el móvil.',
    leadMany:
      'Los mundos de {x}: sus espacios 3D, el suyo primero. Se entra desde el navegador, también en el móvil.',
    leadNone: '{x} todavía no tiene su mundo.',
    noneTitle: 'Por abrir',
    noneText: 'El espacio 3D de {x} todavía no está abierto. Cuando lo esté, aparecerá aquí.',
    noneBack: 'Volver a la comunidad',
    seeAll: 'Ver todos los mundos de la ciudad',
  },
  en: {
    title: 'Worlds of {x}',
    lead: '{x}’s world: its 3D space. You enter from the browser, on your phone too.',
    leadMany:
      '{x}’s worlds: its 3D spaces, its own first. You enter from the browser, on your phone too.',
    leadNone: '{x} does not have its world yet.',
    noneTitle: 'To open',
    noneText: '{x}’s 3D space is not open yet. When it is, it will appear here.',
    noneBack: 'Back to the community',
    seeAll: 'See all the city’s worlds',
  },
  ja: {
    title: '{x}のワールド',
    lead: '{x}のワールド：その3D空間。ブラウザから入れます。スマートフォンでも。',
    leadMany:
      '{x}のワールド：その3D空間。自分のワールドが最初です。ブラウザから入れます。スマートフォンでも。',
    leadNone: '{x}にはまだワールドがありません。',
    noneTitle: '準備中',
    noneText: '{x}の3D空間はまだ開いていません。開いたらここに表示されます。',
    noneBack: 'コミュニティに戻る',
    seeAll: '都市のワールドをすべて見る',
  },
  ko: {
    title: '{x}의 월드',
    lead: '{x}의 월드: 3D 공간입니다. 브라우저에서 들어갈 수 있고, 휴대폰에서도 됩니다.',
    leadMany:
      '{x}의 월드: 3D 공간들이며, 자기 월드가 먼저입니다. 브라우저에서 들어갈 수 있고, 휴대폰에서도 됩니다.',
    leadNone: '{x}에는 아직 월드가 없습니다.',
    noneTitle: '오픈 예정',
    noneText: '{x}의 3D 공간은 아직 열리지 않았습니다. 열리면 여기에 표시됩니다.',
    noneBack: '커뮤니티로 돌아가기',
    seeAll: '도시의 모든 월드 보기',
  },
  'pt-br': {
    title: 'Mundos de {x}',
    lead: 'O mundo de {x}: seu espaço 3D. Você entra pelo navegador, também no celular.',
    leadMany:
      'Os mundos de {x}: seus espaços 3D, o seu primeiro. Você entra pelo navegador, também no celular.',
    leadNone: '{x} ainda não tem o seu mundo.',
    noneTitle: 'A abrir',
    noneText: 'O espaço 3D de {x} ainda não está aberto. Quando estiver, aparecerá aqui.',
    noneBack: 'Voltar à comunidade',
    seeAll: 'Ver todos os mundos da cidade',
  },
};
