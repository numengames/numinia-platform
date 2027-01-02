// A11-M12: mono folds effects, music and voices into one channel; notices keep their own volume.
import test from "node:test";
import assert from "node:assert/strict";
import { crearNucleo, BUSES, type Bus } from "../packages/render/src/audio/nucleo.ts";
import { crearSonidos } from "../packages/render/src/audio/sonidos.ts";
import { AJUSTES_MOTOR } from "../packages/client/src/ajustes-motor.ts";
import { ponerCatalogoCasa, sonarAviso, type CatalogoCasa } from "../apps/plaza/misiones.ts";
import catalogo from "../features/sonido/catalogo.json" with { type: "json" };

type Nodo = { tipo: string; a: Nodo[]; [k: string]: unknown };
function banco() {
  const nodo = (tipo: string): Nodo => { const p = () => ({ value: 1, setTargetAtTime(v: number) { this.value = v; } }); const n: Nodo = { tipo, a: [], connect(d: Nodo) { n.a.push(d); return d; }, gain: p(), threshold: p(), knee: p(), ratio: p(), attack: p(), release: p(), channelCount: 2, channelCountMode: "max" }; return n; };
  const destino = nodo("salida");
  const ctx = { state: "running", currentTime: 0, destination: destino, createGain: () => nodo("gain"), createDynamicsCompressor: () => nodo("limitador"), suspend: () => Promise.resolve(), resume: () => Promise.resolve(), addEventListener() {} };
  const n = crearNucleo({ crear: () => ctx as never, hayGesto: () => true, trasGesto: (f) => f(), enCadaGesto: () => {}, visibilidad: () => false });
  return { n, destino };
}

test("1 · mono on: effects, music and voices all pass through the one-channel node before the output", () => {
  const { n, destino } = banco();
  n.aplicarAjustes((id) => id === "sonido.mono");
  for (const b of BUSES) {
    let x = n.bus(b) as unknown as Nodo, mono = false;
    while (x !== destino) { assert.equal(x.a.length, 1, b); mono ||= x.channelCount === 1 && x.channelCountMode === "explicit"; x = x.a[0]; }
    assert.ok(mono, `«${b}» is folded to mono`);
  }
});

test("2 · effects at 0, notices at 100: each default quest notice is played on the notices bus", () => {
  const rows = new Map((catalogo.sonidos as { id: string; bus: Bus; fuente: unknown }[]).map((s) => [s.id, { bus: s.bus, fuente: s.fuente === "receta" ? "receta" : "fichero" }]));
  const tocados: { id: string; bus: Bus; gain: number }[] = [];
  const c: CatalogoCasa = { listo: () => true, casa: () => null, fila: (id) => rows.get(id) ?? null, suena: (p) => { tocados.push({ id: p.id, bus: p.bus ?? rows.get(p.id)!.bus, gain: p.gain ?? 1 }); return true; } };
  ponerCatalogoCasa(c);
  try { for (const a of ["recibida", "entregada", "completada"] as const) sonarAviso(a, () => null, () => undefined); } finally { ponerCatalogoCasa(null); }
  assert.deepEqual(tocados.map((t) => t.bus), ["interfaz", "interfaz", "interfaz"]);
  // 3 · the one that came from «effects» keeps its default level: 0.8 (default effects) = 0.8 gain × 1 (default notices)
  assert.deepEqual(tocados.map((t) => t.gain), [1, 0.8, 1]);
  const { n } = banco();
  n.aplicarAjustes((id) => (id === "sonido.efectos" ? 0 : id === "sonido.avisos" ? 100 : undefined));
  assert.equal(n.estado().volumen.efectos, 0);
  assert.equal(n.estado().volumen.interfaz, 1);
});

test("2 · the catalogue honours the bus asked for over the row's own", async () => {
  const pedidos: unknown[] = [];
  const s = crearSonidos({ voces: { reproducir: (p: { bus: Bus }) => { pedidos.push(p.bus); return {}; } } } as never);
  assert.ok(s.poner({ sonidos: { "coger-soltar": { bus: "efectos", variantes: [{ url: "/a/x.opus" }] } } }));
  await s.precargar([]);
  s.suena({ id: "coger-soltar", bus: "interfaz" }); s.suena({ id: "coger-soltar" });
  assert.deepEqual(pedidos, ["interfaz", "efectos"]);
});

test("3 · by default: mono off and notices at 100", () => {
  const por = (id: string) => AJUSTES_MOTOR.find((a) => a.grupo === "sonido" && a.id === id)!;
  assert.equal(por("mono").defecto, false);
  assert.equal(por("avisos").defecto, 100);
});

test("4 · both settings have English and Spanish text within 160 characters, and are native controls (checkbox, range)", () => {
  for (const [id, tipo] of [["mono", "bool"], ["avisos", "numero"]] as const) {
    const a = AJUSTES_MOTOR.find((x) => x.grupo === "sonido" && x.id === id)! as unknown as { tipo: string; describe: unknown; nombre: unknown };
    assert.equal(a.tipo, tipo);
    for (const t of [a.nombre, a.describe]) {
      const textos = Object.values(t as Record<string, string>);
      assert.ok(textos.length >= 2 && textos.every((x) => x.length > 0 && x.length <= 160), `${id}: ${textos.map((x) => x.length)}`);
    }
  }
});
