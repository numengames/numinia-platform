# Voice bubbles (`features/burbujas`)

A voice bubble is a sphere of the world (a table, a room) where only those inside hear each other. The voice relay asks this
piece, per frame, which bubble the speaker and the listener are in, and decides on the **server**: no page mutes anyone.
It is privacy of hearing, not encryption, and nothing is recorded. Longer recipe: `burbujas-de-voz.md`.

**Do not confuse it with `burbuja`** (singular, `burbuja.md`): that one is the action zone that follows each AI. This one is a
fixed place chosen by the world, about people's voices.

## What it declares (`features/burbujas/feature.ts`, `burbujas@1`, level `base`)

- **State**: `b:<id>` is a bubble (`etiqueta`, `x`, `y`, `z`, `radio` 0-50 m, default 3.5, `modo`); `p:<entity>` marks a person
  who is inside one (`burbuja` = its id), for the icon in the «Gente» list.
- **Modes**: `aislada` (default: inside hear inside; inside and outside hear nobody, either way) and `abierta` (inside hear
  inside, and the near people outside also hear those inside).
- **Intent** `encender { activa }`, spoken «encender o apagar las burbujas de voz»: who directs here (role, owner, or holding
  the staff) or who rules. First time with no bubbles, the server puts one of 3.5 m where the person stands and saves it.
- **Events**: `dentro { burbuja, etiqueta, modo, aviso }` (to you: you enter, or leave when `burbuja` is empty), `rechazado`,
  `permiso { encender }`. At most `BURBUJAS_MAX = 16` bubbles; a person is in at most one (sitting in a seat inside counts).

## Switch and default

Off by default, zero cost: without `entorno/burbujas.json` there are no bubbles and the relay works as before. A row in the
Features window (`id: "burbujas"`, `apps/plaza/main.ts`) turns it on; the choice is saved in `burbujas.json`.

## How a world enables it (no code)

Put `entorno/burbujas.json` (`numinia-engine/burbujas@1`): `{ activa?, burbujas: [{ id?, x, y?, z, radio?, modo?, etiqueta? }] }`.
It is on unless `"activa": false`; a wrong bubble is left out and the log says why. Real example:
`plantillas/tabletop-rpg-room/entorno/burbujas.json` (a bubble `mesa`, radius 3.2, `aislada`).

## Accessible path

Entering and leaving say a text («{aviso}») with the sound `suave`, so nobody is surprised by silence. The switch is an
intent, reachable by spoken form and by agents.

## Limits

Two different bubbles do not hear each other. Tests: `test/burbujas.test.ts`.
