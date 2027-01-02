# canasta (basketball arcade)

A basketball arcade machine is a thing of the world: a hoop, a backboard, a post and a ball.
You stand at the throwing line, start a wave (60 s) and shoot balls. Each shot carries what you
chose—where you aimed and how hard you threw—and the **server decides** if the ball goes through
the hoop and how (clean +3, rim/backboard +2). Same verbs on a flat screen, a phone and AR (the
hoop on your real wall). A wave ends after 60 s, on `salir`, when you walk away or disconnect.

On the page: walk up, **Start** (E), hold **Throw** (button or Space) and let go with the bar on the
white mark; arrows aim, Esc leaves. From the AR table, pick **Hoops** and hang it on a wall (the
world needs a free `remoto` hoop). A world without `canasta.json` has no hoops. In VR there is no throwing view yet.

## Verbs

| Intent | Spoken | Description |
|--------|--------|-------------|
| `jugar` | "jugar a la canasta" | Start a 60 s wave at the nearby hoop. `desde: "pared"` or `"lejos"` for remote play (AR, flat screen) on `remoto` hoops. |
| `lanzar` | "lanzar una bola" | Throw a ball: `fuerza` 0–1 (0.65 goes straight), `giro` ±0.5 (lateral aim). `via` says how (raton, teclado, tactil, vr, ar). |
| `salir` | "dejar la canasta" | Leave the wave early; shots so far count. |
| `colocar` | "colocar la canasta" | Put or move a hoop (only who may switch pieces on); saved in `entorno/canasta.json`. |

## Scoring

| Shot | Points |
|------|--------|
| Clean (enters without touching anything) | 3 |
| Rim or backboard (bounces in) | 2 |
| Miss | 0 |

## Determinism

The server uses a seeded hash (`azarDe`) based on the tick, the thrower and the shot number to
compute hand tremor. No `Math.random`, no `Date`. The same throws on the same ticks land on the
same spots—tests pin the trajectory.

## Files

- `feature.ts` — contract (intents, events, state, store)
- `client.ts` — the page's controller; `apps/plaza/canasta.ts` (HUD, AR) and `packages/render/src/piezas/canasta/canasta.ts` (drawing) load with the first hoop
- `oleada.ts` — pure wave rules (trajectory, scoring, text)
- `server.ts` — server part (wave lifecycle, intent handlers)

## Limits

| Constant | Value | Note |
|----------|-------|------|
| OLEADA_S | 60 | wave duration (s) |
| TURNO_INACTIVO_S | 60 | idle timeout (s) |
| LIMPIA | 3 | clean shot points |
| REBOTE | 2 | rim/backboard points |
| FUERZA_IDEAL | 0.65 | strength for a straight shot |
| ALCANCE_M | 120 | who gets the hoop in state |
| CERCA_M | 40 | who sees the shot event |

## Recipe

See `docs/extender/dardos.md` for the darts pattern this follows.
