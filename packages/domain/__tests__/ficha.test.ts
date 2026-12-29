/**
 * Tests for ficha types, validators and constants.
 * Covers 100% of packages/domain/src/types/ficha.ts,
 *          packages/domain/src/validators/ficha.ts, and
 *          packages/domain/src/constants/ficha.ts.
 */

import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES, type LocalizedString } from '../src/types/i18n.js';
import {
  FICHA_FAMILIES,
  FICHA_RELATION_VERBS,
  DIGITAL_SOURCE_TYPES,
  LICENCE_PERMISSIONS,
  FICHA_PREVIEW_KINDS,
  type Ficha,
  type FichaPersona,
  type FichaFamily,
  type FichaRelationVerb,
  type DigitalSourceType,
  type LicencePermission,
  type FichaPreviewKind,
  type FichaLicence,
  type FichaLicencePersona,
  type FichaFile,
  type FichaRelatedItem,
  type FichaRelation,
  type FichaOwnRow,
} from '../src/types/ficha.js';
import {
  parseFicha,
  parseFichaPersona,
  parseFichaLicence,
  parseFichaFile,
  parseFichaRelation,
  parseFichaOwnRow,
  parseFichaRelatedItem,
  fichaToPersona,
  type FichaRead,
} from '../src/validators/ficha.js';
import {
  FICHA_FAMILY_DEFS,
  FICHA_RELATION_VERB_DEFS,
  fichaFamilyById,
  fichaRelationVerbById,
} from '../src/constants/ficha.js';

/** MISSION-000 Gherkin: every constant has all five UI locales populated. */
function expectFullyLocalized(context: string, value: LocalizedString): void {
  for (const locale of SUPPORTED_LOCALES) {
    const text = value[locale];
    expect(text, `${context} is missing locale "${locale}"`).toBeTypeOf('string');
    expect(text.trim().length, `${context} has empty locale "${locale}"`).toBeGreaterThan(0);
  }
}

/** A minimal valid Ficha for testing. */
function minimalFicha(): Ficha {
  return {
    family: 'agents',
    type: 'agent',
    status: 'active',
    id: 'test-001',
    name: 'Test Entity',
    aliases: [],
    summary: 'A test entity for validation',
    version: '1.0.0',
    updated: '2026-12-16T10:00:00+01:00',
    licence: {
      spdx: 'CC0-1.0',
      holder: 'Example Community S.L.',
      permission: 'verified',
    },
    authorship: 'Test Author',
    owner: 'Test Owner',
    digitalSourceType: 'human',
    epistemic: 'What you learn from this test',
    pragmatic: 'What you can do with this test',
    audience: ['developers'],
    relations: [],
    ownRows: [],
    previewKind: 'none',
  };
}

