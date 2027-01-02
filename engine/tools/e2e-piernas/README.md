# Piernas del e2e, una por área

`tools/auto.sh e2e` ejecuta cada `tools/e2e-piernas/*.mjs` después de las piernas de siempre, con:

- `BASE`: la página (`http://127.0.0.1:<vite>/?webgl2&server=ws://127.0.0.1:<servidor>`),
- `SERVER_HTTP`: el lado HTTP del servidor (`http://127.0.0.1:<servidor>`).

Una pierna abre sus pestañas (copia `open()` de `tools/e2e.mjs`), comprueba lo suyo, deja el mundo como lo
encontró (borra lo que coloca), imprime en JSON lo que vio y sale con 0 solo si todo está bien.
Un fichero por área: así el trabajo en paralelo no choca en `tools/e2e.mjs` ni en `tools/auto.sh`.

El armazón común está en `_arnes.mjs` (`// e2e-auxiliar`, sin navegador): `sleep`, `yo`, `caminar`, `cerrar` (para los
procesos) y, con lo propio de cada pierna, `crearArrancar(procs, carpeta)`, `crearNota(out, t0)`, `crearAbrir(errors)` y
`crearFoto(carpeta, prefijo)`. Una pierna que necesita otra cosa define la suya.

`entorno-y-objeto-fijado.mjs` prueba que la ventana del entorno se abre fuera del modo edición, que un objeto anclado gira y escala pero no se mueve y que el panel de construir no se desplaza de lado a 320 px. `colina-y-reaccion-al-clic.mjs` (arranca sus servidores, 8798/5180) prueba que una persona de la aventura queda sobre su colina, no enterrada, y que una figura colocada salta al pulsarla y vuelve a su sitio.

Excepción: `bienes.mjs` (N18) arranca **su propio** servidor y página (8796/5178; `E2E_SERVER_PORT`/`E2E_VITE_PORT`)
porque necesita un mundo que firme (`MOTOR_SECRET`) y una copia de la aventura con `bienes/confianza.json` que confíe
en un mundo de prueba; ignora `BASE` y lo borra todo al salir. Igual `suelo.mjs` (D-045, 8797/5179): un mundo
desechable con `sueloMinimo: 1`, un punto de vuelta y una plataforma sólida a 3 m con un hueco alrededor; nada de
producción.

Igual `lucha.mjs` (combate h2, 8798/5180): un mundo desechable con la criatura de la casa junto a la aparición; comprueba la tarjeta de novedades, el HUD con Estado y Carga, que la tecla 3 sin Carga se rechaza con aviso, y que la tecla 1 sube la Carga y la 2 la baja. Con `E2E_PVP=1` (`pvp: true` en su `entorno.json`) entra una segunda persona en otro contexto del mismo navegador y mira los rótulos de Estado sobre ella.

Lo que una pierna necesita como fixture (p. ej. `datos/pantalla.webm`, un segundo de vídeo de 667 bytes para la pierna
`pantalla`) va en `datos/`: el bucle solo ejecuta `*.mjs`.

**Todas, con un informe.** `node tools/piernas.mjs` lanza cada `tools/e2e-piernas/*.mjs` y cada `tools/e2e*.mjs` (lentas
incluidas; `e2e.mjs` sale tres veces: chromium, firefox y https), cada una con sus puertos y, si usa `BASE`, con servidor y
página propios. Deja un JSON en `.run/piernas/` que se reescribe tras cada pierna (`--sigue` retoma una pasada cortada del
mismo commit), repite una vez la roja (si pasa: `inestable`) y sale con 1 si hay `roja` o `falta`. Opciones en la cabecera
del fichero: nombres de piernas, `--a-la-vez N`, `--puertos A-B`, `--tope S`, `--salida`, `--lista`. Un módulo auxiliar
lleva `// e2e-auxiliar` en sus primeras líneas; sin esa marca, algo que sale 0 sin imprimir nada cuenta como `falta`.
Una pierna que necesita la página construida pide antes `npm run build`.

