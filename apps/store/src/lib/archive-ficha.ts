/**
 * Archive-to-Ficha converters — build a Ficha from a CatalogedAsset and
 * optional SummaCard data for the universal third-level detail view.
 *
 * The asset's data populates Ring 1 (identity) and partial Ring 2 (origin).
 * When a SummaCard is present, it enriches Ring 2 (authorship from card body)
 * and Ring 3 (forms, copies, relations).
 */

import type { AssetFormat, SupportedLocale } from '@numinia/domain';
import type {
  Ficha,
  FichaFamily,
  FichaOwnRow,
  FichaPreviewKind,
  FichaRelation,
  DigitalSourceType,
  LicencePermission,
} from '@numinia/domain';
import type { CatalogedAsset } from './data';
import type { SummaCard } from './summa';
import { lineOf, goodTitle } from './asset-name';
import { sizeText } from './format-size';

/** Map asset format to Ficha preview kind. */
export function previewKindFromFormat(format: AssetFormat): FichaPreviewKind {
  switch (format) {
    case 'png':
    case 'jpg':
      return 'image';
    case 'mp3':
      return 'audio';
    case 'mp4':
      return 'video';
    case 'glb':
    case 'vrm':
      return '3d';
    case 'hyp':
      return 'document';
    default:
      return 'none';
  }
}

/** Map asset category to Ficha family. */
export function familyFromCategory(_category: string): FichaFamily {
  // Digital assets are "objects" in the Ficha family taxonomy
  return 'objects';
}

/** Extract licence holder from SummaCard forms, preferring the first form's holder. */
export function extractHolder(card: SummaCard | undefined): string {
  if (!card || card.forms.length === 0) return '';
  return card.forms[0]?.rights_holder ?? '';
}

/** Build own data rows for an asset. */
export function buildAssetOwnRows(
  entry: CatalogedAsset,
  locale: SupportedLocale,
  labels: AssetOwnRowLabels,
): readonly FichaOwnRow[] {
  const rows: FichaOwnRow[] = [];
  const { asset, category } = entry;

  // Format
  rows.push({
    label: { es: labels.format, en: 'Format', ja: 'フォーマット', ko: '포맷', 'pt-br': 'Formato' },
    value: asset.format.toUpperCase(),
  });

  // Category (kind of good)
  rows.push({
    label: {
      es: labels.category,
      en: 'Category',
      ja: 'カテゴリー',
      ko: '카테고리',
      'pt-br': 'Categoria',
    },
    value: labels.categoryLabels[category] ?? category,
  });

  // Collection (project)
  if (asset.projectId) {
    rows.push({
      label: {
        es: labels.collection,
        en: 'Collection',
        ja: 'コレクション',
        ko: '컬렉션',
        'pt-br': 'Coleção',
      },
      value: asset.projectId,
    });
  }

  // Size
  if (asset.sizeBytes !== null) {
    rows.push({
      label: { es: labels.size, en: 'Size', ja: 'サイズ', ko: '크기', 'pt-br': 'Tamanho' },
      value: sizeText(asset.sizeBytes, locale),
    });
  }

  return rows;
}

export interface AssetOwnRowLabels {
  readonly format: string;
  readonly category: string;
  readonly collection: string;
  readonly size: string;
  readonly categoryLabels: Readonly<Record<string, string>>;
}

/**
 * Build Summa forms content for display in the Tech > Forms tab.
 * Returns form data ready for rendering with licence, holder, embedded licence.
 */
export interface AssetFormDisplay {
  readonly role: string;
  readonly format: string;
  readonly license: string;
  readonly holder: string;
  readonly embeddedLicense: string | undefined;
  readonly copiesCount: number;
}

export function buildFormDisplays(card: SummaCard | undefined): readonly AssetFormDisplay[] {
  if (!card) return [];
  return card.forms.map((form) => ({
    role: form.role,
    format: form.format.toUpperCase(),
    license: form.license,
    holder: form.rights_holder,
    embeddedLicense: form.embedded_license,
    copiesCount: form.copies.length,
  }));
}

/**
 * Convert a CatalogedAsset with optional SummaCard into a Ficha for display.
 */
export function assetToFicha(
  entry: CatalogedAsset,
  card: SummaCard | undefined,
  locale: SupportedLocale,
  ownRowLabels: AssetOwnRowLabels,
  /** The ids that have a page in the archive; a related record without one is named, not linked. */
  pages: ReadonlySet<string>,
): Ficha {
  const { asset } = entry;

  // Name: prefer a "good" title over the raw file name
  const name = goodTitle(asset.name) ?? asset.name;

  // Summary/phrase: the description if it's not a placeholder
  const summary = lineOf(asset.description) ?? '';

  // Licence data: from SummaCard if available, else from asset
  const permission: LicencePermission = card ? 'verified' : 'pending';
  const licence = {
    spdx: asset.license,
    holder: extractHolder(card),
    permission,
  };

  // Version: from card if available, else from asset
  const version = card?.version ?? asset.version ?? '';

  // Updated: from card if available, else from asset
  const updated = card?.updated ?? asset.updatedAt;

  // Build own rows with the data that BazaarPreview shows
  const ownRows = buildAssetOwnRows(entry, locale, ownRowLabels);

  // Build relations from SummaCard related entities
  const relations: FichaRelation[] = [];
  if (card && card.related.length > 0) {
    relations.push({
      verb: 'part-of',
      items: card.related.map((id) => ({
        id,
        name: id, // We only have the id, not the name
        type: 'object',
        href: pages.has(id) ? `/archive/${id}/` : undefined,
      })),
    });
  }

  // Digital source type: default assumption for assets
  const digitalSourceType: DigitalSourceType = 'human';

  return {
    family: familyFromCategory(entry.category),
    type: asset.format,
    status: card?.status ?? (asset.isDraft ? 'draft' : 'active'),
    id: asset.id,
    name,
    aliases: [],
    summary,
    version,
    updated,
    licence,
    authorship: '', // Not available from asset data
    owner: '', // Not available from asset data
    digitalSourceType,
    epistemic: '', // Not applicable for assets
    pragmatic: '', // Not applicable for assets
    audience: [],
    relations,
    ownRows,
    previewKind: previewKindFromFormat(asset.format),
  };
}
