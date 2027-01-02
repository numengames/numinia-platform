// cuidado-antiguo: each verb declares what care an AI takes with it (packages/feature/src/intent-care.ts) and the catalog carries it.
// A world whose engine predates that sends a catalog with no care at all: for it, and only for it, the table below keeps the same care.
import type { Catalog, IntentCare } from "../../feature/src/index.ts";

/** Frozen. Never add to it: a new verb declares its care in its piece. */
const ANTIGUO: Readonly<Record<string, IntentCare>> = {
  "objetos.colocar": { reserved: { tool: "colocar" } }, "objetos.mover": { reserved: { tool: "mover" } }, "objetos.moverCon": { reserved: { tool: "mover" } },
  "objetos.borrar": { reserved: { tool: "borrar" } }, "objetos.deshacer": { reserved: { tool: "deshacer" } },
  "chat.decir": { reserved: { tool: "decir" } }, "chat.decirZona": { reserved: { tool: "decir" } }, "gestos.hacer": { reserved: { tool: "gesto" } },
  "ia.atenta": { reserved: { why: "the bridge says it by itself only when you use «llamadas» or «esperar_llamada»" } },
  "ia.modelo": { reserved: { why: "the bridge says it on entering, with the model it was started with" } },
  "objetos.encargo": { reserved: { why: "only for the AIs that live in the world" } },
  "espejo.embed": { reserved: { why: "it asks for a credential of whoever hosts the page, and an AI never handles credentials" } },
  "misiones.contenido": { reserved: { why: "«ver_contenido», «validar_contenido», «aplicar_contenido» and «deshacer_contenido» do it" } },
  "misiones.contenidoTrozo": { reserved: { why: "«validar_contenido» and «aplicar_contenido» send it" } },
  "funciones.poner": { peopleOnly: { field: "funcion", value: "normas", why: "switching the entry rules on or off is only for people" } },
  "objetos.reiniciar": { confirm: "removes ALL built objects, other people's too" },
  "elementos.vaciar": { confirm: "removes ALL elements (water, fire, smoke, dust)" },
  "entorno.restaurar": { confirm: "loses the sky, light and ground settings the world has now" },
  "espacio-base.restaurar": { confirm: "loses the base space's settings" },
  "disparadores.borrarDisparador": { confirm: "also deletes that wire from the world's file" },
  "misiones.reiniciarClase": { confirm: "deletes the class totals" },
  "misiones.abandonar": { confirm: "loses the progress in that adventure" },
  "inventario.soltar": { confirm: "throws the object away and it cannot be recovered" },
  "espejo.pedir": { confirm: "changes something outside the world" },
  "entorno.ajustar": { wholeEntry: { key: "zona", fixed: { preset: "propio" } } },
  "elementos.cambiar": { wholeEntry: { keyField: "id" } },
  "ficha-mundo.ajustar": { wholeEntry: { key: "ajustes", fixed: { viaje: "-" } } },
  "disparadores.editarDisparador": { wholeEntry: { keyField: "disparador" } },
};

const declara = (e: IntentCare): boolean => !!(e.reserved || e.peopleOnly || e.confirm || e.wholeEntry);

/** The catalog with the care of each verb: as the world declares it, or the old table when the world declares none. */
export function conCuidado(c: Catalog): Catalog {
  if (c.features.some((f) => f.intents.some(declara))) return c;
  return { ...c, features: c.features.map((f) => ({ ...f, intents: f.intents.map((e) => {
    const n = `${e.feature}.${e.name}`;
    return Object.hasOwn(ANTIGUO, n) ? { ...e, ...ANTIGUO[n] } : e;
  }) })) };
}
