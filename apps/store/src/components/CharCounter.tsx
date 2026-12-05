/**
 * The counter beside a text field in Ajustes (2026-12-04): «23/45», turning
 * to the warning colour in the last tenth of the limit. The same numbers and
 * look as the cover's (counter-dom.ts); the text is `counterOf`'s.
 */

import { counterOf } from '../lib/community-limits';
import './char-counter.css';

export function CharCounter({ length, max }: { readonly length: number; readonly max: number }) {
  const { text, warn } = counterOf(length, max);
  return (
    <span className="cuenta" data-counter="" data-warn={warn ? '' : undefined}>
      {text}
    </span>
  );
}