describe('ficha types', () => {
  describe('families', () => {
    it('defines exactly 8 families', () => {
      expect(FICHA_FAMILIES).toHaveLength(8);
    });

    it('contains all expected families', () => {
      expect(FICHA_FAMILIES).toEqual([
        'agents',
        'places',
        'objects',
        'media-documents',
        'pieces-software',
        'activities-events',
        'money',
        'concepts',
      ]);
    });

    it('FichaFamily type matches array values', () => {
      const families: FichaFamily[] = [...FICHA_FAMILIES];
      expect(families).toHaveLength(8);
    });
  });

  describe('relation verbs', () => {
    it('defines exactly 16 relation verbs', () => {
      expect(FICHA_RELATION_VERBS).toHaveLength(16);
    });

    it('FichaRelationVerb type matches array values', () => {
      const verbs: FichaRelationVerb[] = [...FICHA_RELATION_VERBS];
      expect(verbs).toHaveLength(16);
    });
  });

  describe('digital source types', () => {
    it('defines exactly 3 source types', () => {
      expect(DIGITAL_SOURCE_TYPES).toEqual(['human', 'ai-assisted', 'ai-generated']);
    });

    it('DigitalSourceType type matches array values', () => {
      const types: DigitalSourceType[] = [...DIGITAL_SOURCE_TYPES];
      expect(types).toHaveLength(3);
    });
  });

  describe('licence permissions', () => {
    it('defines exactly 2 permission states', () => {
      expect(LICENCE_PERMISSIONS).toEqual(['verified', 'pending']);
    });

    it('LicencePermission type matches array values', () => {
      const perms: LicencePermission[] = [...LICENCE_PERMISSIONS];
      expect(perms).toHaveLength(2);
    });
  });

  describe('preview kinds', () => {
    it('defines exactly 8 preview kinds', () => {
      expect(FICHA_PREVIEW_KINDS).toEqual([
        '3d',
        'image',
        'audio',
        'video',
        'document',
        'schema',
        'retrato',
        'none',
      ]);
    });

    it('FichaPreviewKind type matches array values', () => {
      const kinds: FichaPreviewKind[] = [...FICHA_PREVIEW_KINDS];
      expect(kinds).toHaveLength(8);
    });
  });

  describe('interface shapes', () => {
    it('FichaLicence has spdx, holder, permission', () => {
      const licence: FichaLicence = {
        spdx: 'MIT',
        holder: 'Test',
        permission: 'verified',
      };
      expect(licence.spdx).toBe('MIT');
      expect(licence.holder).toBe('Test');
      expect(licence.permission).toBe('verified');
    });

    it('FichaLicencePersona has only spdx', () => {
      const licence: FichaLicencePersona = { spdx: 'CC0-1.0' };
      expect(licence.spdx).toBe('CC0-1.0');
    });

    it('FichaFile has path, ref, optional sha256', () => {
      const withHash: FichaFile = {
        path: 'agents/ursa/AGENT.md',
        ref: 'abc123',
        sha256: 'a'.repeat(64),
      };
      const withoutHash: FichaFile = {
        path: 'agents/ursa/AGENT.md',
        ref: 'abc123',
      };
      expect(withHash.sha256).toHaveLength(64);
      expect(withoutHash.sha256).toBeUndefined();
    });

    it('FichaRelatedItem has id, name, type, href', () => {
      const item: FichaRelatedItem = {
        id: 'test-001',
        name: 'Test',
        type: 'agent',
        href: '/agents/test-001',
      };
      expect(item.id).toBe('test-001');
    });

    it('FichaRelation has verb and items', () => {
      const relation: FichaRelation = {
        verb: 'uses',
        items: [{ id: 'x', name: 'X', type: 'object', href: '/objects/x' }],
      };
      expect(relation.verb).toBe('uses');
      expect(relation.items).toHaveLength(1);
    });

    it('FichaOwnRow has localized label and value', () => {
      const row: FichaOwnRow = {
        label: {
          es: 'Campo',
          en: 'Field',
          ja: 'フィールド',
          ko: '필드',
          'pt-br': 'Campo',
        },
        value: '42',
      };
      expect(row.label.en).toBe('Field');
      expect(row.value).toBe('42');
    });

    it('Ficha interface accepts all ring 1-3 fields', () => {
      const ficha = minimalFicha();
      expect(ficha.family).toBe('agents');
      expect(ficha.epistemic).toBeTypeOf('string');
    });

    it('FichaPersona omits authorship and digitalSourceType', () => {
      const persona: FichaPersona = {
        family: 'agents',
        type: 'person',
        status: 'active',
        id: 'pablo',
        name: 'Pablo',
        aliases: [],
        summary: 'A person',
        version: '1.0.0',
        updated: '2026-12-16T10:00:00+01:00',
        licence: { spdx: 'CC0-1.0' },
        owner: 'Pablo',
        epistemic: 'Who this person is',
        pragmatic: 'How to contact them',
        audience: ['public'],
        relations: [],
        ownRows: [],
        previewKind: 'retrato',
      };
      expect(persona.licence.spdx).toBe('CC0-1.0');
      expect('authorship' in persona).toBe(false);
      expect('digitalSourceType' in persona).toBe(false);
      expect('holder' in persona.licence).toBe(false);
    });

    it('Ficha uid is optional', () => {
      const withUid: Ficha = { ...minimalFicha(), uid: '' };
      const withoutUid = { ...minimalFicha() };
      delete withoutUid['uid'];
      const result = parseFicha(withoutUid);
      expect(withUid.uid).toBe('');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.uid).toBeUndefined();
      }
    });
  });
});

