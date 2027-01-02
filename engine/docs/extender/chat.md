# Chat (`features/chat/`): near and zone text, names, and `/` commands

What it is: text chat for people near you (20 m, with a bubble over the speaker) and for the whole zone, names over
heads, and every line that starts with `/` is a command for the server-side features. All text people write is untrusted:
pages paint it as text, never HTML, and an agent never puts it in its instructions (it goes in a `<material>` block).
Deeper notes on names and on listening from another feature: [chat-nombres-y-oir-a-otra-funcion.md](chat-nombres-y-oir-a-otra-funcion.md).

## Verbs
- `decir` («decir algo a quien está cerca»): up to 200 bytes; one a second, three in a row. At most 4 near lines per
  listener per second (nearest speakers first).
- `decirZona` («decir algo a toda la zona»): one every 5 s, two in a row per person; two a second for the whole zone.
A text starting with `/` is never published: it becomes the server-only event `orden`. `/ayuda` is answered by the chat;
`/roles`, `/ir <nombre>` and `/bloquear <nombre>` exist today; with no listener the person is told nobody handles it.

## Events
`dicho` and `zona` (announced: «{nombre}: {texto}»), `historial` (the last 50 zone lines on entering, low importance),
`aviso` (private answer to you, announced), silent: `nombre` (a name your page draws within 24 m, at most 64) and
the server-only `orden`.

## How a feature adds a command
In its server part: `api.listen("chat", "orden", (m) => { … return true; })`; `m.texto` is the command without the slash.
Return `true` to say it was handled, and answer the person with your own event or `aviso`. Recipe: [../EXTENDER.md](../EXTENDER.md).

## How a world enables it
Always on, no switch and no data file. Limits are the constants at the top of `features/chat/feature.ts`
(`TEXTO_MAX`, `CERCA_M`, `NOMBRES_M`, `HISTORIAL_MAX`, `BOCADILLO_MS` = 6 s).

## Accessible path
Typing works with the keyboard (typing never moves the avatar), in a headset and on a phone. Every line is announced as
text with a soft sound, so a screen reader or an agent receives it without seeing the bubble. Commands are reachable by
the same text box and, for agents, through the `decir` verb.

## Limits
Rates and caps above bound what each page receives; the zone channel is deliberately slow so a crowd cannot flood.
