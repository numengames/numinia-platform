import { test } from "node:test";
import assert from "node:assert/strict";
import { escucharReproduccion } from "../features/objetos/reproduccion.ts";
import type { Obra } from "../features/objetos/obra.ts";
import { leerListas, type Reloj } from "../features/objetos/listas-video.ts";
import { leerMandos } from "../features/objetos/mandos-video.ts";

const track = { archivo: "b".repeat(64) + ".webm", duracion: 5000 };
const program = { id: "s", pistas: [track], inicio: "2099-01-01T10:00Z" };
const rule = { tipo: "cable", evento: "s", id: "s", accion: "alternar" };

test("readers report the failing field and reject impossible calendar dates", () => {
  const errors: string[] = [];
  const log = (msg: string) => errors.push(msg);
  assert.equal(leerListas([{ ...program, inicio: "2027-02-29T10:00Z" }], log), undefined);
  assert.equal(leerListas([{ ...program, pistas: [track, { ...track, duracion: 0 }] }], log), undefined);
  assert.deepEqual(leerMandos([rule, { ...rule, espera: -1 }], log), []);
  assert.deepEqual(errors.map(e => e.split(":")[0]), ["listas-video.json[0].inicio", "listas-video.json[0].pistas[1].duracion", "mandos-video.json[1].espera"]);
});

for (const delay of [0, 1]) test(`a repeated signal takes over the UTC playlist once without manual feedback (delay ${delay}s)`, t => {
  const start = Date.parse(program.inicio);
  t.mock.method(Date, "now", () => start - 1000 + tick * 50);
  const source = { tipo: "video", modelo: "a".repeat(64), ext: "mp4" };
  const objects = new Map<string, typeof source & { fuenteVideo?: string }>([["s", source], ["m", { ...source, fuenteVideo: "s" }]]);
  const events: [string, Reloj][] = [];
  let tick = 0;
  let signal!: (msg: object) => void;
  const updates: ((t: number) => void)[] = [];
  let follow!: (id: number) => void;
  const api = {
    state: { keys: () => [...objects.keys()], get: (k: string) => objects.get(k) },
    listen: (feature: string, _: string, fn: typeof signal) => { if (feature === "disparadores") signal = fn; },
    onTick: (fn: (t: number) => void) => updates.push(fn), tick: () => tick, onLeave() {},
    on: (name: string, fn: typeof follow) => { if (name === "seguirVideos") follow = fn; },
    activo: () => true, puede: () => true, emit: (name: string, r: Reloj) => events.push([name, r]),
  };
  escucharReproduccion({ api, puede: () => true, suyo: () => true } as unknown as Obra,
    leerMandos([{ ...rule, espera: delay }], assert.fail), [program]);
  follow(1);
  const message = { disparador: "s", persona: true, quien: 1 };
  signal(message); signal(message);
  for (tick = 1; tick <= 40; tick++) for (const update of updates) update(tick);
  assert.deepEqual(events, [["relojVideo", { id: "s", desde: delay * 20, sonando: !delay, ms: 0, archivo: track.archivo }]]);
});
