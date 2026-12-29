import { SUPPORTED_LOCALES } from '@numinia/domain';
import { describe, expect, it } from 'vitest';
import { SPEECH_TAGS, screenListenStrings } from '../screen-listen';

describe("the frame's listen button", () => {
  it('names itself Escuchar / Pausar in Spanish', () => {
    const t = screenListenStrings('es');
    expect([t.listen, t.pause]).toEqual(['Escuchar', 'Pausar']);
  });

  it.each(SUPPORTED_LOCALES)('has its words and a voice in %s', (locale) => {
    const t = screenListenStrings(locale);
    expect(t.listen && t.pause && t.listenAria && t.player).toBeTruthy();
    expect(SPEECH_TAGS[locale].slice(0, 2)).toBe(locale.slice(0, 2));
  });
});
