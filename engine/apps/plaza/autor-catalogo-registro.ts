// The design editor's open registry: how a component of the page says what part it takes in the PC design editor. Nothing here
// touches the DOM and nothing is loaded with it, so a lazy mechanic can import it without dragging the editor in.
// Contract and examples: docs/extender/autor-catalogo.md.

/** One editable component. `en`/`es`/`grupo`/`descripcion` are fixed interface words: never a person's name, a message or world text. */
export type Declaracion = {
  /** Stable for ever: drafts store it. The DOM id when the component has one; `<window>.<part>` when it does not. */
  id: string;
  /** Default: `#<id>`. The first match counts. */
  selector?: string;
  en: string; es: string;
  grupo: readonly [en: string, es: string];
  descripcion?: readonly [en: string, es: string];
  /** Only for a real <button> that does the same wherever it is drawn: no target, no open window and no player slot behind it. */
  funcion?: true;
};
/** A component left out on purpose. `motivo` is mandatory and technical. */
export type Excepcion = { id: string; motivo: string };
export type ResultadoDeclarar = { ok: true; quitar(): void } | { ok: false; errores: string[] };

const declaradas = new Map<string, Declaracion>();
const exceptuadas = new Map<string, Excepcion>();

const ID = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/;
const corto = (s: unknown): boolean => typeof s === "string" && s.trim().length > 0 && s.length <= 80;
const par = (p: unknown): boolean => Array.isArray(p) && p.length === 2 && p.every(corto);
/** `hud.*` belongs to MARCOS_PLAZA, `barra-pc-N` to the bars of a draft. */
export const idValido = (id: unknown): id is string => typeof id === "string" && id.length <= 80 && ID.test(id) && !Object.hasOwn(Object.prototype, id) && !/^(hud\.|barra-pc-)/.test(id);

/** What is wrong with a list, each error with its path; empty = fine. Pure. */
export function erroresDe(lista: readonly Declaracion[], ocupados: (id: string) => boolean = () => false): string[] {
  const e: string[] = [], vistos = new Set<string>();
  lista.forEach((d, i) => {
    const r = `[${i}]`;
    if (!idValido(d.id)) e.push(`${r}.id: use lower case words joined by "-" or "."; "hud." and "barra-pc-" are reserved`);
    else if (vistos.has(d.id) || ocupados(d.id)) e.push(`${r}.id: "${d.id}" is already declared`);
    vistos.add(d.id);
    if (d.selector !== undefined && (typeof d.selector !== "string" || !d.selector.trim())) e.push(`${r}.selector: a CSS selector, or leave it out for "#<id>"`);
    if (!corto(d.en) || !corto(d.es)) e.push(`${r}.en/.es: a name in both languages, 1 to 80 characters`);
    if (!par(d.grupo)) e.push(`${r}.grupo: a pair [english, spanish], 1 to 80 characters each`);
    if (d.descripcion !== undefined && !par(d.descripcion)) e.push(`${r}.descripcion: a pair [english, spanish], 1 to 80 characters each`);
  });
  return e;
}

/** Adds components to the catalogue. All or nothing; it never throws. `quitar` takes back exactly these. */
export function declararPiezas(lista: readonly Declaracion[]): ResultadoDeclarar {
  const errores = erroresDe(lista, (id) => declaradas.has(id) || exceptuadas.has(id));
  if (errores.length) return { ok: false, errores };
  const mias = lista.map((d) => ({ ...d }));
  for (const d of mias) declaradas.set(d.id, d);
  return { ok: true, quitar: () => { for (const d of mias) if (declaradas.get(d.id) === d) declaradas.delete(d.id); } };
}

/** Leaves a component out, with its reason. */
export function exceptuarPieza(x: Excepcion): ResultadoDeclarar {
  const errores: string[] = [];
  if (!idValido(x.id)) errores.push("id: the DOM id of the component left out");
  else if (declaradas.has(x.id) || exceptuadas.has(x.id)) errores.push(`id: "${x.id}" is already declared`);
  if (typeof x.motivo !== "string" || x.motivo.trim().length < 20) errores.push("motivo: the technical reason, at least 20 characters");
  if (errores.length) return { ok: false, errores };
  const mia = { ...x }; exceptuadas.set(x.id, mia);
  return { ok: true, quitar: () => { if (exceptuadas.get(mia.id) === mia) exceptuadas.delete(mia.id); } };
}

export const piezasDeclaradas = (): readonly Declaracion[] => [...declaradas.values()];
export const excepcionesDeclaradas = (): readonly Excepcion[] => [...exceptuadas.values()];
