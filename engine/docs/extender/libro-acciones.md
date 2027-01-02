# The Book's «Actions» page: every action, one short line, draggable to the bar

The Book (key J) has a page «Actions» (`apps/plaza/libro-acciones.ts`, next to «Know-how»). It lists every action this world offers,
each with an icon, its name, its key and ONE short line saying what it does. An entry goes onto a slot of the action bar.

## Where the list comes from

The page's own registry of actions (`ClientRuntime.actions()`, the list the action bar and the help line already read): never a copy.
`libro-acciones-datos.ts` (pure, tested in `test/libro-acciones.test.ts`) turns it into entries:

- one entry per action **id** (the bar, the keys and the agents name an action by its id; two pieces that register the same id, like the
  staff's «soltar» and the floor things' «soltar», are one entry, spoken for by the one that carries the key);
- only actions whose piece is ON: the server's catalog lists the piece and its world switch (`funciones`) is not off;
- the key is the key table's (so a rebound key shows as rebound), else the declaration's own `key`.

## The short line: `description`

Every `api.action({ … })` declares `description`, a getter written with `tx(en, es)` and at most `DESCRIPCION_ACCION_MAX` (70)
characters, one line, in the second person («Dash 6 m the way you head, instantly»). `describe` stays the longer tooltip of the bar chip. An action
without `description` falls back to the first sentence of `describe` (cut to 70), then to its name; `test/libro-acciones.test.ts` runs the
engine's real client parts and fails for any action that lacks one, in either language.

```ts
api.action({ id: "bailar", get label() { return tx("Dance", "Bailar"); }, key: "KeyH",
  get description() { return tx("Dance until you start walking", "Bailas hasta que echas a andar"); }, run: () => { … } });
```

## Putting an action on the bar

Three ways, all ending in `soltarEnHueco(fila, hueco, { tipo: "accion", id })` of the bar's own module (barra-huecos, written by the bar's story; `fila` and `hueco` count from 0):

1. **Mouse**: HTML5 drag. The entry sets `application/x-numinia-accion` = `{"tipo":"accion","id":"<action id>"}`; the bar's slots read it.
2. **Finger or pen**: no HTML5 drag on phones. After a short hold (300 ms, so the list still scrolls) the entry follows the finger; on release the slot
   under it is found by the marks `data-barra-fila` / `data-barra-hueco` on the bar's slot elements and the same function is called.
3. **No drag**: choose the entry, pick a row and a slot number on its page («Put on the bar»), or press a digit key (1…9, 0) on a focused entry.
   The page answers in a status line (a live region).

`libro-acciones-barra.ts` reaches the bar through a literal `import.meta.glob("./barra-huecos.ts")`: the bar loads late and on demand,
and a build without it says «the action bar is not ready» instead of failing.

## Loading

The section lives in the Book's lazy chunk: nothing here is in the first load.
