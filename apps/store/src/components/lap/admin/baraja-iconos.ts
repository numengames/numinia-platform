/**
 * The cards' icons: the official Phosphor SVGs already in packages/ui, imported raw. Decorative: whoever
 * uses them sets the label.
 */
import backpack from '../../../../../../packages/ui/src/icons/backpack.svg?raw';
import bookOpen from '../../../../../../packages/ui/src/icons/book-open.svg?raw';
import calendarBlank from '../../../../../../packages/ui/src/icons/calendar-blank.svg?raw';
import check from '../../../../../../packages/ui/src/icons/check.svg?raw';
import coins from '../../../../../../packages/ui/src/icons/coins.svg?raw';
import compass from '../../../../../../packages/ui/src/icons/compass.svg?raw';
import cube from '../../../../../../packages/ui/src/icons/cube.svg?raw';
import downloadSimple from '../../../../../../packages/ui/src/icons/download-simple.svg?raw';
import fileText from '../../../../../../packages/ui/src/icons/file-text.svg?raw';
import globe from '../../../../../../packages/ui/src/icons/globe-hemisphere-west.svg?raw';
import hourglass from '../../../../../../packages/ui/src/icons/hourglass.svg?raw';
import lightning from '../../../../../../packages/ui/src/icons/lightning.svg?raw';
import lockKey from '../../../../../../packages/ui/src/icons/lock-key.svg?raw';
import mapPin from '../../../../../../packages/ui/src/icons/map-pin.svg?raw';
import monitor from '../../../../../../packages/ui/src/icons/monitor.svg?raw';
import musicNotes from '../../../../../../packages/ui/src/icons/music-notes.svg?raw';
import paquete from '../../../../../../packages/ui/src/icons/package.svg?raw';
import planet from '../../../../../../packages/ui/src/icons/planet.svg?raw';
import pulse from '../../../../../../packages/ui/src/icons/pulse.svg?raw';
import scroll from '../../../../../../packages/ui/src/icons/scroll.svg?raw';
import shieldCheck from '../../../../../../packages/ui/src/icons/shield-check.svg?raw';
import sparkle from '../../../../../../packages/ui/src/icons/sparkle.svg?raw';
import user from '../../../../../../packages/ui/src/icons/user.svg?raw';
import users from '../../../../../../packages/ui/src/icons/users.svg?raw';
import usersThree from '../../../../../../packages/ui/src/icons/users-three.svg?raw';
import wrench from '../../../../../../packages/ui/src/icons/wrench.svg?raw';

export const ICONOS = {
  backpack: backpack,
  'book-open': bookOpen,
  'calendar-blank': calendarBlank,
  check: check,
  coins: coins,
  compass: compass,
  cube: cube,
  'download-simple': downloadSimple,
  'file-text': fileText,
  globe: globe,
  hourglass: hourglass,
  lightning: lightning,
  'lock-key': lockKey,
  'map-pin': mapPin,
  monitor: monitor,
  'music-notes': musicNotes,
  package: paquete,
  planet: planet,
  pulse: pulse,
  scroll: scroll,
  'shield-check': shieldCheck,
  sparkle: sparkle,
  user: user,
  users: users,
  'users-three': usersThree,
  wrench: wrench,
} as const;

export type IconoBaraja = keyof typeof ICONOS;
