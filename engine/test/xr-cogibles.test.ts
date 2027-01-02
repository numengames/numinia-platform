// OBJ1 · picking things up in VR: the hands' rules offer a thing of the world's floor (cogibles) to the grip (touch + squeeze) and to the
// ray (point + trigger), within the server's reach only; either one sends the same verb a key press sends (`features.use`), and the
// server decides. Before this a grip next to such a thing did nothing and the ray went through it (only the trigger on nothing worked,
// by holding it half a second).
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarXR } from "../apps/plaza/xr.ts";
import { crearControlEntrada } from "../apps/plaza/control-entrada.ts";

type Regla = { agarrable?: (k: string) => boolean; apuntable?: (k: string) => boolean };
function montar(cerca: { feature: string; key: string }[], conAlcance = true, puede = () => true) {
  let reglas: Regla = {}, mano: (e: never) => void = () => {};
  const usos: string[] = [], notas: string[] = [];
  const view = {
    vr: { active: true, pagina: "mision" as const, dialogo() {}, nota: (t: string) => { notas.push(t); }, onElegir() {}, onAtras() {} }, ar: { state: "off" },
    manos: { reglas: (r: Regla) => { reglas = r; }, on: (f: (e: never) => void) => { mano = f; }, vibrar() {} }, llevar() {}, llevando: () => ({}),
  };
  const misiones = { estado: { nota: "" }, libro: () => [], objetivos: () => [], dialogo: () => null, elegir: (n: number) => { usos.push(`panel:${n}`); return { ok: true as const }; }, adios: () => ({ ok: true as const }),
    usar: () => { usos.push("misiones.usar"); return { ok: true as const }; }, ofrece: () => true, alCambiar: () => () => {} };
  const session = conAlcance
    ? { selfPosition: () => ({ x: 0, y: 0, z: 0 }), features: { use: (f: string, k: string) => { usos.push(`${f}:${k}`); return k === "lejos" ? { ok: false as const, why: "Acércate a Caja para cogerla." } : { ok: true as const }; }, reachable: () => cerca } }
    : { features: { use: (f: string, k: string) => { usos.push(`${f}:${k}`); return { ok: true as const }; } } };
  montarXR({ session, view, misiones, puede, interaccion: { actual: () => ({ prompt: "coger" }), usar: () => ({ ok: true }), mirar() {},
    mantener: { empezar() { usos.push("start"); }, soltar() { usos.push("release"); } } } } as never);
  return { reglas, usos, notas, mano: (e: object) => mano(e as never) };
}

test("VR: world grip, ray and trigger wait for entry; panels and release work throughout", () => {
  const control = crearControlEntrada({ cerrada: () => false, descartar() {}, elegir(fin) { fin(); } });
  const v = montar([{ feature: "cogibles", key: "caja" }], true, control.puede);
  const key = "cogibles:caja", lado = "der";
  const acciones = () => {
    v.mano({ tipo: "agarrar", key, lado });
    v.mano({ tipo: "apuntar", key, lado });
    v.mano({ tipo: "agarrar", key: "misiones:llave", lado });
    v.mano({ tipo: "gatillo", lado });
  };
  control.dibujar();
  acciones(); // even a hit cached by the renderer before the gate closed must not reach the server
  v.mano({ tipo: "panel", fila: 2, lado });
  v.mano({ tipo: "gatillo_fin", lado });
  assert.deepEqual(v.usos, ["panel:2", "release"]);
  assert.equal(v.reglas.agarrable!(key), false);
  assert.equal(v.reglas.apuntable!(key), false);
  control.destapar();
  assert.equal(v.reglas.agarrable!(key), true);
  assert.equal(v.reglas.apuntable!(key), true);
  assert.equal(v.usos.length, 2, "no deferred action");
  acciones();
  control.cortar();
  acciones();
  v.mano({ tipo: "gatillo_fin", lado });
  control.dibujar();
  assert.deepEqual(v.usos, ["panel:2", "release", key, key, "misiones.usar", "start", "release"]);
});

test("VR: a thing on the floor within reach can be touched (grip) and pointed at (ray); one out of reach cannot", () => {
  const v = montar([{ feature: "cogibles", key: "caja" }, { feature: "puertas", key: "norte" }]);
  assert.equal(v.reglas.agarrable!("cogibles:caja"), true, "the grip takes the box next to the hand");
  assert.equal(v.reglas.apuntable!("cogibles:caja"), true, "the ray lands on the box");
  assert.equal(v.reglas.agarrable!("cogibles:otra"), false, "a box out of the server's reach is not offered");
  assert.equal(v.reglas.apuntable!("cogibles:otra"), false);
  assert.equal(v.reglas.agarrable!("puertas:norte"), false, "nothing else became grabbable");
  const sinLista = montar([], false);
  assert.equal(sinLista.reglas.agarrable!("cogibles:caja"), true, "no reach list in the session (a stub): as for the other things, the server still decides");
});

test("VR: the grip on a floor thing asks the server for it (the same verb as «E: coger»), and says why not when it refuses", () => {
  const v = montar([{ feature: "cogibles", key: "caja" }, { feature: "cogibles", key: "lejos" }]);
  v.mano({ tipo: "agarrar", key: "cogibles:caja", lado: "der" });
  assert.deepEqual(v.usos, ["cogibles:caja"], "features.use, not the quest door");
  v.mano({ tipo: "agarrar", key: "cogibles:lejos", lado: "izq" });
  assert.deepEqual(v.notas, ["Acércate a Caja para cogerla."], "the refusal is shown in the headset");
  v.mano({ tipo: "apuntar", key: "cogibles:caja", lado: "der" });
  assert.deepEqual(v.usos, ["cogibles:caja", "cogibles:lejos", "cogibles:caja"], "the ray + trigger sends the same");
});
