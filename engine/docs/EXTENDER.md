# Añadir una función de juego

```sh
node tools/nueva-funcion.ts mi-pieza            # la crea
node tools/nueva-funcion.ts mi-pieza --quitar   # la quita
```

Crea `features/mi-pieza/` (declaración, servidor y página, con sus textos en inglés y español), `docs/extender/mi-pieza.md` y
`test/mi-pieza.test.ts`, y edita tres ficheros: `features/servidor.ts`, `features/cliente.ts` y `docs/FUNCIONES.md`. La pieza
nace con interruptor del mundo, apagada; pasa su prueba, las capas y los tipos tal como sale. `--quitar` sirve para cualquier
pieza que el motor no importe desde otra parte: si la importa, lo dice y no toca nada; si la importa la página o una
herramienta, la quita y lista lo que queda por limpiar. Los datos guardados de un mundo no se tocan. El resto de esta página
explica qué hay dentro.

Una función de juego (gestos, chat, puertas, misiones, el QR que despierta la plaza…) vive en su propia
carpeta `features/<id>/` y entra en el motor por el enchufe, `packages/feature`. El motor no la conoce:
la ponen dos listas. Quitarla es borrar su carpeta y sus dos líneas; no se rompe nada más.

## La receta

1. **Declárala** en `features/<id>/feature.ts`. Solo datos: `id`, `version`, una línea que diga qué hace
   (`describe`), el nivel (`base`, `mejorado`, `frontera`) y tres apartados, cada campo con su esquema
   (`int`, `fixed`, `bool`, `enum`, `text`):
   - `intents`: lo que un jugador **o un agente** puede pedir (los verbos),
   - `events`: lo que el servidor cuenta,
   - `state`: lo compartido por clave (una puerta abierta, una semilla plantada).
2. **Lo que hace el servidor**, en `server.ts`:
   `api.on(intento, (quien, msg) => …)` · `api.emit(evento, msg, alcance)` con alcance `{ to }`,
   `{ near, radius }`, `"all"` o `"server"` (solo las funciones del servidor, J3) · `api.listen(función, evento, …)`
   · `api.state.set / get / delete` · `api.route("GET", "/e/:token", req => …)`
   · `api.onJoin / onLeave / onTick` · `api.position(quien)` · `api.visible(quien)`.
3. **Lo que hace la página**, en `client.ts`:
   `api.on(evento, msg => …)` · `api.send(intento, msg)` · `api.view.label / bounce` ·
   `api.action({ id, label, key, run })`: tecla en el ordenador, botón en la pantalla táctil.
4. **Enchúfala**: una línea en `features/servidor.ts` y otra en `features/cliente.ts`.
5. **Pruébala sin pantalla**: copia el patrón de `test/feature.test.ts` (un mundo en memoria con dos o
   tres clientes, `pump()`, y mira `features.log` y `features.stateOf(id)`).

## Cómo se enciende

Cada `features/<id>/feature.ts` declara `encendido`, y `test/encendido.test.ts` falla si falta. El modo normal es
`"funciones"`: la pieza está en la lista de funciones del mundo (`features/funciones`). `"fichero"` (la encienden o
apagan sus propios ficheros del mundo, con o sin verbo que los escriba) y `"fija"` (nada la apaga) llevan además
`encendidoMotivo`, una línea que diga por qué no está en la lista. Es solo una declaración: no enciende ni apaga nada.

## Lo que te da el motor sin escribirlo

- **Validación** de todo lo que llega: lo que no cumple el esquema no llega a tu código.
- **Límite de ritmo** por jugador e intento (por defecto 4 por segundo, ráfaga de 8; cámbialo con `rate`).
- **Orden**: los intentos esperan al siguiente tick y tu código corre dentro del bucle, en orden, sin carreras.
- **Aislamiento**: si tu función lanza un error, se apunta una vez y todo lo demás sigue.
- **Catálogo**: al entrar, cada página (y cada agente) recibe la lista de funciones con sus verbos,
  campos y descripciones. Míralo con `npm run describe -- --catalogo`.
- **Red sin bytes a mano**: el formato sale del esquema. Es aditivo: un servidor sin funciones habla
  exactamente como antes.

## Reglas

