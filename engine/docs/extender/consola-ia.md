# La consola de la IA en la burbuja (consola-ia, historias 1 a 5 y 7: la barra visible, escuchar, grabar, el oído, conversar y cortar, y su misión de QA)

Al entrar en la burbuja de una IA (el servidor dice `entras` solo a quien entra), la página enseña una **barra no modal**: el juego sigue, se puede andar con
ella puesta. Se va sola al `sales`. Es una serie (el móvil y la VR llegan en historias siguientes); la historia 1 no tiene voz, la 2 añade *Escuchar*, la 3 *Grabar*, la 5 la *Conversación* manos libres y *Cortar*.

## Qué enseña
- **El nombre** de la IA (sin la marca « · IA») y una **luz** de lo que hace su cerebro: *Dormida* · *Pensando…* (le han llamado y aún no ha contestado) ·
  *Atenta* (ha usado sus herramientas de escucha hace menos de 90 s) · *Sin escuchar*. Sale de la ficha pública (`estado`, `pensando`, `atenta`).
- **El modelo**: el nombre que declara su puente (`Modelo: claude-sonnet-5`); si no declara ninguno, la clase de tamaño de siempre («Modelo grande»); si
  ni eso se sabe, nada.
- **La tira de las 3 últimas vueltas**: «Tú: …» (lo que le has escrito desde la burbuja) y «<IA>: …» (lo que ella dice cerca o a la zona mientras estás
  dentro). Salir de la burbuja olvida las vueltas.
- **Botones**: *Conversación* (historia 5; encendida pasa a *Terminar conversación*), *Grabar* (historia 3; mientras graba pasa a *Enviar* y aparece *Cancelar*), *Escuchar* (historia 2, solo cuando hay algo que repetir),
  *Escribir* (con su tecla), *Cortar* (historia 5, solo cuando hay algo que cortar: su voz suena o está pensando) y *Cerrar* (la esconde hasta que vuelvas a entrar). No se publican teclas muertas.

## Escribir: un solo camino
*Escribir* no tiene reglas propias: llama a `llamarIA.hablar(ia)` (`apps/plaza/llamar-ia.ts`), es decir la misma caja de «Hablar con ella», con su aviso de
primera vez, sus 190 bytes y los límites del servidor (`features/llamar`). Lo que se envía por ahí aparece en la tira (`llamarIA.alEnviar`).
- Acción del Keymap `ia-escribir` (`apps/plaza/teclas.ts`, grupo Social, reasignable en Ajustes › Controles). **Sin tecla propia por defecto**: mientras la
  barra está puesta y la IA admite llamadas por botón, **Enter** (la tecla del chat) escribe a la IA; **Mayús+Enter**, «/» y el botón del chat siguen
  abriendo el chat normal. Si eliges una tecla para `ia-escribir`, esa escribe a la IA y Enter vuelve a ser solo el chat.
- Nunca se captura mientras se escribe en una caja, con un panel abierto o con un botón con el foco (Enter lo pulsaría).
- R es *Grabar* desde la historia 3 (abajo).

## Escuchar (historia 2): oír otra vez lo último que dijo en voz alta
Una IA con motor de voz (`tools/mcp-mundo.ts --voz-cmd`, verbo `hablar`) manda su voz como tramas µ-law de 20 ms (codec 2) a quien está cerca. Mientras estás
dentro de su burbuja, la página **guarda en memoria la última respuesta** de esa IA y *Escuchar* la repite. No viaja nada, no se escribe nada a disco y el
micrófono no se abre.
- **Qué se guarda** (`apps/plaza/consola-ia-oido.ts`, puro, con tests): solo la voz µ-law de una IA cuya burbuja pisas (`entras` la abre, `sales` la olvida),
  nunca una voz de escenario ni otro códec; **una respuesta por IA**, la última; como mucho **30 s** (1500 tramas, ≈ 480 kB) por IA, el resto de una
  respuesta más larga no se guarda (el puente ya corta a 20 s por llamada).
- **Dónde acaba una respuesta**: sin tramas durante **0,8 s** (`FIN_MS`) la voz se calla (la luz vuelve y *Escuchar* aparece); sin tramas durante **4 s**
  (`NUEVA_MS`) la siguiente trama empieza una respuesta **nueva** y tira la anterior. Dos `hablar` con menos de 4 s entre ellos cuentan como una sola respuesta.
  Los dos umbrales existen porque una página cargada se para (medido: huecos de 0,7 a 2,6 s dentro de una respuesta, y de 5 s en una página recién abierta): un
  solo umbral corto partía la respuesta y repetía solo la cola.