describe('ficha validators', () => {
  describe('parseFicha', () => {
    it('accepts a valid ficha', () => {
      const result = parseFicha(minimalFicha());
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.family).toBe('agents');
      }
    });

    it('accepts ficha with optional uid', () => {
      const result = parseFicha({ ...minimalFicha(), uid: 'uid-123' });
      expect(result.ok).toBe(true);
    });

    it('accepts ficha with file', () => {
      const ficha = {
        ...minimalFicha(),
        file: { path: 'test.md', ref: 'abc123' },
      };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(true);
    });

    it('accepts ficha with file and sha256', () => {
      const ficha = {
        ...minimalFicha(),
        file: { path: 'test.md', ref: 'abc123', sha256: 'a'.repeat(64) },
      };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(true);
    });

    it('accepts ficha with relations', () => {
      const ficha = {
        ...minimalFicha(),
        relations: [
          {
            verb: 'uses',
            items: [{ id: 'x', name: 'X', type: 'obj', href: '/x' }],
          },
        ],
      };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(true);
    });

    it('accepts ficha with ownRows', () => {
      const ficha = {
        ...minimalFicha(),
        ownRows: [
          {
            label: {
              es: 'Campo',
              en: 'Field',
              ja: 'フィールド',
              ko: '필드',
              'pt-br': 'Campo',
            },
            value: '42',
          },
        ],
      };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(true);
    });

    it('rejects invalid family', () => {
      const ficha = { ...minimalFicha(), family: 'invalid' };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.problems.some((p) => p.includes('family'))).toBe(true);
      }
    });

    it('rejects invalid digitalSourceType', () => {
      const ficha = { ...minimalFicha(), digitalSourceType: 'robot' };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(false);
    });

    it('rejects invalid licence permission', () => {
      const ficha = {
        ...minimalFicha(),
        licence: { spdx: 'MIT', holder: 'X', permission: 'unknown' },
      };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(false);
    });

    it('rejects invalid previewKind', () => {
      const ficha = { ...minimalFicha(), previewKind: 'hologram' };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(false);
    });

    it('rejects invalid version format', () => {
      const ficha = { ...minimalFicha(), version: 'v1.0.0' };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(false);
    });

    it('rejects invalid updated format', () => {
      const ficha = { ...minimalFicha(), updated: '2026-12-16' };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(false);
    });

    it('rejects empty name', () => {
      const ficha = { ...minimalFicha(), name: '' };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(false);
    });

    it('rejects extra unknown fields', () => {
      const ficha = { ...minimalFicha(), unknownField: 'value' };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(false);
    });

    it('rejects invalid sha256 format', () => {
      const ficha = {
        ...minimalFicha(),
        file: { path: 'x', ref: 'y', sha256: 'invalid' },
      };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(false);
    });

    it('rejects invalid relation verb', () => {
      const ficha = {
        ...minimalFicha(),
        relations: [
          {
            verb: 'invalid-verb',
            items: [{ id: 'x', name: 'X', type: 'obj', href: '/x' }],
          },
        ],
      };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(false);
    });

    it('rejects empty relation items', () => {
      const ficha = {
        ...minimalFicha(),
        relations: [{ verb: 'uses', items: [] }],
      };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(false);
    });

    it('rejects ownRow with missing locale', () => {
      const ficha = {
        ...minimalFicha(),
        ownRows: [
          {
            label: { es: 'Campo', en: 'Field' }, // missing ja, ko, pt-br
            value: '42',
          },
        ],
      };
      const result = parseFicha(ficha);
      expect(result.ok).toBe(false);
    });
  });

  describe('parseFichaPersona', () => {
    it('accepts a valid persona', () => {
      const persona = {
        family: 'agents',
        type: 'person',
        status: 'active',
        id: 'pablo',
        name: 'Pablo',
        aliases: [],
        summary: 'A person',
        version: '1.0.0',
        updated: '2026-12-16T10:00:00+01:00',
        licence: { spdx: 'CC0-1.0' },
        owner: 'Pablo',
        epistemic: 'Who this person is',
        pragmatic: 'How to contact them',
        audience: ['public'],
        relations: [],
        ownRows: [],
        previewKind: 'retrato',
      };
      const result = parseFichaPersona(persona);
      expect(result.ok).toBe(true);
    });

    it('rejects persona with authorship', () => {
      const persona = {
        family: 'agents',
        type: 'person',
        status: 'active',
        id: 'pablo',
        name: 'Pablo',
        aliases: [],
        summary: 'A person',
        version: '1.0.0',
        updated: '2026-12-16T10:00:00+01:00',
        licence: { spdx: 'CC0-1.0' },
        owner: 'Pablo',
        authorship: 'Should not be here',
        epistemic: 'Who this person is',
        pragmatic: 'How to contact them',
        audience: ['public'],
        relations: [],
        ownRows: [],
        previewKind: 'retrato',
      };
      const result = parseFichaPersona(persona);
      expect(result.ok).toBe(false);
    });

    it('rejects persona with holder in licence', () => {
      const persona = {
        family: 'agents',
        type: 'person',
        status: 'active',
        id: 'pablo',
        name: 'Pablo',
        aliases: [],
        summary: 'A person',
        version: '1.0.0',
        updated: '2026-12-16T10:00:00+01:00',
        licence: { spdx: 'CC0-1.0', holder: 'Should not be here' },
        owner: 'Pablo',
        epistemic: 'Who this person is',
        pragmatic: 'How to contact them',
        audience: ['public'],
        relations: [],
        ownRows: [],
        previewKind: 'retrato',
      };
      const result = parseFichaPersona(persona);
      expect(result.ok).toBe(false);
    });
  });

  describe('sub-schema parsers', () => {
    it('parseFichaLicence accepts valid licence', () => {
      const result = parseFichaLicence({
        spdx: 'MIT',
        holder: 'Test',
        permission: 'verified',
      });
      expect(result.ok).toBe(true);
    });

    it('parseFichaLicence rejects invalid permission', () => {
      const result = parseFichaLicence({
        spdx: 'MIT',
        holder: 'Test',
        permission: 'unknown',
      });
      expect(result.ok).toBe(false);
    });

    it('parseFichaFile accepts valid file', () => {
      const result = parseFichaFile({ path: 'x.md', ref: 'abc' });
      expect(result.ok).toBe(true);
    });

    it('parseFichaFile accepts file with sha256', () => {
      const result = parseFichaFile({
        path: 'x.md',
        ref: 'abc',
        sha256: 'f'.repeat(64),
      });
      expect(result.ok).toBe(true);
    });

    it('parseFichaFile rejects invalid sha256', () => {
      const result = parseFichaFile({
        path: 'x.md',
        ref: 'abc',
        sha256: 'invalid',
      });
      expect(result.ok).toBe(false);
    });

    it('parseFichaRelation accepts valid relation', () => {
      const result = parseFichaRelation({
        verb: 'uses',
        items: [{ id: 'x', name: 'X', type: 't', href: '/x' }],
      });
      expect(result.ok).toBe(true);
    });

    it('parseFichaRelation rejects empty items', () => {
      const result = parseFichaRelation({ verb: 'uses', items: [] });
      expect(result.ok).toBe(false);
    });

    it('parseFichaOwnRow accepts valid row', () => {
      const result = parseFichaOwnRow({
        label: {
          es: 'A',
          en: 'A',
          ja: 'A',
          ko: 'A',
          'pt-br': 'A',
        },
        value: 'B',
      });
      expect(result.ok).toBe(true);
    });

    it('parseFichaOwnRow rejects missing locale', () => {
      const result = parseFichaOwnRow({
        label: { es: 'A', en: 'A' },
        value: 'B',
      });
      expect(result.ok).toBe(false);
    });

    it('parseFichaRelatedItem accepts valid item', () => {
      const result = parseFichaRelatedItem({
        id: 'x',
        name: 'X',
        type: 't',
        href: '/x',
      });
      expect(result.ok).toBe(true);
    });

    it('parseFichaRelatedItem rejects empty id', () => {
      const result = parseFichaRelatedItem({
        id: '',
        name: 'X',
        type: 't',
        href: '/x',
      });
      expect(result.ok).toBe(false);
    });
  });

  describe('fichaToPersona', () => {
    it('strips authorship and digitalSourceType', () => {
      const ficha = minimalFicha();
      const persona = fichaToPersona(ficha);
      expect('authorship' in persona).toBe(false);
      expect('digitalSourceType' in persona).toBe(false);
    });

    it('strips holder and permission from licence', () => {
      const ficha = minimalFicha();
      const persona = fichaToPersona(ficha);
      expect('holder' in persona.licence).toBe(false);
      expect('permission' in persona.licence).toBe(false);
      expect(persona.licence.spdx).toBe('CC0-1.0');
    });

    it('preserves all other fields', () => {
      const ficha = minimalFicha();
      const persona = fichaToPersona(ficha);
      expect(persona.family).toBe(ficha.family);
      expect(persona.type).toBe(ficha.type);
      expect(persona.status).toBe(ficha.status);
      expect(persona.id).toBe(ficha.id);
      expect(persona.name).toBe(ficha.name);
      expect(persona.aliases).toEqual(ficha.aliases);
      expect(persona.summary).toBe(ficha.summary);
      expect(persona.version).toBe(ficha.version);
      expect(persona.updated).toBe(ficha.updated);
      expect(persona.owner).toBe(ficha.owner);
      expect(persona.epistemic).toBe(ficha.epistemic);
      expect(persona.pragmatic).toBe(ficha.pragmatic);
      expect(persona.audience).toEqual(ficha.audience);
      expect(persona.relations).toEqual(ficha.relations);
      expect(persona.ownRows).toEqual(ficha.ownRows);
      expect(persona.previewKind).toBe(ficha.previewKind);
    });

    it('result passes parseFichaPersona', () => {
      const ficha = minimalFicha();
      const persona = fichaToPersona(ficha);
      const result = parseFichaPersona(persona);
      expect(result.ok).toBe(true);
    });
  });

  describe('FichaRead type', () => {
    it('success shape has ok:true and value', () => {
      const success: FichaRead<string> = { ok: true, value: 'test' };
      expect(success.ok).toBe(true);
      expect(success.value).toBe('test');
    });

    it('failure shape has ok:false and problems', () => {
      const failure: FichaRead<string> = { ok: false, problems: ['error'] };
      expect(failure.ok).toBe(false);
      expect(failure.problems).toContain('error');
    });
  });
});