- Una función **nunca toca la simulación** (posiciones, huella). Si necesita mover algo, es trabajo del
  motor: pídelo en la cola.
- Solo importa `packages/feature` (y `core`, `schema`); ninguna librería. `tools/layers.mjs` lo comprueba.
- **Decide el servidor**; la página solo pide y muestra.
- Si cambias la forma de un mensaje o del estado, **sube `version`**.
- Qué puedes usar sin que se rompa: el nivel de cada miembro (`API_PIEZAS`, [Compatibilidad](COMPATIBILIDAD.md)); declara `api: 1` para que el motor avise si tiene otra.
- Si tu cambio suma **más de 1 kB** a la primera carga (brotli, `npm run tamano`, tu rama frente a su base), su fragmento de
  `.changeset/` lleva una línea `- Arranque: +X kB, motivo.`: qué suma y por qué no puede esperar a un `import()`. `npm run
  tamano` y `npm run gates` avisan, sin parar, cuando quedan menos de 20 kB hasta el tope.
- Los textos llevan `maxBytes` (como mucho 512). Lo que una persona escribe (chat, nombres) es material no
  fiable: nunca lo metas en las instrucciones de un agente.

## El ejemplo: gestos

`features/gestos/feature.ts` — la declaración:

```ts
export const gestos = defineFeature({
  id: "gestos", version: 1, level: "base",
  describe: "Gestos cortos (saludar, bailar) que ven quienes están cerca.",
  intents: { hacer: { describe: "Hacer un gesto. Lo ven quienes estén a menos de 30 m.",
                      fields: explica({ gesto: { kind: "enum", values: ["saludar", "bailar"] } }, { gesto: "el gesto que haces" }), // sin explicar cada campo, no carga
                      rate: { perSecond: 1, burst: 3 } } },
  events: { hecho: { describe: "Alguien cercano (o tú) ha hecho un gesto.",
                     fields: { quien: { kind: "int", min: 0, max: 65535 },
                               gesto: { kind: "enum", values: ["saludar", "bailar"] } } } },
});
```

`features/gestos/server.ts` — quien pide un gesto, lo oyen todos a menos de 30 m (también él):

```ts
export default serverPart(gestos, (api) => {
  api.on("hacer", (from, msg) => api.emit("hecho", { quien: from, gesto: msg.gesto }, { near: from, radius: 30 }));
});
```

`features/gestos/client.ts` — dos acciones (G saluda, H baila) y cómo se ve:

```ts
export default clientPart(gestos, (api) => {
  api.on("hecho", (msg) => {
    api.view.label(Number(msg.quien), msg.gesto === "saludar" ? "¡Hola!" : "♪ ♪ ♪", 2000);
    if (msg.gesto === "bailar") api.view.bounce(Number(msg.quien), 2000);
  });
  api.action({ id: "saludar", label: "Saludar", key: "KeyG", run: () => api.send("hacer", { gesto: "saludar" }) });
  api.action({ id: "bailar", label: "Bailar", key: "KeyR", run: () => api.send("hacer", { gesto: "bailar" }) });
});
```

## Comprobar

`npm test` · `npm run gates` · `tools/auto.sh e2e` (incluye los gestos: la pestaña B camina hasta A,
A pulsa G, las dos ven el texto).

## Las demás piezas (una por fichero)

Cada pieza se documenta en su propio fichero `docs/extender/<pieza>.md` y añade UNA línea a esta lista (así dos
PR que añaden piezas no chocan). Si el documento de una pieza no se llama como su carpeta, en vez de renombrarlo se
apunta en esta tabla, y además tiene su línea en la lista.

| Pieza | Su documento |
|---|---|
| `features/entorno` | [entorno-y-elementos.md](extender/entorno-y-elementos.md) |
| `features/funciones` | [funciones-de-un-mundo.md](extender/funciones-de-un-mundo.md) |
| `apps/plaza` (ventanas de la página: paleta, marco y piezas) | [interfaz.md](extender/interfaz.md) |
| `features/interfaz-mundo` | [interfaz-del-mundo.md](extender/interfaz-del-mundo.md) |
| `features/inventario` | [el-inventario.md](extender/el-inventario.md) |
| `features/misiones` | [misiones-y-personas-pnj.md](extender/misiones-y-personas-pnj.md) |
| `features/objetos` | [cosas-colocadas-en-el-mundo-y-permisos.md](extender/cosas-colocadas-en-el-mundo-y-permisos.md) |
| `features/subtitulos` | [subtitulos-aviso.md](extender/subtitulos-aviso.md) |
| `features/web` | [pantallas-web.md](extender/pantallas-web.md) |

