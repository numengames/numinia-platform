/**
 * «Planos»: how a place is built and how its information moves — its segments (each
 * network, its addresses and its cable), the equipment in each one, the flows allowed
 * between them, the services that hold it up, where it physically sits and what is
 * still open. One shape for every community and for the platform itself; each brings
 * its own (a home: its local file, never the repository).
 */

/** Built, still to decide, or only proposed: drawn dashed and labelled, never as decided. */
export type Marca = 'existente' | 'pendiente' | 'propuesta';

export interface PlanoSegmento {
  readonly id: string;
  readonly n: string;
  readonly funcion: string;
  readonly subred: string;
  readonly wan: string;
  readonly cable: string;
  readonly hex: string;
  /** No physical link to anything (an air gap). */
  readonly aislado?: boolean;
  readonly marca?: Marca;
}

export interface PlanoEquipo {
  readonly seg: string;
  readonly n: string;
  readonly hw: string;
  readonly so?: string;
  readonly funcion: string;
  readonly ip?: string;
  readonly marca?: Marca;
  /** Its name in the community's hardware, when it has a page there. */
  readonly alias?: string;
}

export interface PlanoRed {
  readonly n: string;
  readonly modelo: string;
  readonly papel: string;
  readonly estado: string;
  readonly marca?: Marca;
  /** The segment it serves; «firewall»: the one that joins them. */
  readonly seg: string;
}

/** Whether information passes from one segment to another. */
export type Paso = 'si' | 'limitado' | 'minimo' | 'no' | 'imposible' | 'unidireccional';

export interface PlanoFlujo {
  /** A segment's id, «*» (any) or a medium outside the network («USB»). */
  readonly de: string;
  readonly a: string;
  readonly paso: Paso;
  readonly d: string;
}

export interface PlanoNota {
  readonly n?: string;
  readonly t?: string;
  readonly d: string;
  readonly marca?: Marca;
}

export interface Planos {
  readonly titulo: string;
  readonly fecha: string;
  readonly estado: string;
  readonly principios: readonly PlanoNota[];
  readonly segmentos: readonly PlanoSegmento[];
  readonly red: readonly PlanoRed[];
  readonly equipos: readonly PlanoEquipo[];
  readonly notaS1?: string;
  readonly flujos: readonly PlanoFlujo[];
  readonly servicios: readonly PlanoNota[];
  readonly salas: readonly PlanoNota[];
  readonly abiertas: readonly string[];
}

export const PASO: Readonly<Record<Paso, { readonly label: string; readonly tono: string }>> = {
  si: { label: 'Permitido', tono: 'salvia' },
  limitado: { label: 'Limitado', tono: 'ocre' },
  minimo: { label: 'Mínimo', tono: 'ocre' },
  unidireccional: { label: 'Solo entra', tono: 'turquesa' },
  no: { label: 'Denegado', tono: 'terracota' },
  imposible: { label: 'Imposible', tono: 'terracota' },
};

export const MARCA: Readonly<Record<Marca, string>> = {
  existente: 'existe',
  pendiente: 'pendiente',
  propuesta: 'propuesta',
};

/** What passes from one segment to another: the flow written for it, else denied by default. */
export function pasoEntre(planos: Planos, de: string, a: string): PlanoFlujo | null {
  if (de === a) return null;
  return (
    planos.flujos.find((f) => f.de === de && f.a === a) ??
    planos.flujos.find((f) => f.de === de && f.a === '*') ??
    planos.flujos.find((f) => f.de === '*' && f.a === a) ?? {
      de,
      a,
      paso: 'no',
      d: 'Denegado por defecto',
    }
  );
}
