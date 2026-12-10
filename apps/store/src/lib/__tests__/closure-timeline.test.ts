/**
 * The timeline shown before a community is closed (D-131): its dates, its table read against what
 * the till really does, and its words in the five languages.
 */

import { describe, expect, it } from 'vitest';
import { CLOSURE_TIMELINE_UI } from '../../i18n/community-closure-timeline';
import { BOOKS_KEPT_YEARS, TRASH_DAYS } from '../community-closure';
import {
  EFFECT_IDS,
  ITEM_IDS,
  KIND_IDS,
  LEGAL_IDS,
  LEGAL_REFS,
  NIGHTLY_RUN_UTC,
  STAGE_IDS,
  closureTimeline,
  describeTimeline,
  purgeRun,
  shortDay,
  type StageId,
} from '../closure-timeline';

const NOW = new Date('2026-12-09T14:00:00.000Z');
const day = (iso: string): string => iso.slice(0, 10);

describe('purgeRun', () => {
  it('is the first nightly run after the trash ends: the night after the TRASH_DAYS-th day', () => {
    const run = purgeRun(NOW);
    expect(run.toISOString()).toBe('2027-01-09T00:30:00.000Z');
    expect(run.getUTCHours()).toBe(NIGHTLY_RUN_UTC.hour);
    expect(run.getUTCMinutes()).toBe(NIGHTLY_RUN_UTC.minute);
    expect(run.getTime()).toBeGreaterThanOrEqual(NOW.getTime() + TRASH_DAYS * 86_400_000);
  });

  it('runs the same night when the trash ends before that night’s run, and a day later when it ends after it', () => {
    // Trash ends 2027-01-08 00:10 UTC: the run at 00:30 the same day purges it (restore_until <= now).
    expect(purgeRun(new Date('2026-12-09T00:10:00.000Z')).toISOString()).toBe(
      '2027-01-08T00:30:00.000Z',
    );
    // Trash ends exactly at the run: it qualifies.
    expect(purgeRun(new Date('2026-12-09T00:30:00.000Z')).toISOString()).toBe(
      '2027-01-08T00:30:00.000Z',
    );
    // Trash ends 00:31: the next night.
    expect(purgeRun(new Date('2026-12-09T00:31:00.000Z')).toISOString()).toBe(
      '2027-01-09T00:30:00.000Z',
    );
  });
});

describe('closureTimeline', () => {
  const stages = closureTimeline(NOW);

  it('has the five stages in order, with their dates counted from today by the named terms', () => {
    expect(stages.map((stage) => stage.id)).toEqual([...STAGE_IDS]);
    const dates = Object.fromEntries(stages.map((stage) => [stage.id, day(stage.date)]));
    expect(dates['today']).toBe('2026-12-09');
    expect(TRASH_DAYS).toBe(30);
    expect(dates['trash']).toBe('2027-01-08');
    // The night is named by its evening: the run happens just after midnight.
    expect(dates['night']).toBe('2027-01-08');
    expect(BOOKS_KEPT_YEARS).toBe(6);
    expect(dates['books']).toBe('2033-01-09');
    expect(dates['after']).toBe(dates['books']);
  });

  it('says which stages can still be undone: only today and the trash', () => {
    expect(stages.filter((stage) => stage.reversible).map((stage) => stage.id)).toEqual([
      'today',
      'trash',
    ]);
  });

  it('lists every item once, and every item is in a stage whose name starts its id', () => {
    const ids = stages.flatMap((stage) => stage.items.map((entry) => entry.id));
    expect([...ids].sort()).toEqual([...ITEM_IDS].sort());
    for (const stage of stages) {
      for (const entry of stage.items) expect(entry.id.startsWith(`${stage.id}.`)).toBe(true);
    }
  });

  it('covers every kind of data somewhere and uses only known effects and laws', () => {
    const items = stages.flatMap((stage) => stage.items);
    const kinds = new Set(items.flatMap((entry) => entry.kinds));
    expect([...kinds].sort()).toEqual([...KIND_IDS].sort());
    for (const entry of items) {
      expect(EFFECT_IDS).toContain(entry.effect);
      for (const ref of entry.refs) expect(LEGAL_IDS).toContain(ref);
    }
  });

  const item = (id: string) =>
    stages.flatMap((stage) => stage.items).find((entry) => entry.id === id);

  it('erases people and content on the night, on the right to erasure and the storage limit', () => {
    for (const id of [
      'night.page',
      'night.people',
      'night.encounters',
      'night.agents',
      'night.settings',
    ]) {
      expect(item(id)?.effect).toBe('erased');
      expect(item(id)?.refs).toEqual(['rgpd17', 'rgpd5e']);
    }
  });

  it('refunds the paid balance (the law that would force it is still open) and never the gifts', () => {
    expect(item('night.refund')).toMatchObject({ effect: 'refunded', refs: ['ley21'] });
    expect(LEGAL_REFS.ley21.open).toBe(true);
    expect(item('night.gifts')).toMatchObject({ effect: 'notRefunded', refs: [] });
  });

  it('locks the books on the blocking duty and the term to keep them, and destroys them after', () => {
    expect(item('books.ledger')).toMatchObject({
      effect: 'locked',
      refs: ['lopdgdd32', 'comercio30', 'lgt'],
    });
    expect(item('after.books')?.effect).toBe('destroyed');
  });

  it('says what the code does not do yet: sending refunds, the logs, the archive, destroying the books', () => {
    const pending = stages
      .flatMap((stage) => stage.items)
      .filter((entry) => entry.pending)
      .map((entry) => entry.id);
    expect(pending).toEqual(['night.refund', 'books.logs', 'books.archive', 'after.books']);
    expect(item('books.archive')?.effect).toBe('untouched');
  });

  it('names the laws in Spanish, each exactly once, and only the electronic-money one is open', () => {
    expect(LEGAL_REFS.rgpd17.name).toBe('RGPD art. 17 (derecho de supresión)');
    expect(LEGAL_REFS.rgpd5e.name).toBe('RGPD art. 5.1.e (limitación del plazo de conservación)');
    expect(LEGAL_REFS.lopdgdd32.name).toBe('LOPDGDD art. 32 (bloqueo de datos)');
    expect(LEGAL_REFS.comercio30.name).toBe(
      'Código de Comercio art. 30 (conservar libros y justificantes seis años)',
    );
    expect(LEGAL_REFS.lgt.name).toContain('Ley General Tributaria arts. 66 y 70');
    expect(LEGAL_REFS.ley21.name).toContain('Ley 21/2011');
    expect(LEGAL_IDS.filter((id) => LEGAL_REFS[id].open)).toEqual(['ley21']);
  });
});

