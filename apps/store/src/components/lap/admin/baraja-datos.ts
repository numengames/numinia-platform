/**
 * What a card holds. Nothing is said twice between front, back and detail; the back's drawing and line are
 * its own; the community (with its icon) is on the back only, the brand on the front only. Compact figures
 * are an icon plus a number when there is one; the accessible name goes in `etiqueta`/`lectura`.
 */
import type { ComponentProps } from 'astro/types';
import type Icon from '../../chrome/Icon.astro';
import type { IconoBaraja } from './baraja-iconos';

export type IconoTipo = ComponentProps<typeof Icon>['name'];
export type Familia = 'mundo' | 'mision' | 'miembro' | 'objeto' | 'archivo' | string;

export interface Dato {
  readonly icono: IconoBaraja;
  /** The number beside the icon; absent when the icon is enough. */
  readonly valor?: string;
  /** Accessible name of the figure («Capacity»). */
  readonly etiqueta: string;
  /** Full reading for screen readers («6 days»); without it the number is read. */
  readonly lectura?: string;
}

/** The strip under the drawing: icons with numbers, or a progress bar. */
export type Tira =
  | { readonly tipo: 'iconos'; readonly items: readonly Dato[] }
  | {
      readonly tipo: 'progreso';
      readonly actual: number;
      readonly total: number;
      readonly etiqueta: string;
    };

export interface Carta {
  readonly id: string;
  /** What opens the detail (data-cat-abrir). */
  readonly abre: string;
  readonly familia: Familia;
  /** Name of the kind, for the kind icon. */
  readonly tipo: string;
  readonly numero: string;
  readonly nombre: string;
  /** The language of the name and the text, when it is not the page's. */
  readonly lengua?: string;
  readonly icono: IconoTipo;
  readonly arte: string;
  readonly tira: Tira;
  readonly texto: string;
  /** A side with neither label nor value is left blank. */
  readonly pie: readonly [Dato, Dato];
  /** The seal of the foot, between its two figures: the padlock of what is private; absent otherwise. */
  readonly sello?:
    | { readonly candado: true; readonly etiqueta: string }
    | { readonly icono: IconoTipo; readonly etiqueta: string };
  readonly reverso: {
    readonly titulo: string;
    readonly arte: string;
    readonly frase: readonly string[];
    readonly comunidad?: string;
    readonly datos: readonly (readonly [string, string])[];
  };
  readonly ficha: {
    readonly resumen: string;
    readonly secciones: readonly { readonly titulo: string; readonly texto: string }[];
  };
}
