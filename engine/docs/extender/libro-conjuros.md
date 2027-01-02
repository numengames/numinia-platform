# The Book's «Spells» page: the kit's abilities, draggable to the bar

The Book (key J) has a page «Spells» (`apps/plaza/libro-conjuros.ts`, next to «Actions»). It lists the abilities this world's fighting kit gives (1, 2 and 3: today
Corte Breve, Incisión Semántica, Discontinuidad), each with its icon, one short line and a line of facts (damage · cooldown · cost or Charge given), and puts one on a
slot of the action bar the same three ways an action goes (see `libro-acciones.md`): drag, finger drag after a short hold, or choose a slot number on its page.

## An ability is an action

`features/lucha/client.ts` registers each ability as an action of its own: `habilidad-1`, `habilidad-2`, `habilidad-3` (kit order; helpers `idDeHabilidad`,
`claveDeId`, `esIdDeHabilidad` in `features/lucha/habilidades.ts`). So everything an action can do, an ability does: any slot of the bar holds it, the slot's number
casts it, the cooldown (`restante`) shades the slot, `disponible` is false until the page hears of fighting. It only ASKS (`lucha.habilidad`); the server still
decides reach, cooldown, cost and damage. A refusal on the page's side (still cooling, no creature near) is said in the notices, a cooling one at most once a second.

- «Actions» (`construirAcciones`) leaves the abilities out; «Spells» (`construirConjuros`, `libro-conjuros-datos.ts`, pure, tested in `test/libro-conjuros.test.ts`)
  lists only them. Both read the page's own registry and the server's catalog: a world without the `lucha` piece (not in the catalog, or its switch off) has an empty page
  that says so.
- The two pages are one component, `crearSeccionDeLista(config)` in `libro-acciones.ts`: a new page of things that go onto the bar is a config (id, title, list, words).

## The bar and the loose buttons

- Default bar (a person who never touched it): in a world with fighting the three abilities take slots 1–3 (`porDefecto` in `barra-huecos.ts`), so keys 1–3 cast them as before;
  in a world without, the default bar is unchanged. A saved bar is never rewritten: drag the abilities from «Spells».
- The three loose buttons under the Objetivo frame (`#habilidades`) and their digit handler are off: `montarCombate({ sueltas: () => false })` in `main.ts`. Passing
  `() => true` brings them back (the code is still there; the page keeps saying the server's refusals either way).

## Other lines of the same story

- «Throw» (id `lanzar`, Spanish «Tirar») is on «Actions» with its line; it throws what you hold.
- The seat's «Stand up» is now id `levantarse` and the companion «Lift a companion» keeps `levantar` (two pieces had the same id and the Book showed one).
  A saved bar slot that held `levantar` now holds the lift.

## Loading

The page lives in the Book's lazy chunk: nothing here is in the first load (the three ability actions are a few hundred bytes of the lucha client part).
