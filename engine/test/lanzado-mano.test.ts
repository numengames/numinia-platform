// LAN3: a thing thrown by somebody else leaves from that person's right hand at the release frame (render side), and the capsule box passes the thrower on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearLanzados } from "../packages/render/src/lanzado.ts";
import { crearCaja } from "../features/capsulas/caja.ts";

const mundo = () => { const hijos: unknown[] = []; return { add: (o: unknown) => { hijos.push(o); }, hijos } as never; };
const tiro = { x0: 0, y0: 1.5, z0: 0, x1: 6, y1: 0.2, z1: 0, ms: 400, retrasoMs: 300, quien: 7 };

test("lanzado: at the release frame the arc starts at the thrower's hand, read then and not before", () => {
  let mano = { x: 1, y: 1.1, z: 0.4 }; const pedidos: number[] = [];
  const l = crearLanzados({ world: mundo(), mano: (q, out) => { pedidos.push(q); Object.assign(out, mano); return true; } });
  l.poner(tiro, 1000);
  l.actualizar(1100); assert.deepEqual(pedidos, [], "still winding up: the hand is not asked");
  mano = { x: 1.2, y: 1.3, z: 0.5 }; // the clip moved the hand meanwhile
  l.actualizar(1301); assert.deepEqual(pedidos, [7]);
  assert.deepEqual(l.salida(), { x: 1.2, y: 1.3, z: 0.5, mano: true });
  l.actualizar(1400); assert.deepEqual(pedidos, [7], "asked once per flight");
  assert.equal(l.cuantos(), 1);
});

test("lanzado: without a hand (no bone, no thrower, an odd number) the fixed start stays", () => {
  for (const mano of [() => false, () => { throw new Error("must not be called"); }] as const) {
    const sin = mano.length === 0 && mano.toString().includes("must not");
    const l = crearLanzados({ world: mundo(), mano: (q, out) => { out.x = Number.NaN; return (mano as () => boolean)(); } });
    l.poner(sin ? { ...tiro, quien: undefined } : tiro, 0); l.actualizar(301);
    assert.deepEqual(l.salida(), { x: 0, y: 1.5, z: 0, mano: false });
  }
  const l = crearLanzados({ world: mundo(), mano: (_q, out) => { out.x = Number.NaN; out.y = 1; out.z = 1; return true; } });
  l.poner(tiro, 0); l.actualizar(301); assert.equal(l.salida()?.mano, false);
});

test("capsulas: another person's throw carries who threw it", () => {
  let oyente: ((f: string, e: string, m: Record<string, unknown>) => void) | null = null;
  const caja = crearCaja({ tap: (fn) => { oyente = fn as never; }, send: () => ({ ok: true }), stateOf: () => new Map() });
  const vistos: { quien?: number }[] = [];
  caja.alCambiar((q: string, d?: unknown) => { if (q === "lanzada") vistos.push(d as { quien?: number }); });
  const base = { id: "a", tipo: "estanque", ox: 0, oz: 0, x: 3, y: 0, z: 0 };
  oyente!("capsulas", "lanza", { ...base, quien: 9 });
  oyente!("capsulas", "desplegada", base);
  assert.equal(vistos[0]?.quien, 9);
  assert.equal(vistos[1]?.quien, undefined);
});
