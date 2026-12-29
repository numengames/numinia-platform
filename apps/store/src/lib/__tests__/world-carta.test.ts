/** Adapter of the Carta V1 for a world: only real facts, same link/filters/search data as the previous card. */
import { describe, expect, it } from 'vitest';
import { cartaDeMundo } from '../../components/mundos/world-carta';
import { ARTE } from '../../components/lap/admin/baraja-arte';
import { ICONOS } from '../../components/lap/admin/baraja-iconos';
import { AHORA_UI } from '../../i18n/ahora';
import { filtersOf, type WorldCard } from '../world-index';

const base: WorldCard = {
  id: 'agora-plaza',
  name: 'Agora Plaza',
  state: 'on',
  inside: 3,
  ais: 1,
  cover: null,
  url: 'https://agora.example/',
  community: { id: 'example-community', name: 'Example Community' },
  city: true,
};
const bare: WorldCard = {
  ...base,
  id: 'sin-datos',
  state: null,
  inside: null,
  ais: null,
  city: false,
};

describe.each(['es', 'en'] as const)('cartaDeMundo (%s)', (locale) => {
  const a = AHORA_UI[locale];
  const prefix = locale === 'es' ? '/es' : '';

  it('keeps link, name, community link, sort and filter data', () => {
    const out = cartaDeMundo({ card: base, locale });
    expect(out.href).toBe(`${prefix}/mundos/agora-plaza/`);
    expect(out.communityHref).toBe(`${prefix}/communities/example-community/`);
    expect(out.carta.nombre).toBe('Agora Plaza');
    expect(out.meta['data-world-card']).toBe('agora-plaza');
    expect(out.meta['data-filters']).toBe(filtersOf(base).join(' '));
    expect(out.meta['data-state']).toBe('on');
    expect(out.meta['data-sort-state']).toBe(0);
    expect(out.meta['data-sort-world']).toBe('Agora Plaza');
    expect(out.meta['data-sort-owner']).toBe('Example Community');
    expect(out.meta['data-sort-inside']).toBe(3);
    expect(out.state?.label).toBe(a.states.on.label);
    expect(out.state?.note).toBe(a.states.on.note);
  });

  it('uses only real facts: no sample id, no rarity, no collection number', () => {
    for (const card of [base, bare, { ...base, state: 'off', inside: 0 } as WorldCard]) {
      const { carta } = cartaDeMundo({ card, locale });
      expect(carta.id).not.toMatch(/^EJ-/);
      expect(carta.numero).toBe('');
      expect(JSON.stringify(carta)).not.toMatch(/Rareza|Rarity|Aforo|Capacity/);
      expect(ARTE).toHaveProperty(carta.arte);
      expect(ARTE).toHaveProperty(carta.reverso.arte);
      expect(carta.tira.tipo).toBe('iconos');
      if (carta.tira.tipo === 'iconos') {
        expect(carta.tira.items.length).toBeGreaterThanOrEqual(1);
        expect(carta.tira.items.length).toBeLessThanOrEqual(3);
        for (const i of carta.tira.items) expect(ICONOS).toHaveProperty(i.icono);
      }
      for (const p of carta.pie) expect(ICONOS).toHaveProperty(p.icono);
    }
  });

  it('says who is inside only when the world said it', () => {
    const known = cartaDeMundo({ card: base, locale });
    expect(known.insideText).toContain('3');
    expect(known.carta.pie[1].valor).toBe(locale === 'es' ? '3 · 1 IA' : '3 · 1 AI');
    const none = cartaDeMundo({ card: { ...base, inside: 0, ais: null }, locale });
    expect(none.insideText).toBe(a.insideNone);
    const unknown = cartaDeMundo({ card: bare, locale });
    expect(unknown.insideText).toBeNull();
    expect(unknown.state).toBeNull();
    expect(unknown.meta['data-sort-state']).toBeUndefined();
    expect(unknown.meta['data-sort-inside']).toBeUndefined();
    expect(unknown.carta.pie[1].valor).toBeUndefined();
    expect(unknown.carta.reverso.datos).toHaveLength(0);
  });

  it('keeps the owner line (kept by / home of) around the community name', () => {
    const city = cartaDeMundo({ card: base, locale });
    expect(city.owner.join('{x}')).toBe(a.keptBy);
    const home = cartaDeMundo({
      card: { ...bare, id: 'portfolio', city: true },
      locale,
      homeWorld: 'portfolio',
    });
    expect(home.owner.join('{x}')).toBe(a.homeOf);
    expect(home.carta.reverso.comunidad).toBe('Example Community');
  });

  it('names the community without calling its other worlds home', () => {
    for (const card of [bare, { ...bare, id: 'ng-escena-crimen', private: true, city: true }]) {
      const out = cartaDeMundo({ card, locale, homeWorld: 'portfolio' });
      expect(out.owner).toEqual(['', '']);
      expect(out.carta.tira.tipo === 'iconos' && out.carta.tira.items[0]?.etiqueta).toBe(
        card.community.name,
      );
      expect(out.carta.reverso.frase).toEqual([card.community.name]);
    }
  });

  it('keeps the initial private tab on the site while the pass is pending', () => {
    const card = { ...bare, private: true, url: 'http://127.0.0.1:8845/' };
    expect(cartaDeMundo({ card, locale }).href).toBe(`${prefix}/mundos/${card.id}/`);
    expect(cartaDeMundo({ card: { ...card, private: false }, locale }).href).toBe(card.url);
  });

  it('text is the state note until the community wrote a line', () => {
    expect(cartaDeMundo({ card: base, locale }).carta.texto).toBe(a.states.on.note);
    expect(cartaDeMundo({ card: bare, locale }).carta.texto).toBe('');
  });
});
