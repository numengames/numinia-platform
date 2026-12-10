import type { EstadoAgente } from '../../lib/agentes';
import type { Tono } from '../casa/tonos';

/** The colour of an agent's state chip. */
export const TONO_ESTADO: Readonly<Record<EstadoAgente, Tono>> = {
  active: 'salvia',
  designed: 'azul',
  draft: 'ocre',
  retired: 'terracota',
  unknown: 'pino',
};
