/**
 * The Bazaar's middle pane — the goods as the platform's one card
 * (chrome/Card.tsx): the picture first (an image is its own picture, a model
 * without one shows its kind's glyph and format), what it is, its name, its
 * format, and the licence at the foot. The queue's mark sits over the
 * picture. A tap on the card chooses the good; its preview shows beside (or,
 * on a phone, as a sheet) with the download, the queue and its page. Pure
 * presentation: the choice lives in the root.
 */

import type { BazaarMessages } from '../../i18n/messages';
import type { BazaarItem } from '../../lib/bazaar';
import { Card, CardCover } from '../chrome/Card';
import { Glyph, KIND_GLYPH } from './glyphs';

interface BazaarGridProps {
  items: readonly BazaarItem[];
  selectedId: string | null;
  queue: readonly string[];
  labels: BazaarMessages;
  onSelect: (id: string) => void;
}

interface BazaarCardProps {
  item: BazaarItem;
  selected: boolean;
  queued: boolean;
  labels: BazaarMessages;
  onSelect: (id: string) => void;
}

function BazaarCard({ item, selected, queued, labels, onSelect }: BazaarCardProps) {
  const format = item.format.toUpperCase();
  const cc0 = item.license === 'CC0';
  const glyph = KIND_GLYPH[item.category];
  return (
    <Card
      className="bazar"
      // Goods mix kinds in one grid, so one shape for all: 4:3, the shape most
      // of their pictures are made in (avatars and models), so a figure keeps its head.
      shape="photo"
      cover={
        <CardCover
          src={item.thumbnailUrl}
          srcSet={item.thumbnailSrcSet}
          name={item.name}
          instead={
            <span className="pieza-glifo">
              <Glyph name={glyph} size={36} />
              {format}
            </span>
          }
        />
      }
      marks={
        queued ? (
          <span className="chip en-cola">
            <Glyph name="check" size={12} />
            {labels.inQueue}
          </span>
        ) : undefined
      }
      kind={labels.kinds[item.category]}
      name={
        // The name is the card's press, stretched over all of it (styles/card.css).
        <button
          type="button"
          className="pieza-enlace"
          aria-pressed={selected}
          data-metric="bazaar-card"
          data-item={item.id}
          onClick={() => onSelect(item.id)}
        >
          {item.name}
        </button>
      }
      factIcon={<Glyph name={glyph} size={14} />}
      fact={format}
      foot={
        <span className={cc0 ? 'chip vivo' : 'chip'} title={cc0 ? labels.cardLicence : undefined}>
          {item.license}
        </span>
      }
    />
  );
}

export function BazaarGrid({ items, selectedId, queue, labels, onSelect }: BazaarGridProps) {
  return (
    <ul className="bazaar-grid" aria-label={labels.gridLabel} data-bazaar-grid>
      {items.map((item) => (
        <li key={item.id}>
          <BazaarCard
            item={item}
            selected={item.id === selectedId}
            queued={queue.includes(item.id)}
            labels={labels}
            onSelect={onSelect}
          />
        </li>
      ))}
    </ul>
  );
}
