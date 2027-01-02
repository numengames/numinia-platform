// es-ia: the one reading of «is this identity an AI?», for every piece.
/** ia-visible S2: is this identity an AI (identidad.ts `agenteDe`: the id starts with «ia-»)? */
export const esIA = (id: string | undefined): boolean => !!id && id.startsWith("ia-");
