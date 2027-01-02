// jetpack — client part (v2). A free pack: a small pack of boxes and cylinders on a plinth (drawn here, no asset), a label with its name,
// «E: coger la mochila» beside it (the card's `interact`): it goes to the person's inventory (it stays in the world for the next one).
// Worn (from the inventory): `view.lleva` with the shape «forma:jetpack» on the back and `view.postura` «vuelo» while flying (the body tilted
// forward, arms back, legs together: render/postura-vuelo.ts), for everyone who sees them. The wearer has the actions «Take off the backpack»
// and «Fly / Land» (also /quitar, /volar, /aterrizar and the agent's verbs); there is NO «E» to take it off any more (it dropped people).
// While it is coming off in the air the page holds «descend» (`descendiendo()`, read by apps/plaza/main.ts) until the server takes it off on the ground.
// Nothing is decided here: the page only draws what the server says and asks.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart, Msg, PlacedObject } from "../../packages/feature/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { jetpack as decl, FORMA, LIBRE } from "./feature.ts";

/** The house block (features/objetos/biblioteca.json «bloque», CC0): the little plinth the free pack rests on. */
export const MODELO_PLINTO = "32fce59977a24c3c15eb40084c700c1537e59853747f92ce1d01c6fd65958588";
export const PLINTO = { ancho: 0.5, alto: 0.4 } as const;
export type Mochila = { id: string; nombre: string; x: number; y: number; z: number; radio: number; portador: number; quien: string; vuela: boolean; baja: boolean; oculto: boolean };
type Res = { ok: true } | { ok: false; why: string };
const sinFuncion = (): Res => ({ ok: false, why: tx("the jetpack feature is not on this server", "la función jetpack no está en este servidor") });

/** The plinth under a free pack. Pure. */
export const plinto = (v: Pick<Mochila, "x" | "y" | "z">): PlacedObject =>
  ({ model: MODELO_PLINTO, x: v.x, y: v.y + PLINTO.alto / 2, z: v.z, rx: 0, ry: 0, rz: 0, sx: PLINTO.ancho, sy: PLINTO.alto, sz: PLINTO.ancho, animate: false });

export function crearCliente() {
  let A: ClientApi | null = null;
  const estado = { puede: false, ultimoRechazo: "" };
  const oyentes = new Set<(id: string) => void>();
  const puestas = new Map<string, number>(); // pack → who the page last drew it on
  const lista = (): Mochila[] => (A ? A.state.keys().map((k) => ({ id: k, ...(A!.state.get(k) as Msg) }) as Mochila) : []);
  const puesta = (quien: number): Mochila | undefined => lista().find((c) => c.oculto === true && Number(c.portador) === quien && quien >= 0);
  const jetpack = {
    lista,
    /** The pack this page's player wears now (its id), or null. */
    mia: (): string | null => (A && A.self() >= 0 ? puesta(A.self())?.id ?? null : null),
    /** Does this entity wear a pack? */
    lleva: (quien: number): boolean => !!puesta(quien),
    /** Is this entity flying with it? */
    vuela: (quien: number): boolean => puesta(quien)?.vuela === true,
    /** Is your pack coming off in the air? Then the page holds «descend» until the server takes it off on the ground. */
    descendiendo: (): boolean => (A && A.self() >= 0 ? puesta(A.self())?.baja === true : false),
    coger: (id: string): Res => (A ? A.send("coger", { cosa: id }) : sinFuncion()),
    /** Put on the pack that is in your backpack (the server asks the inventory; no pack, or already on: it says why). */
    equipar: (): Res => (A ? A.send("equipar", {}) : sinFuncion()),
    quitarse: (): Res => (A ? A.send("quitarse", {}) : sinFuncion()),
    /** Take off or land with the pack on (the server refuses without one). */
    despegar: (activa: boolean): Res => (A ? A.send("despegar", { activa }) : sinFuncion()),
    /** Nothing is offered with «E» to the wearer any more (the old «E: quitarte la mochila» dropped people out of the sky). Kept so the page's list of local things stays as it was. */
    cerca: (): { feature: string; key: string; intent: string; prompt: string; name: string; distance: number; local: () => Res }[] => [],
    /** The switch of the Features window: only asks (the server checks who and keeps it in jetpacks.json); `activa` follows the server's state. */
    interruptor: {
      estado,
      activa: (): boolean => (A ? A.state.keys().length > 0 : false),
      poner: (activa: boolean): Res => (A ? A.send("encender", { activa }) : sinFuncion()),
    },
    alCambiar: (fn: (id: string) => void) => { oyentes.add(fn); return () => oyentes.delete(fn); },
  };
  const parte: ClientPart = clientPart(decl, (api) => {
    A = api;
    api.state.onChange((key, v) => {
      const antes = puestas.get(key), portador = v && v.oculto === true ? Number(v.portador) : LIBRE;
      if (antes !== undefined && antes !== portador) { api.view.lleva?.(antes, null); api.view.postura?.(antes, null); puestas.delete(key); }
      if (v && portador >= 0) {
        if (antes !== portador) { api.view.lleva?.(portador, { model: FORMA, donde: "espalda", nombre: String(v.nombre) }); puestas.set(key, portador); }
        api.view.postura?.(portador, v.vuela === true ? "vuelo" : null);
        for (const fn of oyentes) fn(key);
        return;
      }
      const m = v as unknown as Mochila | undefined;
      api.view.place?.(`jetpack:${key}:plinto`, m ? plinto(m) : null);
      api.view.tag?.(`jetpack:${key}`, m ? { text: String(m.nombre), x: Number(m.x), y: Number(m.y) + PLINTO.alto + 0.9, z: Number(m.z) } : null);
      for (const fn of oyentes) fn(key);
    });
    api.on("permiso", (m) => { estado.puede = m.encender === true; });
    api.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); });
    api.action({ id: "quitarse", get label() { return tx("Take off the backpack", "Quitarte la mochila"); }, get description() { return tx("Take the jetpack off and keep it in your bag", "Te quitas el jetpack y lo guardas en la bolsa"); }, get describe() { return tx("Take off the jetpack and put it back in your backpack: on the ground at once, in the air you glide down first (also /quitar)", "Quitarte la mochila de jetpack y guardarla: en el suelo al momento, en el aire bajas despacio antes (también /quitar)"); }, run: () => { if (jetpack.mia()) jetpack.quitarse(); }, disponible: () => jetpack.mia() !== null });
    api.action({ id: "despegar", get label() { return tx("Fly", "Volar"); }, get description() { return tx("Take off with the jetpack and fly", "Despegas con el jetpack y vuelas"); }, get describe() { return tx("Take off with the jetpack (Space climbs, Ctrl or C descends; also /volar)", "Despegar con la mochila de jetpack (Espacio sube, Ctrl o C baja; también /volar)"); }, run: () => { if (jetpack.mia()) jetpack.despegar(true); }, disponible: () => jetpack.mia() !== null });
    api.action({ id: "aterrizar", get label() { return tx("Land", "Aterrizar"); }, get description() { return tx("Land and keep the jetpack on", "Aterrizas sin quitarte el jetpack"); }, get describe() { return tx("Land and keep the backpack on (also /aterrizar)", "Aterrizar sin quitarte la mochila (también /aterrizar)"); }, run: () => { if (jetpack.mia()) jetpack.despegar(false); }, disponible: () => jetpack.mia() !== null });
  });
  return { parts: [parte], jetpack };
}

const pagina = crearCliente();
export const jetpack = pagina.jetpack;
export const interruptor = pagina.jetpack.interruptor;
export default pagina.parts[0];
