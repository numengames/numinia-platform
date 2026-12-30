/**
 * The skeleton of a list or a sheet for an island (lib/esqueleto.ts,
 * esqueleto.css): where the island showed «<moon> Cargando…», it now holds the
 * grey shape of what is coming. Mounted at once and invisible (the hole is
 * reserved from the first frame), shown from 300 ms, the words over it from
 * 3 s; a screen reader gets the words at once. `useAguanta` keeps a skeleton
 * that did show for the 500 ms it owes, and never delays an answer that came
 * before it showed.
 */

import { useEffect, useRef, useState } from 'react';

import { aguantaRestante, esqueletoMarkup, type Opciones } from '../../lib/esqueleto';
import '../../styles/card.css';
import './esqueleto.css';

export interface EsqueletoProps extends Opciones {
  /** The words of the wait («Cargando…»): read at once, shown after 3 s. */
  readonly label: string;
  readonly className?: string;
}

export function Esqueleto({ label, className, ...shape }: EsqueletoProps) {
  return (
    <div
      className={`esq esq-${shape.forma}${className ? ` ${className}` : ''}`}
      role="status"
      aria-busy="true"
      data-esqueleto={shape.forma}
    >
      <span className="esq-sr">{label}</span>
      {/* Fixed classes only (esqueletoMarkup holds no data): the words stay outside, as text. */}
      <div
        className="esq-forma"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: esqueletoMarkup(shape) }}
      />
      <span className="esq-nota" aria-hidden="true">
        {label}
      </span>
    </div>
  );
}

/**
 * True while `cargando`, and — only when the skeleton had time to show (300 ms)
 * — until it has been seen for 500 ms. An answer before 300 ms comes through at
 * once.
 */
export function useAguanta(cargando: boolean): boolean {
  const desde = useRef<number | null>(cargando ? performance.now() : null);
  const [aguanta, setAguanta] = useState(cargando);
  useEffect(() => {
    if (cargando) {
      desde.current ??= performance.now();
      setAguanta(true);
      return;
    }
    const resto = aguantaRestante(
      desde.current === null ? null : performance.now() - desde.current,
    );
    desde.current = null;
    if (resto <= 0) {
      setAguanta(false);
      return;
    }
    const timer = setTimeout(() => setAguanta(false), resto);
    return () => clearTimeout(timer);
  }, [cargando]);
  return cargando || aguanta;
}
