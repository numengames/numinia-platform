# Ficha técnica del motor

Para quien tenga que decidir si monta algo sobre el motor. La versión para máquinas es
[`limits.json`](../limits.json) (esquema `numinia-engine/limits@1`); un test (`test/limits.test.ts`)
comprueba que cada número tiene estado y fuente. **Medido** = lo mide una prueba del repositorio
(se nombra) y la cifra lleva fecha, versión (commit), aparato y orden. Las filas medidas antes del 27-12-2026
pueden no llevarlo todo todavía; su número está fijado en `test/limits.test.ts` y solo baja. **Ajuste** = un tope, un
presupuesto o una constante del código (no se mide; se dice dónde está). **Estimado** = viene de estudios, de lo que publican otros o
de una pasada a mano **sin informe guardado** (así se dice); se sustituye por una medida cuando exista.
Versión 1 · 15 de octubre de 2026; cifras del servidor y de la página revisadas el 18-10-2026 en
`30da0fd` (v0.10.0), en el PC de desarrollo (AMD Ryzen 9 7950X, 32 hilos, Linux 7.2.9, Node 24.21).

## Qué sale hoy en cada nivel

| Nivel | Qué es | Hoy |
|---|---|---|
| **Base** | funciona en todo navegador con WebGL2 | instancia en servidor, simulación determinista, predicción en el cliente, dibujo WebGL2, enjambre de bots, módulos de juego (medido) |
| **Mejorado** | se enciende solo donde la API existe | XR (VR y AR): hecho y probado con emulador, **sin aparato real** (X1); WebGPU (lo elige three.js; sin prueba propia); voz: **relé por WebSocket** (30 m, 8 voces por oyente, escenario; LiveKit pendiente, M17 trozo 2) |
| **Frontera** | opcional, detrás de un interruptor | WebTransport: **aún no implementado** |

Se detecta por capacidad, nunca por nombre de navegador.

## Servidor

**Ajustes, no cifras de capacidad** (`test/limites-codigo.test.ts`). Inactividad: 30 minutos, con aviso 60 s antes o a mitad del plazo si es más corto. [Portero](extender/portero.md): 5 minutos sin visitantes (máximo configurable 10 080 min; sin portero, apagado automático desactivado por defecto). Arranque: 30 s; respuesta a una petición de descanso: 5 s. El máximo de mundos simultáneos se establece por máquina, no se deduce del número de núcleos.

