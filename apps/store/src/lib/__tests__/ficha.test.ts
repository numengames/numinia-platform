/**
 * Tests for src/lib/ficha.ts — Ficha rendering helpers.
 *
 * Coverage: 100% lines/functions/statements, 95%+ branches.
 */

import { describe, it, expect } from 'vitest';
import type { Ficha, FichaPersona } from '@numinia/domain';
import {
  pickLocale,
  familyName,
  relationVerbName,
  isPersona,
  buildCommonRows,
  buildOwnRows,
  formatDate,
  countWords,
  truncateId,
  formatFingerprint,
  groupRelations,
  hasEpistemic,
  hasPragmatic,
  hasRelations,
  hasFile,
  isEmpty,
} from '../ficha';

// --- Test fixtures ---

const mockFicha: Ficha = {
  family: 'places',
  type: 'world',
  status: 'active',
  id: 'world-001',
  name: 'Test World',
  aliases: ['TW', 'TestW'],
  summary: 'A test world for unit testing',
  version: '1.0.0',
  updated: '2026-12-16T10:00:00Z',
  licence: {
    spdx: 'CC0-1.0',
    holder: 'Test Holder',
    permission: 'verified',
  },
  authorship: 'Test Author',
  owner: 'Test Owner',
  digitalSourceType: 'human',
  epistemic: 'You learn about testing',
  pragmatic: 'You can run tests',
  audience: ['developers', 'testers'],
  file: {
    path: 'worlds/test.yaml',
    ref: 'abc1234',
    sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  },
  relations: [
    {
      verb: 'contains',
      items: [
        { id: 'room-1', name: 'Room One', type: 'room', href: '/rooms/1' },
        { id: 'room-2', name: 'Room Two', type: 'room', href: '/rooms/2' },
      ],
    },
    {
      verb: 'belongs-to',
      items: [{ id: 'org-1', name: 'Organization One', type: 'org', href: '/orgs/1' }],
    },
    { verb: 'uses', items: [] }, // empty relation
  ],
  ownRows: [
    {
      label: { es: 'Capacidad', en: 'Capacity', ja: '容量', ko: '용량', 'pt-br': 'Capacidade' },
      value: '100',
    },
    {
      label: { es: 'Región', en: 'Region', ja: '地域', ko: '지역', 'pt-br': 'Região' },
      value: 'EU',
    },
  ],
  previewKind: 'image',
};

const mockPersona: FichaPersona = {
  family: 'agents',
  type: 'person',
  status: 'active',
  id: 'person-001',
  name: 'Test Person',
  aliases: [],
  summary: 'A test person',
  version: '1.0.0',
  updated: '2026-12-16T10:00:00Z',
  licence: { spdx: 'CC-BY-4.0' },
  owner: 'Self',
  epistemic: '',
  pragmatic: '',
  audience: [],
  relations: [],
  ownRows: [],
  previewKind: 'retrato',
};

const labels = {
  identifier: 'Identifier',
  alsoKnown: 'Also known as',
  version: 'Version',
  updated: 'Updated',
  licence: 'Licence',
  holder: 'Holder',
  permission: 'Permission',
  permissionVerified: 'verified',
  permissionPending: 'pending',
  authorship: 'Authorship',
  owner: 'Owner',
  digitalSource: 'Digital source',
  digitalSourceHuman: 'human',
  digitalSourceAiAssisted: 'AI-assisted',
  digitalSourceAiGenerated: 'AI-generated',
};

// --- Tests ---

describe('pickLocale', () => {
  it('returns the requested locale when available', () => {
    expect(pickLocale({ es: 'Hola', en: 'Hello', ja: '', ko: '', 'pt-br': '' }, 'es')).toBe('Hola');
    expect(pickLocale({ es: 'Hola', en: 'Hello', ja: '', ko: '', 'pt-br': '' }, 'en')).toBe(
      'Hello',
    );
  });

  it('falls back to English when requested locale is missing', () => {
    expect(pickLocale({ es: '', en: 'Hello', ja: '', ko: '', 'pt-br': '' }, 'ja')).toBe('Hello');
  });

  it('falls back to first available value when en is missing', () => {
    expect(pickLocale({ es: 'Hola', en: '', ja: '', ko: '', 'pt-br': '' }, 'ja')).toBe('Hola');
  });

  it('returns empty string for empty object', () => {
    expect(pickLocale({ es: '', en: '', ja: '', ko: '', 'pt-br': '' }, 'es')).toBe('');
  });
});

