/**
 * A community's inventory (any community; a home fills it with its own file): every
 * thing it has, by family, with the care each one needs, what has to be renewed and
 * its papers. Pure: the dates, the states and the changes a member makes are computed
 * here, so the pages, the calendar and the local writer agree.
 *
 * A thing is a row of the community's `inventario`; a named machine (its pantheon)
 * may carry the same fields. Fields, all optional but its name:
 *   familia, zona, modelo, estado, papel, nota,
 *   compra: { fecha, precio, tienda }, garantia: 'YYYY-MM-DD',
 *   cuidados: [{ id, tarea, cada (months), ultima, quien, coste, nota, hechos: [...] }],
 *   renovaciones: [{ id, que, fecha, nota }].
 * Papers live in the archive (`papeles`), each naming its thing (`objeto`).
 */

export const FAMILIAS = [
  {
    id: 'tecnologia',
    label: 'Tecnología',
    icon: 'desktop',
    d: 'Ordenadores, red, pantallas y todo lo que va enchufado a la casa digital.',
  },
  {
    id: 'muebles',
    label: 'Muebles y textiles',
    icon: 'armchair',
    d: 'Sofás, camas, alfombras, cortinas: lo que se limpia, se trata y algún día se cambia.',
  },
  {
    id: 'instalaciones',
    label: 'Instalaciones',
    icon: 'flame',
    d: 'Caldera, chimenea, piscina, agua, luz y gas: lo que pide revisiones y certificados.',
  },
  {
    id: 'electrodomesticos',
    label: 'Electrodomésticos',
    icon: 'washing-machine',
    d: 'Lavadora, nevera, horno, lavavajillas: filtros, juntas y garantías.',
  },
  {
    id: 'herramientas',
    label: 'Herramientas y maquinaria',
    icon: 'hammer',
    d: 'Del taladro al cortacésped: afilar, engrasar, cambiar baterías.',
  },
  {
    id: 'otros',
    label: 'Otros',
    icon: 'package',
    d: 'Lo que todavía no tiene familia.',
  },
] as const;

export type FamiliaId = (typeof FAMILIAS)[number]['id'];

const FAMILIA_IDS: ReadonlySet<string> = new Set(FAMILIAS.map((f) => f.id));

/** A thing's family; the rows written before families existed are technology. */
export function familiaDe(row: { readonly [k: string]: unknown }): FamiliaId {
  const f = row['familia'];
  return typeof f === 'string' && FAMILIA_IDS.has(f) ? (f as FamiliaId) : 'tecnologia';
}

export function familia(id: FamiliaId): (typeof FAMILIAS)[number] {
  return FAMILIAS.find((f) => f.id === id) ?? FAMILIAS[FAMILIAS.length - 1]!;
}

export interface Hecho {
  readonly fecha: string;
  readonly quien?: string;
  readonly coste?: number;
  readonly nota?: string;
}

export interface Cuidado {
  readonly id: string;
  readonly tarea: string;
  /** Every how many months; none: once, on `proxima`. */
  readonly cada?: number;
  /** The last time it was done. */
  readonly ultima?: string;
  /** A date set by hand (a one-off, or the first time). */
  readonly proxima?: string;
  readonly quien?: string;
  readonly coste?: number;
  readonly nota?: string;
  readonly hechos?: readonly Hecho[];
}

export interface Renovacion {
  readonly id: string;
  readonly que: string;
  readonly fecha: string;
  readonly nota?: string;
}

export interface Papel {
  readonly id: string;
  /** manual, factura, garantia, certificado, contrato, otro */
  readonly tipo: string;
  readonly t: string;
  /** The address of its thing in the inventory. */
  readonly objeto: string;
  readonly fecha?: string;
  /** Where the file is on the home's computer (never uploaded). */
  readonly fichero?: string;
  readonly nota?: string;
}

export const TIPOS_PAPEL = [
  { id: 'manual', label: 'Manual o instrucciones' },
  { id: 'factura', label: 'Factura o tique' },
  { id: 'garantia', label: 'Garantía' },
  { id: 'certificado', label: 'Certificado o revisión oficial' },
  { id: 'contrato', label: 'Contrato o seguro' },
  { id: 'otro', label: 'Otro' },
] as const;

