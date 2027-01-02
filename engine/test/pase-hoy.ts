// The pass settings of a world that sets neither MOTOR_PASE_ALGORITMOS nor MOTOR_PASE_EMISOR, for tests that build a ConfigPase.
import { ALGORITMOS, EMISOR_DEFECTO } from "../packages/server/src/pase.ts";

export const PASE_HOY = { algoritmos: ALGORITMOS, emisor: EMISOR_DEFECTO };
