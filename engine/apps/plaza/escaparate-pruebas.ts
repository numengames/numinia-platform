// The page's showcase for browser checks and agents: `globalThis.__numinia`, written here. It is not how product modules
// talk to each other: what a module uses reaches it as a parameter (or a `conectar…` call) when the page mounts it.
type Campos = Record<string, unknown>;
const pagina = globalThis as unknown as { __numinia?: Campos };

/** Puts the page's fields on show, replacing whatever was there (the object itself: its getters stay live). */
export function publicar(campos: Campos): void { pagina.__numinia = campos; }
/** The object on show, for late pieces that add fields to it. */
export const escaparate = (): Campos => pagina.__numinia!;
export function exponer(campos: Campos): void { Object.assign(escaparate(), campos); }
/** For a piece that may land before the page has published anything: opens the showcase first. */
export function exponerAntes(campos: Campos): void { pagina.__numinia ??= {}; exponer(campos); }
/** For a piece that also runs on a page without a showcase: nothing happens there. */
export function exponerSiHay(campos: Campos): void { if (pagina.__numinia) exponer(campos); }
