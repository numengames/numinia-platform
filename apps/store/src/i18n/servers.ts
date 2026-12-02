/**
 * The servers room's words (/lap/admin/servers/). Castilian and English
 * are written; the other locales read the English until theirs are.
 */
import type { SupportedLocale } from '@numinia/domain';
import type { ServerState } from '../lib/servers';
import type { WorldStatus } from '../lib/worlds';

export interface ServersWords {
  readonly title: string;
  readonly intro: string;
  readonly searchLabel: string;
  readonly searchPlaceholder: string;
  readonly viewLabel: string;
  readonly viewGrid: string;
  readonly viewList: string;
  readonly reading: string;
  readonly forbidden: string;
  readonly failed: string;
  readonly none: string;
  readonly state: Readonly<Record<ServerState, string>>;
  readonly handNote: string;
  readonly worlds: string;
  readonly people: string;
  readonly engine: string;
  readonly engineUnknown: string;
  readonly back: string;
  readonly worldsOf: string;
  readonly noWorlds: string;
  readonly open: string;
  readonly manage: string;
  readonly status: Readonly<Record<WorldStatus, string>>;
}

const es: ServersWords = {
  title: 'Servidores',
  intro: 'Las máquinas de la ciudad. Dentro de cada una viven los mundos.',
  searchLabel: 'Buscar un servidor o un mundo',
  searchPlaceholder: 'Buscar un servidor o un mundo',
  viewLabel: 'Cómo verlos',
  viewGrid: 'Cuadrícula',
  viewList: 'Lista',
  reading: 'Leyendo los servidores…',
  forbidden: 'Zona de Oráculos',
  failed: 'No se han podido leer los servidores. Vuelve a cargar la página.',
  none: 'Ningún servidor ni mundo con ese nombre.',
  state: { open: 'Responde', closed: 'No responde', hand: 'Llevada a mano' },
  handNote: 'Solo se vigila: desde aquí no se le cambia nada.',
  worlds: 'Mundos',
  people: 'Dentro ahora',
  engine: 'Motor',
  engineUnknown: 'Sin dato',
  back: 'Todos los servidores',
  worldsOf: 'Los mundos de este servidor',
  noWorlds: 'Este servidor no lleva ningún mundo.',
  open: 'Entrar',
  manage: 'Gestionar en la sala de mundos',
  status: {
    running: 'En marcha',
    stopped: 'Parado',
    unreachable: 'No responde',
    unknown: 'Sin leer',
    changing: 'Cambiando',
  },
};

const en: ServersWords = {
  title: 'Servers',
  intro: 'The machines of the city. The worlds live inside each one.',
  searchLabel: 'Search a server or a world',
  searchPlaceholder: 'Search a server or a world',
  viewLabel: 'How to see them',
  viewGrid: 'Grid',
  viewList: 'List',
  reading: 'Reading the servers…',
  forbidden: 'Oracles only',
  failed: 'The servers could not be read. Load the page again.',
  none: 'No server or world by that name.',
  state: { open: 'Answers', closed: 'Does not answer', hand: 'Run by hand' },
  handNote: 'Only watched: nothing is changed on it from here.',
  worlds: 'Worlds',
  people: 'Inside now',
  engine: 'Engine',
  engineUnknown: 'Not known',
  back: 'Every server',
  worldsOf: 'The worlds on this server',
  noWorlds: 'This server holds no world.',
  open: 'Enter',
  manage: 'Manage in the worlds room',
  status: {
    running: 'Running',
    stopped: 'Stopped',
    unreachable: 'Does not answer',
    unknown: 'Not read',
    changing: 'Changing',
  },
};

export const SERVERS_UI: Readonly<Record<SupportedLocale, ServersWords>> = {
  es,
  en,
  ja: en,
  ko: en,
  'pt-br': en,
};
