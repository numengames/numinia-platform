/**
 * Mission ficha builder — constructs a Ficha from home mission data.
 *
 * Missions belong to the 'activities-events' family and include own rows for
 * area, type, effort, priority, verification, and dependencies.
 */

import type { Ficha, FichaOwnRow, SupportedLocale } from '@numinia/domain';
import type { HouseRow } from './house-data';
import { txt } from './house-data';

/** Labels needed for building mission own rows. */
export interface MissionOwnLabels {
  readonly area: string;
  readonly type: string;
  readonly effort: string;
  readonly priority: string;
  readonly verification: string;
  readonly blocked: string;
  readonly depends: string;
  readonly gremio: string;
}

/** Build the own rows for a mission ficha. */
export function buildMissionOwnRows(
  mission: HouseRow,
  labels: MissionOwnLabels,
): readonly FichaOwnRow[] {
  const rows: FichaOwnRow[] = [];

  // Area
  const area = txt(mission, 'area');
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

  // Type
  const tipo = txt(mission, 'tipo');
  if (tipo) {
    rows.push({
      label: {
        es: labels.type,
        en: labels.type,
        ja: labels.type,
        ko: labels.type,
        'pt-br': labels.type,
      },
      value: tipo,
    });
  }

  // Gremio (guild)
  const gremio = txt(mission, 'gremio');
  if (gremio) {
    rows.push({
      label: {
        es: labels.gremio,
        en: labels.gremio,
        ja: labels.gremio,
        ko: labels.gremio,
        'pt-br': labels.gremio,
      },
      value: gremio,
    });
  }

  // Effort
  const esfuerzo = txt(mission, 'esfuerzo');
  if (esfuerzo) {
    rows.push({
      label: {
        es: labels.effort,
        en: labels.effort,
        ja: labels.effort,
        ko: labels.effort,
        'pt-br': labels.effort,
      },
      value: esfuerzo,
    });
  }

  // Priority
  const prioridad = txt(mission, 'prioridad');
  if (prioridad) {
    rows.push({
      label: {
        es: labels.priority,
        en: labels.priority,
        ja: labels.priority,
        ko: labels.priority,
        'pt-br': labels.priority,
      },
      value: prioridad,
    });
  }

  // Verification
  const verificacion = txt(mission, 'verificacion');
  if (verificacion) {
    rows.push({
      label: {
        es: labels.verification,
        en: labels.verification,
        ja: labels.verification,
        ko: labels.verification,
        'pt-br': labels.verification,
      },
      value: verificacion,
    });
  }

  // Blocked
  const bloqueo = txt(mission, 'bloqueo');
  if (bloqueo) {
    rows.push({
      label: {
        es: labels.blocked,
        en: labels.blocked,
        ja: labels.blocked,
        ko: labels.blocked,
        'pt-br': labels.blocked,
      },
      value: bloqueo,
    });
  }

  // Depends
  const depende = txt(mission, 'depende');
  if (depende) {
    rows.push({
      label: {
        es: labels.depends,
        en: labels.depends,
        ja: labels.depends,
        ko: labels.depends,
        'pt-br': labels.depends,
      },
      value: depende,
    });
  }

  return rows;
}

/** Build a full Ficha from mission data. */
export function buildMissionFicha(
  mission: HouseRow,
  locale: SupportedLocale,
  labels: MissionOwnLabels,
): Ficha {
  const ownRows = buildMissionOwnRows(mission, labels);
  const id = txt(mission, 'id');
  const title = txt(mission, 't');
  const status = txt(mission, 'estado');
  const nota = txt(mission, 'nota');

  return {
    family: 'activities-events',
    type: 'mission',
    status: status || 'active',
    id,
    name: title,
    aliases: [],
    summary: nota || title,
    version: '1.0',
    updated: new Date().toISOString(),
    licence: {
      spdx: 'CC-BY-NC-SA-4.0',
      holder: 'Numen Games',
      permission: 'verified',
    },
    authorship: 'Numen Games',
    owner: 'Numen Games',
    digitalSourceType: 'human',
    epistemic: '',
    pragmatic: '',
    audience: [],
    relations: [],
    ownRows,
    previewKind: 'none',
  };
}