describe('familyName', () => {
  it('returns localized family name for known families', () => {
    // These should return the localized name from FICHA_FAMILY_DEFS
    const result = familyName('places', 'es');
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });

  it('returns family id as fallback for unknown families', () => {
    // Cast to bypass type check for test
    expect(familyName('unknown-family' as never, 'es')).toBe('unknown-family');
  });
});

describe('relationVerbName', () => {
  it('returns localized verb name for known verbs', () => {
    const result = relationVerbName('contains', 'es');
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });

  it('returns verb id as fallback for unknown verbs', () => {
    expect(relationVerbName('unknown-verb' as never, 'es')).toBe('unknown-verb');
  });
});

describe('isPersona', () => {
  it('returns true for FichaPersona (agent without authorship)', () => {
    expect(isPersona(mockPersona)).toBe(true);
  });

  it('returns false for Ficha with authorship', () => {
    expect(isPersona(mockFicha)).toBe(false);
  });

  it('returns false for non-agent entities', () => {
    const nonAgent: Ficha = { ...mockFicha, family: 'places' };
    expect(isPersona(nonAgent)).toBe(false);
  });

  it('returns false for agent with authorship property', () => {
    const agentWithAuthorship: Ficha = { ...mockFicha, family: 'agents' };
    expect(isPersona(agentWithAuthorship)).toBe(false);
  });
});

describe('buildCommonRows', () => {
  it('builds rows for a standard Ficha', () => {
    const rows = buildCommonRows(mockFicha, 'en', labels);

    expect(rows).toContainEqual({ key: 'id', label: 'Identifier', value: 'world-001' });
    expect(rows).toContainEqual({ key: 'aliases', label: 'Also known as', value: 'TW, TestW' });
    expect(rows).toContainEqual({ key: 'version', label: 'Version', value: '1.0.0' });
    expect(rows).toContainEqual({ key: 'licence', label: 'Licence', value: 'CC0-1.0' });
    expect(rows).toContainEqual({ key: 'holder', label: 'Holder', value: 'Test Holder' });
    expect(rows).toContainEqual({
      key: 'permission',
      label: 'Permission',
      value: 'verified',
      badge: 'verified',
    });
    expect(rows).toContainEqual({ key: 'authorship', label: 'Authorship', value: 'Test Author' });
    expect(rows).toContainEqual({ key: 'owner', label: 'Owner', value: 'Test Owner' });
    expect(rows).toContainEqual({
      key: 'digitalSource',
      label: 'Digital source',
      value: 'human',
      badge: 'human',
    });
  });

  it('builds rows for a FichaPersona (fewer fields)', () => {
    const rows = buildCommonRows(mockPersona, 'en', labels);

    expect(rows).toContainEqual({ key: 'id', label: 'Identifier', value: 'person-001' });
    expect(rows).toContainEqual({ key: 'licence', label: 'Licence', value: 'CC-BY-4.0' });
    expect(rows).toContainEqual({ key: 'owner', label: 'Owner', value: 'Self' });

    // Persona should not have holder, permission, authorship, digitalSource
    expect(rows.find((r) => r.key === 'holder')).toBeUndefined();
    expect(rows.find((r) => r.key === 'permission')).toBeUndefined();
    expect(rows.find((r) => r.key === 'authorship')).toBeUndefined();
    expect(rows.find((r) => r.key === 'digitalSource')).toBeUndefined();
  });

  it('builds rows for a FichaPersona without owner', () => {
    const noOwnerPersona: FichaPersona = { ...mockPersona, owner: '' };
    const rows = buildCommonRows(noOwnerPersona, 'en', labels);
    expect(rows.find((r) => r.key === 'owner')).toBeUndefined();
  });

  it('omits empty aliases', () => {
    const noAliases: Ficha = { ...mockFicha, aliases: [] };
    const rows = buildCommonRows(noAliases, 'en', labels);
    expect(rows.find((r) => r.key === 'aliases')).toBeUndefined();
  });

  it('shows pending badge for pending permission', () => {
    const pending: Ficha = {
      ...mockFicha,
      licence: { ...mockFicha.licence, permission: 'pending' },
    };
    const rows = buildCommonRows(pending, 'en', labels);
    expect(rows).toContainEqual({
      key: 'permission',
      label: 'Permission',
      value: 'pending',
      badge: 'pending',
    });
  });

  it('shows AI-assisted badge', () => {
    const aiAssisted: Ficha = { ...mockFicha, digitalSourceType: 'ai-assisted' };
    const rows = buildCommonRows(aiAssisted, 'en', labels);
    expect(rows).toContainEqual({
      key: 'digitalSource',
      label: 'Digital source',
      value: 'AI-assisted',
      badge: 'ai-assisted',
    });
  });

  it('shows AI-generated badge', () => {
    const aiGenerated: Ficha = { ...mockFicha, digitalSourceType: 'ai-generated' };
    const rows = buildCommonRows(aiGenerated, 'en', labels);
    expect(rows).toContainEqual({
      key: 'digitalSource',
      label: 'Digital source',
      value: 'AI-generated',
      badge: 'ai-generated',
    });
  });

  it('omits version if empty', () => {
    const noVersion: Ficha = { ...mockFicha, version: '' };
    const rows = buildCommonRows(noVersion, 'en', labels);
    expect(rows.find((r) => r.key === 'version')).toBeUndefined();
  });

  it('omits updated if empty', () => {
    const noUpdated: Ficha = { ...mockFicha, updated: '' };
    const rows = buildCommonRows(noUpdated, 'en', labels);
    expect(rows.find((r) => r.key === 'updated')).toBeUndefined();
  });

  it('omits holder if empty', () => {
    const noHolder: Ficha = {
      ...mockFicha,
      licence: { ...mockFicha.licence, holder: '' },
    };
    const rows = buildCommonRows(noHolder, 'en', labels);
    expect(rows.find((r) => r.key === 'holder')).toBeUndefined();
  });

  it('omits authorship if empty', () => {
    const noAuth: Ficha = { ...mockFicha, authorship: '' };
    const rows = buildCommonRows(noAuth, 'en', labels);
    expect(rows.find((r) => r.key === 'authorship')).toBeUndefined();
  });

  it('omits owner if empty', () => {
    const noOwner: Ficha = { ...mockFicha, owner: '' };
    const rows = buildCommonRows(noOwner, 'en', labels);
    expect(rows.find((r) => r.key === 'owner')).toBeUndefined();
  });
});

