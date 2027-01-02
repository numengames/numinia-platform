# El oído de una IA (consola, historia 4): `--oido-cmd` en el puente MCP

Una IA que entra por el puente (`tools/mcp-mundo.ts`) ya se hacía oír (`hablar`, ver `voz-de-una-ia.md`). Esta pieza es su gemela para **oír**: convierte el clip de
voz de una persona en texto, **en la máquina del dueño del cerebro** (nunca en el navegador, nunca en un servicio de fuera). El texto vuelve a la persona
(«Te ha entendido: …») y es lo que la IA recibe como si lo hubiera escrito.

## Lo que hace el puente

- `--oido-cmd "<comando>"` (o `AGENTE_OIDO_CMD`) en `tools/mcp-mundo.ts`: un programa **del dueño**, lanzado por la shell, que lee el clip por **stdin** como PCM crudo
  **s16le, 16 kHz, mono** y escribe por **stdout** el texto (UTF-8; una o varias líneas). No se instala nada ni se añade ninguna dependencia.
- La orden hereda solo PATH, HOME, LANG, TMPDIR, TEMP, TMP, SystemRoot, `OIDO_MODELO`, `OIDO_HILOS`, `OIDO_IDIOMA` y `HF_HOME`: ni claves ni tokens. Cualquier otro ajuste va en la propia orden.
- El texto se deja en **una línea de texto llano** de **como mucho 190 bytes** (el tope de una llamada; si se pasa se corta en una palabra y termina en «…», nunca
  a mitad de carácter): sin etiquetas, sin marcas de formato, sin caracteres de control y sin `/` al principio (una línea de chat que empieza por `/` es una orden).
  Es texto de una persona: no es de fiar (STD-050).
- **«no he oído nada»**: un clip vacío o en silencio (ninguna ventana de 20 ms por encima de ≈ −50 dBFS) ni siquiera arranca el programa (los motores se inventan palabras con el
  silencio); también si el programa escribe un texto vacío.
- Un clip dura como mucho **20 s** (`OIDO_MAX_S`); el programa tiene **30 s** (`OIDO_CMD_TIMEOUT_MS`) y puede escribir como mucho 64 kB. Si falla (código ≠ 0, no
  arranca, se cuelga, se desboca) la respuesta es un error en texto que dice qué cambiar, nunca un cuelgue.
- **Privacidad**: el audio no va en la línea de comandos, ni en ficheros, ni en el log; vive en memoria hasta que el programa contesta y se descarta. El log dice **dónde** está
  el oído («con oído (--oido-cmd)» o «(AGENTE_OIDO_CMD)»), nunca el comando ni lo transcrito; si el oído falla, el log del puente (el del dueño) dice «el oído falló: <motivo>» —
  lo que el programa se queja, que dice qué cambiar— y la **persona** solo ve «el oído falló», sin el motivo (no se le cuentan a un visitante las tripas de la máquina del dueño).
- **Quién hace qué** (una sola historia con `consola-ia.md`): la **página** graba con R y manda el clip (µ-law 16 kHz, mensaje tipo 18) solo a la IA de la burbuja; el **servidor** lo
  reenvía a esa conexión y a ninguna otra; el **puente** (`PuenteMundo.alVozIA`) junta las piezas y pasa el clip por **`oirClip`**, el único camino; **`--oido-cmd`** es el oído que
  ese camino llama; la persona recibe en su tira «Te ha entendido: …» (o «no te he entendido», «el oído falló», «esta IA todavía no tiene oído») y el cerebro recibe las
  palabras como una llamada con modo `voz`. `oirClip`: sin oído → «sin oído»; clip sin voz (silencio) → «no entendí», **sin llamar al oído**; palabras → texto limpio; texto
  vacío (o «no he oído nada») → «no entendí»; el oído lanza → «fallo» (con el motivo para el log).
- Contrato (`packages/agent/src/oido-ia.ts`, sin `node:`): `export type Oido = (pcm: Int16Array) => Promise<string>` (nombre canónico; `OidoSTT` es un alias); `PuenteMundo` lo
  recibe en la opción `oido` y expone `transcribir(pcm) → { texto } | { error }` (nunca lanza; silencio → `{ texto: "no he oído nada" }`; sin oído, el error dice cómo arrancarlo),
  que usa la misma lógica (`oirPcm`) que los clips de la consola. El lanzador con `node:child_process` es `tools/oido-cmd.ts` (`oidoDeComando`).
- Pruebas: `test/oido-cmd.test.ts` (programa falso: stdin byte a byte, silencio, limpieza y tope de bytes, error, timeout, salida desbocada, `transcribir`, el lanzador real),
  `test/voz-ia.test.ts` (el clip de punta a punta con un oído de prueba) y, **con whisper de verdad**, la pierna `tools/e2e-piernas/consola-ia-oido-real.mjs` (ver abajo).

## Receta: whisper local (`tools/oido-whisper.py`)

Un ejemplo listo: lee el clip de stdin, lo transcribe con **faster-whisper** (CPU, `int8`, modelo `small`, idioma detectado del audio, filtro de silencio) y escribe el texto.

| Pieza | Licencia | Notas |
|---|---|---|
| `faster-whisper` 1.2.1 (paquete Python) | MIT | usa `ctranslate2` 4.8.3 (MIT), `av` (BSD-3-Clause), `onnxruntime` (MIT), `numpy`, `tokenizers` |
| modelo `Systran/faster-whisper-small` | MIT (etiqueta del repositorio) | conversión del `openai/whisper-small`, cuyo repositorio se etiqueta Apache-2.0; ambas libres |

