// The English of the pieces (A07-M8A). The source text of features/*/feature.ts is still Spanish; textos-en.json holds the English,
// keyed "piece.field"
// (an event named like an intent of its piece: "piece.name.event.field"). Imported for its effect by the Node entries of the bridge. A piece not in the table stays as written.
import type { CatalogEntry, CatalogFeature } from "../../feature/src/index.ts";
import TEXTOS from "./textos-en.json" with { type: "json" };
import { ponerTraductor, type Traducida } from "./textos.ts";

const EN = TEXTOS as Record<string, string>;
const en = (clave: string, es: string): string => EN[clave] ?? es;
const campos = <T extends Record<string, { describe?: string }>>(base: string, f: T): T =>
  Object.fromEntries(Object.entries(f).map(([k, d]) => [k, d.describe ? { ...d, describe: en(`${base}.${k}`, d.describe) } : d])) as T;

/** Where the English of a message is. Intents and events may share a name: then the event's keys carry `.event`. */
export const claveDe = (f: CatalogFeature, e: CatalogEntry): string =>
  `${f.id}.${e.name}${f.events.includes(e) && f.intents.some((i) => i.name === e.name) ? ".event" : ""}`;

function mensaje(f: CatalogFeature, e: CatalogEntry): Traducida {
  const base = claveDe(f, e);
  return {
    ...e, describe: en(`${base}.describe`, e.describe), fields: campos(`${base}.f`, e.fields),
    ...(e.spoken ? { spoken: en(`${base}.spoken`, e.spoken) } : {}),
    ...(e.announce && e.announce !== "silent" ? { announce: { ...e.announce, text: en(`${base}.announce`, e.announce.text) } } : {}),
    original: [e.spoken ?? "", e.describe, ...Object.values(e.fields).map((f) => f.describe ?? "")].join(" "),
  };
}

export function pieza(f: CatalogFeature): CatalogFeature {
  const s = f.state, c = s?.card;
  return {
    ...f, describe: en(`${f.id}.describe`, f.describe),
    intents: f.intents.map((e) => mensaje(f, e)), events: f.events.map((e) => mensaje(f, e)),
    state: s ? {
      ...s, describe: en(`${f.id}.state`, s.describe), fields: campos(`${f.id}.statef`, s.fields),
      ...(c ? { card: { ...c, name: en(`${f.id}.card.name`, c.name), ...(c.description ? { description: en(`${f.id}.card.description`, c.description) } : {}), ...(c.interact ? { interact: { ...c.interact, prompt: en(`${f.id}.card.prompt`, c.interact.prompt) } } : {}) } } : {}),
    } : null,
  };
}

ponerTraductor(pieza);