| Dato | Valor | Estado |
|---|---|---|
| Paso de simulación / reparto | 20 Hz / 10 Hz | **ajuste** del código (`TICK_HZ` en `packages/sim`, `snapshotEvery: 2` en `server.ts`); nada lo mide |
| Ticks seguidos al recuperar un atraso | como mucho **5**; el resto se descarta y el mundo va más lento (`/metrics`: `dilatacion`, `ticksDescartados`) | **ajuste** del código (`TICKS_SEGUIDOS_MAX`, `packages/server/src/bucle.ts`; `test/bucle-recupera.test.ts`) |
| Tráfico por persona (K=50 a 10 Hz) | tope 70 kbit/s. Sin red: **26,6 kbit/s** (`npm run gates`, 50 robots, 18-10 15:06 UTC, `30da0fd`). Por WebSocket **depende de cuánta gente hay en la sala** (cada uno recibe a sus 50 más cercanos): 14,3 con 25 robots, 26,8 con 50, 27,3 con 100 (`tools/swarm.sh`, 18-10, builds `39a9f73` y `d76d71a`) | tope: **ajuste** (`bandwidth_per_person_k50`); el tráfico, medido; los 27,2 kbit/s con 1.000 del 15-10, **sin informe guardado** |
| Plaza de 1.000, un hilo, sin red | tope tick p99 ≤ 25 ms. Sale **8,4–8,6 ms** (`npm run gates`, 18-10 14:41 y 15:06 UTC, `30da0fd`). Ojo: la puerta toma 80 ticks, así que su «p99» es **el peor de 80**; y no lleva piezas, sólidos, objetos ni red | tope: **ajuste** (`tick_p99_plaza_1000`); el tick, medido (`tools/gates.mjs`) |
| Plaza de 1.000 por WebSocket real (robots en el mismo PC) | tick p99 16–23 ms (14-10; el RUNLOG de ese día dice 17–23) | **sin informe guardado** (`tools/swarm.sh`) |
| Memoria del servidor vacío | **161–164 MB** de RSS (`GET /metrics` a los 14–17 s de arrancar, 18-10 15:08 UTC, `30da0fd`); 160–166 MB en `39a9f73`/`d76d71a` y 146–160 MB con 100 robots (18-10) | lectura a mano de `/metrics` (la orden, en la nota de `memory_rss_1000_people` de `limits.json`) |
| Memoria con 1.000 conectados | 169 MB (15-10): **no cuadra** con lo que ya ocupa en vacío; hay que volver a medirlo | **sin informe guardado** |
| Conectar 500 bots | **0,81 s** la peor de 3 rondas (810, 795, 796 ms; 10-12, `472df216`, PC cargado, 0 fallos). Antes: ~0,4 s a mano (15-10) | medido (`tools/limite-conexion.ts`; la orden, en `bots_connect_500` de `limits.json`) |
| Comprobar una restauración de 10 000 objetos y 2 000 personas (3,79 MB) | bloqueo continuo del hilo del servidor **≤ 34 ms** (22,7–33,8 ms en 12 pasadas; mediana 24,6–27,0 ms) frente a 63–80 ms antes; tiempo total ≈ 65–83 ms. Por encima de ≈ 6 MB en una sola pieza la lectura indivisible pasaría de 50 ms (extrapolación, SIN PROBAR) | medido (`test/restaurar-bloqueo.test.ts`; 21-12, PC de desarrollo, aislador, nice 19; la prueba guarda el tope de 50 ms, un tick)|
| Último sitio de cada persona tras un reinicio | vuelve a su último sitio aceptado; tras SIGTERM no se pierde nada, tras una caída (SIGKILL) como mucho **10 s** de recorrido y 1 m (`session_spot_saved_loss_on_crash`); vale **30 min** y solo con `?reanudar=1` | **ajuste** del código (`SITIO_CADA`, `SITIO_MIN_M`, `SITIO_VALE_MS` en `packages/instance/src/index.ts`; `test/limites-codigo.test.ts` los lee); `test/sesion-vuelta.test.ts` lo prueba con un servidor real |
| Personas por instancia, un hilo | PC de desarrollo: 100 medidas el 18-10 con `tools/swarm.sh` (tick p99 3,3–4,2 ms; informes guardados fuera del repo, en la carpeta de la ola 1 de rendimiento); 1.000 el 15-10 **sin informe guardado**. VPS-1 ~500, VPS-2 ~1.000 | medido hasta 100; 1.000 sin informe; VPS estimado |
| Sitios por mundo (asientos) | **128** (`asiento_sitios_max` en `limits.json`) | `SITIOS_MAX`; `test/asiento.test.ts` prueba que 128 caben y el 129.º se deja fuera con aviso; ancho de banda K=50 con sala llena sin medir |
| Cápsulas desplegadas por mundo (CAP1) | **32** a la vez (`capsulas_max` en `limits.json`); una por persona, a 5 m, avisos a 40 m, una cada 2 s por persona | `CAPSULAS_MAX`; `test/capsulas.test.ts` prueba que caben 32 y la 33.ª se rechaza diciendo cómo arreglarlo; coste del tic con las 32 desplegadas sin medir |
| Conexiones por dirección de red (O4a) | **20** a la vez por dirección (`connections_per_ip` en `limits.json`); `MOTOR_MAX_CONN_IP=<n>` lo cambia, `0` lo quita. Pasado el tope, la puerta se cierra con el código **4006** y el motivo «too many connections from your address (max N): close other tabs or devices, or raise MOTOR_MAX_CONN_IP»; la página lo dice en su idioma y `/metrics` cuenta `rechazadasIp` (`result="rejected_ip"` en `/metrics.prom`). Detrás de un proxy: la dirección es la última de `X-Forwarded-For` si el socket es local o si `MOTOR_PROXY_CONFIABLE=si`; un socket local sin esa cabecera (desarrollo, bots, pruebas) no cuenta; IPv6 cuenta por /64 | **ajuste** del código (`packages/server/src/tope-ip.ts`); `test/tope-ip.test.ts` prueba que se cierra, nadie ha medido cuántas personas comparten una dirección |
| Volver sin identidad desde la misma dirección (A05-M4) | un veto, una expulsión o un silencio alcanzan **60 min** (`sanction_inherited_min`), o lo que duren si es menos, a las identidades que **nacen** en esa dirección; la que ya existía entra como siempre. **60** identidades nuevas por minuto y dirección (`new_identities_per_ip_min`; si `MOTOR_MAX_CONN_IP` es mayor, ese número; con `0`, sin tope), más = cierre 4006. **256 MB** en **24 h** de subidas por dirección entre quienes no tienen rol ni pase (`upload_per_ip_max`, `upload_per_ip_window_h`), más = 507. La dirección no se guarda: solo una clave en memoria que cambia en cada arranque | **ajuste** del código (`packages/server/src/origen.ts`); `test/origen.test.ts` lo prueba; las cifras son una elección, sin medir |
| Decir quién eres al entrar | **60 s** (`identify_within_ms`); pasado el plazo, cierre 4005 y su sitio queda libre. Quien se presentó y no da señales sale por inactividad (`visitor_idle_min`, 30 min) | **ajuste** del código (`PRESENTARSE_MS`); `test/sin-presentarse.test.ts` |
| Tramas por conexión (A03-M8) | **1500/s** sostenidas (`connection_frames_per_s`) y hasta **20 000** de golpe (`connection_frames_burst`); cuentan todas, también las de texto. Lo más que manda una página son unas 514/s. Al pasarse, el servidor cierra esa conexión con el código **4010** y el motivo «inundacion: demasiadas tramas» (a 10 000/s, en unos 2,4 s); las subidas de ficheros van por HTTP y no cuentan | **ajuste** del código (`TRAMAS_CONEXION_S`, `TRAMAS_CONEXION_RAFAGA`); `test/inundacion.test.ts` lo prueba |
| Conexión que no traga lo que se le manda | con más de **64 KiB** pendientes de envío no recibe instantánea (`snapshot_buffer_max_bytes`); si sigue así **10 s**, se corta (`snapshot_stall_ms`) | **ajuste** del código (`SNAPSHOT_BUFFER_MAX`, `SNAPSHOT_STALL_MS` en `packages/instance`); `test/contrapresion.test.ts` |
| Entradas de movimiento en espera | como mucho **8** por jugador (`input_queue_max`); las que sobran se descartan y se cuentan en `/metrics` | **ajuste** del código (`MAX_QUEUE`); `test/entradas-descartadas.test.ts` |
| Personas cuyo último sitio se recuerda | como mucho **1024** (`session_memory_people_max`); se olvida primero a la más antigua | **ajuste** del código (`RECUERDO_MAX`) |
| Colisión de malla | **50 000** triángulos por objeto (`collision_mesh_triangles_max`), **64** objetos por mundo (`collision_mesh_objects_max`) y **1.000.000** de triángulos entre todos (`collision_mesh_total_triangles_max`): el que no cabe se queda sin colisión, el registro del servidor dice cuál y los demás siguen | **ajuste** del código (`packages/sim/src/colision-glb.ts`); `test/colision-glb.test.ts`, `test/datos-plegado.test.ts`, `test/colision-tope-total.test.ts` |
| Clips de QA del Graboso (`POST /qa/clip`, solo con `MOTOR_QA=1`) | **64 MB** por clip (`qa_clip_max_mb`; más = 413) y **2048 MB** entre todos los de un mundo (`qa_clips_total_mb`; más = 507); un clip a la vez por dirección de red (429) y 2 en total (503); se guardan en `<MOTOR_MUNDO>/sesiones/clips/` y no se purgan solos | **ajuste** del código (`packages/server/src/clips-qa.ts`); `test/clips-qa.test.ts` prueba los topes, ninguna prueba mide el tamaño real de un clip de 60 s |
| Voz del probador en QA (`POST /qa/voz`, solo con `MOTOR_QA=1`) | trozos de ~30 s; **8 MB** por trozo (`qa_voz_trozo_max_mb`; más = 413) y **1024 MB** entre todos los de un mundo (`qa_voz_total_mb`; más = 507); un trozo a la vez por dirección de red (429) y 4 en total (503); se guardan en `<MOTOR_MUNDO>/sesiones/voz/` con la hora UTC de inicio en el nombre y no se purgan solos | **ajuste** del código (`packages/server/src/voz-qa.ts`); `test/voz-qa.test.ts` prueba los topes, ninguna prueba mide el tamaño real de un trozo de 30 s |
| Voz por cercanía (relé WebSocket, U10 + M17 trozo 1) | 30 m y área de interés; como mucho 8 voces por oyente (`voz_tope`); el escenario llega a todos. Ancho de banda de bajada por oyente (Opus 32 kbit/s, 86 B/trama con cabecera): **34,4 kbit/s por voz**, 8 voces = **275,2 kbit/s** como máximo (12 hablantes sin tope serían 412,8); una voz de escenario, 34,4 | medido (`test/voz.test.ts`, 30-10) |
| Voz por cercanía (LiveKit, M17 trozo 2) | 230 suscripciones por núcleo | estimado (LiveKit) |
| Script de una app (M20) | **50 ms** de CPU por llamada y **500 ms** de CPU al cargar (`app_script_cpu_ms`, `app_script_load_ms`); en reloj de pared se corta a las **5 veces** (`app_script_wall_factor`: 250 ms por llamada, 2,5 s al cargar; es lo que corta una función nativa larga, que no contesta cuánta CPU lleva); el hilo tiene **10 s** para arrancar, fuera del tope de carga (`app_script_boot_ms`); 64 MB de montón y 8 a la vez. Lo que deja en cola al responder cuenta en la misma llamada. **64 MB** en búferes fuera del montón (`app_script_buffers_mb`; el doble mientras corre); **50** líneas de registro y **50** `emit` por segundo (`app_script_log_per_s`, `app_script_emit_per_s`), de **16 kB** cada `emit` o respuesta (`app_script_data_max_kb`): lo que sobra se descarta y se cuenta. Tras dos cortes seguidos espera 1, 2, 4… s antes de volver, hasta **60 s** (`app_script_pause_max_s`). En el cable del mundo: **20** sucesos por segundo a cada script (`app_script_events_per_s`), **10** `emit` y `hacer` por segundo (`app_script_verbs_per_s`) y cadenas de **4** pasos como mucho (`app_script_chain_max`) | **ajuste** del código (`limits.json` dice dónde está cada uno); lo prueban `test/guion.test.ts`, `test/guion-topes.test.ts`, `test/apps-ejecutar.test.ts`, `test/apps-mundo.test.ts` |

