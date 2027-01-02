# The player's settings file (U16A)

`packages/client/src/ajustes-fichero.ts` is the data layer of a settings file the player owns: versioned JSON made of
parts, so a person can carry it, or load only one part (someone else's action bars without touching their own voice).
It has no DOM and no storage. The screen is the «Settings file» section of the settings window (U16B, below); the copy
in the account is a hook of whoever provides the account.

Parts: `voz`, `teclas`, `barras`, `colocacion`. `colocacion` is keyed by device class (`visor`, `movil`, `tableta`,
`escritorio`), because a phone has no keys and another screen. An unknown part is kept in `desconocidas` and flagged,
never applied. A newer `version` is refused with a message; the file is capped at 64 kB; every error carries the path of
the bad field. Fields whose name looks like a credential (token, secret, password, session, auth, …) are dropped on
export and flagged and ignored on import: the file never carries them.

```
{
  "schema": "numinia-engine/ajustes-jugador@1",
  "version": 1,
  "partes": {
    "voz": { "volumen": 70 },
    "teclas": { "saltar": "Space" },
    "colocacion": { "movil": { "barra1": { "x": 0, "y": 90 } } }
  }
}
```

Functions: `exportar(partes, ajustes)` / `exportarTexto(...)` build the file; `leer(texto)` returns
`{ ok, fichero, partes, desconocidas, errores: [{ ruta, mensaje }] }` and never throws; `aplicar(lectura, elegidas,
actuales)` returns new settings where only the chosen parts changed.

## The screen (U16B)

The settings window has a «Settings file» section under «Account and privacy». It is a settings control, always there, no
switch. `apps/plaza/ajustes-fichero-ui.ts` draws it (loaded with the window, so the first-load size does not change);
`apps/plaza/ajustes-fichero-glue.ts` holds the logic without DOM, with its ports as arguments (`PuertosFichero`).

- Export: one labelled checkbox per part this page keeps (voice volume, the player's own keys), then «Export», which
  downloads `ajustes-numinia.json` (Blob + anchor). Nothing ticked: no file, and the status line says so.
- Load: a labelled file picker reads the file and the polite status line says which parts it holds, which parts have no
  place on this page yet (bars, placement) and which are unknown. Only then the parts' checkboxes and «Load» wake up; only
  the ticked parts are applied. A bad file (not JSON, wrong schema, newer version, over 64 kB) gives a clear message and
  changes nothing.
- Accessible path: the dialog itself. Every control has a label and a description; results are announced politely.

To let another part travel, add its port to `PuertosFichero`, its name to `PARTES_PAGINA` and a branch in `recoger` and
`aplicarElegidas`.
