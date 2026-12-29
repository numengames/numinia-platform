import { describe, expect, it } from 'vitest';
import {
  foundingProgress,
  foundingTasks,
  keptText,
  milestonesAfter,
  nextTask,
  readFounding,
  webAddress,
  withoutInvitation,
} from '../community-founding';

describe('foundingTasks', () => {
  it('invites before the card, and puts an Oracle in charge after it', () => {
    expect(foundingTasks('outside')).toEqual(['owner', 'card', 'archive']);
    expect(foundingTasks('oracle')).toEqual(['card', 'archive', 'owner']);
  });

  it('skips the owner when nobody was chosen', () => {
    expect(foundingTasks('none')).toEqual(['card', 'archive']);
  });
});

describe('nextTask', () => {
  it('walks the tasks and ends in done', () => {
    expect(nextTask('outside', 'owner')).toBe('card');
    expect(nextTask('oracle', 'archive')).toBe('owner');
    expect(nextTask('oracle', 'owner')).toBe('done');
    expect(nextTask('none', 'archive')).toBe('done');
  });
});

describe('withoutInvitation', () => {
  it('drops the withdrawn link and goes back to inviting', () => {
    expect(
      withoutInvitation({
        id: 'a',
        name: 'A',
        owner: 'outside',
        invitationId: 'inv-1',
        token: 't0k',
        expiresAt: '2026-12-16T00:00:00Z',
        at: 'card',
      }),
    ).toEqual({ id: 'a', name: 'A', owner: 'outside', at: 'owner' });
  });
});

describe('keptText', () => {
  it('never stores who the chosen Oracle is', () => {
    const text = keptText({
      id: 'a',
      name: 'A',
      owner: 'oracle',
      oracle: 'Ada',
      wallet: '0xab',
      at: 'card',
    });
    expect(JSON.parse(text)).toEqual({ id: 'a', name: 'A', owner: 'oracle', at: 'card' });
  });
});

describe('foundingProgress', () => {
  it('counts the tasks done, within 0 and 1', () => {
    const tasks = foundingTasks('oracle');
    expect(foundingProgress(tasks, 0)).toBe(0);
    expect(foundingProgress(tasks, 2)).toBeCloseTo(2 / 3);
    expect(foundingProgress(tasks, 9)).toBe(1);
    expect(foundingProgress(tasks, -1)).toBe(0);
  });

  it('is full when there is nothing to do', () => {
    expect(foundingProgress([], 0)).toBe(1);
  });
});

describe('milestonesAfter', () => {
  it('marks founded, and someone in charge for an Oracle; the world, its AI and its people ahead', () => {
    expect(milestonesAfter('oracle', false)).toEqual([
      { id: 'founded', state: 'done' },
      { id: 'owner', state: 'done' },
      { id: 'world', state: 'ahead' },
      { id: 'ai', state: 'ahead' },
      { id: 'invite', state: 'ahead' },
    ]);
  });

  it('puts NWOS reading the web on the road only when there is a web', () => {
    expect(milestonesAfter('oracle', true).map((m) => m.id)).toEqual([
      'founded',
      'owner',
      'nwos',
      'world',
      'ai',
      'invite',
    ]);
  });

  it('waits for an invited person to accept', () => {
    expect(milestonesAfter('outside', false)[1]).toEqual({ id: 'owner', state: 'waiting' });
  });

  it('leaves the owner ahead when nobody was chosen', () => {
    expect(milestonesAfter('none', false)[1]).toEqual({ id: 'owner', state: 'ahead' });
  });

  it('never asks for the card', () => {
    expect(milestonesAfter('none', true).map((m) => m.id)).not.toContain('card');
  });
});

describe('webAddress', () => {
  it('takes nothing as no web', () => {
    expect(webAddress('')).toBe('');
    expect(webAddress('   ')).toBe('');
  });

  it('gives a bare host https, and raises http', () => {
    expect(webAddress('logia.org')).toBe('https://logia.org/');
    expect(webAddress(' http://logia.org/sobre ')).toBe('https://logia.org/sobre');
    expect(webAddress('https://www.logia.org/')).toBe('https://www.logia.org/');
  });

  it('refuses what is no web address', () => {
    expect(webAddress('logia')).toBeNull();
    expect(webAddress('ftp://logia.org')).toBeNull();
    expect(webAddress('https://')).toBeNull();
    expect(webAddress('logia .org')).toBeNull();
    expect(webAddress(`https://logia.org/${'a'.repeat(300)}`)).toBeNull();
  });
});

describe('readFounding', () => {
  it('reads back what the tab kept', () => {
    const kept = {
      id: 'logia',
      name: 'Logia',
      owner: 'outside',
      invitationId: 'inv-1',
      token: 't0k',
      expiresAt: '2026-12-16T00:00:00Z',
      web: 'https://logia.org/',
      form: 'home',
      at: 'card',
    };
    expect(readFounding(JSON.stringify(kept))).toEqual(kept);
    expect(readFounding(JSON.stringify({ ...kept, form: 'club' }))).not.toHaveProperty('form');
    expect(
      readFounding(
        JSON.stringify({
          id: 'a',
          name: 'A',
          owner: 'oracle',
          oracle: 'Ada',
          wallet: '0xab',
          at: 'done',
        }),
      ),
    ).toEqual({ id: 'a', name: 'A', owner: 'oracle', at: 'done' });
  });

  it('refuses nothing, broken text and other shapes', () => {
    expect(readFounding(null)).toBeNull();
    expect(readFounding('{not json')).toBeNull();
    expect(readFounding('7')).toBeNull();
    expect(readFounding('null')).toBeNull();
    expect(readFounding(JSON.stringify({ name: 'A', owner: 'none', at: 'card' }))).toBeNull();
    expect(
      readFounding(JSON.stringify({ id: 'a', name: '', owner: 'none', at: 'card' })),
    ).toBeNull();
    expect(
      readFounding(JSON.stringify({ id: 'a', name: 'A', owner: 'boss', at: 'card' })),
    ).toBeNull();
    expect(readFounding(JSON.stringify({ id: 'a', name: 'A', owner: 7, at: 'card' }))).toBeNull();
    expect(
      readFounding(JSON.stringify({ id: 'a', name: 'A', owner: 'none', at: 'later' })),
    ).toBeNull();
    expect(readFounding(JSON.stringify({ id: 'a', name: 'A', owner: 'none' }))).toBeNull();
  });

  it('reads the old kept link (name and token only) as nothing', () => {
    expect(readFounding(JSON.stringify({ name: 'A', token: 't' }))).toBeNull();
  });
});
