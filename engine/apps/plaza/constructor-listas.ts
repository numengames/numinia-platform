// The catalogue and placed objects are different collections. A file upload places an object;
// it does not add a model to the catalogue. The object snapshot carries no author.
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import type { Criterios, Orden } from "./lista-mundo-estado.ts";
import type { FilaObjeto } from "./objetos-mundo.ts";
import { iconoDePieza } from "./cajones.ts";

type Modelo = { id: string; nombre: string; modelo: string };
export function describirModelo({ id, nombre, modelo }: Modelo) {
  const personaje = id === "robot" || id.startsWith("bolita-");
  const uso = personaje ? tx("Characters", "Personajes") : tx("Scenery", "Escenario");
  const [tipo, detalle] = (() => {
    switch (id) {
      case "bloque": return [tx("Construction", "Construcción"), tx("A building block.", "Una pieza para construir.")];
      case "farolillo": return [tx("Light", "Luz"), tx("A point of light.", "Un punto de luz.")];
      case "altavoz": return [tx("Sound", "Sonido"), tx("A speaker: a sound can come out of it.", "Un altavoz: un sonido puede salir de él.")];
      case "baculo": return [tx("Accessory", "Accesorio"), tx("For directing a session.", "Para dirigir una sesión.")];
      case "robot": return [tx("Character", "Personaje"), tx("A mechanical figure.", "Una figura mecánica.")];
      case "loma": return [tx("Terrain", "Terreno"), tx("A gentle slope.", "Un desnivel suave.")];
      case "logo-khepri": return [tx("Emblem", "Emblema"), tx("The beetle symbol.", "El símbolo del escarabajo.")];
      default: return personaje ? [tx("Character", "Personaje"), tx("A character part.", "Pieza de personaje.")] : [tx("Model", "Modelo"), uso];
    }
  })();
  const dibujo = id.startsWith("bolita-") ? "user" : id === "logo-khepri" ? "flag" : iconoDePieza(id);
  return { id, nombre, modelo, tipo, detalle, uso, dibujo };
}
type Pieza = ReturnType<typeof describirModelo>;
type Fila = Pick<FilaObjeto, "id" | "nombre" | "tipo">;
const comparar = (a: string, b: string) => a.localeCompare(b, idiomaActivo(), { sensitivity: "base" });
const porNombre: Orden<Fila> = {
  nombre: "A–Z", inverso: "Z–A", get columna() { return tx("Name", "Nombre"); },
  comparar(a, b) { return comparar(a.nombre, b.nombre); },
};
const porTipo: Orden<Fila> = {
  get nombre() { return tx("Type", "Tipo"); }, comparar(a, b) { return comparar(a.tipo, b.tipo); },
};
const tipo = { get nombre() { return tx("Type", "Tipo"); }, valores: (f: Fila) => f.tipo };
export const biblioteca = {
  vistaInicial: "cuadricula", grupos: [tipo, { get nombre() { return tx("Use", "Uso"); }, valores: m => m.uso }],
  ordenes: [porNombre, porTipo], texto: m => `${m.nombre} ${m.id} ${m.tipo} ${m.uso} ${m.detalle}`,
} satisfies Criterios<Pieza> & { vistaInicial: "cuadricula" };

export const estadoObjeto = (f: FilaObjeto) => [
  ...f.piezas, f.fijado ? tx("Pinned", "Anclado") : "", f.oculto ? tx("Hidden", "Oculto") : "",
].filter(Boolean).join(" · ");
export const colocados = {
  vistaInicial: "lista",
  grupos: [tipo, {
    get nombre() { return tx("Parts", "Piezas"); },
    valores: f => f.piezas.length ? tx("With a part", "Con pieza") : tx("No parts", "Sin pieza"),
  }],
  ordenes: [{
    ...porNombre, get columna() { return tx("Name", "Nombre"); },
    comparar(a, b) {
      const decor = tx("(decor)", "(decorado)");
      return Number(a.nombre === decor) - Number(b.nombre === decor) || porNombre.comparar(a, b);
    },
  }, porTipo, {
    get nombre() { return tx("State", "Estado"); }, comparar: (a, b) => comparar(estadoObjeto(a), estadoObjeto(b)),
  }],
  texto: f => `${f.id} ${f.nombre} ${f.tipo} ${estadoObjeto(f)}`,
} satisfies Criterios<FilaObjeto> & { vistaInicial: "lista" };