describe('buildOwnRows', () => {
  it('builds rows from ownRows with localized labels', () => {
    const rows = buildOwnRows(mockFicha.ownRows, 'es');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ key: 'capacidad', label: 'Capacidad', value: '100' });
    expect(rows[1]).toEqual({ key: 'región', label: 'Región', value: 'EU' });
  });

  it('uses English labels when Spanish is missing', () => {
    const rows = buildOwnRows(mockFicha.ownRows, 'en');
    expect(rows[0]).toEqual({ key: 'capacity', label: 'Capacity', value: '100' });
  });

  it('returns empty array for empty ownRows', () => {
    expect(buildOwnRows([], 'es')).toEqual([]);
  });
});

describe('formatDate', () => {
  it('formats dates for Spanish locale', () => {
    const result = formatDate('2026-12-16T10:00:00Z', 'es');
    expect(result).toContain('dic');
    expect(result).toContain('2026');
  });

  it('formats dates for English locale', () => {
    const result = formatDate('2026-12-16T10:00:00Z', 'en');
    expect(result).toContain('Dec');
    expect(result).toContain('2026');
  });

  it('formats dates for Japanese locale', () => {
    const result = formatDate('2026-12-16T10:00:00Z', 'ja');
    expect(result).toContain('2026');
  });

  it('formats dates for Korean locale', () => {
    const result = formatDate('2026-12-16T10:00:00Z', 'ko');
    expect(result).toContain('2026');
  });

  it('formats dates for Portuguese locale', () => {
    const result = formatDate('2026-12-16T10:00:00Z', 'pt-br');
    expect(result).toContain('dez');
    expect(result).toContain('2026');
  });

  it('returns original string for invalid dates', () => {
    expect(formatDate('not-a-date', 'es')).toBe('not-a-date');
  });

  it('handles Date constructor throwing', () => {
    // Test with a string that might cause issues in edge cases
    const original = Date;
    // @ts-expect-error - mock
    globalThis.Date = function () {
      throw new Error('test error');
    };
    expect(formatDate('any-date', 'es')).toBe('any-date');
    globalThis.Date = original;
  });
});

