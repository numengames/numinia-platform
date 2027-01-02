// Settings opened from the game menu: the header names where closing goes, and no return survives a window that never came.
import { test } from "node:test";
import assert from "node:assert/strict";
import { armarVuelta, destinoDeVuelta } from "../apps/plaza/ajustes-foco.ts";

function montar(llega: boolean) {
  const ventana = Object.assign(new EventTarget(), { open: false }), puerta = new EventTarget(), pagina = new EventTarget();
  let tecla: ((e: KeyboardEvent) => void) | null = null, vueltas = 0, visto = "";
  const olvidar = armarVuelta({
    ventana, puerta, pagina,
    abrir: () => { puerta.dispatchEvent(new Event("click")); visto = destinoDeVuelta(); ventana.open = llega; },
    nombre: () => "Game menu",
    teclas: (f) => { tecla = f; return () => { tecla = null; }; },
    esMenu: (e) => e.code === "KeyO",
    volver: () => { vueltas++; },
  });
  return {
    ventana, puerta, pagina, olvidar, visto: () => visto, vueltas: () => vueltas, escuchando: () => !!tecla,
    pulsar: (code: string) => tecla?.({ code, repeat: false } as KeyboardEvent),
    cerrar: () => { ventana.open = false; ventana.dispatchEvent(new Event("close")); },
  };
}

test("closing returns once, and the header names the menu while the return stands", () => {
  const m = montar(true);
  assert.equal(m.visto(), "Game menu"); // already there when the window paints its header
  m.pulsar("Escape"); m.pagina.dispatchEvent(new Event("pointerdown")); // inside the open window: still standing
  assert.equal(destinoDeVuelta(), "Game menu");
  m.cerrar(); m.cerrar();
  assert.equal(m.vueltas(), 1); assert.equal(destinoDeVuelta(), ""); assert.equal(m.escuchando(), false);
});

test("the menu key leaves for the world", () => {
  const m = montar(true);
  m.pulsar("KeyO"); m.cerrar();
  assert.equal(m.vueltas(), 0); assert.equal(destinoDeVuelta(), "");
});

test("a window that never arrived leaves no return behind: the next key, press or gear click drops it", () => {
  for (const otra of ["key", "pointer", "gear"]) {
    const m = montar(false);
    if (otra === "key") m.pulsar("KeyW"); else if (otra === "pointer") m.pagina.dispatchEvent(new Event("pointerdown")); else m.puerta.dispatchEvent(new Event("click"));
    assert.equal(destinoDeVuelta(), "", otra); assert.equal(m.escuchando(), false, otra);
    m.ventana.open = true; m.cerrar(); // opened later by another door
    assert.equal(m.vueltas(), 0, otra);
  }
});