La dependencia Python **no** se añade al repositorio ni a `package.json`: es del dueño, en su Python. El modelo se baja **la primera vez que se ejecuta el programa**
(unos 460 MB para `small`; nunca al arrancar el motor ni al importarlo), a la caché de Hugging Face de quien lo ejecuta.

```sh
python3 -m venv ~/oido && ~/oido/bin/pip install faster-whisper      # o el Python donde ya lo tengas
# comprobar a mano (un clip s16le 16 kHz mono; p. ej. exportado con ffmpeg -i frase.wav -f s16le -ar 16000 -ac 1 frase.pcm)
~/oido/bin/python tools/oido-whisper.py < frase.pcm
# arrancar el puente con oído (y con voz, si la tiene)
node tools/mcp-mundo.ts --oido-cmd "$HOME/oido/bin/python tools/oido-whisper.py"      # o AGENTE_OIDO_CMD=…
```

Ajustes del script (variables del propio programa, no del motor): `OIDO_MODELO` (por defecto `small`; `base` o `tiny` si la CPU es floja; o una carpeta con un modelo ya bajado),
`OIDO_HILOS` (4), `OIDO_IDIOMA` (por defecto se detecta; p. ej. `es` para forzarlo). Sin `faster-whisper`, o sin red la primera vez, el programa sale con un mensaje que dice qué hacer.

**Medido** (2026-12-11, CPU de sobremesa de 32 hilos con la carga habitual del equipo, un solo clip, modelo `small` ya en caché, `tools/oido-whisper.py` lanzado por `oidoDeComando`):
frase de 3,6 s hablada con Piper en castellano → «o la usa puedes abrir la puerta del almacén y trarme el mapa.» en 4,5–4,7 s (arranque del modelo incluido: el programa
carga el modelo en cada clip); frase de 3,3 s en inglés → «Hello, can you open the warehouse door and bring me the map?» en 4,1 s; silencio → «no he oído nada» en 0 ms.
Si se quiere bajar el arranque, un programa propio con el modelo ya cargado (un servidor local) cabe igual detrás de `--oido-cmd`: el contrato es solo stdin → stdout.

## Fuera de esta pieza

El clip que sube la página y el mensaje que lo lleva solo a la IA (historia 3, ya dentro: `consola-ia.md`), el modo conversación (historia 5) y el aviso de privacidad de la
primera vez (historia 3, hecho). Tampoco hay todavía un límite de llamadas por voz: en local no hay tope; si hay un valor por defecto publicado irá a `limits.json`.

## Probarlo de punta a punta con whisper de verdad (integración A)

`node tools/e2e-piernas/consola-ia-oido-real.mjs` (lenta, ~25 s con el modelo ya bajado; puertos 8793/5293): sin ningún oído de mentira, una página real graba con **R**, **R** envía
y el puente arranca `--oido-cmd "python3 tools/oido-whisper.py"`. La voz es una frase sintetizada con Piper y servida como micrófono falso del navegador (`E2E_OIDO_WAV` pone
otra). Comprueba que la tira enseña «Te ha entendido: «…»» con al menos dos de las palabras *puerta / almacén / mapa*, que el cerebro recibe la misma llamada por voz y que el log del
puente dice dónde está el oído y nunca lo dicho. Imprime el tiempo del turno (R para enviar → palabras en la tira). Variables: `E2E_OIDO_PYTHON` (Python con faster-whisper),
`E2E_OIDO_WAV`, `E2E_OIDO_TURNO_S`, `PIPER_BIN`, `PIPER_VOZ`, `FFMPEG_BIN`.

### La conversación con el oído de verdad (integración B)

`node tools/e2e-piernas/consola-ia-conversacion-real.mjs` (lenta, ~50 s; puertos 8793/5293): la conversación por turnos de la historia 5 con **whisper de verdad** y sin oído de mentira.
El micrófono falso lee un solo wav con dos frases de Piper (*«Puedes abrir la puerta del almacén y traerme el mapa.»* y *«Dime qué ves junto a la fuente de la plaza.»*) separadas por 30 s
de silencio (`E2E_CONV_HUECO_S`). La prueba pulsa «Conversación», habla la frase A y calla: `escuchando → grabando → enviando → pensando`, la tira enseña «Te ha entendido: «…»» con al menos
dos de sus palabras, el cerebro recibe la misma llamada por voz y contesta con `hablar` (`hablando → escuchando`); segundo turno con la frase B (otro clip al mismo oído, mismo micrófono, abierto una sola vez);
una respuesta larga se corta a media voz con «Cortar» (el puente dice «te cortó a los 1,9 s de 6,2 s», el buzón «Te han cortado») y «Terminar conversación» cierra el micrófono.
**Medido** (2026-12-11, CPU de sobremesa con la carga habitual, modelo `small` en caché, un programa de oído **nuevo por clip**): de «enviando» a las palabras en la tira, **5,0–7,1 s por turno**
(turno 1: 6,1 / 7,1 s; turno 2: 4,5 / 5,0 s en dos ejecuciones). Casi todo es arrancar y cargar el modelo en cada clip. Para una conversación, 5–7 s de silencio entre que callas y que la IA «piensa» se nota:
**no se arregla aquí** (el contrato es «un programa por clip»); la pieza que lo bajaría es un **servidor de oído** con el modelo ya cargado, detrás del mismo `--oido-cmd` (un cliente delgado que habla con él
y devuelve el texto): solo cambia el programa, no la consola ni el puente.