describe('shortDay', () => {
  it('writes a day in a few characters in the reader’s language, read in UTC', () => {
    expect(shortDay('2027-01-08T23:30:00.000Z', 'es')).toBe('8 ene 2027');
    expect(shortDay('2027-01-08T23:30:00.000Z', 'en')).toBe('Jan 8, 2027');
  });
});

describe('describeTimeline', () => {
  const stages = closureTimeline(NOW);

  it('fills the dates and the terms of the Spanish text', () => {
    const views = describeTimeline(stages, CLOSURE_TIMELINE_UI.es, 'es');
    expect(views.map((view) => view.id)).toEqual([...STAGE_IDS]);
    const by = (id: StageId) => views.find((view) => view.id === id);
    expect(by('today')).toMatchObject({
      title: 'Hoy',
      when: 'Al confirmar, el 9 de diciembre de 2026.',
      shortDate: '9 dic 2026',
      reversible: true,
    });
    expect(by('trash')).toMatchObject({
      title: 'Días 1–30: en la papelera',
      when: 'Hasta el 8 de enero de 2027.',
    });
    expect(by('night')?.title).toBe('La noche del 8 de enero de 2027');
    expect(by('books')).toMatchObject({
      title: 'Hasta el 9 de enero de 2033',
      when: 'Durante 6 años desde la noche del borrado.',
      reversible: false,
    });
    // The headings that carry the day say so; the ones that do not (today, after) get it in a list.
    expect(views.map((view) => [view.id, view.dated])).toEqual([
      ['today', false],
      ['trash', false],
      ['night', true],
      ['books', true],
      ['after', false],
    ]);
    expect(by('after')?.when).toBe('A partir del 9 de enero de 2033.');
    const refund = by('night')?.items.find((entry) => entry.id === 'night.refund');
    expect(refund?.text).toContain('unos 10 días hábiles');
    expect(refund?.pending).toBe(true);
    expect(by('trash')?.items[0]?.text).toContain('Pasados 30 días');
    expect(JSON.stringify(views)).not.toMatch(/\{(date|trashDays|years|refundDays)\}/);
  });

  it('marks every legal line as still to be confirmed, with the Spanish names, in every language', () => {
    for (const [locale, words] of Object.entries(CLOSURE_TIMELINE_UI)) {
      const lines = describeTimeline(stages, words, locale)
        .flatMap((view) => view.items)
        .flatMap((entry) => (entry.legal === null ? [] : [entry.legal]));
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        expect(line).toContain(`(${words.toConfirm})`);
        expect(line.startsWith(words.legalLabel)).toBe(true);
      }
      const all = lines.join('\n');
      for (const id of LEGAL_IDS) {
        expect(all).toContain(LEGAL_REFS[id].name);
      }
      expect(all).toContain(words.openCondition);
    }
    const es = describeTimeline(stages, CLOSURE_TIMELINE_UI.es, 'es');
    const ledger = es.flatMap((view) => view.items).find((entry) => entry.id === 'books.ledger');
    expect(ledger?.legal).toBe(
      'Base legal (por confirmar con gestoría y abogado): LOPDGDD art. 32 (bloqueo de datos); Código de Comercio art. 30 (conservar libros y justificantes seis años); Ley General Tributaria arts. 66 y 70 (prescripción de cuatro años y obligación de conservar)',
    );
    expect(es.flatMap((view) => view.items).find((entry) => entry.id === 'today.page')?.legal).toBe(
      null,
    );
  });

  it('joins the kinds of an item in one line', () => {
    const views = describeTimeline(stages, CLOSURE_TIMELINE_UI.es, 'es');
    const people = views.flatMap((view) => view.items).find((entry) => entry.id === 'today.people');
    expect(people?.kinds).toBe('Personas · Encuentros · IAs y sus llaves · Ajustes y normas');
    expect(people?.effectLabel).toBe('Se conserva');
  });
});