**El grupo que manda.** `npm run e2e:ci` corre las piernas de `tools/e2e-ci.json` (arrancar, entrar, andar, construir, VR emulada; Chromium sin tarjeta); es el trabajo `e2e` de CI y sin él no se publica. `npm run e2e:ci -- --romper` sirve la página rota a propósito: tiene que salir en rojo.

**El segundo grupo.** `npm run e2e:acceso` (lista `acceso` del mismo fichero; trabajo `acceso` de CI): nombres de controles, texto al 200 %, menos movimiento, teclas reasignables, VR y AR emuladas. Sabotajes estrechos: `E2E_ROMPER=nombre` o `E2E_ROMPER=vr` junto con `--romper`.

**Piernas lentas.** Una pierna cuya primera línea es `// e2e-lenta` tarda minutos (con la máquina cargada, hasta 3) y trae su
propio servidor: `tools/auto.sh e2e` la salta salvo que pongas `E2E_LENTAS=1`. Hoy, `dardos-duelo.mjs` (AR-D5, 8799/5181;
`E2E_SERVER_PORT`/`E2E_VITE_PORT`): el duelo de dardos entero con un PC y una Quest 3 emulada con pared; se corre sola con
`node tools/e2e-piernas/dardos-duelo.mjs`. Y `dardos-enlace.mjs` (dardos enlazados E1; 8913 Torre / 8911 otro mundo / 5311, `E2E_TORRE_PORT`/`E2E_MUNDO_PORT`/`E2E_VITE_PORT`): dos servidores y dos navegadores; la Quest emulada de un mundo pulsa «Entrar en AR», elige los dardos de la Torre, acepta sus normas en pantalla y juega en su pared (E2: selector, normas y clics reales; más una pasada de móvil, la Torre sin enlace y la Torre caída).

Y `voz-vr.mjs` (v10, 8891/5291, `E2E_SERVER_PORT`/`E2E_VITE_PORT`): la voz por cercanía con otra persona cuando una está en gafas (IWER) y la otra en la página plana, ambas con micrófono falso de Chromium, tras la burbuja de normas: la puerta calla al que no ha aceptado, al aceptar dentro de VR el micrófono NO se abre solo (privacidad, keymap v1; la fila «Micrófono» del menú de muñeca lo abre), las tramas cruzan en los dos sentidos, el oyente sigue a la cabeza (paseo de 4 m en la habitación) y salir de VR con el micrófono abierto no duerme el audio. Se corre sola: `node tools/e2e-piernas/voz-vr.mjs`.

`despertares.mjs` (HID1, principio 2: el móvil no se calienta): cuenta cuántos callbacks de `setInterval`/`setTimeout` hace la página por segundo, por sitio que los programa (la línea de la pila), con 5 s visible e inactiva y 5 s con la página oculta (`document.hidden` y `visibilityState` forzados más un `visibilitychange`, lo mismo que le dice un cambio de pestaña). Falla si algún temporizador de repintado migrado a `cadaVisible` sigue sonando oculto, si oculto pasa de `HIDDEN_MAX` callbacks/s o no baja lo bastante respecto a visible. Cuenta callbacks, no batería ni CPU; el Chromium sin cabeza no estrangula las pestañas ocultas como un móvil. `HID_SALIDA=<fichero>` guarda el JSON (para comparar antes y después).

Y `constructor-deshacer.mjs` (RB1): el mover de grupo y su deshacer de un paso, con dos contextos (dos invitadas). Coloca tres bloques por la API, los selecciona, arrastra la flecha X (la del centro del grupo) una vez y comprueba en la otra pestaña que los tres se movieron lo mismo; un Ctrl+Z los devuelve a la vez, Ctrl+Y los mueve de nuevo, y borra los tres. El encaje, el rectángulo y el giro/escala de grupo ya los cubre `constructor-grupo.mjs`.

