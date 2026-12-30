/**
 * The local writer of a home's inventory: POST `{ comunidad, accion, ... }` adds a
 * thing, a care, a «done», a renewal or a paper (lib/inventario.ts `aplicar`) to
 * the home's own file, src/data/casa/<id>.json. It answers only where the home runs
 * (the dev server on the home's machine) and only to a signed-in member of that
 * home; anywhere else it does not exist. Before each write the previous file is kept
 * in src/data/casa/.copias/ (the last 30), next to it, never uploaded.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { APIRoute } from 'astro';
import { communityDesk } from '../../../components/communities/catalogue';
import { REGISTER } from '../../../components/communities/register';
import { filaPropia, piezasDe } from '../../../components/casa/casa-hardware';
import { SESSION_COOKIE } from '../../../lib/auth/server';
import { sessionAsker } from '../../../lib/auth/session-wallet';
import { isHouse, writableHome, type HouseData } from '../../../lib/house-data';
import { mayEnterHome } from '../../../lib/home-standing';
import {
  AccionInvalida,
  MASCOTA,
  VEHICULO,
  aplicar,
  filaDeObjeto,
  type Accion,
  type Datos,
} from '../../../lib/inventario';

export const prerender = false;

const ACCIONES = new Set([
  'objeto',
  'cuidado',
  'hecho',
  'renovacion',
  'papel',
  'animal',
  'sexado',
  'vehiculo',
  'kilometros',
]);
const COPIAS = 30;

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });

/** The home's file on this machine. */
const fichero = (id: string): string => path.resolve(process.cwd(), 'src/data/casa', `${id}.json`);

export const POST: APIRoute = async ({ cookies, request }) => {
  const body = (await request.json().catch(() => null)) as
    (Record<string, unknown> & { accion?: unknown }) | null;
  const id = typeof body?.['comunidad'] === 'string' ? body['comunidad'] : '';
  const nothing = () => json(404, { error: 'No hay nada que escribir aquí.' });
  if (!/^[a-z0-9-]{1,60}$/.test(id) || !isHouse(id) || !writableHome(id)) return nothing();

  // Only its members, as the accounts say it now. A home that is not public is not there for others.
  const community = REGISTER.find((entry) => entry.id === id);
  const known = community?.visibility === 'public';
  const asker = await sessionAsker(cookies.get(SESSION_COOKIE)?.value);
  if (!asker)
    return known
      ? json(401, { error: 'Entra con tu cuenta de la casa para poder añadir.' })
      : nothing();
  if (!(await mayEnterHome(communityDesk(), asker, community ?? { id, team: undefined })))
    return known
      ? json(403, { error: 'Solo quien es de la casa puede añadir a su inventario.' })
      : nothing();
  if (!body || typeof body.accion !== 'string' || !ACCIONES.has(body.accion))
    return json(400, { error: 'Falta qué hacer.' });

  const file = fichero(id);
  let actual: Datos;
  try {
    actual = JSON.parse(await fs.readFile(file, 'utf8')) as Datos;
  } catch {
    return json(500, { error: 'No se ha podido leer el inventario de la casa.' });
  }

  let hecho: { datos: Datos; id: string };
  try {
    hecho = aplicar(
      actual,
      body as unknown as Accion,
      // An animal's address names its row among the pets; any other, the inventory's.
      (datos, objeto) =>
        objeto.startsWith(MASCOTA) || objeto.startsWith(VEHICULO)
          ? filaDeObjeto(datos, objeto)
          : (filaPropia(datos as unknown as HouseData, objeto) as Record<string, unknown> | null),
    );
  } catch (e) {
    if (e instanceof AccionInvalida)
      return json(400, { error: `Revisa el formulario: ${e.message}.` });
    throw e;
  }

  // The previous file first, then the new one in one step (written aside, then moved).
  const copias = path.join(path.dirname(file), '.copias');
  await fs.mkdir(copias, { recursive: true });
  const sello = new Date().toISOString().replace(/[:.]/g, '-');
  await fs.copyFile(file, path.join(copias, `${id}-${sello}.json`));
  const viejas = (await fs.readdir(copias)).filter((f) => f.startsWith(`${id}-`)).sort();
  for (const f of viejas.slice(0, Math.max(0, viejas.length - COPIAS)))
    await fs.unlink(path.join(copias, f));
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(hecho.datos, null, 2)}\n`, 'utf8');
  await fs.rename(tmp, file);

  const base = `/es/communities/${id}/inventario/`;
  const raiz = `/es/communities/${id}/`;
  if (body.accion === 'animal')
    return json(200, { ok: true, id: hecho.id, href: `${raiz}${MASCOTA}${hecho.id}/` });
  if (body.accion === 'vehiculo')
    return json(200, { ok: true, id: hecho.id, href: `${raiz}${VEHICULO}${hecho.id}/` });
  const objeto = String(body['objeto'] ?? '');
  if (objeto.startsWith(MASCOTA) || objeto.startsWith(VEHICULO))
    return json(200, { ok: true, id: hecho.id, href: `${raiz}${objeto}/` });
  if (body.accion === 'objeto') {
    const nueva = hecho.datos.inventario?.[hecho.datos.inventario.length - 1];
    const pieza = piezasDe(hecho.datos as unknown as HouseData).find((p) => p.row === nueva);
    return json(200, {
      ok: true,
      id: pieza?.id ?? hecho.id,
      href: `${base}${pieza?.id ?? hecho.id}/`,
    });
  }
  return json(200, { ok: true, id: hecho.id, href: `${base}${objeto}/` });
};