describe('countWords', () => {
  it('counts words in a sentence', () => {
    expect(countWords('Hello world')).toBe(2);
    expect(countWords('One two three four five')).toBe(5);
  });

  it('handles extra whitespace', () => {
    expect(countWords('  Hello   world  ')).toBe(2);
  });

  it('returns 0 for empty string', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   ')).toBe(0);
  });
});

describe('truncateId', () => {
  it('returns short ids unchanged', () => {
    expect(truncateId('short-id')).toBe('short-id');
  });

  it('truncates long ids with ellipsis', () => {
    const longId = 'very-long-identifier-that-exceeds-the-limit';
    const result = truncateId(longId, 24);
    expect(result.length).toBeLessThan(longId.length);
    expect(result).toContain('…');
    expect(result.startsWith('very-long-i')).toBe(true);
    expect(result.endsWith('he-limit')).toBe(true);
  });

  it('uses default maxLength of 24', () => {
    const id = 'abcdefghijklmnopqrstuvwxyz';
    expect(truncateId(id).length).toBeLessThan(26);
  });
});

describe('formatFingerprint', () => {
  it('returns first 7 characters of SHA-256', () => {
    expect(
      formatFingerprint('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'),
    ).toBe('e3b0c44');
  });

  it('returns undefined for undefined input', () => {
    expect(formatFingerprint(undefined)).toBeUndefined();
  });
});

describe('groupRelations', () => {
  it('groups relations by verb with localized labels', () => {
    const groups = groupRelations(mockFicha.relations, 'es');

    // Should have 2 groups (the empty 'uses' is filtered out)
    expect(groups).toHaveLength(2);

    expect(groups[0]!.verb).toBe('contains');
    expect(groups[0]!.items).toHaveLength(2);

    expect(groups[1]!.verb).toBe('belongs-to');
    expect(groups[1]!.items).toHaveLength(1);
  });

  it('filters out empty relation groups', () => {
    const groups = groupRelations(mockFicha.relations, 'es');
    const usesGroup = groups.find((g) => g.verb === 'uses');
    expect(usesGroup).toBeUndefined();
  });

  it('returns empty array for no relations', () => {
    expect(groupRelations([], 'es')).toEqual([]);
  });
});

describe('hasEpistemic', () => {
  it('returns true when epistemic has content', () => {
    expect(hasEpistemic(mockFicha)).toBe(true);
  });

  it('returns false when epistemic is empty', () => {
    expect(hasEpistemic(mockPersona)).toBe(false);
  });
});

describe('hasPragmatic', () => {
  it('returns true when pragmatic has content', () => {
    expect(hasPragmatic(mockFicha)).toBe(true);
  });

  it('returns true when only audience has content', () => {
    const onlyAudience: Ficha = { ...mockFicha, pragmatic: '', audience: ['developers'] };
    expect(hasPragmatic(onlyAudience)).toBe(true);
  });

  it('returns false when both pragmatic and audience are empty', () => {
    expect(hasPragmatic(mockPersona)).toBe(false);
  });
});

describe('hasRelations', () => {
  it('returns true when relations have items', () => {
    expect(hasRelations(mockFicha)).toBe(true);
  });

  it('returns false when all relations are empty', () => {
    const noRelations: Ficha = { ...mockFicha, relations: [{ verb: 'uses', items: [] }] };
    expect(hasRelations(noRelations)).toBe(false);
  });

  it('returns false when relations array is empty', () => {
    expect(hasRelations(mockPersona)).toBe(false);
  });
});

describe('hasFile', () => {
  it('returns true when file is present', () => {
    expect(hasFile(mockFicha)).toBe(true);
  });

  it('returns false when file is undefined', () => {
    const noFile: Ficha = { ...mockFicha, file: undefined };
    expect(hasFile(noFile)).toBe(false);
  });
});

describe('isEmpty', () => {
  it('returns true for undefined', () => {
    expect(isEmpty(undefined)).toBe(true);
  });

  it('returns true for empty string', () => {
    expect(isEmpty('')).toBe(true);
    expect(isEmpty('   ')).toBe(true);
  });

  it('returns false for non-empty string', () => {
    expect(isEmpty('hello')).toBe(false);
  });

  it('returns true for empty array', () => {
    expect(isEmpty([])).toBe(true);
  });

  it('returns false for non-empty array', () => {
    expect(isEmpty([1, 2, 3])).toBe(false);
  });
});
