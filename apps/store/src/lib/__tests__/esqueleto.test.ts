/**
 * The skeletons' description: every shape draws, a card's parts are the card's
 * own classes (so its measure is the card's), the markup carries no data, and
 * the wait rule (nothing under 300 ms, then 500 ms at least).
 */

import { describe, expect, it } from 'vitest';
import {
  aguantaRestante,
  ESQ_DELAY_MS,
  ESQ_MIN_MS,
  esqueletoMarkup,
  FORMAS,
  POR_DEFECTO,
  type Tarjeta,
} from '../esqueleto';

describe('esqueletoMarkup', () => {
  it('draws every shape, with its default count', () => {
    expect(FORMAS).toHaveLength(7);
    for (const forma of FORMAS) {
      const html = esqueletoMarkup({ forma });
      expect(html.length, forma).toBeGreaterThan(40);
      expect(html).toContain('esq-b');
    }
    expect(esqueletoMarkup({ forma: 'tarjetas' }).match(/esq-tarjeta/g)).toHaveLength(
      POR_DEFECTO.tarjetas,
    );
    expect(esqueletoMarkup({ forma: 'filas', n: 2 }).match(/esq-fila"/g)).toHaveLength(2);
  });

  it('draws a card from the card’s own parts, in the card’s order', () => {
    const html = esqueletoMarkup({ forma: 'tarjetas', n: 1 });
    const order = [
      'pieza-portada',
      'class="tipo"',
      'class="nombre"',
      'class="dato"',
      'class="desc"',
      'class="pie"',
    ];
    const at = order.map((part) => html.indexOf(part));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('keeps the card’s picture ratio and drops the text from the short card', () => {
    for (const shape of ['photo', 'square'] as const satisfies readonly Tarjeta[]) {
      expect(esqueletoMarkup({ forma: 'tarjetas', n: 1, tarjeta: shape })).toContain(
        `data-cover="${shape}"`,
      );
    }
    const wide = esqueletoMarkup({ forma: 'tarjetas', n: 1, tarjeta: 'wide' });
    expect(wide).not.toContain('data-cover');
    const short = esqueletoMarkup({ forma: 'tarjetas', n: 1, corta: true });
    expect(short).toContain('corta');
    expect(short).toContain('pieza-portada');
    expect(short).not.toContain('class="desc"');
  });

  it('carries only fixed classes: no text, no attribute but class and data-cover', () => {
    for (const forma of FORMAS) {
      const html = esqueletoMarkup({ forma, tarjeta: 'photo' });
      expect(
        html
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/g, '')
          .trim(),
        forma,
      ).toBe('');
      expect(html).not.toMatch(/\s(?!class=|data-cover=)[a-z-]+=/);
    }
  });

  it('rows may leave the face out', () => {
    expect(esqueletoMarkup({ forma: 'filas', cara: false })).not.toContain('esq-cara');
    expect(esqueletoMarkup({ forma: 'filas' })).toContain('esq-cara');
  });
});

describe('aguantaRestante', () => {
  it('never delays an answer that came before the skeleton showed', () => {
    expect(aguantaRestante(null)).toBe(0);
    expect(aguantaRestante(0)).toBe(0);
    expect(aguantaRestante(ESQ_DELAY_MS - 1)).toBe(0);
  });
  it('keeps a skeleton that showed for 500 ms, then lets it go', () => {
    expect(aguantaRestante(ESQ_DELAY_MS)).toBe(ESQ_MIN_MS);
    expect(aguantaRestante(ESQ_DELAY_MS + 200)).toBe(ESQ_MIN_MS - 200);
    expect(aguantaRestante(ESQ_DELAY_MS + ESQ_MIN_MS)).toBe(0);
    expect(aguantaRestante(9000)).toBe(0);
  });
});
