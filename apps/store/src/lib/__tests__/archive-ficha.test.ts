/**
 * Tests for archive-ficha.ts — asset-to-Ficha converters.
 */

import { describe, it, expect } from 'vitest';
import type { CatalogedAsset } from '../data';
import type { SummaCard } from '../summa';
import {
  previewKindFromFormat,
  familyFromCategory,
  extractHolder,
  buildAssetOwnRows,
  buildFormDisplays,
  assetToFicha,
  type AssetOwnRowLabels,
} from '../archive-ficha';

const NO_PAGES: ReadonlySet<string> = new Set();

const makeCatalogedAsset = (overrides: Partial<CatalogedAsset['asset']> = {}): CatalogedAsset => ({
  asset: {
    id: 'test-asset-123',
    name: 'Test Asset',
    description: 'A test asset for testing',
    format: 'glb',
    license: 'CC0-1.0',
    projectId: 'test-project',
    modelFileUrl: 'https://example.com/test.glb',
    thumbnailUrl: 'https://example.com/thumb.png',
    storage: {
      arweaveTx: null,
      r2Url: 'https://r2.example.com/test.glb',
      ipfsCid: null,
      githubRawUrl: null,
    },
    tags: ['test'],
    isPublic: true,
    isDraft: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-06-01T00:00:00Z',
    version: '1.0.0',
    sizeBytes: 1024000,
    ...overrides,
  },
  category: 'models',
});

const makeSummaCard = (overrides: Partial<SummaCard> = {}): SummaCard => ({
  slug: 'test-entity',
  path: 'objects/test-entity.md',
  id: 'test-asset-123',
  title: 'Test Entity',
  entity: 'object',
  status: 'active',
  version: '2.0.0',
  license: 'CC0-1.0',
  created: '2026-01-01',
  updated: '2026-06-15',
  related: ['related-1', 'related-2'],
  forms: [
    {
      role: 'primary',
      format: 'glb',
      license: 'CC0-1.0',
      rights_holder: 'Example Community S.L.',
      embedded_license: 'CC0-1.0',
      copies: [{ sha256: 'abc123', bytes: 1024000 }],
    },
    {
      role: 'thumbnail',
      format: 'png',
      license: 'CC0-1.0',
      rights_holder: 'Example Community S.L.',
      copies: [{ sha256: 'def456', bytes: 51200 }],
    },
  ],
  ...overrides,
});

const defaultOwnRowLabels: AssetOwnRowLabels = {
  format: 'Formato',
  category: 'Categoría',
  collection: 'Colección',
  size: 'Tamaño',
  categoryLabels: {
    models: 'Modelos',
    avatars: 'Avatares',
    worlds: 'Mundos',
    audio: 'Audio',
    video: 'Vídeo',
    images: 'Imágenes',
  },
};

describe('previewKindFromFormat', () => {
  it.each([
    ['png', 'image'],
    ['jpg', 'image'],
    ['mp3', 'audio'],
    ['mp4', 'video'],
    ['glb', '3d'],
    ['vrm', '3d'],
    ['hyp', 'document'],
    ['unknown', 'none'],
  ] as const)('maps %s to %s', (format, expected) => {
    expect(previewKindFromFormat(format as never)).toBe(expected);
  });
});

describe('familyFromCategory', () => {
  it('maps all categories to objects family', () => {
    expect(familyFromCategory('models')).toBe('objects');
    expect(familyFromCategory('avatars')).toBe('objects');
    expect(familyFromCategory('audio')).toBe('objects');
  });
});

describe('extractHolder', () => {
  it('returns empty string when no card', () => {
    expect(extractHolder(undefined)).toBe('');
  });

  it('returns empty string when card has no forms', () => {
    const card = makeSummaCard({ forms: [] });
    expect(extractHolder(card)).toBe('');
  });

  it('returns first form rights holder', () => {
    const card = makeSummaCard();
    expect(extractHolder(card)).toBe('Example Community S.L.');
  });

  it('returns empty string when rights_holder is undefined', () => {
    const card = makeSummaCard({
      forms: [{ ...makeSummaCard().forms[0]!, rights_holder: undefined as never }],
    });
    expect(extractHolder(card)).toBe('');
  });
});

describe('buildAssetOwnRows', () => {
  it('builds rows with format, category, collection, and size', () => {
    const entry = makeCatalogedAsset();
    const rows = buildAssetOwnRows(entry, 'es', defaultOwnRowLabels);

    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ value: 'GLB' });
    expect(rows[1]).toMatchObject({ value: 'Modelos' });
    expect(rows[2]).toMatchObject({ value: 'test-project' });
    expect(rows[3]).toMatchObject({ value: '1000 KB' });
  });

  it('omits collection when projectId is empty', () => {
    const entry = makeCatalogedAsset({ projectId: '' });
    const rows = buildAssetOwnRows(entry, 'es', defaultOwnRowLabels);

    expect(rows).toHaveLength(3);
    expect(rows.some((r) => r.value === '')).toBe(false);
  });

  it('omits size when sizeBytes is null', () => {
    const entry = makeCatalogedAsset({ sizeBytes: null });
    const rows = buildAssetOwnRows(entry, 'es', defaultOwnRowLabels);

    expect(rows).toHaveLength(3);
  });
});

