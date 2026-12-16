/**
 * Decision ficha builder — constructs a Ficha from home decision data.
 *
 * Decisions belong to the 'concepts' family and include own rows for
 * area, date, values served, and status.
 */

import type { Ficha, FichaOwnRow, SupportedLocale } from '@numinia/domain';
import type { HouseRow } from './house-data';
import { txt } from './house-data';

/** Labels needed for building decision own rows. */
export interface DecisionOwnLabels {
  readonly area: string;
  readonly date: string;
  readonly values: string;
  readonly status: string;
  readonly context: string;
  readonly alternatives: string;
  readonly cost: string;
}

/** Build the own rows for a decision ficha. */
export function buildDecisionOwnRows(
  decision: HouseRow,
  labels: DecisionOwnLabels,
): readonly FichaOwnRow[] {
  const rows: FichaOwnRow[] = [];
  const vals = Array.isArray(decision['vals']) ? (decision['vals'] as string[]) : [];

  // Area
  const area = txt(decision, 'area');
  if (area) {
    rows.push({
      label: {
        es: labels.area,
        en: labels.area,
        ja: labels.area,
        ko: labels.area,
        'pt-br': labels.area,
      },
      value: area,
    });
  }

  // Date
  const fecha = txt(decision, 'fecha');
  if (fecha) {
    rows.push({
      label: {
        es: labels.date,
        en: labels.date,
        ja: labels.date,
        ko: labels.date,
        'pt-br': labels.date,
      },
      value: fecha,
    });
  }

  // Values served
  if (vals.length > 0) {
    rows.push({
      label: {
        es: labels.values,
        en: labels.values,
        ja: labels.values,
        ko: labels.values,
        'pt-br': labels.values,
      },
      value: vals.join(', '),
    });
  }

  return rows;
}

/** Build a full Ficha from decision data. */
export function buildDecisionFicha(
  decision: HouseRow,
  locale: SupportedLocale,
  labels: DecisionOwnLabels,
): Ficha {
  const ownRows = buildDecisionOwnRows(decision, labels);
  const id = txt(decision, 'id');
  const title = txt(decision, 't');
  const summary = txt(decision, 'dec');
  const status = txt(decision, 'estado');

  return {
    family: 'concepts',
    type: 'decision',
    status: status || 'active',
    id,
    name: title,
    aliases: [],
    summary,
    version: '1.0',
    updated: txt(decision, 'fecha') || new Date().toISOString(),
    licence: {
      spdx: 'CC-BY-NC-SA-4.0',
      holder: 'Numen Games',
      permission: 'verified',
    },
    authorship: 'Numen Games',
    owner: 'Numen Games',
    digitalSourceType: 'human',
    epistemic: txt(decision, 'ctx') || '',
    pragmatic: txt(decision, 'alt') || '',
    audience: [],
    relations: [],
    ownRows,
    previewKind: 'none',
  };
}
