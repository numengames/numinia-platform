// The Spanish of the bridge's own words (A07-M8B), keyed by the English of the source. Imported for its effect by the Node
// entries and by the page's «AI's eyes» panel; the Worker bundle never imports it (test/puente-sin-node has a size cap).
import ES from "./textos-es.json" with { type: "json" };
import { ponerTabla } from "./fuente.ts";

ponerTabla(ES);