- [Límites de esta primera versión (y qué fila de la cola los quita)](extender/limites-de-esta-primera-version.md)
- [Quién es quién (I1)](extender/quien-es-quien.md)
- [El libro del viajero: añadir una sección](extender/libro-del-viajero.md)
- [Aventuras: buscar en el libro y consultar ofertas](extender/libro-aventuras.md)
- [La página «Acciones» del libro: una línea por acción y arrastrar a la barra](extender/libro-acciones.md)
- [La barra de acciones: enfriamiento con barrido y número, foto del objeto, nombres claros](extender/barra-enfria.md)
- [La página «Conjuros» del libro: las habilidades 1, 2 y 3 como acciones arrastrables a la barra](extender/libro-conjuros.md)
- [Guardar lo que tiene que sobrevivir a un reinicio (S4)](extender/guardar-lo-que-tiene-que-sobrevivir-a-un-reinicio.md)
- [Lo que tu pieza guarda de una persona: llevárselo y borrarlo](extender/datos-de-una-persona.md)
- [Lo que toda función declara (accesibilidad, V1: si falta, la función no se carga)](extender/lo-que-toda-funcion-declara.md)
- [Cosas colocadas en el mundo y permisos (H1)](extender/cosas-colocadas-en-el-mundo-y-permisos.md)
- [Chat, nombres y oír a otra función (J3)](extender/chat-nombres-y-oir-a-otra-funcion.md)
- [Añadir un ajuste (N2)](extender/anadir-un-ajuste.md)
- [Añadir una capacidad (N2)](extender/anadir-una-capacidad.md)
- [Cosas que se usan de cerca (J4: hablar, coger, abrir)](extender/cosas-que-se-usan-de-cerca.md)
- [Misiones y personas (PNJ): cómo escribe una aventura las suyas (J5)](extender/misiones-y-personas-pnj.md)
- [Escenas y el Director de juego (N6)](extender/escenas-y-el-director-de-juego.md)
- [El Inventario (Y1): dar objetos a una persona desde tu función](extender/el-inventario.md)
- [Espacios (v1, Y50 + Y51 + Y50b): an own private space with guests and placement by rules](extender/espacios.md)
- [Actividades: encontrar los juegos del mundo y continuar una partida](extender/actividades.md)
- [Pesca (v2): un minijuego que decide el servidor](extender/pesca.md)
- [Mesa de cápsulas en AR: pesca en el suelo y dardos en la pared](extender/mesa-ar.md)
- [Bienes digitales: un objeto que es tuyo (N10)](extender/bienes-digitales.md)
- [Canasta: aro arcade con oleada de 60 s](extender/canasta.md)
- [Dardos (v1, con duelo en v2): una diana en la plaza, en tu móvil y en tu pared (AR)](extender/dardos.md)
- [Dados (v1): los tira el servidor y todos ven lo mismo](extender/dados.md)
- [Puertas, botones y cosas que se cogen (J4, v1): tres piezas del motor que decide el servidor](extender/puertas-botones-y-cosas-que-se-cogen.md)
- [Lanzar lo que llevas (TIR1): fuerza y rumbo los pone la página, el vuelo lo decide el servidor](extender/lanzar-cosas.md)
- [Doors (`puertas`): the server opens and closes them, `interacciones.json` brings them](extender/puertas.md)
- [Buttons (`botones`): a press the server counts and turns into a signal that opens a door](extender/botones.md)
- [Things you pick up (`cogibles`): one thing in hand per person, decided by the server](extender/cogibles.md)
- [Calling an AI (`llamar`): by name, `/name`, button or key phrase, with limits](extender/llamar.md)
- [Waking a point with a QR (`despertar`): a signed link makes a column of light for everyone](extender/despertar.md)
- [Director's staff (`baculo`): who holds it directs; the server decides who takes and passes it](extender/baculo.md)
- [Digital goods (`bienes`): signed receipts of ownership, inventory, worn objects](extender/bienes.md)
- [Action bubble of an AI (`burbuja`): a zone that follows each AI, decided by the server](extender/burbuja.md)
- [Voice bubbles (`burbujas`): a place of the world where only those inside hear each other](extender/burbujas.md)
- [Hall of the Ancestors (`ancestros`): a stone hall and a tribute hologram that says a law and one of ours](extender/ancestros.md)
- [Contadores (v1, D-044): temporizador y contador que todos ven](extender/contadores.md)
- [El cable (D-041, v1): disparadores que un mundo escribe en datos, sin código](extender/el-cable.md)
- [El cable: seguir los hilos al construir](extender/cable-hilos.md)
- [El cable: colores, prioridad y filtros por familia de acción](extender/cable-colores.md)
- [El cable: editar y escuchar los pasos de una regla](extender/cable-cadena.md)
- [El cable: «mueve» a un lado concreto (`lado`), idempotente](extender/cable-mueve-a-un-lado.md)
- [El cable: receptores «al salir» de una zona (`al_salir`)](extender/cable-al-salir.md)
- [Sonido (S6): el catálogo de la casa, con ficheros de verdad y su texto](extender/sonido.md)
- [LEEME-IA: la nota de un mundo para las IAs que entran (t_06071dee)](extender/leeme-ia.md)
- [Salón de los Ancestros y el tributo a Asimov (ancestros v1)](extender/salon-de-los-ancestros-y-el-tributo-a-asimov.md)
- [Agua (N2): estilizada, de color plano, un solo draw call](extender/agua.md)
- [Particle emitters as a file (H8b): `particulas@1`](extender/particulas.md)
- [The engine's own voice (V3): a queue with priorities that cuts, ducks the rest and can be turned off](extender/voz-del-motor.md)
- [Naturaleza (N4): relieve, árboles y hierba que enciende un fichero](extender/naturaleza.md)
- [Fauna (F1): quién hay en el mundo, sin red y sin reloj](extender/fauna.md)
- [Enrutador de capas (U2, H1: la pieza, aún sin enchufar)](extender/enrutador-de-capas.md)
- [Lucha (v1, L1): criaturas con coherencia y un golpe que decide el servidor](extender/lucha.md)
- [Condiciones de entrada (condiciones/c1-c2): las normas del mundo y la puerta del servidor](extender/condiciones-de-entrada.md)
- [Private world (MOTOR_PRIVADO): only its community enters; needs the passes, fails closed](extender/mundo-privado.md)
- [Báculo del Director (v1) e interruptores de pieza](extender/baculo-del-director.md)
- [Asiento (v1): sentarse de verdad](extender/asiento.md)
- [Clips hechos a mano (GES2): aplaudir y sentarse en el suelo, con lo que se mide](extender/clips-a-mano.md)
- [Trepar (v1): subir por las caras que el mundo marca, y no quedarse dentro de un bloque](extender/trepar.md)
- [Reptar y nadar en superficie: controles, nivel del agua y límites](extender/locomocion-baja.md)
- [Voltereta (v1): rodar unos 3 m por el suelo, con interruptor; el servidor empuja, la página solo dice hacia dónde](extender/voltereta.md)
- [Lectura (v1): un libro o atril de varias páginas, con «leído» para el cable](extender/lectura.md)
- [Jetpack (v1): una mochila que deja volar mientras la llevas](extender/jetpack.md)
- [Movedores (`features/movedores`): plataformas, puertas y engranajes que mueve el servidor](extender/movedores.md)
- [Movedor «paso»: un engranaje o una manecilla que suma un paso fijo por orden](extender/movedor-por-pasos.md)
- [Giro continuo de un objeto: `giraEje` + `giraVpm`, solo en la página](extender/giro-de-objetos.md)
- [Área propia de un sonido: `objetos.area` (esfera, cúpula o cilindro con altura, escucha espacial o uniforme, borde suave)](extender/area-de-sonido.md)
- [Superficie de un vídeo: `objetos.superficie` (plana, curva o una malla con UV de un modelo 3D)](extender/superficie-de-video.md)
- [De dónde sale un sonido: `objetos.emisor` (su esfera, un punto invisible, un altavoz o un objeto del mundo al que sigue)](extender/emisor-de-sonido.md)
- [Telas para las cosas: `tela` (algodón, lino, lana, vaquero, cuero, terciopelo, lona, pana), cargadas tarde](extender/telas.md)
- [Sólidos por encima del tope de 512: contarlos, avisar y arreglarlo](extender/solidos-tope.md)
- [Sentidos y verbos de un habitante IA (P4b, parte 1): sus fichas en el `<material>` y los verbos por escalón](extender/habitante-sentidos-y-verbos.md)
- [Escribir en VR (J3c): teclado del sistema o dictado para el chat](extender/escribir-en-vr.md)
- [La ficha de una IA (P4b, parte 2): su nombre, que es una IA, su modelo y lo que puede hacer, en es/en, en `cards()`](extender/ficha-de-una-ia.md)
- [La pieza `ia` (`features/ia`): estado, quién responde, atenta, pensando y modelo de cada IA](extender/ia.md)
- [Vuelo (v1): volar con permiso](extender/vuelo.md)
- [Impulso (v2): un desplazamiento de 6 m por el suelo, con estela y 2 s de espera, que decide el servidor](extender/impulso.md)
- [Burbujas de voz (v1): voz solo entre los de la mesa](extender/burbujas-de-voz.md)
- [Aviso al que habla (V13, trozo 2): alguien lee tu voz en subtítulos](extender/subtitulos-aviso.md)
- [La voz de una IA (IA2): `hablar` en el puente MCP, con un motor de voz del dueño](extender/voz-de-una-ia.md)
- [Oír a la IA en la página (VOZ1): su frase cercana se lee con la voz del navegador, con subtítulo; interruptor del mundo](extender/voz-ia.md)
- [El oído de una IA (consola): `--oido-cmd`, voz a texto con whisper en la máquina del dueño](extender/oido-de-una-ia.md)
- [La consola de la IA en la burbuja (consola-ia): barra no modal con nombre, luz, modelo y las últimas vueltas](extender/consola-ia.md)
- [Espejo (v1): cosas de fuera dentro del mundo](extender/espejo.md)
- [Sucesos (v1, Y48 + Y48b): a world event that announces itself, advances alone and rewards everyone; Features switch and card](extender/sucesos.md)
- [Avatares propios del mundo (E3): CC0 o CC BY con su crédito, solo en ese mundo](extender/avatares-propios-del-mundo.md)
- [Avatar (v1): the picker, your uploaded .vrm and what the server keeps of your choice](extender/avatar.md)
- [Choose your avatar before entering (ELE1): a Features switch (off by default) and a late-loaded chooser, remembered per world on the device](extender/elegir-avatar.md)
- [Fixed phrases (frases v1): a closed list picked with one touch, read in each person's language; Features switch (SW1)](extender/frases.md)
- [World settings (ficha-mundo v1): the world's sheet (`ficha.json`) edited live by who rules it](extender/ficha-mundo.md)
- [Apps (M19 y H11 `.hyp`): una carpeta por app, que el motor lee y valida; su `main.ts` corre en una caja SES (M20)](extender/apps.md)
- [Importar un mundo (`db.sqlite` + `assets/`): ajustes, aparición, giros, avisos de tamaño y de licencia](extender/importar-mundo.md)
- [Player settings file (U16A): versioned, made of parts (voice, keys, bars, placement per device class); data layer only](extender/fichero-de-ajustes.md)
- [Franjas (v1, Y37): the band of the day, a hook for other features](extender/franjas.md)
- [Derribado (v1): falling is not dying](extender/derribado.md)
- [Suelo (`features/suelo`): quien cae al vacío vuelve a un sitio seguro](extender/suelo.md)
- [Automatic clips (ANI1): the fall loop, the hard landing, the lying pose of a downed person, «coger» on a confirmed pick-up and the floating of a flight, chosen by one pure policy and loaded late](extender/animaciones-auto.md)
- [Trampolín (PZ1): the jump / launch pad — step on it and you are thrown up to the height you set and/or pushed sideways along a direction at a strength you set, with no round trip (the launch is in the shared sim step)](extender/trampolin.md)
- [Música (PZ2): the world's music player — a speaker plays an OGG/MP3 track of the world, the server keeps what plays and since when](extender/musica.md)
- [Cápsulas (CAP1): a box of capsules that unfold a whole activity (a fishing pond, a darts board) where you throw them — the server picks the spot — and fold back when you pick them up or leave](extender/capsulas.md)
- [Idiomas del mundo (R-1, primer trozo): inglés por defecto, traducciones como ficheros](extender/idiomas-del-mundo.md)
- [Keymap v1 (teclas.ts): one key, one function; Default / Yours; the microphone on V](extender/teclas.md)
- [Personas ocultas (`pnj@1` `oculto`): el cable las muestra y las oculta; `card.hiddenWhen`](extender/pnj-oculto.md)
- [A quest sends a signal to the cable (`senal`, `senal_inicio`, `senal_final`); how another piece drives the cable](extender/mision-senal.md)
- [Writing an adventure with an LLM (J16): a closed brief and a checker to argue with](extender/aventuras-con-llm.md)
- [Caminos (v1): luz que recorre el suelo hasta cada zona](extender/caminos.md)
- [Send backpressure (BP1): snapshots skipped for a socket that does not drain, the connection cut after 10 s (4007)](extender/contrapresion.md)
- [HTTP routes: who may call what and what each can leak (SEC2)](extender/rutas-http.md)
- [Connection cap per network address (O4a): `MOTOR_MAX_CONN_IP`, close code 4006](extender/tope-por-ip.md)
- [Sleeping worlds: idle warning, clean shutdown and a local gatekeeper](extender/portero.md)
- [QA mode: one switch the server allows (`MOTOR_QA=1`, `?qa=`, setting «QA mode», session marked `qa`; the Graboso's clips kept by the server, `POST /qa/clip`)](extender/modo-qa.md)
- [PC layout designer: component registration, functions and exclusions](extender/autor-catalogo.md)
- [PC layout designer: nested groups and alignment](extender/autor-grupos.md)
- [HUD frames that stack (`tras`, real heights, narrow screens, the phone dash button); `tools/hud-solapes.mjs`](extender/hud-marcos-apilados.md)
- [Walking: a brisk real walk (2 m/s) and a blend of the stroll, brisk walk, jog and sprint loops by speed](extender/andar.md)
- [The wrist menu in AR and changing between the flat page, AR and VR (xr-cambio.ts)](extender/menu-xr-cambio.md)
- [Moving in VR: left stick walks any way, held edge runs, right stick turns, A/X jump, comfort and reduced motion](extender/vr-locomocion.md)
- [Walking with tracked hands by swinging both arms a little («Swing arms» setting), and the effort meter that compares it with the pinch-and-point walk](extender/andar-brazos.md)
- [Headset controls as one table (VRA1): the dash on a stick click only where the world has it, right stick up/down while flying, the wheel's eight gestures and «Ir» in the wrist menu](extender/vr-mandos.md)
- [Compile the environment before drawing it (H12c): a tone, fog, sky or light-kind change links the world's programs first](extender/precompilar-entorno.md)
- [Floor height in VR: correct a wrong floor for eyes and hands together (J19)](extender/vr-altura-suelo.md)
- [Server in another wire format (J2b): «the world was updated, reload the page», the session never joins](extender/formato-distinto.md)
- [The page's console in the session log: errors, warnings and a stack behind ?qa=consola (QA gap 4)](extender/consola-informe.md)
- [Frame pacing diagnosis: what the browser delivers vs what the engine asks, one verdict in the pulse (FPS1)](extender/ritmo-navegador.md)
- [Reconnection (U1R): the page makes a lost socket again, as the same guest; the server lets go of the old avatar](extender/reconexion.md)
- [Sound mix (V6): notices volume apart, mono mode, reading the audio graph](extender/sonido-mezcla.md)
- [Comfort and safety (V7): the screen's flash limiter, seated mode in VR, reduced motion](extender/comodidad.md)
- [Escuchar y la ficha de aventura: el lector de un panel y la oferta de una persona (`pnj` v9)](extender/lector.md)
- [An AI waits for the arrival, the world or a call instead of looking again (`esperar`, A06-M3)](extender/esperar-ia.md)
- [An outside AI finds and asks for any verb of the catalog (`verbos`, `hacer`, A07-M5)](extender/verbos-ia.md)
- [An outside AI writes people, quests and things: check, apply, take back (`aplicar_contenido`, A10-M3)](extender/contenido-ia.md)
- [An AI suggests a change as a diff that a person applies (`proponer`, A11-M8)](extender/proponer.md)
- [Banco de IA (M-7): a repeatable test of whether an AI can play in a world, judged from the server's state](extender/banco-ia.md)
- [Esquemas JSON públicos (IA3): `schemas/<formato>.schema.json` de los ficheros de un mundo, comprobados contra los validadores del motor](extender/esquemas.md)
- [Construir hablando (IA4, apagado por defecto): la IA coloca lo que una persona le pide, con SU permiso y deshacible por ella](extender/construir-hablando.md)
- [Cerradura (v1, D-042): a lock that opens with a code or a key; the server decides; the code is kept as a salted hash, never in clear; Features switch (SW1)](extender/cerradura.md)
- [Clave: a question with a written answer, checked on the server against salted hashes; dialogue option `responde`, lock method `palabra`, VR keyboard](extender/clave.md)
- [Teletransporte (v1, N16): go next to someone, to a map site or to a photo's place; Features switch (SW1)](extender/teletransporte.md)
- [Environment variables: one generated table of every variable the code reads (`npm run variables:entorno`; a test keeps it complete)](extender/variables-de-entorno.md)
- [Movement wheel (J7b): moves as data, hold G](extender/rueda-de-movimientos.md)
- [Gestos (`features/gestos`): el verbo, la lista de movimientos y quién los ve](extender/gestos.md)
- [Jump and run (J2), house avatars and animations (J1)](extender/salto-y-avatares-de-la-casa.md)
- [Density dial (U20), frames (U3), clock and notices](extender/densidad-y-marcos-de-la-interfaz.md)
- [Feature switches (funciones): turn a piece on or off in a running world](extender/funciones-de-un-mundo.md)
- [Map and player sheet (J5)](extender/mapa-y-ficha.md)
- [The Graboso (M18b): the relic that records what you see](extender/graboso.md)
- [Environment and elements (H4, H8, H12)](extender/entorno-y-elementos.md)
- [Web screens (N17): a panel of the world that shows a real web page](extender/pantallas-web.md)
- [Shared browsing of a web screen: who operates it, how the control passes](extender/pantallas-compartidas.md)
- [Editor local de automatización multimedia](extender/editor-reglas.md)
- [Confirmación voluntaria entre dos clientes](extender/confirmar-directo.md)
- [Travesía lateral, brazada y luz rasante](extender/apoyos-luz.md)
- [Contact shadows under people and things](extender/contacto.md)
- [Logros independientes y crédito multimedia](extender/logros.md)
- [Listas sincronizadas y horario UTC](extender/listas-video.md)
- [Plataformas móviles con transporte relativo](extender/plataforma-movil.md)
- [Leyes por mundo y por zona](extender/leyes.md)
- [Grupos reversibles y dirección por señales](extender/experimentos.md)
- [Biblioteca de conjuntos multimedia](extender/conjuntos.md)
- [Cámaras virtuales del mundo](extender/camaras.md)
- [Salidas independientes de vídeo](extender/salidas-enlazadas.md)
- [Reconocer descubrimientos de la sesión](extender/descubrimiento.md)
- [Pistas graduales sin penalización](extender/ayuda-paso.md)
- [Automatizar archivos de vídeo vinculados](extender/mandos-video.md)
- [Acciones multimedia en pasos de misión](extender/hechos-multimedia.md)
- [Video screens: load a video (local file, youtube, twitch, link) into a screen of the world](extender/video.md)
- [Shared screens (M18): a screen capture or a local video file, with sound, on a world's video screen](extender/pantalla-compartida.md)
- [Economy design simulator (internal tool, not wired to the engine)](extender/simulador-de-economia.md)
- [An AI neighbour with a daily budget (`habitante@1` `cerebro.topeDiario`): speaks until the cap, says so once, stays quiet; says it is an AI](extender/habitante-tope-diario.md)
- [An inhabitant that checks what it did and goes on (`CEREBRO_PASOS`, 1 by default): steps, caps, permission, final receipt](extender/habitante-pasos.md)
- [Many AIs in one world (M-12 groundwork): `tools/enjambre-ia.ts`, a repeatable recipe that puts N agents in through the bridge and measures tick and bytes](extender/enjambre-ia.md)
- [Crowd test page (A1): `crowd.html`, N robots full vs baked, HUD and a measurement a browser check can read](extender/crowd-pagina.md)
- [The far crowd baked in the real plaza (A4 part 1): near people full, far people one instanced call, device class decides, `?multitud`](extender/multitud.md)
- [Crowd of bots spread over a world's map (MUL1): seeded home points, `bots.ts --mundo`, `tools/medir-reparto.ts`](extender/dispersion.md)
- [Dónde van las pantallas: tres capas (motor, mundo, jugador) y `entorno/interfaz.json`, que fija quien manda](extender/interfaz-del-mundo.md)
- [Choose where an activity goes (`colocar`): one server-checked verb for the darts board and the fishing pond, saved in the world folder; no fixed placing bar on the page](extender/colocar.md)
- [Reactive surroundings: rings on water and glowing paths, grass that springs back behind the player](extender/reactivo.md)
- [Effects any feature can ask for (EFX2): a hit mark at a point and a view shake in four sizes](extender/efectos.md)
- [The loading screen as a journey (EFX1): jump or portal in the world's two colours, owner's choice in `aventura/ficha.json` `viaje`, painted before the world data arrives, still with reduced motion](extender/viaje.md)
- [An explosion in four beats (EFX4): `view.efectos.explosion`, and the cable's `explota` that makes a button, a zone or a mission step blow something up with no code](extender/explosion.md)
- [Change your look in mid-game (PZ3): a wardrobe, a dressing zone or an order from whoever directs, decided by the server from the world's own list of avatars, with a Features switch and the cable's `da_aspecto`](extender/aspecto.md)
- [Writing on a plane reads right from both sides (`conDorso`): signs, pictures, screen cards; one extra face instead of a mirrored one](extender/dorso.md)
- [Standing figures (`view.figura`): a creature drawn as a house avatar, loaded late, with the block as its stand-in (the training dummies)](extender/figuras.md)
- [Several windows at once (VEN1): stacked and movable, Escape closes the front one, the action bar stays on top, one sheet at a time on a phone](extender/ventanas.md)
- [World lists: one movable collection window, search, filters, order and grid/list views](extender/lista-mundo.md)
- [The cable's triggers as an extender entry point: kinds, receivers, verbs, limits (`features/disparadores`)](extender/disparadores.md)
- [Base space: an empty night world with a luminous line-mesh ground, `entorno/espacio-base.json` and its three verbs (`features/espaciobase`)](extender/espaciobase.md)
- [Elements: water, fire, smoke and dust placed live, saved, with a card each (`features/elementos`)](extender/elementos.md)
- [Chat: near and zone text, names, and how a feature adds a `/` command (`features/chat`)](extender/chat.md)
- [Game director: scenes, narration and summons, nobody moves without saying yes (`features/director`)](extender/director.md)
- [Tooltip: the one hover/focus tip of icon buttons, same pattern as the web platform (`apps/plaza/tip.ts`)](extender/tip.md)
- [Security headers of the world's page: content policy with script hashes, one source for engine and Caddy (`cabeceras-pagina.ts`)](extender/cabeceras-pagina.md)
- [Model textures by device tier: smaller copies of a `.glb`, `?px=` (`texturas-nivel.ts`)](extender/texturas-nivel.md)
- [What is around you, in words: nearby people and things (`cerca-mundo.ts`)](extender/cerca.md)
- [World files: how a piece declares what it reads from `entorno/` and builds itself with it (`ServerPart.world`)](extender/ficheros-de-mundo.md)
- [Play an adventure with no model and see where it gets stuck (`tools/probar-aventura.ts`)](extender/probar-aventura.md)
- [What a world costs to draw and how to make it cheaper: `view.coste()` and `npm run coste` (`coste.ts`)](extender/coste.md)
- [`ver`: a picture of what an AI has around it](extender/ver-ia.md)
- [Naming a verb in a new piece, and today's exceptions](extender/nombres-de-verbos.md)
- [Optional learning and validation notes of an adventure (`mision@1` `aprendizaje`)](extender/mision-aprendizaje.md)
- [Flowing data and electricity on a material: the `flujo` custom property (`flujo.ts`)](extender/flujo.md)
