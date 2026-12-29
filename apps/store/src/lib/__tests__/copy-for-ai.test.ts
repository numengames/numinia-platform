// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { COPY_FOR_AI_UI } from '../../i18n/copy-for-ai';
import { MCP_URL, copyForAiText, type CopyForAiInput } from '../copy-for-ai';

const words = COPY_FOR_AI_UI.en.text;
const base: CopyForAiInput = {
  kind: 'encounter',
  name: 'Spring gathering',
  summary: 'We meet to talk.',
  when: 'Saturday, 20 March 2027 UTC',
  where: 'Online',
  url: 'https://numinia.com/rituals/spring/',
  guideUrl: 'https://numinia.com/conectar-ia/',
};

describe('copyForAiText', () => {
  it('says what it is, when, where, the link and how to bring your AI', () => {
    const text = copyForAiText(base, words);
    expect(text.split('\n')).toEqual([
      'Encounter: Spring gathering',
      'We meet to talk.',
      'When: Saturday, 20 March 2027 UTC',
      'Where: Online',
      'Link: https://numinia.com/rituals/spring/',
      '',
      `Bring your own AI: connect it to the remote MCP server ${MCP_URL} (how to: https://numinia.com/conectar-ia/).`,
    ]);
  });

  it('leaves out what the page does not show', () => {
    const text = copyForAiText(
      { kind: 'world', name: 'Plaza', url: 'https://numinia.com/mundos/plaza/', guideUrl: 'g' },
      words,
    );
    expect(text).not.toContain('When:');
    expect(text).not.toContain('Where:');
    expect(text.split('\n')[1]).toBe('Link: https://numinia.com/mundos/plaza/');
  });

  it('treats blank optional fields as absent and collapses whitespace', () => {
    const text = copyForAiText(
      { ...base, summary: '   ', when: '', where: ' \n ', name: ' A \n B ' },
      words,
    );
    expect(text.split('\n')[0]).toBe('Encounter: A B');
    expect(text).not.toMatch(/When:|Where:/);
    expect(text.split('\n')).toHaveLength(4);
  });

  it('cuts a long summary at 300 characters', () => {
    const text = copyForAiText({ ...base, summary: 'x'.repeat(500) }, words);
    const line = text.split('\n')[1] ?? '';
    expect(line).toHaveLength(300);
    expect(line.endsWith('…')).toBe(true);
  });

  it('keeps a summary of exactly 300 characters whole', () => {
    const text = copyForAiText({ ...base, summary: 'y'.repeat(300) }, words);
    expect(text.split('\n')[1]).toBe('y'.repeat(300));
  });

  it('negative: carries nothing beyond the fields it is given', () => {
    const text = copyForAiText(
      { kind: 'community', name: 'House', url: 'u', guideUrl: 'g' },
      words,
    );
    expect(text).not.toMatch(/members|email|token|secret/i);
    expect(text.split('\n')[0]).toBe('Community: House');
  });
});

describe('COPY_FOR_AI_UI', () => {
  it('has the five locales, each with every word filled', () => {
    expect(Object.keys(COPY_FOR_AI_UI).sort()).toEqual(['en', 'es', 'ja', 'ko', 'pt-br']);
    for (const ui of Object.values(COPY_FOR_AI_UI)) {
      for (const value of [
        ui.label,
        ui.copied,
        ui.failed,
        ui.text.when,
        ui.text.where,
        ui.text.link,
        ui.text.bring,
        ...Object.values(ui.text.kinds),
      ]) {
        expect(value.trim().length).toBeGreaterThan(0);
      }
      expect(ui.text.bring).toContain('{mcp}');
      expect(ui.text.bring).toContain('{guide}');
    }
  });

  it('uses «comunidad» and «encuentro» in Spanish', () => {
    expect(COPY_FOR_AI_UI.es.text.kinds.community).toBe('Comunidad');
    expect(COPY_FOR_AI_UI.es.text.kinds.encounter).toBe('Encuentro');
  });
});
