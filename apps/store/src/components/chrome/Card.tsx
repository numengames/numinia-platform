/**
 * The platform's one card (chrome/Card.astro, styles/card.css) for an island
 * that draws its list in React: the same parts in the same order — picture
 * (the state over it), what it is, name, one fact with its icon, text, and
 * the foot (a live fact on the left, one action on the right). Each kind
 * fills the holes; a part a new kind needs is added here, for every kind.
 */

import type { HTMLAttributes, ReactNode } from 'react';
import { monogram } from '../../lib/communities';
import '../../styles/card.css';

type Root = 'article' | 'li' | 'div';

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  /** The kind's own classes (`com`, `bazar`…), after `tarjeta pieza`. */
  readonly className?: string;
  /** list — the lists' size; short — no text, the name on one line. */
  readonly size?: 'list' | 'short';
  /** wide (16:9) unless the kind's picture reads better as a photo (4:3) or square. */
  readonly shape?: 'wide' | 'photo' | 'square';
  readonly as?: Root;
  /** The picture: <CardCover> or the kind's own drawing. */
  readonly cover?: ReactNode;
  /** The state, laid over the picture. */
  readonly marks?: ReactNode;
  readonly kind: ReactNode;
  /** The name: a link or a button with class `pieza-enlace` (stretched over the card), or words. */
  readonly name: ReactNode;
  readonly factIcon: ReactNode;
  readonly fact: ReactNode;
  readonly text?: string | undefined;
  /** The foot's live fact, on the left. */
  readonly foot?: ReactNode;
  /** The foot's one action, on the right. */
  readonly act?: ReactNode;
}

/** A card's picture: the image when there is one, else what the kind shows instead (its initials by default). */
export function CardCover({
  src,
  srcSet,
  name,
  instead,
}: {
  readonly src: string | null | undefined;
  readonly srcSet?: string | null | undefined;
  readonly name: string;
  readonly instead?: ReactNode;
}) {
  if (src) {
    return (
      <div className="pieza-portada">
        <img src={src} srcSet={srcSet ?? undefined} alt="" loading="lazy" decoding="async" />
      </div>
    );
  }
  return (
    <div className="pieza-portada sin-foto" aria-hidden="true">
      {instead ?? <b>{monogram(name)}</b>}
    </div>
  );
}

export function Card({
  className,
  size = 'list',
  shape = 'wide',
  as: Tag = 'article',
  cover,
  marks,
  kind,
  name,
  factIcon,
  fact,
  text,
  foot,
  act,
  ...rest
}: CardProps) {
  const classes = ['tarjeta', 'pieza', size === 'short' ? 'corta' : '', className ?? '']
    .filter((part) => part !== '')
    .join(' ');
  return (
    <Tag className={classes} data-cover={shape === 'wide' ? undefined : shape} {...rest}>
      {cover}
      {marks !== undefined && <span className="fila marcas">{marks}</span>}
      <div className="cuerpo">
        <span className="tipo">{kind}</span>
        <h3 className="nombre">{name}</h3>
        <span className="dato">
          {factIcon}
          <span>{fact}</span>
        </span>
        {text !== undefined && <p className="desc">{text}</p>}
        <span className="pie">
          <span className="pie-vivo">{foot}</span>
          {act}
        </span>
      </div>
    </Tag>
  );
}
