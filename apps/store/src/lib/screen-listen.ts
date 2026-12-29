/** What the frame's listen button says and which voice it asks for, per locale. */
import type { SupportedLocale } from '@numinia/domain';
import { TERMS_READING } from '../i18n/terms-reading';
import type { SpeechStrings } from './speech-position';

export const SPEECH_TAGS: Readonly<Record<SupportedLocale, string>> = {
  es: 'es-ES',
  en: 'en-US',
  'pt-br': 'pt-BR',
  ja: 'ja-JP',
  ko: 'ko-KR',
};

const LISTEN_PAGE: Readonly<Record<SupportedLocale, string>> = {
  es: 'Escuchar esta página',
  en: 'Listen to this page',
  'pt-br': 'Ouvir esta página',
  ja: 'このページを聴く',
  ko: '이 페이지 듣기',
};

export function screenListenStrings(locale: SupportedLocale): SpeechStrings {
  const player = TERMS_READING[locale].player;
  return {
    ...player,
    // The button's own names: «Escuchar» / «Pausar».
    pause: locale === 'es' ? 'Pausar' : player.pause,
    listenAria: LISTEN_PAGE[locale],
  };
}