export function tipoPapel(id: string): string {
  return TIPOS_PAPEL.find((t) => t.id === id)?.label ?? 'Otro';
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function esFecha(v: unknown): v is string {
  if (typeof v !== 'string' || !ISO.test(v)) return false;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** A date plus some months, the day kept (31 Jan + 1 month = 28/29 Feb). */
export function sumaMeses(fecha: string, meses: number): string {
  const [y, m, d] = fecha.split('-').map(Number) as [number, number, number];
  const total = m - 1 + meses;
  const año = y + Math.floor(total / 12);
  const mes = ((total % 12) + 12) % 12;
  const ultimoDia = new Date(Date.UTC(año, mes + 1, 0)).getUTCDate();
  return `${año}-${String(mes + 1).padStart(2, '0')}-${String(Math.min(d, ultimoDia)).padStart(2, '0')}`;
}

/** When a care is due next: last time + its period, or the date set by hand. */
export function proximaDe(c: Cuidado): string | null {
  if (c.ultima && esFecha(c.ultima) && c.cada && c.cada > 0) return sumaMeses(c.ultima, c.cada);
  if (c.proxima && esFecha(c.proxima)) return c.proxima;
  return null;
}

export type EstadoCuidado = 'vencido' | 'pronto' | 'al-dia' | 'sin-fecha';

export const ESTADO_CUIDADO: Readonly<Record<EstadoCuidado, string>> = {
  vencido: 'toca ya',
  pronto: 'toca pronto',
  'al-dia': 'al día',
  'sin-fecha': 'sin fecha',
};

/** How a date stands against today: past, within 30 days, or later. */
export function estadoFecha(fecha: string | null, hoy: string): EstadoCuidado {
  if (!fecha) return 'sin-fecha';
  if (fecha < hoy) return 'vencido';
  return fecha <= sumaDias(hoy, 30) ? 'pronto' : 'al-dia';
}

export function sumaDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** The worst state of a list (what a thing's card shows). */
export function peorEstado(estados: readonly EstadoCuidado[]): EstadoCuidado | null {
  for (const e of ['vencido', 'pronto', 'al-dia', 'sin-fecha'] as const)
    if (estados.includes(e)) return e;
  return null;
}

export function cuidadosDe(row: { readonly [k: string]: unknown }): readonly Cuidado[] {
  return Array.isArray(row['cuidados']) ? (row['cuidados'] as Cuidado[]) : [];
}

export function renovacionesDe(row: { readonly [k: string]: unknown }): readonly Renovacion[] {
  const own = Array.isArray(row['renovaciones']) ? (row['renovaciones'] as Renovacion[]) : [];
  const garantia = row['garantia'];
  return esFecha(garantia)
    ? [{ id: 'garantia', que: 'Fin de la garantía', fecha: garantia }, ...own]
    : own;
}

export function hoyIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/* ───────────── Changes a member makes (the local writer applies them) ───────────── */

export type Row = Record<string, unknown>;
export interface Datos {
  inventario?: Row[];
  panteon?: Row[];
  papeles?: Papel[];
  /** The animals that live with it (lib/mascotas.ts). */
  mascotas?: Row[];
  /** Its vehicles (lib/vehiculos.ts). */
  vehiculos?: Row[];
  [k: string]: unknown;
}

export type Accion =
  | {
      readonly accion: 'objeto';
      readonly n: string;
      readonly familia: string;
      readonly zona?: string;
      readonly modelo?: string;
      readonly papel?: string;
      readonly estado?: string;
      readonly compraFecha?: string;
      readonly compraPrecio?: number;
      readonly tienda?: string;
      readonly garantia?: string;
      readonly nota?: string;
    }
  | {
      readonly accion: 'cuidado';
      readonly objeto: string;
      readonly tarea: string;
      readonly cada?: number;
      readonly ultima?: string;
      readonly proxima?: string;
      readonly quien?: string;
      readonly nota?: string;
    }
  | {
      readonly accion: 'hecho';
      readonly objeto: string;
      readonly cuidado: string;
      readonly fecha: string;
      readonly quien?: string;
      readonly coste?: number;
      readonly nota?: string;
    }
  | {
      readonly accion: 'renovacion';
      readonly objeto: string;
      readonly que: string;
      readonly fecha: string;
      readonly nota?: string;
    }
  | {
      readonly accion: 'animal';
      readonly n: string;
      readonly especie?: string;
      readonly grupo?: string;
      readonly color?: string;
      readonly sexo?: string;
      readonly seguridad?: number;
      readonly nacimiento?: string;
      readonly nota?: string;
    }
  | {
      readonly accion: 'vehiculo';
      readonly n: string;
      readonly tipo?: string;
      readonly marca?: string;
      readonly modelo?: string;
      readonly matricula?: string;
      readonly año?: number;
      readonly combustible?: string;
      readonly km?: number;
      readonly itv?: string;
      readonly seguro?: string;
      readonly compania?: string;
      readonly nota?: string;
    }
  | {
      readonly accion: 'kilometros';
      readonly objeto: string;
      readonly fecha: string;
      readonly km: number;
      readonly nota?: string;
    }
  | {
      readonly accion: 'sexado';
      readonly objeto: string;
      readonly fecha: string;
      readonly sexo: string;
      readonly seguridad?: number;
      readonly nota?: string;
    }
  | {
      readonly accion: 'papel';
      readonly objeto: string;
      readonly tipo: string;
      readonly t: string;
      readonly fecha?: string;
      readonly fichero?: string;
      readonly nota?: string;
    };

export class AccionInvalida extends Error {}

const texto = (v: unknown, max = 300): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';
const numero = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : undefined;
const fechaO = (v: unknown, campo: string): string | undefined => {
  if (v === undefined || v === '' || v === null) return undefined;
  if (!esFecha(v)) throw new AccionInvalida(`${campo}: una fecha AAAA-MM-DD`);
  return v;
};
export const slugDe = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** A new id inside a list, from a name. */
function nuevoId(base: string, usados: Iterable<string>): string {
  const taken = new Set(usados);
  const root = slugDe(base).slice(0, 40) || 'x';
  let id = root;
  for (let n = 2; taken.has(id); n += 1) id = `${root}-${n}`;
  return id;
}

/** An animal's address among a community's things: «mascotas/<its id>». */
export const MASCOTA = 'mascotas/';
/** A vehicle's address among a community's things: «vehiculos/<its id>». */
export const VEHICULO = 'vehiculos/';

/** The kinds of vehicle a card may say. */
export const TIPOS_VEHICULO = [
  'coche',
  'moto',
  'furgoneta',
  'bici',
  'patinete',
  'caravana',
  'remolque',
  'barco',
  'otro',
] as const;

/** The sexes an animal's card may say; «dudoso» is handled as a male until checked. */
export const SEXOS = ['macho', 'hembra', 'dudoso', 'sin-saber'] as const;
export type Sexo = (typeof SEXOS)[number];

/** Each row's id (an animal's, a vehicle's), in list order: its name as a slug, «-2», «-3»… when repeated. */
export function idsDeAnimales(lista: readonly Row[]): string[] {
  const vistos = new Map<string, number>();
  return lista.map((a) => {
    const base = slugDe(texto(a['n'])) || 'animal';
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return n > 1 ? `${base}-${n}` : base;
  });
}

export function filaDeAnimal(lista: readonly Row[], id: string): Row | null {
  const i = idsDeAnimales(lista).indexOf(id);
  return i < 0 ? null : (lista[i] ?? null);
}

const porcentaje = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v) : undefined;

/**
 * Which row a thing's address names: the same address the pages give it (the
 * pantheon's alias first, then the inventory's name), compared as slugs.
 */
export function filaDeObjeto(datos: Datos, objeto: string): Row | null {
  if (objeto.startsWith(MASCOTA))
    return filaDeAnimal(datos.mascotas ?? [], objeto.slice(MASCOTA.length));
  if (objeto.startsWith(VEHICULO))
    return filaDeAnimal(datos.vehiculos ?? [], objeto.slice(VEHICULO.length));
  const inv = datos.inventario ?? [];
  const pan = datos.panteon ?? [];
  const machine = pan.find((m) => slugDe(texto(m['alias'])) === objeto);
  if (machine) {
    // A named machine keeps its care on its inventory line when it has one.
    return inv.find((a) => slugDe(texto(a['n'])) === objeto) ?? machine;
  }
  const exact = inv.find((a) => slugDe(texto(a['n'])) === objeto);
  if (exact) return exact;
  // Addresses made unique with «-2», «-3»…: the n-th row with that name.
  const m = /^(.*)-(\d+)$/.exec(objeto);
  if (m) {
    const same = inv.filter((a) => slugDe(texto(a['n'])) === m[1]);
    return same[Number(m[2]) - 1] ?? null;
  }
  return null;
}

/** Applies one change to a home's data and returns the new data (the input is left alone). */
export function aplicar(
  entrada: Datos,
  a: Accion,
  resolver: (datos: Datos, objeto: string) => Row | null = filaDeObjeto,
): { datos: Datos; id: string } {
  const datos: Datos = structuredClone(entrada);
  datos.inventario ??= [];
  switch (a.accion) {
    case 'objeto': {
      const n = texto(a.n, 120);
      if (!n) throw new AccionInvalida('n: el nombre de la cosa');
      if (!FAMILIA_IDS.has(a.familia)) throw new AccionInvalida('familia: una de las familias');
      const row: Row = { n, familia: a.familia };
      const zona = texto(a.zona, 80);
      const modelo = texto(a.modelo, 160);
      const papel = texto(a.papel, 300);
      const estado = texto(a.estado, 40);
      const nota = texto(a.nota, 1000);
      const tienda = texto(a.tienda, 120);
      const compraFecha = fechaO(a.compraFecha, 'compraFecha');
      const precio = numero(a.compraPrecio);
      const garantia = fechaO(a.garantia, 'garantia');
      if (zona) row['zona'] = zona;
      if (modelo) row['modelo'] = modelo;
      if (papel) row['papel'] = papel;
      row['estado'] = estado || 'en uso';
      if (compraFecha || precio !== undefined || tienda)
        row['compra'] = {
          ...(compraFecha ? { fecha: compraFecha } : {}),
          ...(precio !== undefined ? { precio } : {}),
          ...(tienda ? { tienda } : {}),
        };
      if (garantia) row['garantia'] = garantia;
      if (nota) row['nota'] = nota;
      row['alta'] = hoyIso();
      datos.inventario.push(row);
      const same = datos.inventario.filter((x) => slugDe(texto(x['n'])) === slugDe(n)).length;
      return { datos, id: same > 1 ? `${slugDe(n)}-${same}` : slugDe(n) };
    }
    case 'cuidado': {
      const row = resolver(datos, a.objeto);
      if (!row) throw new AccionInvalida('objeto: no está en el inventario');
      const tarea = texto(a.tarea, 160);
      if (!tarea) throw new AccionInvalida('tarea: qué hay que hacer');
      const cada = numero(a.cada);
      const ultima = fechaO(a.ultima, 'ultima');
      const proxima = fechaO(a.proxima, 'proxima');
      if (!cada && !proxima)
        throw new AccionInvalida('cada o proxima: cada cuántos meses, o un día');
      const lista = Array.isArray(row['cuidados']) ? (row['cuidados'] as Cuidado[]) : [];
      const id = nuevoId(
        tarea,
        lista.map((c) => c.id),
      );
      const quien = texto(a.quien, 80);
      const nota = texto(a.nota, 600);
      row['cuidados'] = [
        ...lista,
        {
          id,
          tarea,
          ...(cada ? { cada } : {}),
          ...(ultima ? { ultima } : {}),
          ...(proxima ? { proxima } : {}),
          ...(quien ? { quien } : {}),
          ...(nota ? { nota } : {}),
          hechos: ultima ? [{ fecha: ultima }] : [],
        },
      ];
      return { datos, id };
    }
    case 'hecho': {
      const row = resolver(datos, a.objeto);
      if (!row) throw new AccionInvalida('objeto: no está en el inventario');
      const lista = Array.isArray(row['cuidados']) ? (row['cuidados'] as Cuidado[]) : [];
      const c = lista.find((x) => x.id === a.cuidado);
      if (!c) throw new AccionInvalida('cuidado: esa cosa no tiene ese cuidado');
      const fecha = fechaO(a.fecha, 'fecha');
      if (!fecha) throw new AccionInvalida('fecha: el día en que se hizo');
      const quien = texto(a.quien, 80);
      const nota = texto(a.nota, 600);
      const coste = numero(a.coste);
      const hecho: Hecho = {
        fecha,
        ...(quien ? { quien } : {}),
        ...(coste !== undefined ? { coste } : {}),
        ...(nota ? { nota } : {}),
      };
      const hechos = [...(c.hechos ?? []), hecho].sort((x, y) => x.fecha.localeCompare(y.fecha));
      const ultima = hechos[hechos.length - 1]!.fecha;
      // Once done, the next date comes from the last time; a one-off care has none left.
      const resto: Record<string, unknown> = { ...c };
      delete resto['proxima'];
      row['cuidados'] = lista.map((x) => (x.id === c.id ? { ...resto, ultima, hechos } : x));
      return { datos, id: c.id };
    }
    case 'renovacion': {
      const row = resolver(datos, a.objeto);
      if (!row) throw new AccionInvalida('objeto: no está en el inventario');
      const que = texto(a.que, 160);
      if (!que) throw new AccionInvalida('que: qué hay que renovar');
      const fecha = fechaO(a.fecha, 'fecha');
      if (!fecha) throw new AccionInvalida('fecha: cuándo vence');
      const lista = Array.isArray(row['renovaciones']) ? (row['renovaciones'] as Renovacion[]) : [];
      const id = nuevoId(que, [...lista.map((r) => r.id), 'garantia']);
      const nota = texto(a.nota, 600);
      row['renovaciones'] = [...lista, { id, que, fecha, ...(nota ? { nota } : {}) }];
      return { datos, id };
    }
    case 'animal': {
      const n = texto(a.n, 80);
      if (!n) throw new AccionInvalida('n: su nombre');
      const sexo = (SEXOS as readonly string[]).includes(a.sexo ?? '') ? a.sexo : 'sin-saber';
      const row: Row = { n, especie: texto(a.especie, 60) || 'Sin especie', sexo };
      const grupo = texto(a.grupo, 80);
      const color = texto(a.color, 80);
      const seguridad = porcentaje(a.seguridad);
      const nacimiento = fechaO(a.nacimiento, 'nacimiento');
      const nota = texto(a.nota, 1000);
      if (grupo) row['grupo'] = grupo;
      if (color) row['color'] = color;
      if (seguridad !== undefined) row['seguridad'] = seguridad;
      if (nacimiento) row['nacimiento'] = nacimiento;
      if (nota) row['nota'] = nota;
      row['estado'] = 'en casa';
      row['alta'] = hoyIso();
      datos.mascotas = [...(datos.mascotas ?? []), row];
      const ids = idsDeAnimales(datos.mascotas);
      return { datos, id: ids[ids.length - 1]! };
    }
    case 'vehiculo': {
      const n = texto(a.n, 80);
      if (!n) throw new AccionInvalida('n: su nombre');
      const tipo = (TIPOS_VEHICULO as readonly string[]).includes(a.tipo ?? '') ? a.tipo! : 'otro';
      const row: Row = { n, tipo };
      for (const [k, v] of [
        ['marca', texto(a.marca, 60)],
        ['modelo', texto(a.modelo, 80)],
        ['matricula', texto(a.matricula, 20).toUpperCase()],
        ['combustible', texto(a.combustible, 40)],
        ['compania', texto(a.compania, 80)],
        ['nota', texto(a.nota, 1000)],
      ] as const)
        if (v) row[k] = v;
      const año = numero(a.año);
      if (año && año >= 1900 && año <= 2100) row['año'] = Math.round(año);
      const km = numero(a.km);
      const hoy = hoyIso();
      if (km !== undefined && km >= 0) row['km'] = [{ fecha: hoy, km: Math.round(km) }];
      // Its inspection and its insurance are renewals: they fall in the calendar.
      const renovaciones: Row[] = [];
      const itv = fechaO(a.itv, 'itv');
      const seguro = fechaO(a.seguro, 'seguro');
      if (itv) renovaciones.push({ id: 'itv', que: 'ITV', fecha: itv });
      if (seguro) renovaciones.push({ id: 'seguro', que: 'Renovar el seguro', fecha: seguro });
      if (renovaciones.length) row['renovaciones'] = renovaciones;
      row['estado'] = 'en uso';
      row['alta'] = hoy;
      datos.vehiculos = [...(datos.vehiculos ?? []), row];
      const ids = idsDeAnimales(datos.vehiculos);
      return { datos, id: ids[ids.length - 1]! };
    }
    case 'kilometros': {
      const row = resolver(datos, a.objeto);
      if (!row || !a.objeto.startsWith(VEHICULO))
        throw new AccionInvalida('objeto: no es un vehículo de la casa');
      const fecha = fechaO(a.fecha, 'fecha');
      if (!fecha) throw new AccionInvalida('fecha: el día de la lectura');
      const km = numero(a.km);
      if (km === undefined || km < 0)
        throw new AccionInvalida('km: los kilómetros del cuentakilómetros');
      const nota = texto(a.nota, 300);
      const antes = Array.isArray(row['km']) ? (row['km'] as { fecha: string }[]) : [];
      row['km'] = [...antes, { fecha, km: Math.round(km), ...(nota ? { nota } : {}) }].sort(
        (x, y) => x.fecha.localeCompare(y.fecha),
      );
      return { datos, id: a.objeto.slice(VEHICULO.length) };
    }
    case 'sexado': {
      const row = resolver(datos, a.objeto);
      if (!row || !a.objeto.startsWith(MASCOTA))
        throw new AccionInvalida('objeto: no es un animal de la casa');
      if (!(SEXOS as readonly string[]).includes(a.sexo))
        throw new AccionInvalida('sexo: macho, hembra, dudoso o sin saber');
      const fecha = fechaO(a.fecha, 'fecha');
      if (!fecha) throw new AccionInvalida('fecha: el día de la revisión');
      const seguridad = porcentaje(a.seguridad);
      const nota = texto(a.nota, 600);
      const linea = {
        fecha,
        sexo: a.sexo,
        ...(seguridad !== undefined ? { seguridad } : {}),
        ...(nota ? { nota } : {}),
      };
      const antes = Array.isArray(row['sexado']) ? (row['sexado'] as { fecha: string }[]) : [];
      const sexado = [...antes, linea].sort((x, y) => x.fecha.localeCompare(y.fecha));
      // The card says the latest review.
      const ultima = sexado[sexado.length - 1] as typeof linea;
      row['sexado'] = sexado;
      row['sexo'] = ultima.sexo;
      if (ultima.seguridad !== undefined) row['seguridad'] = ultima.seguridad;
      else delete row['seguridad'];
      return { datos, id: a.objeto.slice(MASCOTA.length) };
    }
    case 'papel': {
      if (!resolver(datos, a.objeto)) throw new AccionInvalida('objeto: no está en el inventario');
      const t = texto(a.t, 160);
      if (!t) throw new AccionInvalida('t: el título del papel');
      const tipo = TIPOS_PAPEL.some((x) => x.id === a.tipo) ? a.tipo : 'otro';
      const fecha = fechaO(a.fecha, 'fecha');
      const fichero = texto(a.fichero, 400);
      const nota = texto(a.nota, 600);
      const papeles = datos.papeles ?? [];
      const id = nuevoId(
        `${a.objeto}-${tipo}-${t}`,
        papeles.map((p) => p.id),
      );
      datos.papeles = [
        ...papeles,
        {
          id,
          tipo,
          t,
          objeto: a.objeto,
          ...(fecha ? { fecha } : {}),
          ...(fichero ? { fichero } : {}),
          ...(nota ? { nota } : {}),
        },
      ];
      return { datos, id };
    }
  }
}