Y `ia-habla.mjs` (IA7, 8927/5327, `E2E_SERVER_PORT`/`E2E_VITE_PORT`; `VOZ_MS` = duración del habla falsa): lo que una IA dice con `hablar` llega a quien está cerca y no a quien está lejos. Arranca su servidor con un agente registrado y el lanzador real `tools/mcp-mundo.ts --voz-cmd` por MCP/stdio, con un «programa de voz» falso (un seno de 800 ms); sin modelo, sin voz real, nada grabado. Dos páginas sin micrófono: A junto a la IA, B a 45 m (punto del mapa). `hablar` «cerca»: A lee la línea y recibe las 40 tramas (contador `voz.estado.recibidas`), B ni línea ni tramas; `hablar` «zona»: B lee la línea pero sigue sin tramas (la voz siempre es cerca); control: B vuelve junto a la IA y recibe las 40. Se corre sola: `node tools/e2e-piernas/ia-habla.mjs` (~30 s, lenta: `tools/auto.sh e2e` la salta sin `E2E_LENTAS=1`).

Y `avatares-auto-vrm.mjs` y `avatares-auto.mjs` (ANI1, los clips que un avatar se pone solo: caída, aterrizaje fuerte, tumbado, cogida confirmada, vuelo; `docs/extender/animaciones-auto.md`). La primera no usa navegador ni GPU: el `createAvatares` de verdad con un avatar de la casa y sus clips, alimentado cuadro a cuadro (60 por segundo) con lo que daría la simulación: un salto normal (no pide ni pone nada nuevo), una caída de 12 m (`caer` tras 0,35 s de caída, `aterrizar` una sola vez, y el reposo), la bandera de vuelo (`flotar`, y un vuelo que acaba a 6 m cae), estar derribado (`caer-muerto` sostenido con lo más bajo del cuerpo en el suelo, y de pie al levantarse) y una cogida confirmada (`coger` y vuelta al reposo); se le pasa el avatar por argumento (`nomad` por defecto). La segunda arranca sus propios servidores (un mundo donde todos vuelan, y un segundo mundo de usar y tirar en el puerto +2; `E2E_SERVER_PORT`/`E2E_VITE_PORT`, por defecto 8953/5353) y una página en cada uno: en el primero salta, vuela con `/volar`, aterriza desde unos 17 m con `/aterrizar` y lee, cuadro a cuadro desde dentro de la página (`__numinia.view.avatares()`), que el bucle de caída solo empieza tras un momento de caída, que el aterrizaje fuerte se reproduce una vez y que el reposo vuelve; en el segundo (con `derribado.json`, 8 s caído, y un guardián a 6 m de donde aparece la gente) el guardián se acerca y pega solo hasta dejar la vida en 0, el servidor derriba a la persona de verdad y la leg lee que el avatar se tumba (`caer-muerto`), que se sostiene mientras dura la tarjeta y que se levanta cuando el servidor la devuelve. `SHOTS=<carpeta>` guarda una foto del vuelo y otra del avatar tumbado. La primera (`-vrm`) sí lo tumba por el gancho `view.derribado` que llama `features/derribado`. Se corren solas: `node tools/e2e-piernas/avatares-auto-vrm.mjs` (~10 s) y `node tools/e2e-piernas/avatares-auto.mjs` (~1 minuto).

Y `carga-puerta.mjs` (la primera entrada falla; arranca su propio vite en 5339, `E2E_VITE_PORT`, y sus enchufes en 8939 y el siguiente, `E2E_PUERTA_PORT`): tres maneras de quedarse en «Cargando» sin botones (el socket cae antes de la bienvenida; calla y se va la red; el servidor está caído y sin red). Cada una debe enseñar el aviso con «Reintentar» y «Salir» (foco, teclado, 44 px) en menos de 20 s; sin servidor de mundo. El primer argumento, opcional, es la carpeta de las fotos.

Y `avatares-memoria.mjs` (A04-M3C, 9875/9876, `E2E_SERVER_PORT`/`E2E_VITE_PORT`; lenta): cuenta las texturas y búferes WebGL2 vivos antes y después de tres vueltas por varios avatares VRM; más de un 5 % por encima de la línea base es rojo. `LIBERACION=off` es el control (apaga la liberación en el módulo servido y debe salir en rojo); `SHOTS=<carpeta>` guarda dos fotos para mirar.

Y `banco-grafico.mjs` (lenta, 9870; `E2E_BANCO_PORT`): el banco de coste de dibujo entero (`npm run banco:grafico`, `docs/MEDIDAS.md`) contra su base.