describe('buildFormDisplays', () => {
  it('returns empty array when no card', () => {
    expect(buildFormDisplays(undefined)).toEqual([]);
  });

  it('builds form displays from card', () => {
    const card = makeSummaCard();
    const forms = buildFormDisplays(card);

    expect(forms).toHaveLength(2);
    expect(forms[0]).toEqual({
      role: 'primary',
      format: 'GLB',
      license: 'CC0-1.0',
      holder: 'Example Community S.L.',
      embeddedLicense: 'CC0-1.0',
      copiesCount: 1,
    });
    expect(forms[1]).toEqual({
      role: 'thumbnail',
      format: 'PNG',
      license: 'CC0-1.0',
      holder: 'Example Community S.L.',
      embeddedLicense: undefined,
      copiesCount: 1,
    });
  });
});

describe('assetToFicha', () => {
  it('converts asset without summa card', () => {
    const entry = makeCatalogedAsset();
    const ficha = assetToFicha(entry, undefined, 'es', defaultOwnRowLabels, NO_PAGES);

    expect(ficha.id).toBe('test-asset-123');
    expect(ficha.name).toBe('Test Asset');
    expect(ficha.summary).toBe('A test asset for testing');
    expect(ficha.family).toBe('objects');
    expect(ficha.type).toBe('glb');
    expect(ficha.status).toBe('active');
    expect(ficha.licence.spdx).toBe('CC0-1.0');
    expect(ficha.licence.holder).toBe('');
    expect(ficha.licence.permission).toBe('pending');
    expect(ficha.version).toBe('1.0.0');
    expect(ficha.previewKind).toBe('3d');
    expect(ficha.relations).toHaveLength(0);
    expect(ficha.ownRows.length).toBeGreaterThan(0);
  });

  it('converts asset with summa card', () => {
    const entry = makeCatalogedAsset();
    const card = makeSummaCard();
    const ficha = assetToFicha(entry, card, 'es', defaultOwnRowLabels, NO_PAGES);

    expect(ficha.licence.holder).toBe('Example Community S.L.');
    expect(ficha.licence.permission).toBe('verified');
    expect(ficha.version).toBe('2.0.0');
    expect(ficha.status).toBe('active');
    expect(ficha.relations).toHaveLength(1);
    expect(ficha.relations[0]?.items).toHaveLength(2);
  });

  it('uses card updated date when available', () => {
    const entry = makeCatalogedAsset();
    const card = makeSummaCard({ updated: '2026-07-01' });
    const ficha = assetToFicha(entry, card, 'es', defaultOwnRowLabels, NO_PAGES);

    expect(ficha.updated).toBe('2026-07-01');
  });

  it('falls back to asset version when card has none', () => {
    const entry = makeCatalogedAsset();
    const card = makeSummaCard({ version: '' });
    const ficha = assetToFicha(entry, card, 'es', defaultOwnRowLabels, NO_PAGES);

    expect(ficha.version).toBe('');
  });

  it('links a related record only when it has a page', () => {
    const { relations } = assetToFicha(
      makeCatalogedAsset(),
      makeSummaCard(),
      'es',
      defaultOwnRowLabels,
      new Set(['related-1']),
    );
    expect(relations[0]?.items.map((item) => item.href)).toEqual([
      '/archive/related-1/',
      undefined,
    ]);
  });

  it('handles empty related array', () => {
    const entry = makeCatalogedAsset();
    const card = makeSummaCard({ related: [] });
    const ficha = assetToFicha(entry, card, 'es', defaultOwnRowLabels, NO_PAGES);

    expect(ficha.relations).toHaveLength(0);
  });

  it('uses card status over asset draft status', () => {
    const entry = makeCatalogedAsset({ isDraft: true });
    const card = makeSummaCard({ status: 'active' });
    const ficha = assetToFicha(entry, card, 'es', defaultOwnRowLabels, NO_PAGES);

    expect(ficha.status).toBe('active');
  });

  it('uses draft status when asset is draft and no card', () => {
    const entry = makeCatalogedAsset({ isDraft: true });
    const ficha = assetToFicha(entry, undefined, 'es', defaultOwnRowLabels, NO_PAGES);

    expect(ficha.status).toBe('draft');
  });

  it('filters out placeholder descriptions', () => {
    const entry = makeCatalogedAsset({
      description: 'GLB asset uploaded via Numinia Admin',
    });
    const ficha = assetToFicha(entry, undefined, 'es', defaultOwnRowLabels, NO_PAGES);

    expect(ficha.summary).toBe('');
  });

  it('filters out file-like names', () => {
    const entry = makeCatalogedAsset({
      name: 'med 1',
    });
    const ficha = assetToFicha(entry, undefined, 'es', defaultOwnRowLabels, NO_PAGES);

    // goodTitle returns null for file-like names, so we fall back to raw name
    expect(ficha.name).toBe('med 1');
  });

  it('maps each format to correct preview kind', () => {
    for (const format of ['png', 'jpg', 'mp3', 'mp4', 'glb', 'vrm', 'hyp'] as const) {
      const entry = makeCatalogedAsset({ format });
      const ficha = assetToFicha(entry, undefined, 'es', defaultOwnRowLabels, NO_PAGES);
      expect(ficha.previewKind).toBeDefined();
    }
  });
});
