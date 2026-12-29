/** Adaptador de la Carta V1 de encuentros, sobre el registro real (sin datos de ejemplo). */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { cartaDeEncuentro } from '../../components/communities/ritual-carta';
import { COMMUNITIES_UI } from '../../i18n/communities';
import {
  idFromPath,
  parseCommunity,
  parseRitual,
  pick,
  ritualEndMs,
  whenShort,
} from '../communities';
import { ARTE } from '../../components/lap/admin/baraja-arte';
import { ICONOS } from '../../components/lap/admin/baraja-iconos';

const CONTENT = fileURLToPath(new URL('../../content/communities/', import.meta.url));
const fm = (file: string): unknown => {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'));
  return parseYaml(block![1]!);
};
const files = (dir: string): string[] =>
  readdirSync(dir)
    .filter((n) => n.endsWith('.md'))
    .map((n) => `${dir}${n}`);
const COMMUNITIES = files(CONTENT).map((f) => parseCommunity(idFromPath(f), fm(f)));
const RITUALS = files(`${CONTENT}rituals/`).map((f) => parseRitual(idFromPath(f), fm(f)));
const byId = new Map(COMMUNITIES.map((c) => [c.id, c]));

describe.each(['es', 'en'] as const)('cartaDeEncuentro (%s)', (locale) => {
  const ui = COMMUNITIES_UI[locale];
  const prefix = locale === 'es' ? '/es' : '';
  const cards = RITUALS.filter((r) => byId.has(r.community)).map((ritual) => ({
    ritual,
    community: byId.get(ritual.community)!,
    out: cartaDeEncuentro({
      ritual,
      community: byId.get(ritual.community)!,
      rituals: RITUALS,
      locale,
      prefix,
      ui,
    }),
  }));

  it('covers every real encounter, with unique ids and no sample data', () => {
    expect(cards.length).toBeGreaterThan(0);
    expect(new Set(cards.map((c) => c.out.carta.id)).size).toBe(cards.length);
    for (const { out } of cards) {
      expect(out.carta.id).not.toMatch(/^EJ-/);
    }
  });

  it('keeps the link, title, place, date, community and the metric of the old card', () => {
    for (const { ritual, community, out } of cards) {
      expect(out.href).toBe(`${prefix}/rituals/${ritual.id}/`);
      expect(out.carta.nombre).toBe(pick(ritual.title, locale));
      expect(out.carta.reverso.datos).toContainEqual([ui.where, pick(ritual.where, locale)]);
      expect(out.carta.reverso.comunidad).toBe(community.name);
      expect(out.carta.pie[0].lectura).toBe(whenShort(ritual, locale));
      expect(out.meta['data-metric']).toBe('ritual-card');
      expect(out.meta['data-ritual']).toBe(ritual.id);
    }
  });

  it('marks the mode, the city and the held ones, and counts down only the ones to come', () => {
    for (const { ritual, out } of cards) {
      const labels =
        out.carta.tira.tipo === 'iconos' ? out.carta.tira.items.map((i) => i.etiqueta) : [];
      if (ritual.mode) expect(labels).toContain(ui.modes[ritual.mode]);
      if (ritual.city) expect(labels).toContain(ui.ofTheCity);
      if (ritual.status === 'held') {
        expect(labels).toContain(ui.heldChip);
        expect(out.countdown).toBeNull();
        expect(out.meta['data-until']).toBeUndefined();
      } else {
        expect(out.countdown).toEqual({ start: ritual.start, end: ritualEndMs(ritual) });
        expect(out.meta['data-until']).toBe(ritualEndMs(ritual));
      }
    }
  });

  it('only uses art and icons the Carta V1 can draw, and fits the strip', () => {
    for (const { out } of cards) {
      const c = out.carta;
      expect(ARTE).toHaveProperty(c.arte);
      expect(ARTE).toHaveProperty(c.reverso.arte);
      expect(c.tira.tipo).toBe('iconos');
      if (c.tira.tipo === 'iconos') {
        expect(c.tira.items.length).toBeGreaterThanOrEqual(1);
        expect(c.tira.items.length).toBeLessThanOrEqual(3);
        for (const i of c.tira.items) expect(ICONOS).toHaveProperty(i.icono);
      }
      for (const d of c.pie) expect(ICONOS).toHaveProperty(d.icono);
    }
  });

  it("numbers an encounter among its community's, by date, starting at 01", () => {
    for (const { ritual, out } of cards) {
      const mine = RITUALS.filter((r) => r.community === ritual.community);
      expect(Number(out.carta.numero)).toBe(mine.findIndex((r) => r.id === ritual.id) + 1);
    }
  });
});
