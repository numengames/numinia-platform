# Choose your avatar before entering (ELE1): a switch of `features/funciones`, a late-loaded chooser

A world can ask «choose your avatar» once, before the first step in. It is the Features switch **«Choose avatar on entering»**
(`funciones.json` key `elegir-avatar`), **off by default**; the QA Range template turns it on. The server enforces nothing (any
person may always pick an avatar): the switch only tells every page whether to show the chooser. Source: `features/funciones/*`
(the switch), `apps/plaza/elegir-avatar.ts` (the chooser, a late chunk), `apps/plaza/elegir-avatar-clave.ts` (the pure rules and the
device's memory), `apps/plaza/avatar.ts` (`tarjetas`, `llevas`, `elegirClave`, the `alConstruir` hook), `apps/plaza/elegir-avatar-otra.ts` (the «ask me again» button, late), `apps/plaza/main.ts:entradaAvatar`.

## Turn it on
Features window → «Features of this world» → «Choose avatar on entering» (whoever may build), or in the world's folder
`entorno/funciones.json`: `{ "schema": "numinia-engine/funciones@1", "elegir-avatar": true }`. Nothing else to configure: the cards are the
world's avatars, the same list as «You» → «Change avatar» (house avatars, then `entorno/avatares.json`). The piece needs the `avatar` feature
(always on in a normal world).

## What a person sees
After the loading screen leaves, if the switch is on **and this device has no choice remembered for this world**, a modal card «Choose your
avatar» opens: one card per avatar (picture, name, licence), the avatar you already wear preselected, one **Enter** button.
- Keyboard: arrows/Home/End move over the cards and select; Tab reaches **Enter**; Esc = Enter with what is selected. A screen reader hears
  the dialog's name and description, and «Selected: …» on each change (`role=status`).
- Nothing is sent until **Enter**: then the usual `avatar.elegir` goes to the server (it decides and keeps it with the identity) and the page
  remembers on this device, per world, that you chose (`localStorage` `numinia.avatar-entrada.<world name>`). A blocked store only means it asks again.
- While it is open the world's keys and touch controls stand still (every one of them already ignores an open `<dialog>`).
- Never shown inside a headset, with fewer than two cards, or when the switch is off. Reduced motion: no fade.
- **Change later:** «You» → «Change avatar» is unchanged. In that panel, while the switch is on and a choice is remembered, the button
  «Ask me to choose again when I enter» forgets the device's memory (QA: do this, reload).

## Cost
Off: one 500 ms check for up to 20 s after the first frame, then nothing; the chooser, its CSS and `avatar-tarjetas` are not fetched.
On: one dynamic `import()` after the first frame, drawn only when due; no per-frame work at any time.

## State, verb, event, card
No new state, verb or event: the switch is state `funciones` entry `elegir-avatar` `{ activa, fija }` and the existing intent `funciones.poner`
(spoken «encender o apagar una función del mundo»); the choice is the existing `avatar.elegir` (spoken «elegir tu avatar»). Agents have no
chooser (an AI's body is the world's); an agent that needs the avatar list reads `avatar` state as before. Nothing is put in the world: no card.

## Tests
`test/elegir-avatar.test.ts` (switch in the list, off by default, the file turns it on, flipping saves it, page rules, device memory),
`test/funciones-*.test.ts` (the list now has seven entries). Browser leg: `tools/e2e-elegir-avatar.mjs` (real server on a world born from the QA Range template, one headless browser).