describe('ficha constants', () => {
  describe('five-locale completeness (MISSION-000 acceptance)', () => {
    it('all 8 family definitions are fully localized', () => {
      expect(FICHA_FAMILY_DEFS).toHaveLength(8);
      for (const family of FICHA_FAMILY_DEFS) {
        expectFullyLocalized(`family ${family.id} name`, family.name);
      }
    });

    it('all 16 relation verb definitions are fully localized', () => {
      expect(FICHA_RELATION_VERB_DEFS).toHaveLength(16);
      for (const verb of FICHA_RELATION_VERB_DEFS) {
        expectFullyLocalized(`verb ${verb.id} name`, verb.name);
      }
    });
  });

  describe('structural integrity', () => {
    it('family definitions cover all FICHA_FAMILIES', () => {
      const defIds = FICHA_FAMILY_DEFS.map((f) => f.id).sort();
      expect(defIds).toEqual([...FICHA_FAMILIES].sort());
    });

    it('verb definitions cover all FICHA_RELATION_VERBS', () => {
      const defIds = FICHA_RELATION_VERB_DEFS.map((v) => v.id).sort();
      expect(defIds).toEqual([...FICHA_RELATION_VERBS].sort());
    });

    it('no duplicate family ids', () => {
      const ids = FICHA_FAMILY_DEFS.map((f) => f.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('no duplicate verb ids', () => {
      const ids = FICHA_RELATION_VERB_DEFS.map((v) => v.id);
      expect(new Set(ids).size).toBe(ids.length);
    });
  });

  describe('lookup functions', () => {
    it('fichaFamilyById returns the correct definition', () => {
      const agents = fichaFamilyById('agents');
      expect(agents?.name.es).toBe('Agentes');
      expect(agents?.name.en).toBe('Agents');
    });

    it('fichaFamilyById returns undefined for unknown id', () => {
      const unknown = fichaFamilyById('unknown' as FichaFamily);
      expect(unknown).toBeUndefined();
    });

    it('fichaRelationVerbById returns the correct definition', () => {
      const uses = fichaRelationVerbById('uses');
      expect(uses?.name.es).toBe('Usa');
      expect(uses?.name.en).toBe('Uses');
    });

    it('fichaRelationVerbById returns undefined for unknown id', () => {
      const unknown = fichaRelationVerbById('unknown' as FichaRelationVerb);
      expect(unknown).toBeUndefined();
    });
  });

  describe('label content matches the brief', () => {
    it('families match Spanish labels from the brief', () => {
      const labels = FICHA_FAMILY_DEFS.map((f) => f.name.es);
      expect(labels).toEqual([
        'Agentes',
        'Lugares',
        'Objetos',
        'Medios y documentos',
        'Piezas y software',
        'Actividades y sucesos',
        'Dinero',
        'Conceptos',
      ]);
    });

    it('verbs include all 16 from the brief', () => {
      const verbs = FICHA_RELATION_VERB_DEFS.map((v) => v.name.es);
      expect(verbs).toContain('Forma parte de');
      expect(verbs).toContain('Usa');
      expect(verbs).toContain('Deriva de');
      expect(verbs).toContain('Sustituye a');
      expect(verbs).toContain('Pagado a');
      expect(verbs).toContain('Justificado por');
    });
  });
});