- **Cómo suena**: `voz.repetir` (`apps/plaza/voz.ts`) decodifica las tramas guardadas a un buffer y lo reproduce con **su propia ganancia por el bus «voz-gente»**: el
  deslizador de voces y el silencio general valen, no tiene paneo (es la voz de su consola, no de su boca), el resto del sonido baja mientras suena (*duck*).
  Una sola repetición a la vez; si la IA vuelve a hablar en directo, la repetición se corta y manda la voz en directo.
- **La luz** de la barra pasa a *Hablando* mientras suena su voz, en directo o repetida (`luzDe(ficha, hablando)`).
- **Interruptor**: *Escuchar* con la repetición sonando se llama *Parar* y la corta; la misma tecla alterna. Salir de la burbuja (o cerrar su consola) también la corta.
- **Dos sitios, un verbo**: el botón de la barra y un chip en la barra de acciones (`#acciones`), con la tecla puesta. Solo existen mientras haya una respuesta
  que repetir o sonando: ni botón ni tecla muertos. La tecla sin nada que repetir lo dice a la región de estado («… aún no ha hablado en voz alta…») y no hace más.
- **Tecla**: acción del Keymap `ia-escuchar` (grupo Social), por defecto **L** (historia 8; «lanzar» pasó a `;`), reasignable en Ajustes › Controles; F1 y los botones enseñan la que esté en vigor. Se
  captura antes que el resto, con las mismas guardas que Enter (nada mientras se escribe en una caja, con un panel abierto, ni con Ctrl/Meta/Alt). A diferencia de
  Enter sí actúa con un botón con el foco (una letra no pulsa nada).
- **Accesible**: empieza y termina se anuncian («Repitiendo la última respuesta de Hermes.» / «Fin de la repetición.»); botones HTML con `aria-keyshortcuts`; la
  ruta de agente es el mismo audio por su puente, no hace falta repetirlo (la IA ya lee su propio texto).
- **Peso**: sigue en el trozo cargado con la primera burbuja; la página principal solo gana el gancho `voz.alTrama`/`voz.repetir` (+0,6 kB br).

