// «Restaurar el mundo» (Entorno drawer), the decision logic without any DOM: ask first, say exactly what goes and what stays,
// and send NOTHING until the person confirms. Cancelling (or letting the question expire) emits nothing and mutates nothing.
// entorno.ts only wires buttons to this; test/reset-mundo.test.ts exercises it headless.
type Res = { ok: true } | { ok: false; why: string };
type Traduce = (en: string, es: string) => string;

/** What the three server commands do and do not touch (features/espaciobase, objetos, elementos). */
export function textoConfirmacion(tx: Traduce): string {
  return tx(
    "This deletes ALL built objects (pinned ones too) and ALL elements (water, fire, smoke, dust), turns nature off and puts the base space back on with the default seed. "
    + "What the world is born with (the logo and the moñoni) is planted again. Sky, sun and other environment settings, adventures and world files are not touched. It cannot be undone.",
    "Se borran TODOS los objetos construidos (también los fijados) y TODOS los elementos (agua, fuego, humo, polvo), se apaga la naturaleza y el espacio base vuelve a encenderse con la semilla por defecto. "
    + "Lo que el mundo trae de nacimiento (el logo y el moñoni) se planta de nuevo. El cielo, el sol y demás ajustes del entorno, las aventuras y los ficheros del mundo no se tocan. No se puede deshacer.",
  );
}

export type EfectosReset = {
  naturalezaActiva(): boolean;
  apagarNaturaleza(): void;
  restaurarBase(): Res | undefined;
  reiniciarObjetos(): Res | undefined;
  vaciarElementos(): Res | undefined;
};
export type OpcionesReset = {
  /** How long the question stays open before it closes by itself (ms). */
  caducaMs?: number;
  poner?: (f: () => void, ms: number) => unknown;
  quitar?: (id: unknown) => void;
};

export function crearReset(efectos: EfectosReset, op: OpcionesReset = {}) {
  const poner = op.poner ?? ((f: () => void, ms: number) => setTimeout(f, ms));
  const quitar = op.quitar ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));
  let preguntando = false;
  let reloj: unknown = null;
  const cerrar = () => { if (reloj !== null) quitar(reloj); reloj = null; preguntando = false; };
  return {
    preguntando: () => preguntando,
    /** First click: only opens the question. Nothing is sent. */
    pedir(): void { cerrar(); preguntando = true; reloj = poner(cerrar, op.caducaMs ?? 10000); },
    /** «No» or the timeout: closes the question. Nothing is sent. */
    cancelar(): void { cerrar(); },
    /** «Yes»: only works while the question is open (a stray call does nothing). Returns the failures the server reported. */
    confirmar(): { hecho: boolean; fallos: string[] } {
      if (!preguntando) return { hecho: false, fallos: [] };
      cerrar();
      const fallos: string[] = [];
      if (efectos.naturalezaActiva()) efectos.apagarNaturaleza();
      for (const r of [efectos.restaurarBase(), efectos.reiniciarObjetos(), efectos.vaciarElementos()]) if (r && !r.ok) fallos.push(r.why);
      return { hecho: true, fallos };
    },
  };
}
