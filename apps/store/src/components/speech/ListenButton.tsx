/** The audio-file button inside React islands: same button and bar as everywhere. */
import { useEffect, useRef } from 'react';
import { bindListenButton } from '../../scripts/listen-button';

interface ListenButtonProps {
  readonly src: string;
  readonly title: string;
  readonly locale: string;
  readonly metric: string;
  readonly className?: string;
  readonly iconOnly?: boolean;
  readonly onError?: () => void;
}

export function ListenButton({
  src,
  title,
  locale,
  metric,
  className = 'btn btn-fantasma',
  iconOnly = false,
  onError,
}: ListenButtonProps) {
  const button = useRef<HTMLButtonElement>(null);
  // Held in a ref: a new callback on each render must not restart the sound.
  const failed = useRef(onError);
  failed.current = onError;
  useEffect(() => {
    if (!button.current) return;
    return bindListenButton(button.current, {
      src,
      title,
      locale,
      iconOnly,
      onError: () => failed.current?.(),
    });
  }, [src, title, locale, iconOnly]);
  return <button ref={button} type="button" className={className} data-metric={metric} />;
}
