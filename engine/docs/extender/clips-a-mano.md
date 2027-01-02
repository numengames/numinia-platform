# Hand-made clips (GES2): the clap and the floor sit

No free animation library ships a clap or a person sitting on the floor, so the engine writes them itself: a few named poses (joint angles), a
list of keys, an easing between them and a hand-written GLB. They are our own work, CC0 1.0 (`activos/animaciones/LICENCIAS.md`); no capture, no
browser, no GPU, no new dependency.

| clip | what it is | length | played by |
|---|---|---|---|
| `aplaudir` | the arms rise, the palms meet four times, the arms fall | 1.6 s, once | the wheel's «Aplaudir» (ring Reacciones, mode `una`, silent; a capsule with no VRM shows «¡Bravo!» over its head instead) |
| `sentarse-suelo` | stand → squat → cross-legged on the floor | 1.5 s, once | the wheel's «Sentarse», first clip |
| `sentado-suelo` | the floor sit held, slow breathing, the last frame is the first | 3.0 s, loop | «Sentarse», last clip: held until you walk, jump or pick another move |

«Sentarse» on the wheel is now the floor sit, and it is a `suelo` move: the page puts the lowest point of the body's mesh on the ground
(`metaSuelo`, `packages/render/src/avatares-politica.ts`), so no avatar floats or sinks whatever its proportions. The seat of a world
(`features/asiento`) keeps its own chair clips `sentarse` + `sentado` through `SENTADO_EN_ASIENTO` in `features/gestos/movimientos.ts`; that pose is
not on the wheel and `hacer` does not accept it. The clap takes the free place of «Encajar», which moved from Reacciones to Combate (it is a blow
taken, not a reaction) so that no ring goes over eight moves.

## Making them again

```
node tools/vrma/hacer-a-mano.mjs            # writes the three .vrma and their conversion.json entries (meshopt-packed, like every house clip)
node tools/avatares-catalogo.ts             # the catalogue: names, lengths, sha256
node tools/vrma/hacer-a-mano.mjs --sin-escribir   # measure and print only
```

Never edit a `.vrma` by hand: change the tables in `tools/vrma/hacer-a-mano.mjs` and rerun (`test/clips-a-mano.test.ts` pins every file to the
tables, `conversion.json` and `LICENCIAS.md`). Rerun it after `tools/vrma/convertir.mjs` too: the converter rewrites `conversion.json` without the
clips it did not make. The skeleton (bone names, offsets, humanoid map) is read from a house clip, so these clips share the rig of all the others.
To add another one: a table in `CLIPS` (poses, keys, easing), a move in `MOVIMIENTOS` with its `clips`, a line in `LICENCIAS.md`, then the same
reruns. A move is reachable without a gesture already: the `hacer` intent of `gestos` takes the id (spoken «hacer un gesto»), the event
`hecho` announces «Gesto: {gesto}», and the wheel is HTML buttons with names and descriptions.

## What is measured (2026-12-10, the four house avatars, no GPU)

- Floor sit: `node tools/medir-poses.ts --moves sentarse` — the lowest vertex of the body is +0.5 cm over the ground on every avatar (limit −1…+3),
  and `asiento_cm`, the lowest vertex the upper legs carry (what a seated body rests on), is 0.5 / 2.6 / 3.3 / 0.5 cm (Nomad, Skelly, Polybot,
  Astrodisco; limit −1…+5, leg `tools/e2e-piernas/poses-suelo.mjs`). On the house rig the clip puts the hips' bone 10.5 cm up (the centre of the pelvis,
  not its underside; `test/clips-a-mano.test.ts` holds it, with the toes at or over the floor and the loop closing).
- Clap: `test/clips-a-mano.test.ts` holds, on the house rig, four meetings 0.2–0.4 s apart with the wrists within 3 cm and the hands parting by 15 cm or
  more between them, the arms starting and ending down, and nothing else moving. In a real tab (`tools/e2e-piernas/gestos-a-mano.mjs`) the two hand bones of
  the default avatar are read at every drawn frame: they come together and part again. It is not hand IK: the arm angles were solved once against the
  house rig, so how close the palms get depends on the avatar's arm proportions (closest wrist-to-wrist distance on the four avatars: 6.8 / 0.2 / 0.1 /
  2.1 cm; at the widest 26–38 cm).
- `tools/medir-poses.ts` reads «playing NO» for the clap: it asks whether the move still plays at the end, and a move that ended by itself reads standing.
  That is not a defect of the clip; the clap is not in the leg's list (`suelo` or `apoya` moves only).

## What is not done

- No clap sound: the sound catalogue (`features/sonido/catalogo.json`) has nothing that sounds like hands; the gesture is silent and shows its label.
- The wheel's names are Spanish only, as for every move.
- The sit does not look at the seat's ground: on a slope the page lowers the avatar until its lowest vertex touches (`SUELO_MAX_M`, 0.6 m).

## LAN1: the over-arm throw

A fourth hand-made clip, `lanzar` (0.73 s, once): the right arm throws, the left points the way. Wind-up (0.23 s): shoulders turned and leaning back, the
hand above and behind the shoulder; release at 0.37 s (frame 11, the hand is fastest here): the body swings round, the arm goes straight out ahead and
up; follow-through: the arm sweeps down across the front and the chest folds forward. The feet do not move. Own work, CC0 1.0, no hand IK.

- The wheel has it as «Lanzar» in its own ring (`lanzar`, Lanzar; every other ring already holds eight). `hacer` accepts it, so an agent or a button reaches it.
- Capsules play it when you throw one (`GESTO_LANZAR` in `apps/plaza/capsulas.ts`; the capsule leaves at `CARGA_MS` = 370 ms, the release frame).
- Throwing what you hold plays it too (`apps/plaza/lanzar.ts`: it wraps `cogibles.lanzar`, so the key, the action chip, the phone button and an agent all swing
  the arm; a hand in a headset does not, and nobody does with reduced motion). The thing leaves when the throw is sent, not at the release frame.
- The tables take a per-side arm (`brazo: { L, R }`) as legs already did.
- `test/lanzar-clip.test.ts`: the move is registered, both throws name it, the hand goes back, up and over, and the feet never leave the floor.

## ROD1: the forward roll

A fifth hand-made clip, `voltereta` (0.9 s, once; frames 0–27): the roll of `features/voltereta` (the server carries the body, the clip only turns it). Crouch and lean
(frames 0–4), then ONE whole turn of the hips about the side axis, head forward (frames 4–22, 0.6 s, even, 90° keys with the new `lin` easing), the body tucked
(chin in, back round, knees to the chest, forearms on the shins), landing in the crouch and standing (frames 22–27). The new table rule `piso: <m>` lifts the hips
(never lowers them) so that no bone but the feet is below that height and the feet are never under the floor: a body turning over cannot be written with `planta`/`suelo`.
It is not a wheel move (`rodar` is the wheel's «Rodar»): `features/voltereta` names it (`CLIP_VOLTERETA`, `CLIP_VOLTERETA_S`) and `test/rueda.test.ts` lets the library hold it.
`test/voltereta-clip.test.ts`: the move names it, one even turn, upside down half way, tucked, in place, nothing through the floor.
