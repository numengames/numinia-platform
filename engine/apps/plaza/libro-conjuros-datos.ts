// «Conjuros» / «Spells» (the book's section): the abilities of this world's kit, each with an icon, its name, its key (once it is on the bar), one short line and
// a line of facts (damage, cooldown, cost). Pure: no DOM, so a test can read it. The list is the page's own registry of actions (the abilities register as
// `habilidad-1` … `habilidad-3`, see features/lucha/client.ts), so what the bar holds and what this page lists is the same thing; the facts come from the kit's
// table (features/lucha/habilidades.ts), the one the server decides with. A world without fighting (its piece off, or not in the server's catalog) lists none.
import { tx } from "../../packages/feature/src/idioma.ts";
import { claveDeId, ECLIPSE } from "../../features/lucha/habilidades.ts";
import { construirTodas } from "./libro-acciones-datos.ts";
import type { AccionLibro, EntradaAcciones } from "./libro-acciones-datos.ts";

/** The line of facts of one ability (pure; reads the language now). */
export function datosDeHabilidad(clave: string): string {
  const h = ECLIPSE[clave];
  if (!h) return "";
  const efecto = h.coste ? tx(`costs ${h.coste} Charge`, `cuesta ${h.coste} de Carga`) : tx(`gives ${h.genera} Charge`, `da ${h.genera} de Carga`);
  return tx(`${h.dano} damage · ${h.enfriamiento} s cooldown · ${efecto}`, `${h.dano} de daño · ${h.enfriamiento} s de enfriamiento · ${efecto}`);
}

/** The abilities this person can put on the bar, in kit order. */
export function construirConjuros(e: EntradaAcciones): AccionLibro[] {
  const out: AccionLibro[] = [];
  for (const a of construirTodas(e)) {
    const clave = claveDeId(a.id);
    if (!clave) continue;
    const h = ECLIPSE[clave];
    out.push({ ...a, datos: datosDeHabilidad(clave), medidas: [
      [tx("Damage", "Daño"), String(h.dano)],
      [tx("Cooldown", "Enfriamiento"), `${h.enfriamiento} s`],
      [tx("Charge", "Carga"), h.coste ? `−${h.coste}` : `+${h.genera}`],
    ] });
  }
  return out;
}
