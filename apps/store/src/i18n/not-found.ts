/**
 * The «page not found» page: a short line in the language of the address
 * the visitor tried, and the three doors that always exist — the front page,
 * the communities and the encounters. One typed table: a missing language
 * does not compile. Nothing here repeats the address asked for.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface NotFoundMessages {
  readonly title: string;
  readonly description: string;
  readonly eyebrow: string;
  readonly heading: string;
  readonly lead: string;
  readonly home: string;
  readonly communities: string;
  readonly encounters: string;
}

export const NOT_FOUND: Record<SupportedLocale, NotFoundMessages> = {
  en: {
    title: 'Page not found',
    description: 'This address leads nowhere on Numinia.',
    eyebrow: 'Error 404',
    heading: 'This page is not here',
    lead: 'The address may be mistyped, or the page may have moved.',
    home: 'Go to the front page',
    communities: 'Communities',
    encounters: 'Encounters',
  },
  es: {
    title: 'Página no encontrada',
    description: 'Esta dirección no lleva a ningún sitio en Numinia.',
    eyebrow: 'Error 404',
    heading: 'Esta página no está aquí',
    lead: 'Puede que la dirección tenga una errata o que la página se haya movido.',
    home: 'Ir al inicio',
    communities: 'Comunidades',
    encounters: 'Encuentros',
  },
  'pt-br': {
    title: 'Página não encontrada',
    description: 'Este endereço não leva a lugar nenhum na Numinia.',
    eyebrow: 'Erro 404',
    heading: 'Esta página não está aqui',
    lead: 'O endereço pode ter um erro de digitação ou a página pode ter mudado de lugar.',
    home: 'Ir para o início',
    communities: 'Comunidades',
    encounters: 'Encontros',
  },
  ja: {
    title: 'ページが見つかりません',
    description: 'このアドレスはNuminiaのどこにもつながっていません。',
    eyebrow: 'エラー404',
    heading: 'このページはここにありません',
    lead: 'アドレスの入力ミスか、ページが移動した可能性があります。',
    home: 'トップへ戻る',
    communities: 'コミュニティ',
    encounters: 'エンカウンター',
  },
  ko: {
    title: '페이지를 찾을 수 없습니다',
    description: '이 주소는 Numinia 어디에도 연결되어 있지 않습니다.',
    eyebrow: '오류 404',
    heading: '이 페이지는 여기에 없습니다',
    lead: '주소에 오타가 있거나 페이지가 옮겨졌을 수 있습니다.',
    home: '처음으로',
    communities: '커뮤니티',
    encounters: '만남',
  },
};

/** An object's address (/archive/<id>/) with no object behind it: one line and the way back. */
export const OBJECT_NOT_FOUND: Record<
  SupportedLocale,
  { readonly heading: string; readonly back: string }
> = {
  en: { heading: 'This object is not available.', back: 'Back to the Bazaar' },
  es: { heading: 'Este objeto no está disponible.', back: 'Volver al Bazar' },
  'pt-br': { heading: 'Este objeto não está disponível.', back: 'Voltar ao Bazar' },
  ja: { heading: 'このオブジェクトは利用できません。', back: 'バザールに戻る' },
  ko: { heading: '이 오브젝트는 이용할 수 없습니다.', back: '바자르로 돌아가기' },
};
