/**
 * Ficha constants — localized labels for families and relation verbs.
 *
 * The eight families classify every entity in Numinia; the verbs describe
 * directed relations between entities. All labels are required in all five
 * UI locales (ES is canonical per CAN-003/CAN-004; JA/KO/PT-BR pending
 * native QA).
 */

import type { LocalizedString } from '../types/i18n.js';
import type { FichaFamily, FichaRelationVerb } from '../types/ficha.js';

/** Localized family definition. */
export interface FichaFamilyDef {
  readonly id: FichaFamily;
  readonly name: LocalizedString;
}

/** Localized relation verb definition. */
export interface FichaRelationVerbDef {
  readonly id: FichaRelationVerb;
  readonly name: LocalizedString;
}

/**
 * The eight families of Numinia entities.
 *
 * Order follows CATALOGO-DE-COSAS.md. Labels per the brief:
 * Agentes · Lugares · Objetos · Medios y documentos · Piezas y software ·
 * Actividades y sucesos · Dinero · Conceptos.
 */
export const FICHA_FAMILY_DEFS: readonly FichaFamilyDef[] = [
  {
    id: 'agents',
    name: {
      es: 'Agentes',
      en: 'Agents',
      ja: 'エージェント',
      ko: '에이전트',
      'pt-br': 'Agentes',
    },
  },
  {
    id: 'places',
    name: {
      es: 'Lugares',
      en: 'Places',
      ja: '場所',
      ko: '장소',
      'pt-br': 'Lugares',
    },
  },
  {
    id: 'objects',
    name: {
      es: 'Objetos',
      en: 'Objects',
      ja: 'オブジェクト',
      ko: '오브젝트',
      'pt-br': 'Objetos',
    },
  },
  {
    id: 'media-documents',
    name: {
      es: 'Medios y documentos',
      en: 'Media & Documents',
      ja: 'メディアとドキュメント',
      ko: '미디어와 문서',
      'pt-br': 'Mídias e Documentos',
    },
  },
  {
    id: 'pieces-software',
    name: {
      es: 'Piezas y software',
      en: 'Pieces & Software',
      ja: 'ピースとソフトウェア',
      ko: '피스와 소프트웨어',
      'pt-br': 'Peças e Software',
    },
  },
  {
    id: 'activities-events',
    name: {
      es: 'Actividades y sucesos',
      en: 'Activities & Events',
      ja: 'アクティビティとイベント',
      ko: '활동과 이벤트',
      'pt-br': 'Atividades e Eventos',
    },
  },
  {
    id: 'money',
    name: {
      es: 'Dinero',
      en: 'Money',
      ja: 'マネー',
      ko: '돈',
      'pt-br': 'Dinheiro',
    },
  },
  {
    id: 'concepts',
    name: {
      es: 'Conceptos',
      en: 'Concepts',
      ja: 'コンセプト',
      ko: '개념',
      'pt-br': 'Conceitos',
    },
  },
] as const;

/**
 * Relation verbs for linking entities.
 *
 * Order follows the brief. Each verb represents a directed edge in the
 * entity graph, e.g. "A forms part of B" or "A uses B".
 */
export const FICHA_RELATION_VERB_DEFS: readonly FichaRelationVerbDef[] = [
  {
    id: 'part-of',
    name: {
      es: 'Forma parte de',
      en: 'Part of',
      ja: 'の一部',
      ko: '의 일부',
      'pt-br': 'Faz parte de',
    },
  },
  {
    id: 'used-in',
    name: {
      es: 'Se usa en',
      en: 'Used in',
      ja: 'で使用される',
      ko: '에서 사용됨',
      'pt-br': 'Usado em',
    },
  },
  {
    id: 'uses',
    name: {
      es: 'Usa',
      en: 'Uses',
      ja: '使用する',
      ko: '사용함',
      'pt-br': 'Usa',
    },
  },
  {
    id: 'derived-from',
    name: {
      es: 'Deriva de',
      en: 'Derived from',
      ja: 'から派生',
      ko: '에서 파생됨',
      'pt-br': 'Derivado de',
    },
  },
  {
    id: 'belongs-to',
    name: {
      es: 'Pertenece a',
      en: 'Belongs to',
      ja: 'に属する',
      ko: '에 속함',
      'pt-br': 'Pertence a',
    },
  },
  {
    id: 'contains',
    name: {
      es: 'Contiene',
      en: 'Contains',
      ja: '含む',
      ko: '포함함',
      'pt-br': 'Contém',
    },
  },
  {
    id: 'works-for',
    name: {
      es: 'Trabaja para',
      en: 'Works for',
      ja: 'のために働く',
      ko: '을 위해 일함',
      'pt-br': 'Trabalha para',
    },
  },
  {
    id: 'lives-in',
    name: {
      es: 'Vive en',
      en: 'Lives in',
      ja: 'に住む',
      ko: '에 살고 있음',
      'pt-br': 'Vive em',
    },
  },
  {
    id: 'signs',
    name: {
      es: 'Firman',
      en: 'Signs',
      ja: '署名する',
      ko: '서명함',
      'pt-br': 'Assinam',
    },
  },
  {
    id: 'covers',
    name: {
      es: 'Cubre',
      en: 'Covers',
      ja: 'カバーする',
      ko: '커버함',
      'pt-br': 'Cobre',
    },
  },
  {
    id: 'supersedes',
    name: {
      es: 'Sustituye a',
      en: 'Supersedes',
      ja: 'を置き換える',
      ko: '을 대체함',
      'pt-br': 'Substitui',
    },
  },
  {
    id: 'hosts',
    name: {
      es: 'Aloja',
      en: 'Hosts',
      ja: 'をホストする',
      ko: '을 호스팅함',
      'pt-br': 'Hospeda',
    },
  },
  {
    id: 'occurs-in',
    name: {
      es: 'Ocurre en',
      en: 'Occurs in',
      ja: 'で発生する',
      ko: '에서 발생함',
      'pt-br': 'Ocorre em',
    },
  },
  {
    id: 'organizes',
    name: {
      es: 'Organiza',
      en: 'Organizes',
      ja: 'を主催する',
      ko: '을 조직함',
      'pt-br': 'Organiza',
    },
  },
  {
    id: 'paid-to',
    name: {
      es: 'Pagado a',
      en: 'Paid to',
      ja: 'に支払われた',
      ko: '에게 지불됨',
      'pt-br': 'Pago a',
    },
  },
  {
    id: 'justified-by',
    name: {
      es: 'Justificado por',
      en: 'Justified by',
      ja: 'によって正当化される',
      ko: '에 의해 정당화됨',
      'pt-br': 'Justificado por',
    },
  },
] as const;

/** Lookup a family definition by id. */
export function fichaFamilyById(id: FichaFamily): FichaFamilyDef | undefined {
  return FICHA_FAMILY_DEFS.find((f) => f.id === id);
}

/** Lookup a relation verb definition by id. */
export function fichaRelationVerbById(id: FichaRelationVerb): FichaRelationVerbDef | undefined {
  return FICHA_RELATION_VERB_DEFS.find((v) => v.id === id);
}
