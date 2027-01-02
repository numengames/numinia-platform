# Walking by swinging the arms

The third way to walk with tracked hands, besides «Point» (pinch and hold the arm out) and «Row». Setting **Controls › Walking with hands in VR › Swing arms** (`controles.gestoAndarVR = brazos`, VR only; the default stays «apuntar», nothing changes for anyone who does not ask).

| What you do | What happens | Where |
|---|---|---|
| Swing BOTH arms a little, as when walking (about 6 cm to and fro already counts) | You walk where the head looks; the bigger and quicker the swing, the faster, up to the stick's walking pace (`BRAZOS_RITMO` 0.7 of the push, never the run) | `packages/render/src/andar-brazos.ts`, `vr.ts` |
| Stop swinging | You stop within about 0.8 s | same |
| One hand alone, a pinch, a held thing, the watch's hand, a panel open, a stick pushed | No walking | `manos.brazos()` leaves out pinching/busy hands; `vr.ts` |

Pure maths (`crearAndarBrazos`): each wrist is read **relative to the head**, its speed over the last ~100 ms (jitter and a repeated pose read as 0), filtered over ~0.25 s so the arm's turn-around does not cut the step; the slower hand counts (`BRAZOS_MIN_MS` 0.2 → 0, `BRAZOS_TOPE_MS` 0.8 → full). A joint that jumps (> 4 m/s) or a stalled frame starts over.

**Effort** (`crearMedidorEsfuerzo`): over a stretch of walking it adds the metres each hand travelled, the time the wrist was above the chest line and the metres walked, so the two gestures can be compared with numbers. `test/andar-brazos.test.ts` runs it on a synthetic walk: with «Point» the arm is up ~100 % of the time and barely moves; with «Swing» it is up 0 % and the hands travel more. That is a model, not a measurement of anyone; what a person feels is theirs to say in the QA aventura.

Not measured on a headset: all the numbers above are a first pass to adjust on a Quest. Hypotheses, not facts: the swing could be read as a jump with the hands (the jump needs 1.8 m/s on both wrists at once, rising together; a to-and-fro walk stays under it, tested), and a person who swings quickly could outrun the pace they want (the pace is capped at the walking pace).

QA: aventura «Andar con los brazos» (key `vr-andar-brazos`, judge `qa-juez-mando`). Tests: `test/andar-brazos.test.ts`, `test/vr-remo.test.ts` (setting and wiring).
