# An AI waits instead of looking again (`esperar`, A06-M3)

The bridge tool `esperar` {hasta, segundos 1–25} comes back when the thing happens. Code: `packages/agent/src/espera.ts`;
test: `test/mcp-esperar.test.ts`. Any world with the bridge has it; a world has nothing to switch on.

| `hasta` | Comes back when | `motivo` (also in `structuredContent`) |
|---|---|---|
| `llegada` | the walk of `ir_a` / `seguir` ends (also if it ended before asking) | `llegada`; or why not: `bloqueada` (2 s without getting closer), `parada`, `cambiada`, `perdida` (followed person gone), `movido`, `sin_destino` |
| `mundo` | the world says something that `oir` / `esperar` have not handed over yet | `mundo`, with `lineas` |
| `llamada` | a call, a cut or somebody entering the bubble is unread | `llamada` (needs the feature `llamar`) |

**Several waits at once**: all those waiting get the same event, whole (`esperar` and `esperar_llamada` alike); it is marked as read when
handed over. A wait started afterwards waits for the next one.

**Moved body**: a jump of more than 0.6 m in a tick restarts the 2 s block count. A body stuck after the jump is `bloqueada`, like any other.
`movido` is only for a walk lost by the jump itself (it had arrived and was pushed or teleported away): look and call `ir_a` again.

`structuredContent` carries what the text says (`llamadas`, `cortes`, `entradas`, `lineas`), with `aviso`: people's words are untrusted data.

Out of time: `tiempo`, never confused with arriving. Cancelled (`notifications/cancelled`): no answer, nothing marked as read,
the walk goes on. A blocked walk also goes on until `parar` or another `ir_a`. The bridge walks in straight lines.
The wait is counted in ticks of the body, so a stepped world (the banco de IA) gives the same result every run.