## Grabar (historia 3): un mensaje de voz solo para esta IA
Dentro de la burbuja de una IA, **R graba y R vuelve a pulsarse para parar y enviar** (un interruptor, como el micrófono de proximidad en modo alternar); **Esc cancela
sin enviar**. Máximo **20 s** (`VOZIA_CLIP_S`): al llegar al tope se envía solo. El clip llega **solo a la IA de esa burbuja**: ni al vecino que está en la misma burbuja, ni
a nadie cercano, no se retransmite y el servidor no lo guarda ni lo decodifica.
- **Tecla**: acción del Keymap `ia-grabar` (grupo Social), por defecto **R**, reasignable en Ajustes › Controles. R solo hace algo con la consola puesta y no con un
  panel abierto; con el constructor abierto R sigue siendo «girar». Botón *Grabar*/*Enviar* en la barra, chip en `#acciones` (con la tecla) y botón *Cancelar*, todo HTML con
  `aria-keyshortcuts`. Un agente no graba (no tiene voz que mandar): su camino es escribir (`llamar`), y la pieza no declara verbo de agente nuevo.
- **Captura** (`apps/plaza/voz.ts`, `grabarClip`): el micrófono se abre **solo mientras graba** y se cierra al parar, cancelar o salir de la burbuja (todas las pistas
  terminan). Comparte captura con la voz de proximidad (V): nunca dos micrófonos; mientras graba un clip no se manda voz de proximidad si no la tenías encendida. Cada
  trama de 20 ms sale como µ-law 16 kHz; los segundos se cuentan por los bytes (÷ 16 000), no por el reloj. Permiso denegado o sin micrófono: una línea clara
  («Sin permiso para el micrófono: dalo en el candado de la barra de direcciones»). La marca roja de «tu micrófono está encendido» también sale al grabar («Grabando un
  mensaje para la IA»).
- **Aviso de la primera vez** (provisional, `REVISAR-CON-ABOGADOS`, es/en en `consola-ia-es.ts`/`-en.ts`): antes de abrir el micrófono la consola pide un sí: «Tu voz se envía
  solo a esta IA y se transcribe en el ordenador de su dueño. El audio no se guarda… El texto sí lo lee su cerebro». Se recuerda en `localStorage`
  (`numinia.consola-ia.aviso-voz`, clave propia, distinta de la de «Hablar con ella»). *Ahora no* o Esc lo cierran sin abrir nada.
- **Cable** (cambio de formato **aditivo**: tipo de mensaje nuevo, `MSG.VOZ_IA = 18`, `packages/net/src/voz-ia.ts`): la subida es `[18, flags, ia u16, µ-law…]` en piezas de
  ≤ 960 bytes (INICIO en la primera, FIN en la última); la bajada a la IA lleva *quién* en vez de *para quién*; la IA contesta con una **línea**
  (`[18, 0x40|código, quién u16, texto]`: 0 entendido, 1 sin oído, 2 no entendí, 3 fallo) y el mundo rechaza con códigos 16–19 (fuera de la burbuja, demasiado largo, desordenado,
  voz apagada) que la página dice en su idioma. El texto de la línea es palabra de la IA: se muestra con `textContent`, nunca se obedece (STD-050).
- **Servidor** (`Instance.vozIA`, la burbuja le dice quién está en la de quién con `api.vozIA`): acepta el clip solo si quien lo manda **está dentro de la burbuja de esa IA**
  (lo decide el registro de la burbuja, no la página), solo a una IA, y se lo da a **su conexión y a ninguna otra**. Si sales a mitad, lo que sigue no se entrega.
  Tope de bytes por clip (`VOZIA_CLIP_MAX` = 320 000 B = 20 s de µ-law a 16 kHz). **Sin tope de ritmo en local**: no hay cifras nuevas en `limits.json`.
  Con `sinVoz` (mundo con la voz apagada) rechaza con motivo. Solo viven contadores (`vozIAStats`) y, mientras pasa un clip, un contador de bytes.
- **Puente** (`packages/agent/src/oido-ia.ts`, sin `node:`; recibe el clip el servidor y lo oye el puente, **un solo camino**): `PuenteMundo` acepta `oido?: Oido` (`(pcm: Int16Array) => Promise<string>`,
  PCM mono 16 kHz, hasta 20 s; `OidoSTT` es solo un alias del mismo tipo) que pone quien construye el puente: `tools/mcp-mundo.ts --oido-cmd "<comando>"` (o `AGENTE_OIDO_CMD`) lo
  construye con `tools/oido-cmd.ts` (receta con whisper en `oido-de-una-ia.md`), porque la voz a texto es un programa de la máquina del dueño (nunca la del navegador ni la del servidor).
  Cada clip pasa por `oirClip`: **sin gancho** el puente contesta «esta IA todavía no tiene oído» y no entrega nada; **un clip en silencio** no arranca el programa y se contesta «no
  te he entendido»; **con gancho** contesta «Te ha entendido: …» a la persona (texto limpio: una línea, sin etiquetas ni marcas, sin «/» inicial, ≤ 190 bytes) y entrega las palabras
  al cerebro como una llamada con modo `voz` (el mismo buzón que «Hablar con ella» y `/nombre`: `llamadas`, `esperar_llamada`). Si el programa falla, la persona ve solo «el oído
  falló» (el motivo, que dice qué cambiar, es del dueño: va al **log del puente**, nunca a la pantalla de la persona, y nunca lleva el audio ni las palabras). El audio vive en memoria
  mientras llega y mientras el oído lo lee; no se escribe en ningún sitio. Quien quiera la transcripción sin pasar por el mundo llama a `PuenteMundo.transcribir(pcm)`, que usa la
  misma lógica (`oirPcm`).
- **Interruptor**: sin interruptor propio, por lo mismo que el resto de la consola (cara cliente de `burbuja`+`llamar`+`ia`; el tipo 18 solo se acepta si la burbuja
  declaró quién está dentro; sin burbujas todo clip se rechaza).
- **Peso**: la consola sigue en su trozo; la página principal solo gana `grabarClip` y los ganchos del cliente: **+0,65 kB br** (627 830 → 628 477 B; tope 650 000, margen 21,5 kB br).

## Conversación (historia 5): manos libres, por turnos
*Conversación* (`ia-conversar`) abre el micrófono y deja de hacer falta tocar nada: hablas, callas, tu turno se envía a la IA como un clip de la historia 3, su oído lo pasa a
palabras, su cerebro contesta (texto y voz) y, **cuando termina su voz, el micrófono vuelve a escucharte**. Es un interruptor: el mismo botón/tecla/chip la termina.
- **Estados** (`data-conv` en la consola y una línea con `aria-live`): *escuchando* → *grabando* (te oigo) → *enviando* → *pensando* → *hablando* (tu micrófono está en
  silencio) → *escuchando*. Cada cambio se anuncia en la región de estado («Te oigo.», «Enviando tu turno.», «Hermes está pensando.», «Hermes habla; tu micrófono está en silencio.»).
- **La máquina es pura** (`apps/plaza/consola-ia-conversar.ts`, sin DOM, micrófono ni reloj propio; probada trama a trama en `test/consola-ia-conversar.test.ts`). Constantes con nombre:
  el umbral de voz `VOZ_RMS = 0,006` es **el mismo** `SILENCIO` del micrófono de proximidad (`voz.ts`; una prueba fija los dos al mismo número); un turno se abre con
  `ARRANQUE_TRAMAS = 3` tramas seguidas con voz (60 ms: un golpe no es un turno), conserva `PRECARGA_TRAMAS = 10` (200 ms) de antes (no se corta la primera sílaba) y se cierra tras
  `SILENCIO_FIN_MS = 1200` de silencio (cabe un respiro entre dos frases) o al llegar a los 20 s de un clip; se envía con `COLA_TURNO_MS = 200` de cola; con menos de `HABLA_MIN_MS = 300` de voz
  se tira (una tos no es un mensaje). Estas cifras son de partida: se afinan con uso real, sin tocar nada más.
- **Mientras la IA piensa o habla, el micrófono no graba**: la IA no se oye a sí misma y no hay bucle. «Habla» es lo que dice la historia 2: su voz suena aquí o hace menos de `FIN_MS` (0,8 s);
  si empieza a hablar mientras hacías un turno, ese turno se pierde y el micrófono se baja. Si el oído no te entiende, no llega palabra en `ENVIO_MAX_MS` (40 s), contesta solo por escrito
  (`ESPERA_VOZ_MS`, 8 s tras su texto) o no contesta (`PENSANDO_MAX_MS`, 90 s), vuelve a escuchar.
- **Se apaga sola**: al salir de su burbuja o cerrar su consola, tras `REPOSO_MS` = **5 minutos** sin que nadie hable (ni tú ni ella), si se pierde el micrófono (permiso retirado o aparato desenchufado: el
  evento `ended` de la pista), si activas **V** (micrófono de proximidad) o si empiezas a **escribir** (Enter/«Escribir»/una caja): nunca se mezclan. Cada motivo se anuncia con su frase.
- **Esc**: primero cancela lo que está en el aire (el turno que grabas; si ya se envió, la respuesta de la IA: eso es un corte), y solo entonces termina la conversación.
- **Aviso de la primera vez**: el mismo de *Grabar* (misma clave en `localStorage`); el sí de ese aviso arranca la conversación si es lo que pediste. *Grabar* (R) responde «Estás en conversación…» mientras dura.
- **Tecla**: acción del Keymap `ia-conversar` (grupo Social), **sin tecla por defecto** (no se reserva una letra); se elige en Ajustes › Controles. Botón en la consola y chip en `#acciones`
  con `aria-pressed` y `aria-keyshortcuts` si hay tecla. Un agente no tiene micrófono: su ruta es `llamar`/escribir y no hay verbo nuevo.

## Cortar (historia 5): que la IA deje de hablar ya
*Cortar* (`ia-cortar`, grupo Social, **sin tecla por defecto**, botón y chip) aparece mientras su voz suena aquí o su cerebro piensa. Hace tres cosas:
1. **Aquí**: su voz deja de sonar ya (`voz.cortarVoz`: lo que estaba en cola no suena; las tramas que ya venían de camino se tiran durante `CORTE_MS` = 1 s) y la repetición de *Escuchar* se para.
2. **Allí**: manda el mensaje nuevo `CORTAR_IA` (tipo **19**, aditivo, 4 bytes: `[19, 0, ia u16]`; `packages/net/src/cortar-ia.ts`). El servidor solo lo pasa a la conexión **de esa IA** y solo si quien lo manda
   está **dentro de su burbuja** (lo decide el registro de la burbuja, no la página); una IA no corta a nadie; no se guarda nada (contador `vozIAStats.cortes`). Un tercero no lo recibe.
3. **El puente** (`PuenteMundo.alCortar`) hace `parar()` de su voz (la frase en el aire termina en su siguiente trama; una voz aún en construcción nunca se envía) y avisa al cerebro por su buzón:
   `llamadas`/`esperar_llamada` dicen «Te han cortado… mientras hablabas / mientras no hablabas (quizá pensando)» (el nombre, dentro del bloque `<material>`). La llamada de `hablar` que fue cortada
   dice «te cortó a los X s de Y s». Una respuesta que ya estaba pensando cuando le cortaron (hasta 2 minutos) se escribe pero **no se dice en voz alta**; una llamada nueva lo levanta. Pulsar *Cortar* tres veces
   seguidas es una sola novedad.
- Con una conversación en curso, cortar devuelve el micrófono a *escuchando* (la conversación sigue). Sin nada que cortar la tecla lo dice y no hace más. Anuncia «Has cortado a Hermes: deja de hablar.»
- **Interruptor y peso**: igual que el resto de la consola (cara cliente de `burbuja`+`llamar`+`ia`, sin verbo de agente nuevo); la consola sigue en su trozo y la página principal solo gana el gancho `cortar`
  del cliente y `cortarVoz`/`alMicrofono` de `voz.ts`: **+27 B br** (628 477 → 628 504 B; tope 650 000, margen 21,5 kB br). Sin cifras nuevas en `limits.json` (sin tope de ritmo en local; `docs/FICHA-TECNICA.md` lleva la fila de `CORTAR_IA`).

## Dónde, y cuánto pesa
- Escritorio: arriba al centro, bajo la fila de botones y los avisos (abajo ya están el chat y las acciones). Móvil: arriba, con botones de 48 px (abajo
  van el joystick y el salto). `html.ui-oculta` (ocultar interfaz) la esconde. `prefers-reduced-motion` / `.menos-movimiento` paran el latido de «Pensando».
- **Su propio trozo**: `consola-ia.ts` y sus textos (`consola-ia-nucleo.ts`, `consola-ia-es.ts`, `consola-ia-en.ts`) se cargan con `import()` al entrar en la
  **primera** burbuja (`apps/plaza/main.ts`); un mundo sin IAs no los descarga. Medida: `node tools/tamano.mjs` antes y después.
- Sin interruptor propio: no es una pieza del motor con su propio verbo que otro espacio active o no; es la cara cliente de las piezas `burbuja`+`llamar`+`ia`,
  que ya se encienden con su `defineFeature`. Sin ellas apagadas no hay `entras`, y por tanto no hay barra ni botones huérfanos.

## El nombre del modelo (campo aditivo de la ficha `ia`, versión 5 → 6)
- Campo `modelo` (texto, ≤ 48 bytes) al final del estado de `ia`, e intent `modelo {texto}` (`spoken`: «decir con qué modelo piensa», 1 cada 5 s). Solo cuenta
  la palabra de una IA; una persona que lo envía no cambia nada. El servidor lo limpia (`limpiarModelo`: una línea, sin caracteres de control ni de dirección,
  caracteres enteros) y lo conserva mientras dure la conexión (un pase nuevo a media sesión no lo borra). Es texto de otros: se muestra con `textContent`,
  nunca se obedece.
- El puente lo declara una vez por conexión, en cuanto el cuerpo tiene nombre: `tools/mcp-mundo.ts --modelo "<nombre>"` (o `AGENTE_MODELO`), tal como lo
  muestra el programa de la IA. Un mundo antiguo sin el intent lo rechaza y no pasa nada. Sin la opción no se declara nada y la ficha queda byte a byte como
  estaba.
- **Cambio de formato aditivo** (un campo de texto al final del estado y un intent nuevo): la huella de simulación (`7e630965`) no se mueve.

## Accesible
Región con nombre («Consola de Hermes»); entrar, salir, cada cambio de luz y cada respuesta se anuncian en la región de estado de la página; botones HTML con
`aria-keyshortcuts`; la ruta de agente es la ficha pública (`modelo` incluido) y `llamar`.

## Pruebas
`test/consola-ia.test.ts` (estado puro, luz, línea de modelo, textos es/en iguales, Keymap), `test/ia-publica.test.ts` (campo `modelo` en el servidor),
`test/puente-llamadas.test.ts` (el puente lo declara), `test/consola-ia-oido.test.ts` (la memoria de la última respuesta, historia 2), `test/voz-ia.test.ts` (historia 3: el mensaje, el servidor —solo a la IA de la burbuja—, el oído del puente con y sin gancho, la acción R, la grabación de 20 s; historia 5: el mensaje `cortar`, solo desde su burbuja y solo a su IA, el puente que lo convierte en `parar`, el buzón),
`test/consola-ia-conversar.test.ts` (historia 5: la máquina de la conversación) y en navegador real
`node tools/e2e-piernas/consola-ia.mjs` (8781/5281; `CONSOLA_MOVIL=1` para el móvil; `CONSOLA_FOTO=<png>` guarda una captura) y
`node tools/e2e-piernas/consola-ia-grabar.mjs` (historia 3: micrófono falso de Chromium, el puente real con un oído de prueba: aviso, grabar, enviar, vecino que no recibe,
Esc, tecla reasignada, salir grabando) y
`node tools/e2e-piernas/consola-ia-escuchar.mjs` (mismos puertos; el puente real con un programa de voz falso que hace 10 ms de seno por letra: cuenta tramas
recibidas, guardadas y repetidas, X, el chip, la tecla reasignada y el olvido al salir) y
`node tools/e2e-piernas/consola-ia-conversacion.mjs` (historia 5: un micrófono falso que alterna habla y silencio, el puente real con un oído y una voz de prueba: dos turnos completos, cortar a media respuesta con la tecla reasignada y con el botón, Esc, salir, V y escribir), `node tools/e2e-piernas/consola-ia-conversacion-real.mjs` (la misma conversación con **whisper de verdad** y frases habladas con Piper: ver `oido-de-una-ia.md`),
`node tools/e2e-piernas/consola-ia-movil.mjs` (el móvil: «Conversación» y «Cortar» con un toque, ≥ 48 px, sin tecla nombrada, sin tapar el joystick) y `node tools/e2e-piernas/consola-ia-vr.mjs` (la muñeca VR emulada: «Conversación» y «Cortar» con rayo y gatillo). Son lentas: `E2E_LENTAS=1 tools/auto.sh e2e` las incluye.

## Misión de QA (historia 7): «Pruebas de QA: consola de la IA»
Regla R-5: ninguna historia del motor está terminada sin su misión en el mundo de QA. La de la consola es el **juez de la consola**, una persona más de la lista de QA
del motor (`docs/extender/modo-qa.md`): el modo QA (`MOTOR_QA=1`) solo mide; un mundo la tiene si sus ficheros la llevan (se escriben una vez con `node packages/cli/src/qa-catalog.ts <carpeta de aventura>`).
- **Dónde vive**: `packages/server/src/qa-pruebas.json` (datos, castellano + inglés): el juez `qa-juez-consola` (aventura `qa-pruebas-consola`, a 6 m del punto de
  aparición, mirándolo) y una prueba por cosa que hace una persona. No hay código propio: `qa-aventura.ts` lo convierte en `mision@1` + `pnj@1`. Para enchufarla a otro
  mundo de QA: escribir sus ficheros con `qa-catalog.ts` y arrancar con `MOTOR_QA=1`; la lista de pruebas de la herramienta de QA solo necesita las claves nuevas (abajo).
- **Cómo se activa**: la persona se acerca al juez («Juez de QA: consola de la IA», con su oficio), elige «Empezar las pruebas de la consola», hace cada prueba y
  vuelve (a menos de 8 m) a decirle cómo ha ido: **Pasa / A medias / No pasa** (o «Saltar la prueba»). Cada respuesta con veredicto llega al diario de la sesión de QA
  como una línea `prueba` (`clave`, `veredicto`, marca `qa`). La comprobación de pasos es **a mano** (el juez pregunta): el sistema de aventuras no tiene un paso
  «entra en una burbuja», y un veredicto humano es justo lo que se pide aquí (ver y oír). Hace falta una IA en el mundo: en el de QA, la que lo habita; en un mundo de
  prueba, `tools/mcp-mundo.ts` con `--modelo` (y `--voz-cmd` para el paso de escuchar).
- **Los pasos** (claves de prueba, en este orden): `consola-entrar` (entrar en su burbuja → sale la barra con su nombre, una luz y el modelo, sin tapar el juego) ·
  `consola-escribir` (Enter o «Escribir», «hola» → «Tú: hola» y su respuesta) · `consola-escuchar` (X oye otra vez lo último que dijo en voz alta; X de nuevo la para) ·
  `consola-teclas` (en Ajustes › Controles, fila «Listen again», otra tecla: el botón y el chip la llevan, la vieja no hace nada) · `consola-grabar` (R graba, R envía,
  «Te ha entendido: …», Esc cancela) · `consola-conversacion` (pulsar «Conversación», hablar y callar, «Cortar» a media respuesta, Esc) · `consola-salir` (salir de la burbuja → la barra y sus chips se van; en el móvil, los botones grandes).
- **`consola-grabar` está despierta** (integración A, con las historias 3 y 4 dentro): «pulsa «Grabar» (R) (si hay aviso: «Entendido, grabar»), habla y pulsa «Enviar» (R); Esc
  cancela sin enviar»; lo que debe verse es «Te ha entendido: …» en la tira. Sus frases salen de los textos y la tecla reales de la consola (la prueba las compara).
- **`consola-conversacion` está despierta** (integración B, con la historia 5 dentro): «pulsa «Conversación» (sin tecla: Ajustes › Controles), habla y calla; «Cortar» la corta; Esc cancela».
  «Conversación» y «Cortar» **no tienen tecla por defecto** (R y X son las únicas), así que la frase manda al botón o a Ajustes › Controles (filas «Conversation with the AI…» y «Cut the AI…»); el texto de un paso cabe en 160 bytes y el
  del diálogo en 400, por eso es corta. La pregunta nombra «Cortar» y «Terminar conversación». Nada queda **dormido**: el mecanismo `llegaCon` sigue existiendo para la próxima prueba escrita por adelantado (`docs/extender/modo-qa.md`).
- **Un juez para ella sola** porque cada persona del motor admite como mucho 16 entradas de diálogo y los demás jueces de la lista ya van llenos.
- **El nombre de la IA** no está en las frases (la lista del motor no nombra a nadie): dicen «una IA»; en el mundo de QA la persona se acerca a la que lo habita.
- **Claves de prueba**: son claves de prueba nuevas (`consola-entrar`, `consola-escribir`, `consola-escuchar`, `consola-teclas`, `consola-grabar`, `consola-conversacion`,
  `consola-salir`). Las pone una persona en el mundo, no un informe de una IA, así que nada rechaza; para que la herramienta de QA las nombre y las agrupe como
  novedad hay que añadirlas a su lista de pruebas y a la de novedades de la versión (lo hace quien integra, no esta rama).
- **Pruebas**: `test/consola-ia-aventura.test.ts` (la aventura carga con el validador del motor en los dos idiomas, los siete pasos y su orden, el mecanismo `llegaCon` se prueba con una copia,
  las frases nombran los botones y teclas reales —también que «Conversación» y «Cortar» no tienen tecla por defecto—, las claves son las que guarda el diario) y la pierna de navegador
  `node tools/e2e-piernas/consola-ia-aventura.mjs` (8785/5285; servidor en modo QA y la IA real por MCP con un programa de voz falso): una persona pasa los pasos 1-4 y 7
  a través del juez de verdad —entra, escribe, escucha y para, reasigna la tecla en Ajustes, salta grabar y conversar (comprueba que su frase nombra los botones reales), sale— y comprueba que el diario de la sesión guarda **exactamente** las
  cinco líneas con los veredictos dados; los pasos de grabar y conversar los **salta** (la grabación de verdad con un oído de verdad es la pierna `consola-ia-oido-real`; la conversación de verdad, `consola-ia-conversacion-real`). Lenta: `E2E_LENTAS=1 tools/auto.sh e2e` la incluye.

## Historia 6 · móvil y muñeca de VR
- **Móvil** (`html[data-aparato^="movil"]`): la barra baja bajo el minimapa y la misión seguida (`top` = zona segura + 78 px; en horizontal 74 px, un solo turno de la
  conversación y ancho `min(520px, 100vw − 280px)`), así no tapa el joystick, el salto, `#acciones`, «…», el chat ni el minimapa. Todos los botones miden ≥ 48 × 48 px,
  caben en pantalla (se reparten en filas) y el toque lleva `touch-action: manipulation`. Un toque en **Grabar** empieza (la primera vez, el aviso) y otro envía; mientras
  graba el móvil muestra solo **Enviar** y **Cancelar**, y la línea «Grabando… 7 s de 20 s» no nombra ninguna tecla (`grabandoSinTeclas`: no hay teclado). **Escribir**
  abre la misma caja de texto. «Conversación» y «Cortar» (historia 5) van en la misma fila de botones (≥ 48 px): «Cortar» solo aparece cuando hay algo que cortar y, mientras la conversación está encendida, «Grabar» no se dibuja (la consola lo rechazaría); las líneas de la conversación no nombran Esc (`convSufijoSinTeclas`).
- **Muñeca de VR**: un séptimo botón del reloj (`ia`, icono robot, a −45°, sección `ia` de `menu-secciones.ts`) que **solo existe dentro de una burbuja**
  (`relojIA`: `null` fuera, `false` dentro, `true` grabando → el reloj lo pinta con el aspecto de «grabando»). Abre la vista «Consola de la IA» del panel (`xr-menu.ts`,
  `verConsolaIA`): una línea de estado `Nombre · Luz · Modelo: …` (el modelo tal como lo declara la IA), «Última respuesta» → **Escuchar** (solo si hay algo que repetir;
  mientras suena dice **Parar**), «Mensaje de voz» → **Grabar**; grabando: la fila «Grabando… N s de M s» con **Enviar** y «Tirar la grabación» con **Cancelar**; el aviso de
  la primera vez es una ficha con «Ahora no» / «Entendido, grabar». Las filas son datos puros (`vistaConsolaVR` en `consola-ia-vr-logica.ts`, probado en node); la
  consola solo expone `estadoVR()`, `vistaVR()` y `accionVR(verbo)`, que llaman a lo mismo que sus botones. Cada fila lleva texto (el panel se lee y se anuncia como el resto).
  El panel no anima nada: respeta `prefers-reduced-motion` por construcción.
- **Límite conocido: no se escribe a la IA desde el visor.** La ruta de texto que ya tiene el motor en VR (`escribir-vr.ts`, J3c: teclado del sistema y dictado) escribe
  en el **chat público**, no a una IA, y su dictado es el servicio de voz en línea del navegador, que la consola no usa para la IA (decisión: voz a texto con el
  programa de la máquina del dueño del cerebro). No se inventa ningún teclado: el sustituto es **Grabar** (el mensaje de voz), y la nota del panel lo dice
  (`vrSinTeclado`). Si más adelante se quiere escribir a una IA con el teclado del sistema, es una pieza nueva que reutilice `escribir-vr.ts` con otro destino.
- Sin interruptor propio: el botón del reloj y la vista existen solo mientras haya consola (`consolaIA()` devuelve `null` sin burbuja o sin el trozo cargado), así que
  un espacio sin IAs ni burbujas no los tiene; vienen con las piezas `burbuja`+`llamar`+`ia`.
- Peso: la lógica de la muñeca (`consola-ia-vr-logica.ts`) va dentro del trozo de la consola; en la página principal solo entran el botón del reloj y la vista
  (`xr-menu.ts`, `menu-vr.ts`, `menu-secciones.ts`).
- Pruebas: `test/consola-ia-vr.test.ts` (filas dentro/fuera de burbuja, con/sin respuesta, grabando, aviso, el reloj y el menú con un visor y una consola falsos;
  `test/menu-paridad.test.ts` añade `ia` a los botones del reloj), `tools/e2e-piernas/consola-ia-movil.mjs` (8781/5281 por defecto; Chromium táctil real a 360×640,
  390×780 y 780×390; `CONSOLA_FOTOS=<dir>` guarda las capturas) y `tools/e2e-piernas/consola-ia-vr.mjs` (el visor emulado con IWER, no un Quest; `CANVAS=<dir>` guarda el
  panel). Ambas lentas.

## Historia 8 · La botonera de E (sustituye a la barra que salía sola)

- **Cuándo sale**: al entrar en la burbuja de una IA que acepta llamadas **no** sale nada (solo se anuncia «Pulsa E para hablar con ella»). La caja sale con **E** (o «Hablar con ella») estando dentro, o con cualquiera de sus teclas (R, L, Enter). Se va con **E otra vez**, **Esc** (si no está grabando: ese Esc tira el clip), su ✕ o al salir de la burbuja.
- **Tres botones grandes** (48 px en móvil): **Grabar** `R` (una pulsación empieza y enseña el contador `0:07 / 0:20`, la siguiente ENVÍA, Esc cancela), **Escuchar** `L` (repite la última respuesta hablada; sin nada guardado lo dice) y **Escribir** (el lápiz): despliega el campo dentro de la misma caja (Enter envía, Esc lo pliega; la regla de 190 bytes y el aviso de la primera vez son los de `llamar-ia.ts`, que expone `enviar` y `aviso`).
- **Conversación y Cortar** siguen siendo acciones del Keymap sin tecla; salen de los tres botones y viven tras «⋯» (se abre solo mientras hay conversación).
- **Teclas**: `ia-escuchar` vuelve a **L** (2026-12-11); `lanzar` pasa a **`;`** (la tecla junto a la L; Ñ en teclado español), reasignable en Ajustes › Controles.
- **VR**: los mismos verbos por el panel de muñeca; cada uno abre la caja si no lo estaba. Sin «Escribir» en visor (ver la cabecera de `consola-ia-vr-logica.ts`).
- **Misión**: el juez `qa-juez-consola` del Campo de pruebas (28,4) lleva la frase «entra en la zona de Ursa, pulsa E: salen tres botones…».
