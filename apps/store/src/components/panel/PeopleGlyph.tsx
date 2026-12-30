/**
 * «La gente»'s Phosphor glyphs (regular weight, the self-hosted subset in
 * packages/ui/src/icons, MIT), drawn like ./PanelGlyph.tsx draws the rail's:
 * the raw SVGs inlined at build through the site's `.icono` rules, always
 * decorative — the words beside them (or the button's label) carry the
 * meaning. Apart from the rail's, so the Summary and the balance, which
 * share the frame, carry none of them.
 */

import { iconoClass, type IconoSize } from '../../lib/icono-size';
import calendarPlus from '../../../../../packages/ui/src/icons/calendar-plus.svg?raw';
import caretDown from '../../../../../packages/ui/src/icons/caret-down.svg?raw';
import crown from '../../../../../packages/ui/src/icons/crown.svg?raw';
import dotsThree from '../../../../../packages/ui/src/icons/dots-three.svg?raw';
import funnel from '../../../../../packages/ui/src/icons/funnel.svg?raw';
import list from '../../../../../packages/ui/src/icons/list.svg?raw';
import lockKey from '../../../../../packages/ui/src/icons/lock-key.svg?raw';
import magnifyingGlass from '../../../../../packages/ui/src/icons/magnifying-glass.svg?raw';
import plus from '../../../../../packages/ui/src/icons/plus.svg?raw';
import squaresFour from '../../../../../packages/ui/src/icons/squares-four.svg?raw';
import user from '../../../../../packages/ui/src/icons/user.svg?raw';
import usersThree from '../../../../../packages/ui/src/icons/users-three.svg?raw';
import x from '../../../../../packages/ui/src/icons/x.svg?raw';

const GLYPHS = {
  'calendar-plus': calendarPlus,
  'caret-down': caretDown,
  crown,
  funnel,
  list,
  'squares-four': squaresFour,
  'dots-three': dotsThree,
  'lock-key': lockKey,
  'magnifying-glass': magnifyingGlass,
  plus,
  user,
  'users-three': usersThree,
  x,
} as const satisfies Readonly<Record<string, string>>;

export function PeopleGlyph({
  name,
  size = 16,
}: {
  readonly name: keyof typeof GLYPHS;
  readonly size?: IconoSize;
}) {
  return (
    <span
      className={iconoClass(size)}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: GLYPHS[name] }}
    />
  );
}
