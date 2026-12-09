/**
 * The admin worlds room's Phosphor glyphs (regular weight, the self-hosted
 * subset in packages/ui/src/icons, MIT): the raw SVGs inlined at build,
 * drawn through the site's own `.icono` rules (Icon.astro's global CSS,
 * already on this page through LapShell) — React's twin of Icon.astro for
 * an island, same pattern as the panel's PanelGlyph. Decorative by default
 * (aria-hidden); the button around it carries the accessible name via
 * aria-label, and the house's own `[data-tip]` (sistema.css) shows it on
 * hover/focus — no new tooltip markup, no new JS.
 */

import { iconoClass, type IconoSize } from '../../../lib/icono-size';
import arrowSquareOut from '../../../../../../packages/ui/src/icons/arrow-square-out.svg?raw';
import arrowsClockwise from '../../../../../../packages/ui/src/icons/arrows-clockwise.svg?raw';
import buildings from '../../../../../../packages/ui/src/icons/buildings.svg?raw';
import caretDown from '../../../../../../packages/ui/src/icons/caret-down.svg?raw';
import chartBar from '../../../../../../packages/ui/src/icons/chart-bar.svg?raw';
import downloadSimple from '../../../../../../packages/ui/src/icons/download-simple.svg?raw';
import eye from '../../../../../../packages/ui/src/icons/eye.svg?raw';
import funnel from '../../../../../../packages/ui/src/icons/funnel.svg?raw';
import list from '../../../../../../packages/ui/src/icons/list.svg?raw';
import magnifyingGlass from '../../../../../../packages/ui/src/icons/magnifying-glass.svg?raw';
import mapPin from '../../../../../../packages/ui/src/icons/map-pin.svg?raw';
import play from '../../../../../../packages/ui/src/icons/play.svg?raw';
import squaresFour from '../../../../../../packages/ui/src/icons/squares-four.svg?raw';
import stop from '../../../../../../packages/ui/src/icons/stop.svg?raw';
import trash from '../../../../../../packages/ui/src/icons/trash.svg?raw';
import userPlus from '../../../../../../packages/ui/src/icons/user-plus.svg?raw';
import x from '../../../../../../packages/ui/src/icons/x.svg?raw';
import desktop from '../../../../../../packages/ui/src/icons/desktop.svg?raw';
import dotsThree from '../../../../../../packages/ui/src/icons/dots-three.svg?raw';
import users from '../../../../../../packages/ui/src/icons/users.svg?raw';
import plus from '../../../../../../packages/ui/src/icons/plus.svg?raw';

const GLYPHS = {
  'arrow-square-out': arrowSquareOut,
  'dots-three': dotsThree,
  desktop,
  plus,
  users,
  'arrows-clockwise': arrowsClockwise,
  buildings,
  'caret-down': caretDown,
  'chart-bar': chartBar,
  'download-simple': downloadSimple,
  funnel,
  list,
  'magnifying-glass': magnifyingGlass,
  'squares-four': squaresFour,
  eye,
  'map-pin': mapPin,
  play,
  stop,
  trash,
  'user-plus': userPlus,
  x,
} as const;

export function WorldGlyph({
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
