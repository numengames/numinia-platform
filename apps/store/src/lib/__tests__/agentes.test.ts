import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ESTADO_AGENTE,
  agenteDe,
  agentesDe,
  conRetratoPrimero,
  cuerpo,
  estadoDe,
  frontmatter,
  fuentesDe,
  parrafos,
  secciones,
  vinetas,
} from '../agentes';

// The committed snapshot of the archive: Procyon's files as numinia-archive keeps them.
const DIR = join(__dirname, '../../../fixtures/archive-reader/numen-games');
const read = (rel: string) => readFileSync(join(DIR, rel), 'utf8');
const PROCYON = {
  soul: read('docs/agents/procyon/soul.md'),
  operator: read('docs/agents/procyon/operator.md'),
  sources: read('docs/agents/procyon/sources.md'),
  view: read('views/agents/procyon.md'),
};

describe('the parts of a file', () => {
  it('reads a front matter, quotes off; none when the file has none', () => {
    expect(frontmatter(PROCYON.soul)).toMatchObject({
      agent: 'procyon',
      status: 'active',
      role: 'Ambassador & Onboarding Guide',
    });
    expect(frontmatter('# no front matter')).toEqual({});
  });

  it('drops the front matter and the comments from the body', () => {
    const body = cuerpo('---\na: 1\n---\n<!-- x -->\ntext');
    expect(body.trim()).toBe('text');
  });

  it('cuts the sections by heading, an empty heading included', () => {
    const s = secciones('intro\n## One\nfirst\n## Two');
    expect([...s.keys()]).toEqual(['One', 'Two']);
    expect(s.get('One')).toBe('first\n');
    expect(s.get('Two')).toBe('');
  });

  it('joins wrapped bullets and drops their last stop', () => {
    expect(vinetas('-   welcome and\n    onboard;\n-   explain.\n\nafter\n  not a bullet')).toEqual(
      ['welcome and onboard', 'explain'],
    );
  });

  it('keeps plain paragraphs only', () => {
    expect(
      parrafos('one\nline\n\n- a bullet\n\n## head\n\n> quote\n\n1. step\n\n---\n\ntwo'),
    ).toEqual(['one line', 'two']);
  });

  it('knows the states and says so when it does not', () => {
    expect(estadoDe('Active')).toBe('active');
    expect(estadoDe('designed')).toBe('designed');
    expect(estadoDe('draft')).toBe('draft');
    expect(estadoDe('retired')).toBe('retired');
    expect(estadoDe('asleep')).toBe('unknown');
    expect(estadoDe(undefined)).toBe('unknown');
    expect(ESTADO_AGENTE.active).toBe('Activo');
  });

  it('reads each source with the first line under it, empty when there is none', () => {
    expect(fuentesDe(PROCYON.sources)[0]).toEqual({
      title: 'The front door',
      text: 'README.md and principles/PRI-001-welcome-to-numinia.md — what a newcomer sees first',
    });
    expect(fuentesDe('## Alone\n\n---\n')).toEqual([{ title: 'Alone', text: '' }]);
  });
});

describe('an agent', () => {
  it('is read whole from its archive files (Procyon)', () => {
    const a = agenteDe('procyon', PROCYON);
    expect(a).toMatchObject({
      id: 'procyon',
      name: 'Procyon',
      role: 'Ambassador & Onboarding Guide',
      estado: 'active',
      since: '2026-08-28',
      quote: 'The first five minutes decide whether a door feels open.',
      routeWhen: 'first explanations, orientation, stakeholder guidance',
    });
    expect(a?.identity[0]).toBe('You are Procyon.');
    expect(a?.mission[0]).toBe('Your mission is to turn complexity into orientation.');
    expect(a?.missionSteps).toHaveLength(4);
    expect(a?.may).toContain('welcome and onboard visitors');
    expect(a?.escalate).toEqual([
      'destructive or irreversible operations',
      'publication, external commitments, or changes to authoritative institutional content',
      'actions that could represent the organization externally without explicit authorization',
    ]);
    expect(a?.alone).toMatch(/^Read-only inspection/);
    expect(a?.sources.map((s) => s.title)).toEqual([
      'The front door',
      'The public site',
      'Who is who',
      'The map',
    ]);
  });

  it('is nothing without its SOUL, and makes do with the SOUL alone', () => {
    expect(agenteDe('x', { operator: 'x' })).toBeNull();
    const bare = agenteDe('kairos', { soul: 'no heading, no front matter' });
    expect(bare).toMatchObject({
      name: 'Kairos',
      role: '',
      estado: 'unknown',
      since: '',
      quote: '',
      routeWhen: '',
      identity: [],
      may: [],
      escalate: [],
      alone: '',
      sources: [],
    });
  });

  it('takes its role from the view when its SOUL does not say it', () => {
    const a = agenteDe('lexa', {
      soul: '# LEXA\n',
      view: '# Lexa\n\n*Counsel*\n\n> Generated from x.\n',
    });
    expect(a).toMatchObject({ name: 'Lexa', role: 'Counsel', quote: '' });
  });
});

describe('the agents of a community', () => {
  it('lists them by name and leaves the moulds and the folders with no SOUL out', () => {
    const list = agentesDe({
      'procyon/soul': PROCYON.soul,
      'procyon/view': PROCYON.view,
      'byblos/soul': '# BYBLOS\n',
      '_template/soul': '# {{AGENT NAME}}\n',
      'skills/readme': 'not an agent',
    });
    expect(list.map((a) => a.id)).toEqual(['byblos', 'procyon']);
    expect(list[1]?.quote).toMatch(/^The first five minutes/);
  });

  it('puts the ones with a portrait first, each part in its order', () => {
    const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(conRetratoPrimero(list, (id) => id === 'c').map((a) => a.id)).toEqual(['c', 'a', 'b']);
  });
});
