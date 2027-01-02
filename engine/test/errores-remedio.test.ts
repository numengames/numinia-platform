// A full world says how to fix it, and the Spanish of the QA doors has its English pair.
import { test } from "node:test";
import assert from "node:assert/strict";
import { World } from "../packages/ecs/src/index.ts";
import { enIngles } from "../packages/server/src/idioma-salida.ts";

test("a full world says its capacity and how to make room", () => {
  const w = new World(1);
  w.spawn();
  assert.throws(() => w.spawn(), /^Error: world full: 1 entities; despawn one or create the world with a larger capacity$/);
});

test("the QA doors' refusals in Spanish come out in English, numbers and kinds kept", () => {
  for (const [es, en] of [
    ["Falta tu billete de invitado: entra en el mundo antes de enviar voz.", "Your guest ticket is missing: enter the world before sending voice."],
    ["Falta tu billete de invitado: entra en el mundo antes de enviar un clip.", "Your guest ticket is missing: enter the world before sending a clip."],
    ["Un trozo de voz pesa como mucho 8 MB.", "A voice piece is at most 8 MB."],
    ["Un clip pesa como mucho 64 MB.", "A clip is at most 64 MB."],
    ["El mundo ya guarda 1024 MB de voz de QA: sácala antes de la carpeta de sesiones.", "The world already holds 1024 MB of QA voice: take it out of the sessions folder first."],
    ["El mundo ya guarda 2048 MB de clips de QA: sácalos antes de la carpeta de sesiones.", "The world already holds 2048 MB of QA clips: take them out of the sessions folder first."],
    ["Los bytes no parecen un fichero webm.", "The bytes do not look like a webm file."],
  ] as const) assert.equal(enIngles(es), en);
});
