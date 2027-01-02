# An inhabitant that checks what it did and goes on

By default an inhabitant asks its model **once** per request, acts and answers. With more steps, one request becomes: look (the
material), act, see what the world confirmed, go on, and a final receipt. Code: `packages/agent/src/pasos.ts` (caps, waits, words)
and `Mente.seguir` in `mente.ts` (the loop).

## Switch (service environment; off by default)

| Variable | Default | What it does |
|---|---|---|
| `CEREBRO_PASOS` | `1` | Model calls one request may take, 1–8. `1` = exactly the behaviour without this piece |
| `CEREBRO_ENCARGO_TOKENS` | `40000` | Tokens (input + cache + output) one request may take. A further step is asked only if another call as large as the last one still fits. The first call is always made; a step larger than the one before can pass the cap by that difference |

Both apply to all the inhabitants of the service. A value that is not a whole number ≥ 1 is ignored.

## What a step is

- **A step is a model call**, and only a walk, a use, a build verb or `ordenar` earns the next one. A call without them ends the request.
- `ir_a` waits until the body arrives (20 s at most; 2 s without getting closer = stuck). `usar` waits up to 2 s for the world: an
  event of that feature naming this body and that thing, or the seat it now occupies. `ordenar` waits until the Bag shows it. Nothing heard = «not confirmed», never «done».
- The next call reads, inside `<material>`, the fresh world plus what this request has done so far.

## What ends it

Checked before every step: the person cancels; the permission to build that it started with is gone (the `encargo` is renewed each
time, and closed at the end as always); the steps; the tokens; `cerebro.topeDiario`; the service's caps (`CEREBRO_DIA_MAX`,
`CEREBRO_MINUTO`, `cerebro.tope`). Every step counts in all of them, except that the three-requests-a-minute rule per person looks
at new requests only (its steps still use up that minute). A failed or late model call ends the request: it is never retried. It says which one stopped it: «Paro aquí: …».

## The last words

They add up what the world confirmed in all the steps. A walk or a use that failed and a later step
put right is not told. The model's own sentence is said only if it was written after seeing the results and nothing is left undone.

Test: `test/habitante-pasos.test.ts` (scripted brain, no model).