Máquinas (OVH, sin IVA; [ovhcloud.com/fr/vps](https://www.ovhcloud.com/fr/vps/), leído el 18-10-2026): VPS-1 3,81 €
(**2 vCores, 4 GB**), VPS-2 7,21 € (4 vCores, 8 GB), SYS-3 (8 núcleos dedicados) 41,99 €. La página en español
enseña otra gama (VPS-1 con 4 vCores y 8 GB por 5,52 €): mira la de tu país antes de comprar. Las estimaciones de
personas suponen un núcleo compartido porque el motor usa **un hilo por instancia**; los vCores de más no suben esa
cifra, sirven para Caddy, los robots de prueba o una segunda instancia. Hasta 1.000 en una instancia basta un hilo;
más allá habría que repartir por regiones.

### Piezas a ritmo real / Paced scene · 2026-12-29 UTC

**Medido en local, sin red; no es aforo. / Local synthetic run, no network; not capacity.**
Candidato sin commit sobre `90c66892`, Linux x64, Ryzen 9 7950X, Node 24.21.0, CPU 2–31. Repetir en procesos separados:

```sh
nice -n 19 taskset -c 2-31 node --expose-gc tools/deriva-sostenida.mjs --ventana 30000
nice -n 19 taskset -c 2-31 node --expose-gc tools/deriva-sostenida.mjs --ventana 30000 --sin cable
```

La misma [escena del banco](MEDIDAS.md#el-banco-con-las-piezas-puestas-bench---escena-piezas-c3), semilla 7, 1.000 bots, K=50. Cada proceso mantiene su instancia tras 60 pasos de calentamiento. Cinco ventanas de 600 pasos cada 50 ms según plazos fijos, no cinco reinicios. Carga inicial 1,44 y 1,46; al cerrar ventanas 1,12–2,04, steal 0 %. De 21:54:53 a 22:00:08. Dispersión = desviación típica muestral entre ventanas dividida por su mediana.

| Medida / Metric | 20 zonas / zones | Sin zonas / No zones |
|---|---:|---:|
| Tick con envío, p50 / p99 agrupados (1.500 por serie), ms | 12,740 / 15,999 | 10,390 / 13,774 |
| Dispersión del p50 / p99 | 1,04 % / 0,96 % | 1,55 % / 4,56 % |
| Respuesta desde el plazo hasta terminar el tick, incluidos bots, p99 (3.000), ms | 17,005 | 14,665 |
| Respuestas > 50 ms | 0 | 0 |
| Gancho de disparadores, mediana de las medias por paso, ms | 2,190 | 0,001 |
| Salida por bot, mediana (mín.–máx.), kbit/s simulados | 90,386 (89,935–91,336) | 69,184 (68,685–71,031) |
| Deriva del p99 de envío / respuesta, última menos primera, ms | −0,280 / −0,337 | −1,404 / −1,539 |
| Heap / RSS tras GC, última menos primera, KiB | −4.547 / −2.800 | −4.563 / −1.420 |

Registro por ventana en orden: `p99 envío (ms) / heap tras GC (KiB) / RSS tras GC (KiB)`.

- Con zonas: `15.999/40028/321940`, `15.830/35172/318116`, `15.738/35226/318116`, `16.053/35480/318628`, `15.719/35481/319140`.
- Sin zonas: `14.597/39247/291004`, `13.361/39404/292028`, `13.579/34797/288548`, `13.077/34676/289328`, `13.193/34684/289584`.

`--sin cable` quita zonas y sus efectos, no el registro del gancho. La diferencia (+2,225 ms de p99 y +21,202 kbit/s de mediana con zonas) no es ahorro garantizado. `sentBytes()` cuenta mensajes de aplicación, no cabeceras ni Internet. **Con piezas se superan los 70 kbit/s de referencia en las cinco ventanas con zonas**; incluso sin zonas una supera esa cifra. Las puertas de 70 kbit/s y 25 ms se aplican a sus escenas básicas, no a esta. El GC forzado entre ventanas separa las muestras de memoria del cronómetro; el proceso incluye bots e instrumentación. No descarta fugas a largo plazo ni mide el bucle de producción. / The base budgets do not certify this scene. Memory includes bots; short windows cannot rule out leaks.

## Presupuesto de tamaño de mensajes (H3b)

Tope de una trama de la página al servidor: **2048 bytes** (`maxPayload` del WebSocket, `PASE_MAX` en `net`). Solo el mensaje
PASE usa más de 1024; `wsTransport` corta cualquier otro tipo que pase de 1024, como antes. Subir `maxPayload` hasta 2048 y no más:
hace falta para que quepa el pase (medido 630–1.813 bytes; un tope de 1.536 no cubriría el peor caso de hoy). Una trama de más de
2048 la cierra la librería (abuso); un mensaje mal formado, repetido o tardío se cuenta y no cierra nada.

| Mensaje (tipo) | Sentido | Tope | Por qué | Holgura | Mayor tamaño real | Estado |
|---|---|---|---|---|---|---|
| INPUT (1) | página → servidor | 6 | fijo: secuencia, dos ejes, botones | 0 (formato fijo) | 6 | medido (`test/mensajes-tope.test.ts`) |
| PING (3) | página → servidor | 5 | fijo | 0 | 5 | medido (ídem) |
| IDENTITY (10), petición | página → servidor | 201 | token de invitado (`g1.<id>.<día>.<firma>`) o billete `a2.` de un agente de fuera (ADR-080, hasta 200 caracteres) | 823 bytes bajo el corte de 1024 | 47 (invitado) | medido (`test/mensajes-tope.test.ts`; el tope, en `test/pase-cable.test.ts`) |
| PASE (12) | página → servidor | 2048 | el pase de numinia.com | 11 % sobre el peor caso emitible | 630 (un rol), **1.813** (5 roles CJK, 8 permisos, nombre de 40) | medido (`test/pase-cable.test.ts`) |
| PASE (12), IA de organización | puente → servidor | 2048 (el mismo) | el pase de una IA (suma `kind`, `state` y un `sub a_…`; nombre y roles como una persona) | 17 % sobre el peor caso emitible | 551 (un rol, nombre corto), **1.693** (5 roles CJK, nombre de 40, 2 permisos: una IA solo lleva entrar y construir) | medido (`test/pase-ia.test.ts`) |
| REPORT (9) | página → servidor | 1000 | un informe JSON; la página recorta `ua`/`gpu` si no cabe | 20 % sobre lo visto | 799 guardados (entrada) | medido en sesiones locales; **sin medir en aparatos reales** |
| VOICE (11) | página → servidor | 704 | 4 de cabecera + 700 de trama | 380 bytes (54 %) | 324 (20 ms µ-law) | medido (`test/mensajes-tope.test.ts`) |
| VOZ_IA (18), clip a una IA | página → servidor | 964 | 4 de cabecera + hasta 960 de µ-law 16 kHz (60 ms); un clip son hasta 334 piezas (20 s = 320 000 bytes, tope duro); el servidor solo lo pasa a la conexión de la IA de esa burbuja, sin abrirlo ni guardarlo, y solo si quien lo manda está dentro de ella. Sin tope de ritmo en local | 60 bytes (6 %) | 964 (pieza llena) | medido (`test/voz-ia.test.ts`); **sin medir en aparatos reales** |
| VOZ_IA (18), línea | servidor ↔ IA ↔ página | 204 | 4 de cabecera + hasta 200 de texto: lo entendido por el oído de la IA (hacia la persona) o el motivo del rechazo (del mundo a la persona) | — | 20 | medido (`test/voz-ia.test.ts`) |
| CORTAR_IA (19), cortar a una IA | página → servidor → IA | 4 | 4 de cabecera y nada más: «para esta IA» hacia el servidor, «lo cortó esta persona» hacia la IA; el servidor solo lo pasa a la conexión de la IA de esa burbuja y solo si quien lo manda está dentro de ella; no se guarda. Sin tope de ritmo en local | — | 4 | medido (`test/voz-ia.test.ts`) |
| PANTALLA (17), trozo de imagen | página → servidor | 1.011 | 11 de cabecera + hasta 1.000 de imagen codificada (WebCodecs, VP8 o H.264); una imagen se corta en hasta 128 trozos y el servidor los pasa en orden, sin abrirlos ni guardarlos. Tope por pantalla: 250 kB/s, 22 imágenes/s y 400 trozos/s; pasado el tope se tira la imagen entera y las siguientes hasta la próxima clave | 13 bytes (1,3 %) | 1.011 (trozo lleno); una imagen de 1280×720 a 1,2 Mbit/s son ~10 trozos de media | medido (`test/pantalla-red.test.ts`); **sin medir en aparatos reales** |
| PANTALLA (17), empezar / parar | página → servidor | 40 | 8 de cabecera + nombre de la pantalla (hasta 32); parar, 3 + nombre | — | 14 | medido (`test/pantalla-red.test.ts`) |
| PANTALLA (17), trozo de imagen | servidor → página | 1.013 | 13 de cabecera + hasta 1.000; solo a quien está a 40 m o menos de la pantalla de vídeo y no la ha dejado atrás, y solo desde la siguiente imagen clave | 11 bytes (1,1 %) | 1.013 | medido (`test/pantalla-red.test.ts`) |
| PANTALLA (17), estado / pide clave | servidor → página | 47 / 4 | quién comparte, en qué pantalla, con qué codec y tamaño, y por qué acabó o se rechazó; a quien comparte, la petición de una imagen clave | — | 22 / 4 | medido (`test/pantalla-red.test.ts`) |
| PANTALLA (17), sonido | página → servidor | ~330 (tope 1.009) | 9 de cabecera + un paquete Opus de 20 ms (hasta 1.000): el sonido de la pantalla o del archivo compartido, 96–128 kbit/s. Guarda propia por pantalla: 24 kB/s y 75 paquetes/s; lo que pasa se tira. Un servidor anterior lo cuenta como mensaje malo y sigue | 15 bytes (1,5 %) | 1.009 (paquete lleno) | medido (`test/pantalla-red.test.ts`; navegador: 50 paquetes/s, 128 kbit/s) |
| PANTALLA (17), sonido | servidor → página | ~330 (tope 1.011) | 11 de cabecera + el paquete tal cual, a los mismos que ven la imagen; una página anterior lo ignora | 13 bytes (1,3 %) | 1.011 | medido (`test/pantalla-red.test.ts`) |
| FEATURE (7), intención | página → servidor | sin tope propio (campos con `maxBytes`) | texto empaquetado por esquema | 820 bytes bajo el corte de 1024 | 204 (`chat.decir`) de 26 intenciones | medido (`test/mensajes-tope.test.ts`) |
| SNAPSHOT (2) | servidor → página | sin tope (K=50) | 30 de cabecera + 6–8 por visible; si alguien acaba de ser puesto en otro sitio a propósito (teletransporte), 1 + 4 por cada uno durante 5 ticks | — | 330 con K=50 (sin saltos) | medido (ídem); la cola de saltos, calculada |
| LATIDO (16) | página → servidor | 2–3 | tipo + pestaña de fondo + actividad opcional; cada 400 ms. El servidor da por caída a la página que latió y calla 15 s (150 s en segundo plano); la página avisa a los 1,5 s si calla el servidor | — | 3 | calculado (`test/latido-salto.test.ts`, `test/inactividad.test.ts`) |
| INACTIVO (20) | servidor → una página | 3 | tipo + segundos u16; 65535 cancela el aviso. Cierre 4009 sin reconexión automática | — | 3 | calculado (`test/inactividad.test.ts`) |
| ACEPTAR (14) | página → servidor | 900 (`ACEPTAR_MAX`) | 1 de tipo + JSON `{versiones: {capa: versión}, datos: [id…]}` con lo que la persona acepta de las condiciones de entrada; hasta 4 capas y 40 ids de 40 caracteres como mucho, pero el tope de bytes llega antes. Solo cuenta si la persona ya se identificó, y no más de 5 por segundo (el resto se cuenta como malo) | 124 bytes bajo el corte de 1024 | 55 (la capa de ejemplo y un punto de datos), 28 (rechazarlo todo), 866 (el mayor que cabe: 2 capas con versión de 40 y 21 ids de 32) | medido (`test/ficha-mensajes.test.ts`, el tope; `test/condiciones-puerta.test.ts`, el rechazo) |
| CONDICIONES (13), pedir | página → servidor | 1 | solo el byte de tipo: «mándame las condiciones»; se puede pedir en cualquier momento, también antes de identificarse. Cualquier otra longitud se cuenta como mala | 0 (formato fijo) | 1 | medido (`test/ficha-mensajes.test.ts`) |
| WELCOME (5) | servidor → página | fijo | — | — | 30 | medido (ídem) |
| PONG (4) | servidor → página | 5 | fijo: 1 de tipo + los 32 bits de la hora que traía el PING, devueltos tal cual; con ellos la página mide su latencia | 0 (formato fijo) | 5 | medido (`test/ficha-mensajes.test.ts`) |
| CATALOG (6) | servidor → página | sin tope | JSON de todo lo que corre el servidor | — | 32.863 (se manda una vez al entrar) | medido (ídem) |
| FEATURE (7), evento | servidor → página | sin tope | esquema | — | 902 (`pnj.dialogo`) | medido (ídem) |
| STATE (8) | servidor → página | sin tope | esquema | — | 393 (`misiones`, calculado) | medido (ídem) |
| CONDICIONES (13), estado | servidor → página | sin tope (el fichero `condiciones.json` del mundo lo limita a 64 KiB) | 1 de tipo + JSON `condiciones-estado@1`: si la puerta está puesta, si estás dentro, qué capas te faltan y lo que el servidor guarda de ti. Con el texto completo de las capas (`capas`) al entrar y cuando se pide; sin él, como respuesta a ACEPTAR (y al apagar la puerta, a quien ya se identificó). Con la puerta apagada, al entrar solo se manda si se pide | — | 457 (oferta con el texto de ejemplo de la casa), 174 (respuesta a ACEPTAR), 93 (puerta apagada, si se pide); con texto de verdad, del orden del fichero (hasta ~64 kB) | medido (`test/ficha-mensajes.test.ts` los de ejemplo; el máximo, por el tope del fichero, calculado) |
| LEYENDO (15) | servidor → página | 901 (300 entidades por mensaje; una lista más larga va en varios) | 1 de tipo + 3 por persona (entidad en 2 bytes y un estado: 1 = leyendo las normas, 0 = ya no): quién está aún leyendo las condiciones, para dibujarle una burbuja. Solo un mundo con la puerta puesta lo manda: un cambio (4 bytes) cuando alguien llega, acepta o se va, y la lista entera una vez a quien se conecta; nada por tick ni en el SNAPSHOT | 123 bytes bajo el corte de 1024 | 4 (un cambio), 901 (lista llena) | medido (`test/ficha-mensajes.test.ts`) |

Los mensajes del servidor a la página no los limita el servidor (el navegador no pone tope); la columna «tope» de la bajada es
«sin tope». Los tamaños de bajada están aquí porque conviene saberlos, no porque haya un límite que defender.

Atención (no se ha cambiado ningún otro tope):
- **PASE**: el emisor (`numinia-web` `world-pass.ts`) corta los roles a 40 caracteres pero **no el nombre de la persona**: con
  200 caracteres el pase mide 2.423 y el motor lo rechaza sin que la persona lo sepa (cae a visitante, sin aviso porque la
  página no llega a enviarlo). Pedir a numinia.com que corte `name` a 40 (el motor ya lo hace) deja 11 % de holgura.
- **REPORT**: el informe de entrada guardado ya mide 799 de 1000. Si se añaden campos a `SHAPES` (`sesiones.ts`), mídelo antes;
  la página ya recorta `ua` y `gpu` a 60 si no cabe.
- **Intenciones FEATURE**: no tienen tope de trama propio; hoy la mayor es 204 bytes. Una función con un texto largo (p. ej. 1.000
  bytes) pasaría de 1024 y cerraría la conexión; `defineFeature` no lo avisa todavía.
- **Evento `pnj.dialogo`** (902 bytes, bajada): cerca de 1024 por convención; sin efecto hoy.

## Módulos de juego (funciones)

Cada función (gestos, y las que vengan) vive en `features/<id>/` y entra por el enchufe; receta en
[`EXTENDER.md`](EXTENDER.md). Los topes son **ajustes** del código (`limits.json` dice dónde está cada uno); los prueban
`test/feature.test.ts` y `test/chat.test.ts`.

| Dato | Valor |
|---|---|
| Ritmo por defecto de cada intento | 4 por segundo y jugador, ráfaga de 8 (cada intento puede declarar el suyo) |
| Intentos en espera por jugador | 32 por tick; el resto se tira y se cuenta |
| Alcance por defecto de un evento «cerca» | 32 m |
| Alcance por defecto de un rayo (`api.rayo`) | 50 m (`feature_ray_reach_default`); la función puede pedir otro |
| Chat cercano en multitud (J3b) | cada oyente recibe como mucho **4 líneas por segundo** (`CERCA_TOPE`, ventana de 20 ticks), las de quienes están más cerca; la propia vuelve al momento. Con 200 hablando a la vez a menos de 20 m, el peor cliente recibe 495 B de chat en la ventana (sin tope: 20.200 B). **Medido** (`test/chat.test.ts`, «crowd (J3b)») |
| Campo de texto | hasta 512 bytes |
| Petición a una ruta de función (POST) | hasta 4 KB |
| Estado compartido | sin sitio, a todos; con sitio (`at`), solo a quien está cerca (J9); se guarda si se declara (S4) |
| Coste si no hay funciones | ninguno: no viaja ningún mensaje nuevo y los de antes no cambian |
| Música del mundo (PZ2, `features/musica`) | hasta **16 altavoces** por mundo (`musica_altavoces_max`, *estimated*) y pistas `.ogg`/`.mp3` de hasta **8 MB** (`musica_pista_max_mb`, *estimated*: el tope de subida; unos 8 min a 128 kbit/s por cálculo, no medido). Se oye por streaming, un elemento de audio por altavoz que suena cerca; sin altavoces la pieza no cuesta nada. Probado por `test/musica.test.ts` y `tools/e2e-piernas/musica.mjs` |
| Cambiar de aspecto (PZ3, `features/aspecto`) | hasta **16 aspectos** (`aspecto_aspectos_max`), **32 armarios** (`aspecto_armarios_max`) y **32 zonas de disfraz** (`aspecto_zonas_max`) por mundo, todos **ajustes** que prueba `test/aspecto.test.ts`; los que sobran se dejan fuera con un aviso. Sin `entorno/aspectos.json` la pieza no cuesta nada |
| Plataforma de salto (trampolín) | altura fijable **1–25 m** (`trampolin_altura_max_m`, **ajuste**; `test/trampolin.test.ts` prueba la cima a ±10 % en 1, 3, 5, 10, 14, 20, 22, 24 y 25 m), hasta 32 plataformas por mundo, empuje de lado hasta 20 m/s. El campo `altura` del estado sigue en 8 bits: formato de red sin cambio |
| Paquete del puente del mundo (`tools/empaquetar-puente.mjs`) | como mucho **242 000 bytes** sin minificar (`puente_paquete_max_bytes`, **ajuste**; 241 805 B hoy). Subió por el bloque de imagen de `ver` (A10-M2) y por el sonido de las pantallas compartidas. Lo vigila `test/puente-sin-node.test.ts` |
| Imagen para una IA (`ver`, A10-M2) | una cada **2 s** por puente (`ver_min_ms`), PNG de 512×512 de como mucho **65 536 bytes** (`ver_png_max_bytes`), los dos **ajustes**; con 100 objetos: 3 966 bytes y 1,8 ms de mediana (2,9 la peor de 50), *measured* en `test/mcp-ver.test.ts` |

### Luz de relleno sin HDR

| Dato | Valor |
|---|---|
| `luz.ambienteSinHdr` (`entorno@1`) | 0–10; relleno de los niveles que se dibujan sin luz HDR (gafas, móvil, o HDR apagado en ajustes). Sin la clave o 0: el de `luz.ambiente`, como siempre (`test/entorno-relleno.test.ts`) |
| `luz.relieve` (`entorno@1`) | 0–1; inclina el eje de la luz de relleno hasta 45° hacia el sol o la luna. Sin la clave o 0: vertical, como siempre. Solo mueve un uniforme (`test/sim-13.test.ts`); coste por cuadro sin medir en aparato |
| Sombras de contacto (`contact_shadows_max`, **ajuste**) | A 128 manchas hasta 40 m; B y C 64 hasta 25 m; D 32 hasta 15 m. Una sola llamada de dibujo para todas (`test/contacto.test.ts`); coste de GPU sin medir en aparato |

### Zonas de nado

| Dato | Valor |
|---|---|
| `agua.zonas` (`entorno@1`) | hasta **8** por mundo (`agua_zonas_max`, **ajuste**); rectángulos sin giro de 1 a 4000 m de lado, centro a ±2000 m, un solo `nivel` para todas (±500 m). Sin `zonas`, el nivel vale en todo el mundo; sin `agua`, nadie nada (`test/acelerar-43.test.ts`) |
| Tamaño del mensaje | 8 zonas con los valores más largos: 271 de 272 bytes de texto; `entorno.ajustar` con el resto lleno: 991 bytes (`test/acelerar-43.test.ts`). Con todos los campos al máximo, incluidos `reactivo`, `luz.relieve` y los 272 bytes de zonas: **992 bytes** de 1024, *measured* en `test/agua-integrada.test.ts` |

### Estado derribado y muerte segura (Y45, Y46, Y47, Y45b)

Caer no es morir (pieza `derribado`, `docs/extender/derribado.md`). Apagada, no cuesta nada y la caída es la de siempre. Todo son **ajustes** (constantes de
`features/derribado/feature.ts` y del fichero del mundo) que comprueban `test/derribado.test.ts` y `test/derribado-pagina.test.ts`:

| Dato | Valor |
|---|---|
| Interruptor | fila «Estado derribado» en la ventana Funcionalidades (quien dirige o manda); se guarda en `entorno/derribado.json` (`activa`). Sin fichero, apagada |
| Quién cae | la persona a la que la criatura quita toda la vida, y la golpeada en PVP hasta Aletargado (la misma pieza; sin ella, 5 s y 10 s como antes) |
| Tiempo derribado | 30 s por defecto; el mundo lo fija entre 5 y 120 s (`tiempoS`) |
| Alcance de quien levanta | 2,5 m (más la holgura de interacción); «E», el botón «Levantar» (el derribado más cercano a su alcance) o `levantar` de un agente |
| Qué se avisa y a quién | a 40 m: cae, ayuda, levanta, reaparece; a la persona: «Estás derribado» |
| Llamar a ayuda | una vez cada 5 s por persona |
| `muerteSegura` | `true` por defecto: **no se pierde nada** al caer ni al reaparecer (Y49). `false` solo lo declara (la tarjeta y el aviso lo dicen): el motor no quita nada, así que lo que un mundo pierda lo implementa y lo cuenta en su propia ficha |
| Punto de reaparición | `reaparicion { x, y?, z }` en `derribado.json`; sin él, el último punto seguro |
| Coste sin derribados | ninguno: el gancho del tic sale a la primera línea; la huella de la simulación no cambia |

## Objetos del mundo (H1)

Lo que se coloca y se queda (`features/objetos`): un modelo de la biblioteca de la casa (`activos/`, CC0) con su
sitio, giro, escala y nombre. Los topes son **ajustes**; el coste de entrar, medido por `test/objetos.test.ts`.

| Dato | Valor |
|---|---|
| Objetos por zona | hasta 2.000; la lista entera llega a quien entra |
| Entrar en una zona llena (2.000) | 186,8 kB en 2.001 mensajes; 0,3 ms del servidor por persona (pasada a mano del 15-10: la prueba solo comprueba < 200 ms) |
| Quién construye | por rol (H3, personas y agentes igual); @todos sí o no lo guarda el mundo (`MOTOR_CONSTRUIR` solo siembra uno nuevo; luego `/construir todos\|nadie`) |
| Deshacer | los 50 últimos cambios de cada constructor; un arrastre de menos de 1 s cuenta como uno |
| Ficheros | `GET /a/<sha256>.glb`, caché de un año; se bajan 4 a la vez, el más cercano primero |
| Animación | la primera del modelo, en bucle, solo a menos de 40 m (móvil frío) |
| Trazos pintados en VR (J18b) | hasta 40 vivos por persona (contados por quien los firmó; borrar o deshacer devuelve el sitio) y 300.000 triángulos de trazos por mundo (puntos × 16 por trazo: 31 trazos llenos); el servidor lo decide al colocar o duplicar, leyendo los puntos del fichero. Un trazo: 600 puntos, 32 kB, 9.600 triángulos como mucho. Un trazo que no cabe no deja fichero: la página pregunta antes de subirlo (`cupo`) y el servidor quita a los 10 min el fichero .trazo que se subió y no se colocó. Son **ajustes**; los prueban `test/trazo-topes.test.ts`, `test/trazo-sin-colocar.test.ts` y `tools/e2e-piernas/pincel-vr.mjs` |

## Subir tus ficheros (H9)

Soltar un `.glb` en el mundo (o «Subir modelo…») lo sube por su sha256 y lo coloca donde se suelta. Solo quien puede
construir. Los topes son **ajustes**; los prueban `test/subidas.test.ts` y `tools/e2e-piernas/subir.mjs`.

| Dato | Valor |
|---|---|
| Quién sube | quien puede construir (billete de invitado I1 en `Authorization: Bearer`; sin él 401, sin permiso 403) |
| Tipos | glb, vrm, png, jpg, webp, ktx2, hdr, mp3, ogg, mp4, webm (otro: 415) |
| Tope por fichero | glb y vrm 12 MB (como el motor de referencia) · png, jpg, webp 4 MB · ktx2, hdr, mp3, ogg 8 MB · mp4, webm 32 MB (más: 413) |
| Tope entre todas | 1 GB por servidor (más: 507); 4 subidas a la vez (más: 503) |
| Tope por identidad | 128 MB por identidad de invitado (más: 507, con el tope y lo usado; `upload_per_person_max`, **ajuste**; `test/subidas.test.ts`); la suma se rehace de `subidas.jsonl` al arrancar |
| Comprobación | el servidor calcula el sha256 y lee el fichero: un .glb entero (cabecera, trozos, JSON), el resto por sus primeros bytes (mal: 422) |
| Presupuesto de un modelo (A04-M4) | un .glb o .vrm nuevo se mide al subirlo. **Aviso, y entra**, por encima de 100.000 triángulos, 2.048 px de textura o 128 MB de texturas en la GPU; **se rechaza** (422) por encima de 2.000.000, 8.192 px o 1.024 MB. El mensaje (es/en) dice cuánto tiene, cuánto cabe y cómo arreglarlo. Lo ya subido no se mide. Cifras **estimadas** (`upload_model_*` en `limits.json`), comprobadas por `test/presupuesto-glb.test.ts` |
| Repetidos | la página pregunta antes (`HEAD /a/<sha256>.glb`); lo que ya está no se sube ni se guarda dos veces |
| Huecos (U12) | una imagen de hasta 4.096 px por lado entra en un hueco (más: se rechaza con motivo); la página la reduce antes a 2.048 px y redibuja las JPEG sin su EXIF. **Ajuste**; lo prueban `test/huecos.test.ts` y `tools/e2e-piernas/huecos.mjs` |

## Avatares VRM (J1)

Tú y los jugadores más cercanos, como humanoides VRM con animaciones; el resto, cápsulas. Los topes son **ajustes**; los pesos, medidos. Lo prueban
`test/avatares.test.ts`, `test/avatares-biblioteca.test.ts` y la pierna `tools/e2e-piernas/avatares.mjs` (Chromium y Firefox).

| Dato | Valor |
|---|---|
| Avatares de la casa | 3 de 100Avatars (Polygonal Mind), CC0 dentro del fichero y en su fuente (`activos/avatares/LICENCIAS.md`) |
| Triángulos por avatar | como mucho 10.000 (más = rechazado); los de la casa, 2.130–2.880 |
| Peso por avatar | 974–1.142 kB, una vez (caché de un año por sha256), solo los de quien está cerca |
| Animaciones | quieto, andar, trotar, correr, en el aire: 491 kB las cinco, se piden según hacen falta (UAL1 de Quaternius, CC0) |
| A la vez | 60 en escritorio, 25 en XR, 12 en móvil (el resto, cápsulas); se reparte dos veces por segundo, los más cercanos primero |
| Animación | solo a menos de 40 m; de pie (respirando) no obliga a dibujar más deprisa; cambio de clip fundido en 0,2 s, sin pose en T |
| Código | three-vrm llega después del primer cuadro (64 kB gz aparte); el arranque crece 5 kB gz |
| Material | Lambert con la textura del avatar (sin MToon: costaría ~30 kB gz más en el arranque) |

## Multitud horneada (A4, parte 1)

Con `?multitud` (apagada por defecto), la gente lejana de la plaza se dibuja como figuras horneadas (la animación del robot de la casa en una textura): **una sola llamada de dibujo para todas**; los cercanos conservan su avatar completo. Decide la clase de aparato (`packages/render/src/multitud-politica.ts`), nunca el nombre del navegador. Detalle: `docs/extender/multitud.md`.

| Dato | Escritorio | XR | Móvil |
|---|---|---|---|
| Completos a la vez (estimado) | 40 | 16 | 8 |
| Horneados desde (m, estimado) | 30 | 20 | 20 |
| Horneados a la vez (estimado) | 600 | 150 | 100 |
| Cambio de una persona | como mucho una vez por segundo (**ajuste**; `test/multitud.test.ts`) | | |
| Coste del horneado (medido, SwiftShader) | 47 ms una vez, 1,8 MB de textura, 3.237 triángulos por figura | | |
| Medido con 200 bots + 200 sintéticas (SwiftShader, PC cargado: solo vale antes/después) | 105 llamadas con multitud frente a 173 sin ella; 211 figuras en una llamada; CPU de cuadro p50 6,4 frente a 11,7 ms | | |

El ahorro de llamadas viene sobre todo de que hay menos avatares completos (40 frente a 47–60); lo que añade la multitud es una llamada. Los cuadros por segundo de SwiftShader no son cifra de GPU.

## Misiones y personas (J5) y cosas que se usan de cerca (J4)

Las misiones, las personas que las dan y las cosas que se cogen las escribe la aventura como texto (`mision@1`,
`pnj@1`, `cosa@1`; `docs/extender/misiones-y-personas-pnj.md`). Alcances y límites son **ajustes**; costes y llamadas de dibujo, medidos. Lo prueban `test/misiones.test.ts` y `tools/e2e-piernas/misiones.mjs`.

| Dato | Valor |
|---|---|
| Coste por tick | 1.000 jugadores esperando llegar a un sitio: p99 0,18 ms (p50 0,09; pasada a mano del 15-10: la prueba solo comprueba < 5 ms); solo se mira a quien tiene un paso «llega a», cada 0,2 s |
| Alcance para hablar o coger | el radio de cada persona o cosa (1-8 m; el ejemplo, 3 y 2 m); el servidor acepta 1,5 m más |
| Límites | 16 misiones activas, 16 pasos por misión, 4 respuestas por nodo, 64 nodos por persona; textos en bytes UTF-8 |
| Progreso | por invitado (I1), en el almacén del servidor (S4); solo le llega a su dueño |
| Dibujo | el robot de la casa, quieto: 19 draw calls por persona (el tope del nivel D es 80): falta LOD |
| Puertas, botones y cosas que se cogen (J4, v1) | el servidor decide y avisa a 30 m; alcance 1-16 m por pieza (puerta 2,5, botón y cosa 2 m por defecto) y 1,5 m de margen; una puerta se cierra sola a los 0-120 s; un botón abre la puerta que nombra por una señal solo del servidor; una cosa en la mano por persona, se suelta donde estás o al salir; mismo gesto en PC, móvil y VR; medido por `test/interacciones.test.ts` (sin aparato real) |

## Aparato

Todo **estimado** (fuente: estudio de límites, 13-10), salvo las filas marcadas como **ajuste**. La ciudad se diseña al nivel B: lo que entra
en Quest entra en todo.

| | A · escritorio WebGPU | B · Quest 3 / Pico 4 | C · móvil medio | D · móvil viejo |
|---|---|---|---|---|
| Triángulos en pantalla | 2–3 M | 300–500 k por ojo | 300–500 k | 150–250 k |
| Draw calls | ≤ 1.500 | ≤ 150 por ojo | ≤ 150 | ≤ 80 |
| Naturaleza entera (terreno + árboles + hierba + fauna): llamadas / triángulos (topes, **ajuste**) | ≤ 8 / 100 k | ≤ 7 / 60 k | ≤ 6 / 35 k | ≤ 5 / 12 k |
| Texturas (KTX2) | ≤ 1 GB | ≤ 256 MB | ≤ 256 MB | ≤ 128 MB |
| Luces | varias + sombras | sol + 2 sin sombra | sol + 1 | sol |
| Avatares completos | 60–100 | 12–25 | 12 | 6 |
| Avatares VRM a la vez (tope del motor, **ajuste**) | 60 | 25 | 12 | 12 |
| Figuras horneadas | miles | 300–500 | 200 | 100 |
| Anillos al pisar agua o caminos, compartidos / huellas locales en la hierba (topes, **ajuste**) | 10 / 3 | 6 / 2 | 6 / 2 | 0 / 0 |
| Fuentes de audio | 32 | 16 | 8 | 4 |
| Descarga por zona | ≤ 60 MB | ≤ 40 MB | ≤ 30 MB | ≤ 15 MB |
| Hasta poder jugar | ≤ 15 MB | ≤ 12 MB | ≤ 10 MB | ≤ 6 MB |
| fps objetivo | hasta 120 | 72 | 30 | 30 |
| Imagen en una sesión XR: escala mínima por lado (regulador XR, `xr_viewport_scale_min`, igual en todos) | ≥ 0,6 | ≥ 0,6 | ≥ 0,6 | ≥ 0,6 |

### Vecinos reactivos y materiales con flujo

| Ajuste | A | B | C | D |
|---|---|---|---|---|
| Vecinos más próximos para anillos a ≤15 m en 3D (`TOPE_ONDAS` − 1; `test/reactive-neighbors.test.ts`) | 9 | 5 | 5 | 0 |
| Materiales `flujo` distintos animables por fichero de modelo (`flow_materials_per_model_max`); el resto conserva su aspecto | 8 | 4 | 4 | 2 |
| Pulsos por segundo en un punto, como mucho (`flow_pulse_max_hz`) | 2 | 2 | 2 | 2 |

En D, y con movimiento reducido, el patrón se dibuja quieto (`packages/render/src/flujo-politica.ts`, `flujo.ts`). Topes del
código; coste y aspecto sin medir en aparato real (`limits.json` los marca `estimated`).

**Fotogramas en A** (`target_fps`): en automático, la tasa de la pantalla hasta 120; la resolución dinámica sigue midiendo contra 60
(`ESCRITORIO_AUTO_FPS` y `PRESUPUESTO_BASE_FPS`, `packages/render/src/power.ts`).
**Naturaleza** (`nature_draw_calls`, `nature_triangles`): son topes, no el consumo de una escena; los vigila `test/naturaleza-f4.test.ts`.

**Coste de dibujo medido** (no son topes; peor de cuatro escenas fijas, 25-12-2026, 7950X, Chromium sin pantalla con SwiftShader,
`npm run banco:grafico`, detalle en `docs/MEDIDAS.md`): nivel alto, **154 llamadas** y **308249 triángulos**; móvil, **31** y **30715**.
Cambiar de tipo de cielo deja **1 shader enlazado tarde** (el objetivo es 0).

## Ajustes (N2)

El menú de ajustes (tecla O o el engranaje) es HTML de verdad; lo leen los lectores de pantalla y los agentes
(`window.__numinia.ajustes`). Cómo crece: [`extender/anadir-un-ajuste.md`](extender/anadir-un-ajuste.md), [`extender/anadir-una-capacidad.md`](extender/anadir-una-capacidad.md).

| Dato | Valor |
|---|---|
| Ajustes del motor | 24 en 6 grupos: gráficos, sonido, controles, accesibilidad, interfaz, privacidad |
| Ajustes que añade una función o un mundo | hasta 16 cada uno (**ajuste**; `test/ajustes.test.ts`) |
| Guardado | en el navegador: hasta 64 valores y 8 KB por clave (**ajuste**); el motor por aparato, funciones y mundos por mundo |
| Calidad | automática (según el aparato) · baja (ratio 1, 30 fps) · media (1,5 y 60) · alta (2 y 60); el modo batería manda (1 y 24) |
| Nivel del aparato | A escritorio · B visor (clase móvil que puede VR) · C móvil · D móvil de ≤ 2 GB: estimado hasta medir aparatos reales (T1) |
| Lo que pesa en la página | +12,0 kB gz al arrancar (histórico, 15-10: 260,7 kB de entonces; la cifra única de hoy está en «Navegador, gráfica y red») |

## Navegador, gráfica y red

| Eje | Estado |
|---|---|
| Chromium | e2e pasa (medido, `tools/e2e.mjs`) |
| Gecko (Firefox) | e2e pasa (medido, `tools/e2e.mjs`) |
| WebKit (Safari) | **sin probar**: Playwright WebKit no corre en la máquina de desarrollo; prueba manual |
| WebGL2 | nivel Base, todos los navegadores objetivo |
| WebGPU | Chromium sí; Firefox en Windows/Mac; Safari 26+ (estimado) |
| WebSocket | transporte actual (medido, `test/server.test.ts`) |
| Lo que baja la página antes de dibujar | **451,5 kB gz** en 11 ficheros (medido 18-10-2026 15:06 UTC en `30da0fd`, `npm run gates` / `npm run tamano`: html + css + módulos de arranque, gzip -9 cada uno; meta D2 300 kB; topes de hoy de la puerta: 1 MB gz, `TOPE_GZ` en `tools/tamano.mjs`, y 650 kB brotli, `first_load_br_bytes` en `limits.json`). Lo que de verdad viaja es **brotli**: 376,3 kB los mismos ficheros. Detalle en `docs/MEDIDAS.md` |
| WebTransport | no implementado |

## Cómo se mantiene

Cambia un número en `limits.json`, no en esta página; cuando una prueba lo mida, pasa a `measured`
con `test` y `date`. El test falla si un valor medido apunta a un archivo que no existe.

## Llamadas de dibujo en las zonas densas (A11-M1, 2026-12-26)

Tope: 80 en cada punto. **No se cumple todavía.** Medido en el mundo qa-range, 7 sitios x 4 lados (AMD Ryzen 9 7950X,
Chromium sin pantalla, SwiftShader, WebGL2), con `node tools/banco-grafico.mjs zonas-alto zonas-movil`:

| Nivel | Peor punto antes | Peor punto ahora | Puntos por encima |
|---|---|---|---|
| A (PC) | 205 | 148 | 11 de 28 |
| C (móvil) | 102 | 82 | 1 de 28 |
| B (gafas) | sin medir | sin medir | el banco no puede forzarlo sin unas gafas emuladas |

Qué gasta lo que queda (nivel A): rótulos con textura propia y sus sombras, bloques de tela, aros de las IA (uno por IA).

### A11-M1B (2026-12-26)

Medido con `tools/banco-grafico.mjs zonas-alto zonas-movil`, 28 puntos por nivel. Los rótulos comparten páginas de textura y
los bloques con tela, las marcas de suelo y los aros de IA se dibujan juntos (`packages/render/src/juntos.ts`).

| Nivel | Peor punto: antes → ahora | Puntos por encima de 80 | Memoria de texturas: antes → ahora |
|---|---|---|---|
| alto | 152 → 89 | 12 → 2 | 106,6 → 110,7 MB |
| móvil | 84 → 56 | 1 → 0 | 57,3 → 58,8 MB |