describe('the words, in five languages', () => {
  const placeholders = /\{(date|trashDays|years|refundDays|n|total)\}/g;
  const everyText = (words: (typeof CLOSURE_TIMELINE_UI)['es']): string[] => [
    words.stepOf,
    words.back,
    words.next,
    words.progress,
    words.allTitle,
    words.lastLead,
    words.whyLabel,
    words.legalLabel,
    words.toConfirm,
    words.openCondition,
    words.pendingLabel,
    words.reversibleLabel,
    words.finalLabel,
    ...EFFECT_IDS.map((id) => words.effects[id]),
    ...KIND_IDS.map((id) => words.kinds[id]),
    ...STAGE_IDS.flatMap((id) => Object.values(words.stages[id])),
    ...ITEM_IDS.map((id) => words.items[id]),
  ];

  it('has a non-empty text for every stage, item, kind and effect in es, en, ja, ko and pt-br', () => {
    expect(Object.keys(CLOSURE_TIMELINE_UI)).toEqual(['es', 'en', 'ja', 'ko', 'pt-br']);
    for (const words of Object.values(CLOSURE_TIMELINE_UI)) {
      expect(Object.keys(words.items).sort()).toEqual([...ITEM_IDS].sort());
      expect(Object.keys(words.kinds).sort()).toEqual([...KIND_IDS].sort());
      expect(Object.keys(words.effects).sort()).toEqual([...EFFECT_IDS].sort());
      expect(Object.keys(words.stages).sort()).toEqual([...STAGE_IDS].sort());
      for (const line of everyText(words)) expect(line.trim().length).toBeGreaterThan(0);
    }
  });

  it('uses no placeholder that is not filled, and the same ones in every language', () => {
    const used = (words: (typeof CLOSURE_TIMELINE_UI)['es']): Record<string, string> =>
      Object.fromEntries(
        [
          ...STAGE_IDS.flatMap((id) =>
            Object.entries(words.stages[id]).map(([key, line]) => [`${id}.${key}`, line]),
          ),
          ...ITEM_IDS.map((id) => [id, words.items[id]]),
          ['stepOf', words.stepOf],
        ].map(([key, line]) => [
          key ?? '',
          [...(line ?? '').matchAll(placeholders)]
            .map((found) => found[1])
            .sort()
            .join(','),
        ]),
      );
    const spanish = used(CLOSURE_TIMELINE_UI.es);
    for (const words of Object.values(CLOSURE_TIMELINE_UI)) {
      expect(used(words)).toEqual(spanish);
    }
    for (const words of Object.values(CLOSURE_TIMELINE_UI)) {
      for (const line of everyText(words)) {
        const braces = [...line.matchAll(/\{[^}]*\}/g)].map((found) => found[0]);
        for (const brace of braces)
          expect(brace).toMatch(/^\{(date|trashDays|years|refundDays|n|total)\}$/);
      }
    }
  });

  it('speaks to players in plain Spanish: no jargon from the code', () => {
    const spanish = everyText(CLOSURE_TIMELINE_UI.es).join('\n').toLowerCase();
    for (const jargon of [
      'ledger',
      'rsvp',
      'purge',
      'purga',
      'checkout',
      'payment intent',
      'trigger',
    ]) {
      expect(spanish).not.toContain(jargon);
    }
  });

  it('says, in every language, that the refund is only recorded today and the archive is untouched', () => {
    expect(CLOSURE_TIMELINE_UI.es.items['night.refund']).toContain(
      'enviarlas a Stripe todavía no está hecho',
    );
    expect(CLOSURE_TIMELINE_UI.en.items['night.refund']).toContain('not done yet');
    expect(CLOSURE_TIMELINE_UI.es.items['books.archive']).toContain('hoy el cierre no lo toca');
  });
});
