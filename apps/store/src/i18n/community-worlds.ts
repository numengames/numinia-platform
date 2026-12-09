/**
 * The words of «Mundos» of a community (/communities/<id>/mundos/), five locales.
 * Castilian is the master: a community is «comunidad», its 3D place «mundo». The other
 * four are working translations, to be read over by a native speaker.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface CommunityWorldsMessages {
  /** `{x}`: the community's name. */
  readonly title: string;
  /** `{x}`: the community's name; the lead when it has one world. */
  readonly lead: string;
  /** `{x}`: the community's name; the lead when it has more than one world. */
  readonly leadMany: string;
  /** `{x}`: the community's name; the lead when it has no world yet. */
  readonly leadNone: string;
  /** The honest state of a community with no world at all, and of a world not open yet. */
  readonly noneTitle: string;
  /** `{x}`: the community's name. */
  readonly noneText: string;
  /** `{x}`: the world's name; what a world that is not open yet says of itself. */
  readonly pendingText: string;
  /** The city's index could not be read: nothing is said of the worlds that are not open. */
  readonly unreadable: string;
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
    pendingText: '{x} todavía no está abierto. Cuando lo esté, se podrá entrar desde aquí.',
    unreadable: 'Ahora no podemos leer el estado de los mundos. Vuelve a probar en un momento.',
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
    pendingText: '{x} is not open yet. When it is, you will be able to enter from here.',
    unreadable: 'We cannot read the state of the worlds right now. Try again in a moment.',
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
    pendingText: '{x}はまだ開いていません。開いたら、ここから入れます。',
    unreadable: '今はワールドの状態を読み込めません。少ししてからもう一度お試しください。',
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
    pendingText: '{x}은(는) 아직 열리지 않았습니다. 열리면 여기에서 들어갈 수 있습니다.',
    unreadable: '지금은 월드의 상태를 읽을 수 없습니다. 잠시 후 다시 시도해 주세요.',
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
    pendingText: '{x} ainda não está aberto. Quando estiver, você poderá entrar daqui.',
    unreadable: 'Não conseguimos ler o estado dos mundos agora. Tente de novo daqui a pouco.',
    noneBack: 'Voltar à comunidade',
    seeAll: 'Ver todos os mundos da cidade',
  },
};
