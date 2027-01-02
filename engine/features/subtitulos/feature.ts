// subtitulos — declaration (V13 slice 2: the notice to the speaker). A person who turns on «Subtítulos de voz» (a device setting,
// off by default) tells the server so; the server, which already decides who hears whom (the cap of 8, bubbles, silence,
// stage), counts the people with captions on that were sent each voice, and tells the SPEAKER, and only them, that someone
// reads their words: a spoken notice («Alguien cerca lee subtítulos de tu voz») and the «CC» badge beside the microphone.
// R-1: nobody has to write code; the piece costs nothing while nobody has captions on (no list, no tick work). What is
// never kept: who reads whom (only a count of the last two seconds, in memory, never sent to the speaker as names).
// Recipe: docs/extender/subtitulos-aviso.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** Ticks (20 per second) between two looks at who is being read. */
export const MIRAR_CADA_TICKS = 10;
/** The notice is spoken again only after this many ticks (10 s) without any reader, so a pause does not repeat it. */
export const OLVIDO_TICKS = 200;

export const subtitulos = defineFeature({
  id: "subtitulos",
  entrada: { via: "menu", donde: "Settings (O) › Accessibility › Voice captions" },
  encendido: "fija", encendidoMotivo: "an accessibility notice that must not be switched off",
  version: 1,
  level: "base",
  describe: "Aviso al que habla de que alguien lee sus palabras en subtítulos. Quien enciende «Subtítulos de voz» (ajuste del aparato, apagado por defecto) se lo dice al servidor; el servidor ya decide quién oye a quién y cuenta, de las voces que manda, cuántos oyentes con subtítulos las reciben. Solo a quien habla le avisa («Alguien cerca lee subtítulos de tu voz») y la página enciende la insignia CC junto al micrófono. No se guarda quién lee a quién y no cuesta nada mientras nadie tenga subtítulos puestos.",
  intents: {
    leer: { describe: "Decir si esta persona lee subtítulos de las voces que oye (si = true/false). Solo es una marca: el servidor no guarda nada de la persona y la apaga al desconectar.", spoken: "decir que leo subtítulos de voz", fields: explica({ si: { kind: "bool" } }, { si: "true = lees subtítulos de voz, false = no" }), rate: { perSecond: 2, burst: 6 } },
  },
  events: {
    listo: { describe: "A ti solo, al entrar: el servidor ya puede oír si lees subtítulos (la página repite entonces su ajuste, porque una reconexión empieza sin marca).", fields: {}, announce: "silent" },
    leen: { describe: "A quien habla, solo a él: alguien que oye tu voz tiene los subtítulos puestos (n = cuántos en los últimos dos segundos, como mucho 255). Se dice una vez; no se repite hasta pasados 10 s sin lectores.", fields: { n: { kind: "int", min: 1, max: 255 } }, announce: { text: "Alguien cerca lee subtítulos de tu voz.", sound: "suave", importance: 1 } },
    dejanDeLeer: { describe: "A quien hablaba, solo a él: hace 10 s que nadie lee subtítulos de tu voz (la insignia CC se apaga).", fields: {}, announce: "silent" },
  },
});
