/**
 * The panel's Phosphor glyphs (regular weight, the self-hosted subset in
 * packages/ui/src/icons, MIT): the raw SVGs inlined at build, drawn through
 * the site's own `.icono` rules (Icon.astro's global CSS), always decorative
 * — the words beside them carry the meaning. An island cannot use
 * Icon.astro, so this is its React twin for the few icons the panel draws.
 */

import { iconoClass, type IconoSize } from '../../lib/icono-size';
import buildings from '../../../../../packages/ui/src/icons/buildings.svg?raw';
import chartBar from '../../../../../packages/ui/src/icons/chart-bar.svg?raw';
import calendarBlank from '../../../../../packages/ui/src/icons/calendar-blank.svg?raw';
import caretDown from '../../../../../packages/ui/src/icons/caret-down.svg?raw';
import coins from '../../../../../packages/ui/src/icons/coins.svg?raw';
import craneTower from '../../../../../packages/ui/src/icons/crane-tower.svg?raw';
import flask from '../../../../../packages/ui/src/icons/flask.svg?raw';
import gear from '../../../../../packages/ui/src/icons/gear.svg?raw';
import house from '../../../../../packages/ui/src/icons/house.svg?raw';
import moon from '../../../../../packages/ui/src/icons/moon.svg?raw';
import packageIcon from '../../../../../packages/ui/src/icons/package.svg?raw';
import planet from '../../../../../packages/ui/src/icons/planet.svg?raw';
import robot from '../../../../../packages/ui/src/icons/robot.svg?raw';
import scroll from '../../../../../packages/ui/src/icons/scroll.svg?raw';
import shieldCheck from '../../../../../packages/ui/src/icons/shield-check.svg?raw';
import squaresFour from '../../../../../packages/ui/src/icons/squares-four.svg?raw';
import users from '../../../../../packages/ui/src/icons/users.svg?raw';
import usersThree from '../../../../../packages/ui/src/icons/users-three.svg?raw';
import arrowsClockwise from '../../../../../packages/ui/src/icons/arrows-clockwise.svg?raw';
import chatCircleDots from '../../../../../packages/ui/src/icons/chat-circle-dots.svg?raw';
import dotsThree from '../../../../../packages/ui/src/icons/dots-three.svg?raw';
import hourglass from '../../../../../packages/ui/src/icons/hourglass.svg?raw';
import info from '../../../../../packages/ui/src/icons/info.svg?raw';
import key from '../../../../../packages/ui/src/icons/key.svg?raw';
import lightning from '../../../../../packages/ui/src/icons/lightning.svg?raw';
import link from '../../../../../packages/ui/src/icons/link.svg?raw';
import plug from '../../../../../packages/ui/src/icons/plug.svg?raw';
import plugsConnected from '../../../../../packages/ui/src/icons/plugs-connected.svg?raw';
import plus from '../../../../../packages/ui/src/icons/plus.svg?raw';
import sparkle from '../../../../../packages/ui/src/icons/sparkle.svg?raw';
import trash from '../../../../../packages/ui/src/icons/trash.svg?raw';
import arrowRight from '../../../../../packages/ui/src/icons/arrow-right.svg?raw';
import caretLeft from '../../../../../packages/ui/src/icons/caret-left.svg?raw';
import check from '../../../../../packages/ui/src/icons/check.svg?raw';
import cloud from '../../../../../packages/ui/src/icons/cloud.svg?raw';
import copy from '../../../../../packages/ui/src/icons/copy.svg?raw';
import desktop from '../../../../../packages/ui/src/icons/desktop.svg?raw';
import ear from '../../../../../packages/ui/src/icons/ear.svg?raw';
import lockKey from '../../../../../packages/ui/src/icons/lock-key.svg?raw';
import shareNetwork from '../../../../../packages/ui/src/icons/share-network.svg?raw';
import pawPrint from '../../../../../packages/ui/src/icons/paw-print.svg?raw';
import car from '../../../../../packages/ui/src/icons/car.svg?raw';
import checkCircle from '../../../../../packages/ui/src/icons/check-circle.svg?raw';
import fileText from '../../../../../packages/ui/src/icons/file-text.svg?raw';
import prohibit from '../../../../../packages/ui/src/icons/prohibit.svg?raw';
import question from '../../../../../packages/ui/src/icons/question.svg?raw';
import terminalWindow from '../../../../../packages/ui/src/icons/terminal-window.svg?raw';
import warning from '../../../../../packages/ui/src/icons/warning.svg?raw';
import bell from '../../../../../packages/ui/src/icons/bell.svg?raw';
import signOut from '../../../../../packages/ui/src/icons/sign-out.svg?raw';
import userPlus from '../../../../../packages/ui/src/icons/user-plus.svg?raw';
import userCircle from '../../../../../packages/ui/src/icons/user-circle.svg?raw';
import eye from '../../../../../packages/ui/src/icons/eye.svg?raw';
import type { PieceIcon } from '../../lib/panel';

const GLYPHS: Readonly<
  Record<
    | PieceIcon
    | 'caret-down'
    | 'arrow-right'
    | 'caret-left'
    | 'check'
    | 'cloud'
    | 'copy'
    | 'desktop'
    | 'ear'
    | 'lock-key'
    | 'share-network'
    | 'paw-print'
    | 'car'
    | 'check-circle'
    | 'file-text'
    | 'prohibit'
    | 'question'
    | 'terminal-window'
    | 'warning'
    | 'crane-tower'
    | 'moon'
    | 'squares-four'
    | 'arrows-clockwise'
    | 'chat-circle-dots'
    | 'dots-three'
    | 'hourglass'
    | 'info'
    | 'key'
    | 'lightning'
    | 'link'
    | 'plug'
    | 'plugs-connected'
    | 'plus'
    | 'sparkle'
    | 'trash'
    | 'eye'
    | 'user-circle'
    | 'user-plus'
    | 'sign-out'
    | 'bell',
    string
  >
> = {
  house,
  buildings,
  'calendar-blank': calendarBlank,
  'chart-bar': chartBar,
  flask,
  'users-three': usersThree,
  'shield-check': shieldCheck,
  'squares-four': squaresFour,
  robot,
  scroll,
  package: packageIcon,
  coins,
  gear,
  users,
  planet,
  'caret-down': caretDown,
  'crane-tower': craneTower,
  moon,
  'arrows-clockwise': arrowsClockwise,
  'chat-circle-dots': chatCircleDots,
  'dots-three': dotsThree,
  hourglass: hourglass,
  info: info,
  key: key,
  lightning: lightning,
  link: link,
  plug: plug,
  'plugs-connected': plugsConnected,
  plus: plus,
  sparkle: sparkle,
  trash: trash,
  'arrow-right': arrowRight,
  'caret-left': caretLeft,
  check: check,
  cloud: cloud,
  copy: copy,
  desktop: desktop,
  ear: ear,
  'lock-key': lockKey,
  'share-network': shareNetwork,
  'paw-print': pawPrint,
  car,
  'check-circle': checkCircle,
  'file-text': fileText,
  prohibit: prohibit,
  question: question,
  'terminal-window': terminalWindow,
  warning: warning,
  bell: bell,
  'sign-out': signOut,
  'user-plus': userPlus,
  'user-circle': userCircle,
  eye: eye,
};

export function PanelGlyph({
  name,
  size = 20,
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
