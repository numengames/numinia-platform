// A world that is not Spanish reads the refusals of elements, environment and base space in English; a Spanish one, or no language, in Spanish.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { conMundo } from "../features/mundo.ts";
import funciones from "../features/servidor.ts";
import { crearCliente as clienteElementos } from "../features/elementos/client.ts";
import { crearCliente as clienteEntorno } from "../features/entorno/client.ts";
import { crearCliente as clienteEspacio } from "../features/espaciobase/client.ts";
import type { ClientPart } from "../packages/feature/src/index.ts";

function rechazos(idioma: string | undefined) {
  const partes = conMundo(funciones, () => undefined, () => {}, { leer: () => undefined, escribir: () => {} } as never, idioma === undefined ? {} : { idioma })
    .filter((p) => ["elementos", "entorno", "espacio-base"].includes(p.feature.id));
  assert.equal(partes.length, 3);
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: partes, identitySign: signer("una-clave-de-prueba-larga"), puede: () => false });
  const t = inst.join(0);
  let k: string | null = null;
  const s = new ClientSession(t, { identity: { load: () => k, save: (x) => { k = x; } }, features: [clienteElementos().part, clienteEntorno().part, clienteEspacio().part] as ClientPart[] });
  const pump = () => { for (let i = 0; i < 40; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump();
  const pide = (pieza: string, verbo: string, m: Record<string, unknown>) => {
    const r = s.features.send(pieza, verbo, m as never);
    assert.equal(r.ok, true, `${pieza}.${verbo}: ${JSON.stringify(r)}`);
    pump();
    return String(s.features.log.filter((l) => l.feature === pieza && l.event === "rechazado").at(-1)?.msg.motivo ?? "");
  };
  return [
    pide("elementos", "quitar", { id: "e1" }),
    pide("entorno", "restaurar", {}),
    pide("espacio-base", "encender", { activa: true }),
    pide("espacio-base", "semilla", { semilla: 3 }),
    pide("espacio-base", "restaurar", {}),
  ];
}

test("conMundo: elements, environment and base space refuse in the world's language", () => {
  for (const idioma of ["en", "pt-br"]) for (const r of rechazos(idioma)) assert.match(r, /^You (cannot|may not) /, `${idioma}: ${r}`);
  for (const idioma of ["es", undefined]) for (const r of rechazos(idioma)) assert.match(r, /^No puedes /, `${idioma}: ${r}`);
});
