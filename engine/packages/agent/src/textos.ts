// A07-M8A: what an AI reads in an English world. The translator is loaded by the Node entries (textos-node.ts): the Worker bridge
// bundle has a size cap (test/puente-sin-node), so without it the catalog stays as written.
import type { Catalog, CatalogEntry, CatalogFeature } from "../../feature/src/index.ts";

/** `original` keeps the Spanish words, so the verb search finds a verb in either language. */
export type Traducida = CatalogEntry & { original?: string };
let traducir: ((f: CatalogFeature) => CatalogFeature) | null = null;
export const ponerTraductor = (t: (f: CatalogFeature) => CatalogFeature): void => { traducir = t; };

/** The catalog as an AI of this world reads it. */
export const catalogoLeido = (c: Catalog): Catalog => (c.idioma === "en" && traducir ? { ...c, features: c.features.map(traducir) } : c);
