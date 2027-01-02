# Private world (MOTOR_PRIVADO): only its community enters

A world is public or private. A private world lets in only the people of its community: whoever arrives with numinia.com's
world pass carrying `enter-worlds`, and whoever holds a role with `enter-worlds` in the world itself. A visitor without either
reads one line and is taken out at once. Pure setting `packages/server/src/privado.ts:leerPrivado`; the gate is the one of
«members only» in `packages/server/src/roles-mundo.ts` (`onIdentify`), always on in a private world.

## Turning it on
- `MOTOR_PRIVADO=si` (or `sí`) in the world's environment, read at start. Unset, empty or `no` = public, as before.
- It needs numinia.com's passes (`MOTOR_PASE_CLAVE`, `MOTOR_PASE_MUNDO`; see `deploy/README.md`): without them nobody of the
  community could come in, so the start is refused with what to fix. Any other value is refused too: a typo never leaves a
  private world open (fail closed).
- `startServer({ privado: true })` does the same for tests and embedders; `privado` undefined reads the environment.

## What people see
- A visitor (no pass, a refused pass, or a pass without `enter-worlds`): «Este mundo es privado: solo entra la gente de su
  comunidad. Entra desde numinia.com con tu cuenta.», then the connection closes.
- Inside, `/solo-miembros no` answers that the world is private from where it is hosted and is changed there (numinia.com,
  the world's management, «Quién entra»), never from the chat: not even an owner opens it.
- `roles.privado` is true; `roles.soloMiembros` reads true too, so everything that asks «members only» treats it alike.
- An organization's AI and the world's own inhabitants (`ia-…`) are not visitors: they keep their own doors.

## Who decides
numinia.com keeps whether a world is private (the till's `world_placements.private`) and hands no pass to anyone outside its
community; the engine only enforces it at the door. Changing the setting means starting the world again with the new value.

## QA
Step `privado` of the QA judge «qa-juez-mundo» (`packages/server/src/qa-pruebas.json`). Tests: `test/privado.test.ts`.
