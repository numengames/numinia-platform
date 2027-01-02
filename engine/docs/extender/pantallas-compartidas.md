# Shared browsing of a web screen: who operates it

`features/web/control.ts` (server only) and `crearCliente().web` (`features/web/client.ts`). The contract for whoever draws the controls.
The screens themselves: [pantallas-web.md](pantallas-web.md).

## Two modes, per screen

- **Individual** (default): each visitor follows their own links in their own iframe. Nothing is sent.
- **Shared**: everybody sees the address the screen's operator opens. The screen's own address is never rewritten: going back to
  individual, or a restart, shows it again.

Only addresses written through `navegar` travel. What somebody presses inside a page of another site cannot be read by the engine, is not
looked for, and moves only their own view. Operating a screen never gives control of a computer, a tab or a live share.

## Who may

No new permission. Whoever may edit that screen today may share it: `dirigir`; or, when the world lets everyone share, the guest who put
that link, within 30 m of its monitor and with their usual allowance of links. An AI needs `dirigir`, as before.

| Order | Who |
|---|---|
| `compartir(id, true)` | whoever may edit the screen; they become the operator |
| `compartir(id, false)` | the operator, or whoever may take the control |
| `tomar(id)` | whoever may edit the screen and: it is free; or they handed it over and nobody has taken it since; or they rule the world (`mandar`); or they direct and a guest has it |
| `ceder(id, a)` | the operator, to somebody present who may already edit the screen; without `a` it is left free |
| `navegar(id, url)` | the operator |

The server checks again on every order, when roles, identity or the world's setting change, and once a second.

## What clears it

- The operator leaves, loses the right, or changes identity: the screen stays shared on its last address, with no operator.
- The screen is removed (or its monitor): everything is forgotten.
- Its own address is changed with `poner`: the shared address starts from the new one.
- The site of the shared address leaves the allow-list: back to the screen's own address; the operator stays.

An operator is a connection number **and** the identity it had, so a number that is used again inherits nothing. Nothing is saved.

## Addresses

The rule of `poner`: https, on the world's list, 300 bytes. An address with a parameter named like a key or a session (`token`, `sessionid`,
`signature`…) is refused, because everybody would receive it. That goes by the parameter's **name**: it does not detect a secret in the
path or under another name. A panel should say that the whole address is sent to everybody in the world.

## For the page

```ts
web.control(id)      // { compartida, url, serie, operador, nombre, mando }
web.pantallas()      // url, marco and inicio are already the ones to draw; propia = the screen's own address; compartida
web.alCambiar((q) => …) // «control»: read control(id) again; «relevo»: estado.ultimoRelevo; «rechazado»: estado.ultimoRechazo
```

- `mando`: `"mio"` → show address, hand over, leave free, stop sharing; `"puede"` → show «take control»; `"no"` → show only `nombre`.
- With `compartida` false, offer «share» when `estado.puede`, or when the id is in `estado.mias`.
- `operador` is -1 when nobody operates. To hand over, pass the person's connection number; the server refuses who may not.
- An order returns `{ ok }` for the sending only. The answer is the next `control`, or `rechazado`.
- `serie` grows with each navigation. Entering or leaving shared mode and reopening even the same address reset the local frame. Handovers and operator disconnects alone do not. «Reopen just for me» restores the advertised link locally without reading frame contents or browser history, or sending an intent. It is not a step back through another site's history.
- Whoever comes in later receives one `control` per shared screen; a video keeps the instant it was opened (`inicio`).

## Without a panel, and accessible

By keyboard, from the chat: `/web share <id> [no]`, `/web take <id>`, `/web give <id> [name]`, `/web go <id> <address>`
(`compartir`, `tomar`, `ceder`, `ir`). `/web` lists the ids. Agents use the four verbs. `relevo` says each change, text and sound, in the
world's language, to whoever is near the screen and to who gains or loses the control. In VR the panel is still the preview card: it
shows the operator's address, not the page.

Tests: `test/media-34.test.ts`.
