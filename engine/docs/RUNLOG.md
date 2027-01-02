# Diario de turnos

Una entrada por turno (desatendido o con el responsable), la más nueva abajo. En español, para personas.
Formato: `## AAAA-MM-DD HH:MM · <ID> · <estado>` y cinco líneas: Qué, Números, Consumo (semana a % →
b %, de `hermes usage`, y el modelo), Commit, Siguiente.
Horas en UTC (`date -u`). Las entradas de los turnos hasta la de las 09:35 del 15-10 están en hora de Madrid
(CEST, UTC+2); desde la de las 10:08, en UTC.

## 2026-10-18 14:52 · h2-ordenes h1 · hecho
- Qué: H2 historia 1 (sim: orden tipada). `ORDER_STRIDE` pasa de 4 a 6: una orden es `[entidad, tipo, a, b, c, d]`;
  `ORDER_PONER` (1) es lo de D-045 (#53) con un byte de tipo delante, mismo efecto (sitio fijo, vy 0, salto limpio).
  `Instance.volverASeguro` emite `ORDER_PONER`; `api.teletransportar`/`volverASeguro` no cambian su contrato. Base
  para QUIETO/EMPUJAR/SENTAR/VOLAR (h2-h2..h2-h4).
- Números: `test/ordenes.test.ts` nuevo (3 pruebas); `test/suelo.test.ts` sigue verde con el formato nuevo; huella
  de referencia (sim 3) sigue en `0x7e630965` sin órdenes. `npm test`: mismos 23 fallos preexistentes (falta el
  paquete `ws`, no instalado en este worktree) antes y después del cambio; nada roto por esta historia.
- Consumo: sin medir · Sonnet 5.
- Commit: rama `h2-ordenes/ola3`, PR contra `tren/motor-2026-10-18-5`.
- Siguiente: h2 historia 2 (sim: QUIETO).

## 2026-10-14 23:40 · arranque · hecho
- Qué: PP0 (arquitectura) y PP1 (esqueleto que anda) hechos; PP2 parte 1 (mil en una plaza) hecha;
  módulo de multitud escrito sin probar; montados los raíles del turno desatendido (`tools/auto.sh`,
  `tools/plaza.sh`, esta cola y este diario).
- Números: 15 pruebas; huella de referencia `fa94375e` igual en Node, Chromium y Firefox; 1.000
  personas por WebSocket real → tick p99 17–23 ms en un núcleo, 25,5 kbit/s por persona; cliente
  210 kB comprimido.
- Commit: ver `git log` de main.
- Siguiente: S1 (kit de despliegue para el servidor pequeño del 15-10).

## 2026-10-14 23:45 · S1 · hecho
- Qué: kit de despliegue. `npm run deploy` genera `deploy/instalar-motor.sh`, un solo fichero que en
  Ubuntu 24.04 / Debian 12 instala Node 24.22.0 LTS (sha256 comprobado), el usuario `numinia`, el
  servicio `numinia-motor` (LimitNOFILE, MemoryMax, endurecido), Caddy (página + `/ws`; HTTPS solo
  con `--dominio`) y ufw sin cerrar ssh. La página ahora busca el servidor en `/ws` del mismo sitio
  cuando no está en localhost. Cómo usarlo: `deploy/README.md`.
- Números: instalador 534 kB, se genera en ~0,6 s; prueba local (`tools/deploy-check.mjs`): el
  servidor desempaquetado arranca con Node 24.22.0 y 26.7.0, huella `fa94375e`, un cliente recibe 10
  snapshots en ~955 ms; 18 pruebas en verde; e2e chromium y firefox OK. No hay podman ni docker aquí:
  apt, systemd, Caddy y ufw NO están probados de verdad (queda para X3, con el responsable).
- Commit: ver `git log` de main (S1).
- Siguiente: P1 (ficha técnica + `limits.json`).

## 2026-10-15 00:40 · S2 · hecho
- Qué: el servidor ahora contesta por HTTP en su mismo puerto: `/health` (vivo, versión, huella,
  conectados) y `/metrics` (JSON con conectados, tick p50/p99/peor de los últimos 10 s, kbit/s por
  persona, memoria, retraso del bucle y dilatación, que vale 1 hasta S3). En el servidor instalado,
  `/health` se ve desde fuera y `/metrics` solo por túnel ssh. Enjambre contra un servidor que ya
  corre: `tools/swarm.sh --url wss://…/ws` desde casa, o `swarm.ts --en-servidor` en el propio
  servidor (va dentro del instalador). Instrucciones en `deploy/README.md`. Además, `tools/e2e.mjs`
  ya encuentra Firefox cuando el turno corre con otro HOME (fallaba por eso, no por el motor).
- Números: enjambre local de 1.000 durante 20 s → `/metrics` dice tick p50 13,8 ms / p99 16,2 ms,
  25,5 kbit/s por persona, RSS 169 MB; 500 bots conectan en ~0,4 s (antes, uno a uno). Enjambre
  por URL contra un servidor aparte: 300 bots, p99 7,1 ms, 25,5 kbit/s. 21 pruebas en verde (la
  nueva de `/metrics` tarda ~0,6 s); `deploy-check` OK con `/health` y `/metrics`; e2e chromium y
  firefox OK. Sin probar: `wss://` real (aquí no hay TLS) — queda para X3.
- Consumo: semana 39 % → 40 %.
- Commit: ver `git log` de main (S2).
- Siguiente: P1 (ficha técnica + `limits.json`).

## 2026-10-15 01:32 · P1 · hecho
- Qué: ficha técnica del motor. `limits.json` para máquinas y `docs/FICHA-TECNICA.md` para personas: servidor, cuatro niveles de aparato (A–D), navegador, gráfica y red, con niveles Base/Mejorado/Frontera. Cada número dice si es medido (y qué prueba lo mide) o estimado (y de dónde sale). Un test nuevo lo valida.
- Números: 23 pruebas en verde; puertas OK (tick p99 8,5 ms en la plaza de 1.000, 25,0 kbit/s por persona). Lo medido viene de los diarios anteriores; la tabla de aparatos es toda estimada hasta P2. WebKit sin probar.
- Consumo: semana 41 % → ver `hermes usage` (≈ 41–42 %).
- Commit: ver `git log` de main (P1).
- Siguiente: J0 (catálogo de lo que espera un jugador).

## 2026-10-15 02:31 · J0 · hecho
- Qué: `docs/JUGADOR.md`, el catálogo de lo que espera un jugador: diez grupos (moverse, verse, comunicarse, interactuar, progresar, orientarse, ajustes, VR/AR/móvil, accesibilidad, social). Cada cosa dice qué es, capa, nivel, cómo se ve en escritorio/móvil/VR, qué primitivas necesita, coste en móvil y qué fila la construye. Cola: nuevas N1 (entrada táctil, gamepad, 3.ª persona) y N2 (ajustes y accesibilidad) en `espera a J7`; F1 (amigos, moderación, roles) y F2 (portales y grupo) en `para Opus`.
- Números: solo documentación, sin código; no se han medido cosas nuevas. No se consultó ninguna URL: lo que se dice de VRChat/Roblox/WoW sale del estudio previo y del conocimiento general.
- Consumo: semana 43 % → 43 % (Sonnet).
- Commit: ver `git log` (J0).
- Siguiente: B1 (HTTPS en casa para móviles y visores).

## 2026-10-15 03:31 · B1 · hecho
- Qué: `npm run dev:lan` crea (si falta) un certificado propio con openssl en `.cert/` (fuera de git, válido para localhost y tu IP de casa), sirve la página por https en la red y pasa `/ws` al servidor por el mismo origen; el cliente ya usaba `wss://` en https. En el móvil saldrá un aviso de certificado una vez: se acepta. `tools/auto.sh e2e` tiene ahora una tercera pasada por https (chromium, certificado ignorado, `wss://…/ws`).
- Números: 24 tests verdes (nuevo: detección de IP de casa); e2e chromium, firefox y https OK. No probado en un móvil ni visor real.
- Consumo: semana 43 % → 43 % (Sonnet).
- Commit: ver `git log` (B1).
- Siguiente: D1 (puerta de tipos).

## 2026-10-15 04:35 · J8 · hecho (emulado)
- Qué: botón «Entrar en AR» (solo si el aparato soporta `immersive-ar`; en iPhone no sale y se juega en plano). La sesión busca el suelo, enseña un aro, al tocar o pulsar el gatillo coloca un cubo anclado, y se cierra sola a los 90 s. Todo en `packages/render/src/ar.ts`. Nuevo `tools/e2e-ar.mjs`, ya dentro de `tools/auto.sh e2e`.
- Números: 24 tests verdes; e2e chromium, firefox, AR y https OK. AR probado con el emulador IWER 2.6.0 (MIT, devDependency exacta) como Quest 3: entra, encuentra el suelo (falso), coloca, cierra solo, 0 errores; sin WebXR no hay botón ni errores. No probado en Android/Quest reales: el emulador no demuestra que se vea la cámara ni que el anclaje aguante.
- Consumo: semana 43 % → 43% used (Sonnet).
- Commit: ver `git log` (J8).
- Siguiente: J6 (VR de verdad), que reutiliza IWER.

## 2026-10-15 05:35 · J6 · hecho (emulado, trozo 1)
- Qué: botón «Entrar en VR» (solo si el aparato soporta `immersive-vr`). Dentro: la plataforma sigue a tu avatar, el stick izquierdo da las intenciones de movimiento (en la dirección de la mirada), el derecho gira a saltos de 30° (un empujón = un salto), viñeta de confort que aparece al moverse o girar, mandos con rayo y cuerpo, y un panel 3D con fps, conectados y ping. Todo en `packages/render/src/vr.ts`; nuevo `tools/e2e-vr.mjs`, ya dentro de `tools/auto.sh e2e`.
- Números: gates verdes (24 tests; p99 8 ms; 25 kbit/s). e2e chromium, firefox, AR y VR OK; https falló una vez y pasó a la repetición (software GL pierde fotogramas). VR con IWER como Quest 3: entra, el stick avanza 9.8 m en 2.5 s, mantener el stick derecho da -30° (no gira sin parar), volver da 0°, viñeta 0.8 al moverse, sale limpio, 0 errores. No probado en un Quest real: confort, manos y panel legible solo se juzgan puestos (X1).
- Consumo: semana 43 % → 43 % (Sonnet).
- Commit: ver `git log` (J6).
- Siguiente: J6b (teletransporte con arco, manos, viñeta ajustable); si no, la siguiente fila.

## 2026-10-15 06:33 · P2 · hecho (política y puerta; temperatura sin medir)
- Qué: `packages/render/src/power.ts`, política pura decidida por capacidad (puntero táctil, memoria, saveData): móvil 30 fps y pixel ratio ≤ 1,25, `low-power`, sin antialias; 12 fps si nada se mueve; nada con la pestaña oculta; resolución dinámica (baja ×0,85 si el coste supera el 70 % del presupuesto 2 s, sube tras 6 s holgado); modo batería (`?bateria`, tecla B, saveData). Los pasos de simulación a 20 Hz no se saltan. Puerta de coste por cuadro en `tools/e2e.mjs` (llamadas de dibujo y triángulos contra el nivel D de `limits.json`). `docs/MOVIL-FRIO.md` con el protocolo de `adb`. Dos entradas nuevas por nivel en `limits.json` (`idle_fps`, `pixel_ratio_max`, estimadas).
- Números: gates verdes (28 tests; p99 8 ms; 25 kbit/s). e2e chromium, firefox, AR, VR y https OK. Plaza de prueba: 6 llamadas de dibujo, 243 triángulos por cuadro (límite D: 80 / 150.000). Ojo: en three r186 el contador bueno es `info.render.drawCalls`, `calls` es acumulado. Temperatura y batería reales: sin medir (X1).
- Consumo: semana 43 % → 43 % (Sonnet).
- Commit: ver `git log` (P2).
- Siguiente: A1 (página de multitud) o la siguiente fila pendiente.

## 2026-10-15 07:31 · P3 · hecho
- Qué: `llms.txt` (una página: capas, paquetes, comandos, contratos, límites), `docs/MAPA.md`, un `README.md` por cada uno de los 10 paquetes (qué es, qué no, dependencias, pruebas, API) y `npm run describe` (`packages/cli/src/describe.ts`): JSON de un mundo sin pantalla con entidades, posiciones en metros y quién ve a quién. Test `test/describe.test.ts`: cada paquete tiene README y sale en `llms.txt` (el mensaje de error dice cómo arreglarlo); `describe` es determinista.
- Números: gates verdes (30 tests; p99 7,7 ms; 25 kbit/s). Sin código de navegador: e2e no necesario.
- Consumo: semana 43 % → 43 % (Sonnet).
- Commit: ver `git log` (P3).
- Siguiente: la siguiente fila pendiente (A1 si sigue ahí).

## 2026-10-15 08:57 · J7 · hecho (sesión del responsable con Opus)
- Qué: enchufe para funciones de juego. Paquete `packages/feature` (entre `net` y `client`/`instance`): `defineFeature` (solo datos: intentos = verbos, eventos, estado por clave, cada campo con esquema; `schema` gana `enum` y `text`), catálogo que cada cliente recibe al entrar (`npm run describe -- --catalogo`), códec que sale del esquema (`writeFields`/`readFields` en `net`), `ServerRuntime` en la instancia (valida, ritmo por jugador e intento, cola hasta el tick, alcance `to`/`near`/`all`, estado para todos y para quien llega tarde, rutas HTTP en el puerto de la instancia, fallos aislados) y `ClientRuntime` en la sesión (acciones con tecla o botón táctil, `view.label`/`bounce`). Mensajes 6/7/8 solo si el servidor corre funciones; `SIN_FUNCIONES=1` arranca el motor desnudo. `features/gestos`: G saluda, H baila, lo ven quienes están a menos de 30 m (texto sobre el avatar y bote; botones en pantallas táctiles). Capas: `features/` solo importa `core`, `schema` y `feature`; solo las raíces de `_composition` importan `features/`. `docs/EXTENDER.md` (receta), README del paquete, `llms.txt`, MAPA, AGENTS, ficha y `limits.json` (5 límites nuevos, medidos). El instalador copia `features/`.
- Cola: J3, J4, J5, N1, N2, R1 y R4 pasan a `pendiente`; J9 nueva (`para Opus`: estado y objetos por cercanía); D4 se acota a los mensajes del núcleo; R1 va antes que J6b (el responsable: la AR primero) y lleva un «Ojo» con las rutas `/e/`.
- Números: gates verdes (42 tests, 12 nuevos; p99 8,5 y 8,7 ms en dos pasadas, la puerta corre sin funciones; 25,0 kbit/s). e2e chromium, firefox, AR, VR y https OK; en chromium, firefox y https la pestaña B camina hasta ~25 m de A, A pulsa G y las dos ven «¡Hola!». La prueba de gestos da la misma huella con y sin funciones. Instalador 564 kB; `deploy-check` OK.
- Cambios de criterio: en el e2e, el movimiento pasa con más de 3,5 m (antes 4): la pasada https dio -4,0 justo una vez, como la que vio J6. Ficha y `limits.json`: XR ya no figura como «no implementado» (J6/J8, con emulador).
- Consumo: semana 43 % → 44 % (Opus).
- Commit: ver `git log` (J7).
- Siguiente: turnos, R1 «Despertar». Sesión con Opus: I1 y S4 (desbloquean R2 y R3), luego J9.

## 2026-10-15 09:15 · S5 · hecho
- Qué: batería de pruebas de capacidad para el X3 (sesión con el responsable, a la espera de que prepare la máquina). El servidor ahora cuenta, además del tick, el retraso de cada tick y la «respuesta» (retraso + duración), la utilización del bucle de eventos, la CPU del proceso, la CPU de la máquina y el **steal**, las pausas de GC, las conexiones (aceptadas, cerradas, rechazadas) y su entorno; `GET /metrics.prom` da lo mismo en formato Prometheus. Los robots miden lo que sentiría un jugador (tiempo de conexión, hasta el primer snapshot, RTT por PING/PONG, hueco entre snapshots, jitter RFC 3550, saltados) con histogramas fusionables (`hist.ts`) y avisan de si ellos mismos están saturados. `swarm.ts` hace escalera (punto de ruptura), remojo (fugas) y tormenta (todos a la vez), juzga con `puertas.ts` y escribe un informe `.json` + `.md`. `bench.ts` (`npm run bench`) mide un núcleo de la máquina sin red. Explicado en `docs/MEDIDAS.md`.
- Números: 47 pruebas en verde (6 nuevas en `test/measure.test.ts`, la del enjambre contra un servidor real tarda ~4 s); puertas en verde; en este PC (Ryzen 9 7950X) `bench`: tick p50 6,1 ms / p99 7,9 ms con 1.000 personas; enjambre local 300 personas: tick p99 7,2 ms, 28,6 kbit/s por persona, RSS 129 MB, RTT p99 5 ms. Hallazgo: el p50 del tick es el tick barato (sin snapshot, 0,09 ms); el p99 es el tick con snapshot. La bandera `--max-semi-space-size=64` no cambia nada (9 pasadas con 1.000).
- Consumo: semana 44 % → ver `hermes usage` (≈ 44 %); modelo Sonnet 5.5 en sesión interactiva.
- Commit: ver `git log` de main (S5).
- Siguiente: X3 con el responsable (OVH VPS-1 y siguientes), después rellenar `limits.json` con lo medido.

## 2026-10-15 09:35 · R1 (trozo 1) · parcial
- Qué: primer trozo de «Despertar». Un QR (una URL firmada `/e/<punto>.<firma>`) hace que todos los jugadores vean una columna de luz con un texto sobre el punto, unos 10 s. Vive en `features/despertar/`; el motor solo ganó dos cosas pequeñas: `api.sign` (firma con el secreto del servidor, `MOTOR_SECRET`) y `view.beacon` (opcional). Un código falso no hace nada, un segundo escaneo mientras dura el efecto tampoco. `npm run enlaces` imprime las URLs; el proxy de casa y Caddy dejan pasar `/e`; el instalador crea el secreto una sola vez.
- Números: 51 pruebas en verde (4 nuevas en `test/despertar.test.ts`); puertas en verde (tick p99 8,0 ms, 25,0 kbit/s; huella sin cambios); e2e chromium, firefox, AR, VR y https verdes. Escaneo → efecto recibido en la página: 4 ms (WebSocket local; no medido con móvil real). La columna dibujada en el navegador NO se ha comprobado en e2e (solo el evento sin pantalla).
- Consumo: semana 45 % → 45 % (Sonnet 5.5; `hermes usage` no se movió en el entero).
- Commit: ver `git log` de auto (R1 trozo 1).
- Siguiente: resto de R1 (QR en SVG, comprobar la columna en e2e, escuchar en la red de casa), luego R4.

## 2026-10-15 10:08 · saber · hecho (sesión del responsable con Opus)
- Qué: el responsable: «coge todo lo que hemos aprendido en el proyecto e intégralo en el motor». Nuevo `docs/SABER.md`: decisiones tomadas (con su porqué y su fuente), lo medido, hechos de plataforma, reglas aprendidas (red, cliente y XR, contenido y licencias, animaciones, agentes de IA, accesibilidad, realidad cruzada, operación), lo que nos enseñó Hyperfy, preguntas abiertas del responsable y qué fila sale de qué estudio. `AGENTS.md` gana cinco reglas que obligan a toda tarea (camino accesible de cada función, texto no fiable fuera de las instrucciones de un agente, licencias, nada de mandar a todos ni fiarse del cliente, números de una pasada). Cola: 14 filas de accesibilidad (V1–V14, con el punto de parada «accesible») y las piezas de `CONSTRUIR.md` que no tenían fila (M6, M9, M10, M16–M23, M25, M26, O2–O5, W1) más P5 (el habitante IA con las lecciones de Procyon), cada una con su detalle. J1 recoge lo aprendido convirtiendo movimientos; N2 y F2, lo decidido; `docs/EXTENDER.md` pide el camino accesible de cada función.
- Arreglo: R1 tenía el estado «pendiente (trozo 1 hecho)» y `tools/auto.sh` solo reconoce «pendiente» exacto: por eso el turno de las 11:30 (hora de Madrid) saltó a R4. Ahora R1 vuelve a ser la siguiente; regla escrita en `AGENTS.md`. Ese turno se cortó a las 11:47 por un reinicio del gateway: su R4 a medias está en `git stash` de la copia `auto` (nota en el detalle de R4).
- Números: solo documentos; puertas en verde (51 pruebas; p99 8,1 ms; 25,0 kbit/s); 76 filas en la cola, sin duplicados ni esperas rotas.
- Consumo: semana 47 % (Opus).
- Commit: ver `git log` (saber).
- Siguiente: turnos, R1 (resto). Sesión con Opus: I1 → S4 → V1 → J9. X3 cuando el responsable tenga la máquina.

## 2026-10-15 10:46 · T1 · hecho (sesión del responsable con Opus)
- Qué: el responsable: «cuando monte la máquina y me meta con el móvil, captura la información de la sesión; igual con las gafas; distingue cómo entra cada jugador». La página manda al servidor un mensaje nuevo REPORT (tipo 9, aditivo, JSON ≤ 1.000 bytes): `entrada` (clase de aparato, modelo, sistema, navegador, UA, backend y GPU, núcleos, memoria, pantalla, XR posible, red, batería, preferencias, tiempos hasta jugar, huella igual), `pulso` cada 10 s (modo, cuadro p50/p99/peor, cuadros perdidos, Hz de la XR, coste, escala, ping, correcciones, batería, errores, memoria), `xr` (entra, sale o falla con el motivo) y `error`. `packages/server/src/sesiones.ts` guarda solo lo que conoce, una línea por informe en `SESIONES_DIR/sesiones-<día UTC>.jsonl` (14 días, sin IP ni identidad; los robots no escriben nada), y `sale` al cerrar (también al parar el servidor con SIGTERM). `GET /sesiones` en vivo (no publicado); `npm run sesiones` para personas. El instalador crea `/var/lib/numinia-motor/sesiones`. Cola: I1 queda en identidad de invitado; vincular móvil y ordenador pasa a I2 (aparcada, el responsable: «de momento no»); B3 hecho dentro de T1; X5 apunta el móvil viejo en modo depuración.
- Números: 59 pruebas (8 nuevas en `test/sesiones.test.ts`); puertas en verde (tick p99 7,8 ms; 25,0 kbit/s; huella sin cambios); e2e chromium, firefox, AR, VR y https verdes, y en chromium, firefox y https las dos pestañas mandan `entrada` y `pulso` con su backend. Lo que se vio: Chrome sin pantalla con GL por software dibuja a ~20 fps (pierde 59–87 % frente a 60), Firefox 0,4 %; el emulador IWER aparece como «visor · Quest Browser 33.0».
- Trampa: en este contenedor, `mkdir` dentro de `/proc` se queda colgado para siempre: las pruebas de «carpeta sin permiso» usan una carpeta bajo un fichero (ENOTDIR).
- Consumo: semana 47 % (Opus).
- Commit: ver `git log` (T1).
- Siguiente: instalador nuevo para el X3 (con T1 dentro); sesión con Opus: S4 → V1 → I1 → J9.

## 2026-10-15 10:52 · V1 · hecho (sesión del responsable con Opus)
- Qué: la accesibilidad pasa a ser parte de la declaración de cada función de juego. `defineFeature` exige `spoken` en cada intento (el verbo dicho en voz alta), `announce` en cada evento (texto con `{campo}`, sonido de la lista del motor, importancia 0–3, dónde o sobre quién) o `"silent"`, y `state.card` (rol, nombre, descripción, acciones, dónde) para lo que se pone en el mundo; si falta algo, la función no se carga y el error dice cómo arreglarlo. El catálogo lo lleva (un agente lee lo mismo que un lector de pantalla); el cliente tiene `announcements`, `cards()` y `view.announce`; la plaza pone cada anuncio en una región `aria-live` (urgente si es de seguridad). `gestos` y `despertar` cumplen. La ficha no es un componente de la simulación: va en la declaración y en el estado, así que no cuesta red por tick ni cambia la huella. V3 y V4 pasan a `pendiente`.
- Números: 67 pruebas (8 nuevas en `test/accesible.test.ts`); puertas en verde (tick p99 8,3 ms; 25,0 kbit/s; huella sin cambios); e2e chromium, firefox, AR, VR y https verdes; en chromium y firefox las dos pestañas tienen «Gesto: saludar» en su región `aria-live`.
- Consumo: semana 47 % → ver `hermes usage` (Opus).
- Commit: ver `git log` (V1).
- Siguiente: turnos, R1 y V3/V4 cuando les toque. Sesión con Opus: S4 → I1 (solo invitado) → J9.

## 2026-10-15 10:56 · S4 · hecho (sesión del responsable con Opus)
- Qué: lo que guardan las funciones sobrevive a un reinicio. Decisiones: la simulación nunca se guarda (los avatares son de paso; la huella no se toca); ficheros de texto por función en `DATOS_DIR` (`<id>.json` foto + `<id>.jsonl` diario), no SQLite (sin dependencias, legibles con `cat`); se escribe cada segundo y al parar (SIGTERM), un apagón pierde ≤ 1 s; el diario se pliega en una foto a las 1.000 líneas. Declarado en la función: `state.persist: true` (vuelve antes de que entre nadie, comprobado contra el esquema de hoy; lo que ya no cabe se descarta y se dice) y `store: { describe }` → `api.store` (solo servidor, JSON ≤ 4.096 bytes, ≤ 10.000 claves). `despertar` guarda cuándo se despertó cada punto y cuántas veces. Instalador: `DATOS_DIR=/var/lib/numinia-motor/datos`; en casa `.run/datos`. 3 límites nuevos en `limits.json`.
- Números: 73 pruebas (6 nuevas en `test/datos.test.ts`: reinicio sin pérdida, línea cortada, esquema que cambia, plegado a 1.050 líneas, topes del almacén, servidor real con un QR recordado tras reiniciar); puertas en verde (tick p99 8,2 ms; 25,0 kbit/s; huella sin cambios).
- Consumo: semana 47 % → ver `hermes usage` (Opus).
- Commit: ver `git log` (S4).
- Siguiente: R2 y R3 siguen esperando a I1. Sesión con Opus: I1 (solo invitado) → J9.

## 2026-10-15 11:01 · I1 · hecho (sesión del responsable con Opus)
- Qué: identidad de invitado, sin cuenta ni datos personales (vincular aparatos queda fuera: I2, el responsable «de momento no»). El servidor da un billete firmado (`g1.<id>.<día>.<firma>`, HMAC con `MOTOR_SECRET`; sin secreto, uno de usar y tirar y el registro lo avisa); la página lo guarda en `localStorage` y lo enseña al volver con un mensaje nuevo IDENTITY (tipo 10, aditivo): el mismo navegador es el mismo invitado («Invitado ASC6»), también en dos pestañas; falso o de más de 180 días → invitado nuevo; a los 30 días se renueva. Las funciones tienen `api.onIdentify` y `api.who` y guardan lo de cada persona por `quien.id`. El HUD dice tu nombre de invitado. R2, R3, V8 y O4 pasan a `pendiente`.
- Números: 78 pruebas (5 nuevas en `test/identidad.test.ts`); puertas en verde (tick p99 8,1 ms; huella sin cambios); e2e chromium, firefox, AR, VR y https verdes; en chromium y firefox las dos pestañas son el mismo invitado.
- Consumo: semana 47 % → ver `hermes usage` (Opus).
- Commit: ver `git log` (I1).
- Siguiente: turnos, R1 → R2 → R3 → R4. Sesión con Opus: J9 (estado por cercanía).

## 2026-10-15 11:05 · J9 · hecho (sesión del responsable con Opus)
- Qué: las cosas que una función pone en el mundo (`state.set` con `at`) llegan solo a quien está cerca (`state.radius`, 64 m por defecto); al moverse, cada jugador recibe lo que se acerca y olvida lo que pasa de radio × 1,25; quien llega tarde recibe solo lo cercano; si una cosa se aleja de alguien, se le borra; al borrarla solo se enteran quienes la tenían. Lo que no tiene `at` sigue llegando a todos. Decisión: los objetos no son entidades de la simulación (la huella no cambia); lo que necesite física, M6. Rejilla de celdas del ancho del radio y repaso repartido (una décima de los jugadores por tick). El mensaje STATE es el de siempre.
- Números: 83 pruebas (5 nuevas en `test/cercania.test.ts`); 1.000 jugadores × 2.000 cosas: repaso completo 4,5 ms, por tick 0,24 ms; puertas en verde (tick p99 8,9 ms; huella sin cambios). 2 límites nuevos.
- Consumo: semana 47 % → ver `hermes usage` (Opus).
- Commit: ver `git log` (J9).
- Siguiente: filas `para Opus` que quedan: F1, F2, S3, P4, D4, M6, M10, V9, M19, M20, M9.

## 2026-10-15 11:07 · e2e propio · hecho (sesión del responsable con Opus)
- Qué: las pruebas en navegador usaban el `playwright-core` de otra carpeta (`work/archive-world-agent`), que otra sesión borró: tras J9 todas las piernas del e2e salieron «FALLA» porque no arrancaba el navegador (y el commit de J9 llegó a main sin e2e: fallo mío, la cadena no miraba el resultado). Ahora `playwright-core` 1.64.1 es dependencia de desarrollo exacta del motor (Apache-2.0; la 1.64 usa Firefox 1555, el que hay instalado; Chromium sigue con su ruta fija al 1243), y `tools/e2e*.mjs` la buscan en `node_modules` del propio repositorio.
- Números: e2e chromium, firefox, AR, VR y https verdes otra vez (con J9 dentro).
- Regla: un commit que toca código de navegador o de funciones no se lleva a main si `tools/auto.sh e2e` no dice OK en todas las piernas.
- Commit: ver `git log` (e2e propio).

## 2026-10-15 11:59 · paridad Hyperfy2 · hecho (sesión del responsable con Opus)
- Qué: `docs/HYPERFY2-PARIDAD.md` contesta «¿qué falta para llegar como mínimo al nivel de Hyperfy2?»: 78 capacidades leídas en el código del fork (v0.13.0: nodos, sistemas, API de scripts y del jugador, órdenes, subidas, guardado) frente al motor, cada una con su fila. Filas nuevas H1–H13: H1 objetos del mundo, H3 roles y órdenes, H2 efectos sobre el jugador (las tres para Opus); H4 entorno, H6 imagen y paneles, H12 calidad gráfica, H8 partículas (pendientes, detrás de V7); H5, H7, H9, H10, H11, H13 esperan a su fila. Ampliadas J2 (correr y doble salto), J3 (canal de la zona, `/` va a las órdenes), J4, N1, N2, M6, M16–M20, M22 (ahora constructor en vivo, espera a H1) y F1 (los roles pasan a H3). Decisión: se construye en vivo como en Hyperfy2; los agentes de IA, por PR (SABER §1). Tres paradas: PH1 se visita, PH2 se construye, PH3 se programa. `AGENTS.md`: al cerrar una fila, el turno pasa a `pendiente` las que la esperaban; horas del diario en UTC.
- Números: 13 ✔, 15 ◐, 50 ✘ de 78; 83 pruebas en verde; puertas en verde (tick p99 7,9 ms; 25,0 kbit/s). Solo documentos.
- Consumo: semana 47 % → 48 % (`hermes usage`), Opus.
- Commit: ver `git log` (paridad Hyperfy2).
- Siguiente: el responsable decide si J2, J1 y J3 van antes que R2–R4 y V3–V7. Sesión con Opus: H1 → M6 → H3 → H2 → M19 → M20.

## 2026-10-15 12:09 · cola y agentes · hecho (sesión del responsable con Opus)
- Qué: el responsable (15-10): «sí» a adelantar lo básico de la paridad con Hyperfy2 → J2 (saltar, correr), J1 (avatares VRM) y J3 (chat con nombres) van justo detrás de lo que queda de R1, delante de R2–R4 y V3–V7. Y corrige una regla: «los agentes digitales tendrán también sus permisos y podrían tener permiso para crear cosas en directo» → lo que puede hacer un agente lo decide su rol, como a cualquiera (cambiado en `docs/HYPERFY2-PARIDAD.md` §2, SABER §1 y §3.5, H1, H3 y M22); sigue en pie que nunca modera a personas, que dice que es una IA y que lo que hace queda firmado como suyo.
- Números: solo documentos.
- Consumo: semana 48 %, Opus.
- Commit: ver `git log` (cola y agentes).
- Siguiente: sesión con Opus, H1 (objetos del mundo).

## 2026-10-15 12:29 · H1 · hecho (sesión del responsable con Opus)
- Qué: objetos del mundo, la columna de la paridad con Hyperfy2 (sus `blueprints` + `entities`). `features/objetos`: colocar un modelo de la biblioteca de la casa (`activos/`: un bloque propio hecho por `tools/hacer-bloque.mjs` y el robot CC0), moverlo, girarlo, escalarlo, duplicarlo, fijarlo, nombrarlo, borrarlo y deshacer (50 cambios por constructor; un arrastre de menos de 1 s es uno). La lista de la zona llega entera a quien entra; se guarda como texto (S4) con quién colocó qué solo en el servidor; los ids no se repiten. Quién construye lo dice el servidor con `api.puede` (nuevo en el enchufe): hoy `MOTOR_CONSTRUIR=todos` o nadie (lo de fábrica; la plaza de casa y el e2e lo abren); H3 lo hará por rol, personas y agentes igual. El servidor sirve los ficheros por su sha256 (`GET /a/<sha256>.glb`, caché de un año). La página los dibuja (`view.place`; el cargador glTF solo se baja con la primera cosa; la primera animación en bucle a menos de 40 m) y enseña un panel «Construir» (tecla C, botones HTML) a quien puede. Una ficha sin nombre es decorado y no se lista. De paso, el enchufe codifica cada entrada de estado una vez (entrar con 2.000 objetos: 7,2 → 0,3 ms). Instalador: Caddy pasa `/a/*`, `activos/` va dentro.
- Números: 92 pruebas (9 nuevas); puertas en verde (tick p99 7,7 ms); e2e chromium, firefox, AR, VR y https verdes (la pestaña B dibuja el bloque de A y lee su ficha «Bloque»; A lo gira 90° y deshace dos veces); 2.000 objetos = 186,8 kB al entrar; cliente 245 kB comprimidos al arrancar (antes 228) + 15 kB con la primera cosa; deploy-check sirve el robot por su sha256.
- Consumo: semana 48 % → 50 % (`hermes usage`), Opus.
- Commit: ver `git log` (H1).
- Siguiente: H9 (subir ficheros) y M22 (constructor con gizmos) pasan a `pendiente`. Sesión con Opus: M6 (física) → H3 → H2 → M19 → M20.

## 2026-10-15 14:19 · N1 M22 H9 J2 J1 J3 · hecho (sesión del responsable con Opus, seis agentes en paralelo)
- Qué: el responsable: «valor primero a los usuarios, empezando por lo que más aprecia quien construye: la cámara con el ratón, acercar y alejar, coger un objeto con sus ejes X, Y y Z, como en Blender». Seis ramas a la vez, cada una en su propia carpeta de git (`work/numinia-engine-wt/<rama>`), juntadas en `main`: cámara con ratón (N1: órbita, rueda hasta primera persona, andar hacia donde miras, dedos, mando, pantalla completa), constructor con gizmo (M22: clic selecciona; mover, girar y escalar con las asas X roja, Y verde, Z azul; coger; colocar donde apuntas; inspector; deshacer y rehacer; teclas de Hyperfy2 y de Blender), subir tu propio .glb soltándolo en el mundo (H9), saltar, doble salto y correr (J2, formato 2), avatares VRM de la casa con animaciones (J1, trozo 1) y chat con bocadillos y nombres sobre la cabeza (J3). Al juntar: `/a/` sirve lo que se puede subir más las `.vrma`; una sola `escribiendo()` para todas las teclas de la página; la pierna de la cámara pellizca lejos de la columna de botones táctiles, que crece con «Saltar» y «Chat». Para trabajar en paralelo: `tools/auto.sh e2e` acepta puertos y núcleos (`E2E_*`), una pierna del e2e por área en `tools/e2e-piernas/`, notas de entrega por rama (ya pasadas a BACKLOG y SABER).
- Números: 148 pruebas (antes 92); puertas en verde (tick p99 7,7 ms; 26,7 kbit/s; huella de las puertas `f719d31b`); huella de referencia `93b192c8` (antes `fa94375e`); enjambre de 1.000 con J2: p99 19,3 ms, 27,2 kbit/s; e2e chromium, firefox, AR, VR, avatares, chat, constructor, salto, subir y https OK, y cámara OK tras mover su pellizco; arranque 272,6 kB gz (antes 248,7; tope 300), three-vrm 65 kB gz aparte, gizmo 5,5 kB aparte.
- Consumo: semana 50 % → 53 % (`hermes usage`), Opus; diez agentes a la vez.
- Commit: ver `git log` (Merge wt/salto … Merge wt/chat).
- Siguiente: juntar la segunda ola (entorno: luz, texturas, agua, fuego; misiones y PNJ; mapa y ficha; ajustes). Filas nuevas: N1b, M22b, M22c, H9b, J2b, J1b, J3b, J3c; H10 (tu avatar) pasa a pendiente. El arranque se acerca al tope: lo pesado de la segunda ola, perezoso.

## 2026-10-15 15:58 · N2 J5 J4 H4 H8 H12 · hecho y en curso (sesión del responsable con Opus, segunda ola de cuatro agentes)
- Qué: el responsable: «el libro de misiones, PNJ que dan misiones, el mapa, la ficha de jugador, el menú de ajustes del motor (tiene que poder crecer según mejore la técnica o lo pidan las aventuras), luz y texturas, agua, fuego, tierra, aire». Cuatro ramas a la vez, juntadas en `main`: menú de ajustes con registro de datos y capacidades (N2: motor, funciones y mundos declaran sus ajustes; tecla O), misiones y personas como texto de la aventura con su conversación, libro y aviso E (J5, J11, núcleo de J4), minimapa, mapa grande con destino y ficha de jugador (J5, J12; teclas M e I), y entorno como datos con cielo, sol, niebla, viento, suelos CC0, agua, fuego, humo y polvo con partículas en la GPU y calidad por nivel de aparato (H4, H8, H12). Al juntar: una sola `escribiendo()` (había tres copias); la cámara gana `view.cam.ajustar` (sensibilidad e invertir eje) para el menú; los ajustes piden al entorno solo lo elegido (el resto sigue el nivel que ve el entorno, B en VR: sin eso, en VR seguía habiendo sombras); línea de ayuda corta entre «Misiones» y el minimapa; la caja del chat deja sitio al minimapa en pantallas estrechas; las piernas de cámara buscan un sitio libre de la vista 3D para los dedos y la rueda (el minimapa los tapaba); la pierna de misiones comprueba que el mapa marca el objetivo (lo que pedía J5).
- Números: 200 pruebas (antes 148); puertas en verde (tick p99 8,3 ms; 26,7 kbit/s; huella de las puertas `f719d31b`); e2e completo en verde (chromium, firefox, AR, VR, ajustes, avatares, cámara, chat, constructor, entorno, mapa, misiones, salto, subir, https); tick de las funciones con 1.000 esperando llegar a un sitio p99 0,18 ms; entorno en el nivel D 12–22 llamadas; **arranque 342 kB gz, por encima del tope de 300** (fila D2, con el plan: alias a las fuentes de three −24,5 kB, mapa, ficha y menú perezosos).
- Consumo: semana 53 % → 56 % (`hermes usage`), Opus.
- Commit: ver `git log` (Merge wt/ajustes … Merge wt/entorno y los dos de integración).
- Siguiente: sesión nueva del responsable con Opus, «la versión avanzada antes de subirlo»: pantalla de carga (y con ella D2), zona de usuario, menú del juego e interfaz modificable con addons y mods. Filas nuevas: N3, N4, J11–J16, H4b, H4c, H8b, H12b, H12c, M6b.

## 2026-10-15 18:08 · licencia AGPL, plan U · hecho (sesión del responsable con Opus)
- Qué: el responsable: «el motor va a ser AGPL»; el repositorio pasa a ser público en GitHub (`numengames/numinia-engine`, `main` solo por PR que él aprueba; el turno nunca empuja). `package.json` AGPL-3.0-only; AGENTS, README, llms, SABER, JUGADOR al día. Plan de interfaz, menú, zona de usuario, addons y mods (`../mmo-browser-study/INTERFAZ-Y-MODS.md`, notas 26–35 verificadas): filas U1–U9 e I3 (passkey, camino B del responsable) en la cola; decisiones en SABER §1 (passkey, marcos, edades fuera del motor).
- Números: 200 pruebas; puertas en verde (tick p99 7,5 ms; 26,7 kbit/s; huella `f719d31b`). Sin cambios de código.
- Consumo: semana 60 % → 61 % (`hermes usage`), Opus.
- Commit: este.
- Siguiente: publicar en GitHub (PR) y desplegar en bronte-xs-ca-003 para la QA del responsable; después U1 y U2 en local.

## 2026-10-15 18:55 · IAs del motor: diseño y primer habitante (P4a) · hecho (sesión del responsable con Opus)
- Qué: el responsable: «diseñamos las IAs del motor y construimos el primer habitante para verlo en la máquina de pruebas». Diseño en `../mmo-browser-study/DISENO-IAS-MOTOR.md` (D1–D13: diez cerradas; D4, D7 y la cifra de D8 se cierran en P5a; D11 en P4b). Construido: `packages/agent` (cuerpo, guion E0, `habitante@1`, servicio `numinia-habitantes`), billete de agente con secreto aparte y marca « · IA» puesta por el servidor, `tap()` en el cliente de funciones, Lía en `aventuras/ejemplo/habitantes/`, segundo servicio en el instalador (`--sin-habitantes`), `tools/plaza.sh` la arranca. Filas: P4 → P4a (hecha) + P4b; P5 → P5a + P5b; M26 y V12 esperan a P4b. Paquete del instalador con licencia AGPL (decía MIT).
- Números: 207 pruebas (antes 200); puertas en verde (tick p99 7,8 ms; 26,7 kbit/s; huella `f719d31b`); `deploy-check` OK con «Lía · IA» dentro; QA en navegador (chromium, plaza local): saludo, «¿quién eres?», «sígueme» (acaba a 2,0 m), «pasea», 0 errores. A mano: 200 habitantes = tick p99 4,2 ms, servicio 14,1 % de un núcleo y 329 MB.
- Consumo: semana 61 % → ver `hermes usage`, Opus.
- Commit: este (rama `habitantes/lia-e0`, sin subir).
- Siguiente: con permiso del responsable, PR #2 y pre-publicación `v0.1.0-qa.1` con el instalador; su ayudante instala en bronte-xs-ca-003. Después P4b (Sonnet) y P5a (Opus).

## 2026-10-15 19:30 · publicar solo desde GitHub y el mundo en un zip (X6, H14) · hecho (sesión del responsable con Opus)
- Qué: el responsable: «no quiero estar subiendo ficheros a mano; que esté todo empaquetado en GitHub, que el servidor lo baje y funcione; y que el mundo se pueda bajar en un zip o subir un zip». (1) `tools/publicar-version.sh`: desde un commit limpio que ya está en `main`, `npm run deploy` + `deploy-check` y publica la versión `motor-<build>` con `instalar-motor.sh`, `SHA256SUMS` y lo que se adjunte (un mundo en zip), marcada «latest». El workflow que lo correrá en cada fusión queda fuera (la App no puede escribir `.github/workflows/`; el responsable lo sube otro día). `.gitignore`: `node_modules` sin barra, para que un enlace simbólico no marque el árbol como sucio. (2) `instalar-motor.sh --auto-actualizar`: temporizador `numinia-actualizar` (10 min) que corre `deploy/actualizar.sh`: lee la última versión de la API pública, comprueba sha256 (SHA256SUMS y el `digest` de GitHub) y `--version`, espera si hay gente (hasta 6 h), guarda el instalador anterior y vuelve a él si el nuevo falla (`FALLO`: no lo reintenta solo), pausa con `PAUSA`. Las opciones de la instalación se guardan en `instalacion.env` y una ejecución sin ellas las conserva (`--sin-dominio` para volver a IP). (3) `/mundo`: página con «Descargar el mundo» y «Subir un mundo»; `GET|POST|PUT /mundo/zip`, `GET /mundo/estado`, con el código `MOTOR_ADMIN` que el instalador hace una vez en `admin.env` (nunca lo imprime); el zip = `mundo.json` (cada fichero con bytes y sha256) + `datos/` (funciones y modelos subidos; sin sesiones ni `subidas.jsonl`); la subida va a disco, se comprueba entera por reglas (`zip.ts`: contraseña, zip64, enlaces, `..`, bombas, CRC) y contra su manifiesto, se cambia `datos/` dejando `datos.antes-<UTC>` (las dos últimas) y el servidor se reinicia (systemd). Caddy pasa `/mundo*`.
- Números: 221 pruebas (antes 207: `mundo-zip` 8, `actualizar` 5, `deploy` 1); capas OK; `deploy-check` además prueba `actualizar.sh` y baja un zip del mundo que pasa `unzip -t`.
- Commit: este (rama `publicar/version-y-mundo-zip`, sin subir).
- Siguiente: PR #3; al fusionarla, `tools/publicar-version.sh mundo-plaza-de-pablo.zip` publica `motor-<build>` con el mundo de la plaza del responsable; el ayudante instala en bronte-xs-ca-003 con `--auto-actualizar` y el responsable sube el zip en `/mundo`. Después: el workflow (el responsable), la aventura dentro del zip, la sala de numinia.com.

## 2026-10-15 21:00 · el cerebro de los habitantes y sus manos (P5a, E2/E4) · hecho (sesión del responsable con Opus)
- Qué: el responsable: «quiero que la IA pueda hacer cosas dentro del mundo; el cerebro primero; la clave es la del mundo de TRG26 (el puente); y que en primera instancia todos puedan construir y mover objetos». El puente del agente de Hyperfy pasa DENTRO del servicio `numinia-habitantes`: `packages/agent/src/cerebro.ts` (API de mensajes de Claude con herramientas, reglas y herramientas en caché, la clave solo en su cabecera, errores sin cuerpo; topes por minuto, por persona y por día UTC; cerebro de eco para pruebas), `mente.ts` (cuando le hablan por su nombre y no es una orden corta: reglas + persona en el sistema, lo que ve en UN `<material>`, la pregunta detrás; las herramientas gesto, ir_a, seguir, quieta, pasear y, si el mundo deja construir, colocar con escala, mover, borrar, deshacer; cada llamada se comprueba en código (12 por respuesta, 40 m, escalas 0,1–10, altura 0–30, modelos de la biblioteca) y el cuerpo la envía como una persona; contesta en el canal en que le hablaron; memoria de 4 turnos por persona, 5 min, solo en memoria). `guion.ts`: enchufe `pensar`, con cerebro una orden corta tiene que SER la frase. `habitante@1`: escalón 0, 2 o 4 y `cerebro.persona`. Lía pasa a E4. Instalador: `--clave-ia` (sin eco, comprobada con Anthropic, `cerebro.env` 0640 root:numinia-hab, solo para habitantes), `--modelo-ia`, `--quitar-clave-ia`, `IPAddressAllow` a los rangos publicados de Anthropic (160.79.104.0/23, 2607:6bc0::/48, leídos hoy) solo con clave; `--construir todos|nadie`, por defecto todos, guardado.
- Números: 230 pruebas (antes 221: `cerebro` 8, `deploy` 1); puertas en verde (tick p99 8,4 ms); `deploy-check` OK: el servicio empaquetado enchufa el cerebro de eco y Lía coloca un bloque pedido por el chat de zona. Coste estimado con precios leídos hoy (Sonnet 5: 2 $/10 $ por millón de tokens): ≈ 0,004 $ por respuesta con caché; tope de 300 al día ≈ 1,3 $/día como mucho.
- Commit: este (rama `habitantes/cerebro`).
- Siguiente: PR #4 → versión → en alchemiststower `sudo bash instalar-motor.sh --dominio alchemiststower.numinia.com --clave-ia` → probar con Claude de verdad. Después: roles (H3), E1, la ficha del habitante (P4b), revisión del contrato del proveedor (D7).

## 2026-10-16 03:25 · H3a · hecho
- Qué: los roles del mundo son los de numinia.com (STD-051/052), no los de Hyperfy. `packages/server/src/roles.ts`
  (reglas puras: 17 permisos, plantilla «Comunidad», dueños, `administrator`, altura, quién da qué) y `roles-mundo.ts`
  (los roles de un mundo en una función del servidor, guardados en datos/, y las órdenes del chat: /roles, /dueño
  <código de administración>, /dar, /quitar, /silenciar, /echar 10 min, /vetar con motivo, /perdonar,
  /solo-miembros). Todo permiso (objetos, subidas, Lía) pregunta a los roles; un visitante o una IA = @todos, y
  `--construir todos` pone «build-in-worlds» en @todos. El chat calla a quien está en silencio; objetos vuelve a
  decir a la página si construye cuando cambia un rol. Diseño: `../mmo-browser-study/ROLES-MOTOR-Y-NUMINIA.md`.
- Números: 239 pruebas (9 nuevas), puertas en verde (tick p99 8,1 ms con mil), deploy-check OK (Lía construye).
- Consumo: Opus 5.5.
- Commit: rama `roles/std-052`, sin subir.
- Siguiente: H3b (el pase de numinia.com) y, en el hilo de organizaciones, firmar el pase y el botón «Entrar».

## 2026-10-16 03:34 · constructor más fácil, imágenes, vídeo, zonas de sonido, sólido y micrófono (U10) · hecho (sesión del responsable con Opus)
- Qué: el responsable: «las misiones no se ven, se ocultan tras el chat; no se puede borrar un GLB; los objetos no tienen tiradores como en OnCyber o Hyperfy; zonas de audio con esferas translúcidas visibles o invisibles con mp3 u ogg; micrófono; pantalla de vídeo; subir imágenes; un booleano para la colisión». (1) Interfaz: el libro de misiones abre arriba a la izquierda, por encima del chat; al construir el minimapa se aparta (tapaba «Borrar» y el inspector); asas del gizmo un 40 % más grandes; una barra flota sobre lo seleccionado (Coger, Mover, Girar, Escalar, Duplicar, 🗑 Borrar); doble clic en un objeto jugando abre construir con él. (2) `objetos` versión 3: `tipo` (modelo, imagen, video, sonido) y `ext`, `oculto`, `volumen`, `solido` y su caja en el mundo; verbo `ajustar`. `packages/render/src/medios.ts`: imagen en un plano, vídeo en bucle con el mismo reloj para todos (se para lejos), esfera de sonido (dentro suena, se apaga en el borde, invisible al jugar si está oculta). `/a/` sirve rangos de bytes (vídeo). Subir: botones Imagen…, Pantalla de vídeo…, Zona de sonido… y soltar cualquiera de esos ficheros. (3) Sólido: la simulación tiene cajas (no entran en la huella): chocas, te deslizas por la pared, subes escalones de hasta 40 cm y te quedas encima; servidor y predicción las sacan del mismo estado. (4) Voz: tipo de mensaje 11 (aditivo), el servidor reenvía cada trama solo a quien está a 30 m y la ve, tope 60/s; la página usa Opus (WebCodecs) o µ-law, y suena desde donde está quien habla.
- Números: 239 pruebas (antes 230: `medios-solidos` 6, `voz` 3); puertas en verde (huella `f719d31b`, tick p99 7,7 ms); navegador (chromium, 1280×720): mp3, png y webm subidos y dibujados, esfera oculta, imagen sólida (1 caja en la simulación de la página), borrar con la barra; voz entre dos pestañas a 7,5 m con micrófono falso: 35 tramas Opus enviadas, 35 recibidas.
- Commit: este (rama `ux/edicion-audio-voz`, sin subir).
- Siguiente: que el responsable lo pruebe; luego VR y móvil (gizmo con el dedo, M22b; voz en VR), silenciar a una persona (F1), medir el coste de los sólidos con 1.000 personas (M6).

## 2026-10-16 04:10 · manos y mandos en VR, la plaza en la mesa en AR (J10 trozo 1, J8b) · hecho (sesión del responsable con Opus)
- Qué: el responsable: «que funcione mejor la AR y la VR, una misión nueva en la que tengas que coger dos objetos, que se vean las manos y que los mandos funcionen». VR: `packages/render/src/manos.ts` (perezoso): una mano dibujada en cada mando (los dedos siguen gatillo y agarre), o tus manos con seguimiento (25 articulaciones); halo + vibración junto a lo que se puede coger y agarre/gatillo/pellizco lo coge; rayo + gatillo habla con una persona; diálogo en un panel 3D (rayo, o palanca + A; B sale); notas delante; Y trae el panel de la misión; lo cogido va en la mano que lo cogió. Misión de ejemplo «Manos a la obra» (Teo, regadera azul, saco dorado; `cosa@1` + `posicion.y`, `apariencia.color`). AR: la plaza en miniatura y en vivo sobre la mesa, palancas para girar, escalar y andar, `hit-test` opcional, 20 min en visor. Lo que no anima se hornea en una malla por material (robot 19 → 3 llamadas).
- Números: 232 pruebas; puertas en verde; e2e completo: chromium, firefox, https, AR, VR, manos y las demás piernas en verde salvo `constructor` (intermitente también en la base: 1 de 3 en la base, 2 de 3 en esta rama); llamadas de dibujo al empezar 65 (base) → 85 con Teo sin hornear → bajo 80 horneando (la pierna `avatares`, roja en la base, pasa); arranque 336,7 → 341,8 kB gz (manos aparte, 3,4 kB).
- Consumo: semana 65 % (`hermes usage`), Opus 5.5.
- Commit: este (rama `xr/manos-y-mandos`, sin subir).
- Siguiente: el responsable lo prueba en el Quest 3 / Pico 4 por https en la red de casa; con lo que vea, arreglos; luego coger en cualquier orden, soltar, arco de teletransporte.

## 2026-10-16 04:16 · la cara de Numinia, todo a la derecha y quién oye cada sonido (U11) · hecho (sesión del responsable con Opus)
- Qué: el responsable, tras probar U10: «las misiones a la derecha y el mapa arriba a la derecha; construir con un icono; la guía de diseño de numinia.org (iconos, paletas, paneles); el vídeo con su burbuja de audio, y si se oye para todo el mundo, para la zona o solo dentro de la burbuja, con su radio». (1) `apps/plaza/tema.css`: valores del Numinia Design System (STD-023, leídos en numinia-archive a4bb4ff4): Nocturno (#14110F, superficies #1E1A17/#292420, texto #F9EBDC/#C4B5A6, líneas #3A332D), foco Turquesa 2 px, acción #017C8D, activo tinta sobre papel, destructivo Grana, radios 6/8, sin sombras, Geist y Geist Mono autoalojadas (`public/fuentes`, OFL). Arriba a la derecha una barra de iconos (ajustes, construir con `crane-tower`, micrófono, pantalla completa, VR, AR); debajo el minimapa; debajo «Misiones» y su libro. `apps/plaza/iconos.ts`: los glifos Phosphor de la casa (`web/src/icons/`), copiados; `microphone` y `microphone-slash` NO están en el subconjunto de STD-023 §11 (decisión pendiente del Oráculo). (2) `objetos` versión 4: `alcance` (burbuja, zona, todos) y `radio` (burbuja de un vídeo, 0,5–200 m); el vídeo dibuja su burbuja al construir; con zona o todos se oye igual en cualquier sitio; sonidos y vídeos van con el reloj de pared (todos oyen el mismo momento). Hoy un mundo es una zona: «zona» y «todos» llegan a la misma gente.
- Números: 240 pruebas (antes 239); `vite build` OK; capturas a 1280×720 sin errores de página.
- Commit: este (rama `ux/edicion-audio-voz`, sin subir).
- Siguiente: lo que el responsable diga al probarlo; iconos para Mapa y Ficha; los demás paneles (diálogo, ajustes) repasados con DES-009.

## 2026-10-16 05:23 · X7 · motor en la flota (P1 de `../motor-flota/SPEC.md`) · hecho
- Qué: el responsable (16-10): «que el motor sea el mismo en la flota, en un servidor y en local; que el mundo lo lleve todo y
  se pueda bajar y arrancar como con Hyperfy». Una carpeta es el mundo (`MOTOR_MUNDO`; `mundo-carpeta.ts`: `datos/`,
  `aventura/` sembrada una vez con la de ejemplo y desde entonces suya, `entorno/`, `sesiones/`, `mundo.json`); la
  usan la imagen (`/mundo`), el instalador (`/var/lib/numinia-motor`, siembra la aventura; los habitantes leen esa) y
  `tools/plaza.sh` (`.run`); las variables de antes siguen mandando si están. El motor sirve su página en su puerto
  (`pagina.ts`, `WWW_DIR`: sin `..`, sin ficheros ocultos ni enlaces fuera; `index.html` sin caché, `assets/`
  inmutables) y la página construida habla con `/ws` de su mismo origen también en localhost. `GET /status` =
  `{uptime, conectados, commitHash, version}` (`version.ts` lee `app/build.json`, que ahora lleva el commit entero).
  Claves: `MOTOR_SECRET`|`JWT_SECRET`, `MOTOR_ADMIN`|`ADMIN_CODE` (el fichero de claves de la flota), o hechas una vez
  en `claves.env` (600); el registro dice dónde está el código, nunca cuál; el código mínimo baja a 12 (la flota los
  hace de 12 o 16 hex). Un dueño lo es con el código de ahora. Zip `mundo@2` con aventura y entorno, más
  `compose.yml` (la imagen por su commit), `arrancar.sh` (sin Docker: baja `motor-<corto>`, comprueba el sha256 y lo
  arranca con tu Node) y `LEEME.txt`; la copia de un mundo en marcha es coherente (cada `.jsonl` hasta su última línea
  entera; se relee si una foto cambia a medias). `Dockerfile` + `.dockerignore`: la imagen sale SOLO del instalador
  (`--solo-extraer`) más el Node fijado (sha256), 10001:10001, `0.0.0.0:8790`, `HEALTHCHECK`; `entrada.ts` = servidor o
  `copia` | `comprobar` | `importar` (`mundo-cli.ts`); con `user: "0:0"` toma el dueño de la carpeta. Tras subir un
  mundo sale con 75 y `restart: on-failure` lo vuelve a arrancar. Instalador `--desinstalar` (servicios, temporizador
  y Caddy fuera y enmascarado; el mundo se queda; ssh y ufw sin tocar). `publicar-version.sh` adjunta `imagen.json` y
  no publica sin la imagen en el registro; el workflow (C7) está preparado fuera del repo para que el responsable lo pegue.
- CAMBIOS DE FORMATO: zip y carpeta `numinia-engine/mundo@1` → `mundo@2` (nuevo `esquema`, `motor` = {build,
  commit, imagen}; los `@1` se siguen leyendo). Roles: `duenos` pasa de `[id]` a `[{id, codigo}]`, con `codigo` = HMAC
  del código con el secreto del servidor (los roles viajan en el zip; un sha256 a secas de un código de 12 hex se
  rompe sin conexión): los dueños de antes dejan de serlo al primer arranque y vuelven con `/dueño <código>`. `zip.ts`
  guarda el modo de cada fichero (`arrancar.sh` sale ejecutable).
- Números: 253 pruebas (antes 239; 14 nuevas: `flota` 9, `mundo-zip` 4, `roles` 1); puertas en verde (tick p99
  8,1 ms con mil); `deploy-check` OK (página servida por el motor, mundo nuevo con Alma y Bruno, zip `mundo@2`,
  `comprobar` OK, Lía entra y construye). Imagen con podman 5.8.7 sin root: 218,0 MB, 10001:10001, Node 24.22.0.
  QA de la imagen (`$TMPDIR/flota-qa.mjs`): mundo nuevo como en la flota (página 6/6, `/status`, 69 snapshots, Alma y
  Bruno, un objeto, la misión de Alma aceptada); `copia` del mundo en marcha, solo lectura y sin red → otra carpeta →
  arrancado como dice `compose.yml` (aquí no hay `podman compose`: el `podman run` equivalente) → el mismo mundo,
  `claves.env` 600 y todo del usuario; subir el zip → sale (75) y vuelve solo; con las claves del mundo, el mismo
  jugador ve su misión; `comprobar` rechaza `../`, rutas absolutas, 65 MB declarados y lo que no es zip (una línea,
  salida 1); `importar` rechaza una carpeta con algo y no deja nada si el zip es malo. e2e completo: todo OK salvo la
  pierna https («movedZ» −1,59 de −6); A/B solo esa pierna: main limpio 0/3, esta rama 2/3 (ya estaba roja).
- Consumo: semana 74 % al cerrar (sin medida al empezar). Opus 5.5.
- Commit: este (rama `flota/motor-en-la-flota`, sin subir; nada publicado, ninguna imagen subida).
- Siguiente: que el responsable pegue `work/numinia-engine-publicar-motor.yml` y ponga pública la imagen; P2 (la flota en
  numinia-assets: `user: "10001:10001"`, `data/<id>` 10001 y 700, `copia`/`importar` de la imagen) y P3 (la sala de
  Mundos lee `/status` con `conectados`).

## 2026-10-16 09:48 · rama XR sobre main, botones AR/VR sin WebXR y la versión en los ajustes · hecho
- Qué: `xr/manos-y-mandos` (7 commits, J10/J8b, WebGL2 en Quest sin XRGPUBinding, manos, página de controles en VR,
  andar con la mano) rebasada sobre main 6d8c998 (#5 roles, #6 U10/U11, #7 motor en la flota, #8 flujo). Conflictos:
  `apps/plaza/main.ts` (imports de voz/iconos y xr; `__numinia` con `voz` y `xr`), `render/index.ts` (`Thing` con
  `color` y los campos de U10/U11; `Slot` con `medio`, `color` y `horneado`; los ficheros de un hueco son
  `fichero(t)` también al hornear y al pintar; quitar suelta el medio y lo que llevas en la mano) y este RUNLOG.
  `deploy-check` cuenta ahora la aventura de ejemplo con Teo (2 misiones, 3 personas, 3 cosas).
  Regresión de main (U10/U11): el botón AR/VR salía en aparatos sin WebXR. Causa: se ocultaban con
  `#ar { display: none }` (index.html, especificidad 1,0,0) y `tema.css` da `display: inline-flex` a
  `#barra-arriba > button` (1,0,1), que gana; la regla de ocultar solo miraba `style*="none"`, que nadie ponía.
  Arreglo: los dos botones nacen con el atributo `hidden` y `main.ts` lo quita solo si el aparato puede;
  `#barra-arriba > [hidden]` (ya con `!important`) los oculta en la barra.
  La versión del motor se ve al pie de los ajustes: «Numinia Engine <build> · <fecha>», leída del `/status` del
  servidor (`version`, la misma de /health, el instalador y el zip del mundo; «dev» con `npm run server`).
- Números: 265 pruebas, puertas en verde (tick p99 7,5 ms con mil), deploy-check OK. e2e completo: chromium,
  firefox, AR y VR (`noXrButtonHidden` OK), https y las piernas en verde salvo `constructor` (también falla en
  main limpio 6d8c998: 1 de 4 en el A/B; en esta rama 5 de 7: más a menudo, sin aclarar) y `mapa` una vez (luego 2 de 2 OK).
- Commit: este (rama `xr/manos-y-mandos`, sin subir).
- Siguiente: PR de la rama; volver a probar en las Quest del responsable tras el rebase.

## 2026-10-16 12:11 · mundos verticales: dónde aparece la gente, personas y cosas con altura, alcance con altura (H15, J21, J22) · hecho (agente hijo de la sesión del responsable)
- Qué: tres cambios aditivos para la Torre de los Alquimistas (diseño del equipo), rama `torre/aparicion-y-altura` sobre
  main d9f964b. (1) `entorno.json` admite `aparicion { x, z, radio }` (radio 1–40 m, x y z ±460): `leerAparicion` en
  `features/entorno/esquema.ts` (y `validarEntorno` lo comprueba con su ruta), `aparicionDelMundo` en `features/mundo.ts`,
  `main.ts` → `startServer({ aparicion })` → `InstanceOptions.aparicion` → `spawnAvatar(s, owner, area?)`: el cuadrado
  de medio lado `radio` centrado en x, z, con las mismas dos tiradas del RNG; sin él, el cuadrado de 40 m de siempre
  (huella de referencia `93b192c8` intacta). Viaja en la carpeta y el zip del mundo; nunca por el cable. (2) `pnj@1`
  gana `posicion.y` opcional (0–30 m) y `cosa@1` sube su tope de 3 a 30 (`ALTURA_MAX` en formato.ts); el estado lleva
  `y` (pnj v2, misiones v2; el almacén del progreso se carga igual) y la página dibuja a esa altura, el nombre encima.
  (3) `api.position` da `{ x, y, z }`; `api.within` y `features.reachable(x, z, y)` (la página pasa su `y` en
  `interactuar.ts`) exigen una diferencia de altura ≤ 2,5 m (`ALCANCE_ALTURA_M`, `alAlcanceEnAltura` en
  packages/feature) cuando la cosa tiene `y`; `llega_a` admite `y` opcional (0–30) con la misma regla (el suceso `llega`
  lleva la `y` del jugador). Listas de «campo desconocido» con `y`; `docs/EXTENDER.md`, `llms.txt` y los README de
  sim, instance y feature al día.
- Números: 272 pruebas (antes 265; `test/altura.test.ts` con 7), puertas en verde (capas 0; determinismo `f719d31b`;
  26,7 kbit/s; tick p99 13,0 ms con mil); `node tools/aventura.ts aventuras/ejemplo` en orden; la aventura de la
  Torre (`work/torre/mundo/aventura`: 2 misiones con `y`, 4 personas —una a 12 m—, 3 cosas —una a 13 m—) carga sin
  problemas (en main daba 32).
- Consumo: semana 81 % al cerrar (sin medida al empezar). claude-fable-5-1.
- Commit: este (rama `torre/aparicion-y-altura`, sin subir).
- Siguiente: PR de la rama; que la conversación abierta se cierre también al cambiar de planta (hoy solo por distancia
  en el plano; `elegir` sí lo rechaza); `y` en el evento `paso` para que el mapa y la baliza marquen la planta.

## 2026-10-16 14:31 · N1b · la cámara sigue tu altura y no atraviesa paredes · hecho (sesión con el responsable)
- Qué: el responsable saltaba y la cámara no subía con la cabeza, y se metía en las paredes. Causa: `render/index.ts`
  copiaba solo x y z de tus pies a la cámara (la altura quedaba en 0: en una torre, la cámara a ras del suelo).
  Ahora el pivote sigue la altura suavizada (9/s; más de 6 m, al momento) y, jugando, una esfera de 0,2 m barrida
  contra las cajas sólidas acerca la cámara al instante y la devuelve a 6/s (`camara-orbita.ts` `barrido`,
  `seguir`, `paredes`; la página le da `session.solidos()`). `selfPosition().grounded` ya cuenta los sólidos.
- Números: 276 pruebas en verde (4 nuevas de cámara); `npm run build` bien. En la Torre local (123 cajas sólidas):
  al saltar 1,50 m el pivote sube 1,39 m; dando la vuelta entera a la cámara en el vestíbulo, 15 de 24 ángulos la
  acercan (mínimo 3,96 m de 10,4), sin meterse en la pared (`work/torre/camara-qa.mjs`, fotos `camara-*.png`).
- Consumo: sin medir · Opus 5.5.
- Commit: rama `camara/altura-y-paredes`.
- Siguiente: estudio de físicas, teclas, ajustes en pestañas y mapa (`mmo-browser-study/FISICAS-CAMARA-AJUSTES-MAPA.md`).

## 2026-10-16 15:05 · N1b (2) y versión 0.1.0 · escaleras, tejado y la versión sin marca · hecho (sesión con el responsable)
- Qué: el responsable, en la Torre: «no anda encima del suelo del tejado, no sabe subir bien las escaleras, se queda como
  saltando en el aire». Dos causas: (1) el avatar decidía «en el aire» por su altura sobre y 0, así que en el tejado
  (12 m) y en la escalera hacía la animación de salto todo el rato; ahora se mide sobre el suelo que tiene debajo
  (`sueloBajo`, las mismas cajas que la simulación; `view.solidos`); (2) al bajar un peldaño caía 0,37 m con la
  gravedad y pasaba por «en el aire» en cada peldaño: la simulación ahora te pega al suelo si el escalón baja
  ≤ 0,45 m y no saltas (`SNAP_DOWN`; solo con sólidos, la huella 93b192c8 no cambia). Versión: `package.json` pasa
  a **0.1.0** (STD-019) y el pie de los ajustes enseña solo `v0.1.0`, sin «Numinia Engine» (el build queda en el
  rótulo al pasar el ratón); título de la pestaña «Mundo»; política en `docs/VERSIONES.md`. Fila J23 (grabar vídeo
  desde el mundo, también las IAs) para planificar.
- Números: 281 pruebas en verde (escaleras: subir 32 peldaños y bajarlos sin un solo tick en el aire; sin el
  arreglo, bajar fallaba); huella 93b192c8; build bien; cámara en la Torre otra vez bien (15/24 ángulos, sin
  errores).
- Consumo: sin medir · Opus 5.5.
- Commit: rama `camara/altura-y-paredes`.
- Siguiente: que el responsable lo pruebe; después, tiempo de coyote, salto variable y el mando que salta.


## 2026-10-16 18:58 · H3b (cable) · el pase llega de la página al servidor · hecho (rama `roles/pase-h3b`, sin subir)
- Qué: el responsable decidió un mensaje nuevo y aditivo para el pase. `PASE` (tipo 12 en `net`) lleva el token con tope propio de
  2.048 bytes; IDENTITY y sus 120 bytes no se tocan. La página lee `#pass=<token>`, lo quita de la barra con `replaceState` y
  lo manda antes de IDENTITY; el servidor lo guarda en la conexión y llama a `Instance.identificar(entidad, token, pase)`. Un
  PASE malo, repetido o tardío se cuenta y se ignora sin cerrar. `maxPayload` del WebSocket: 1024 → 2048, justo lo que mide el
  mayor mensaje (el pase); `wsTransport` sigue cortando en 1024 cualquier otro tipo. Cambio de formato aditivo (tipo nuevo):
  `WIRE_FORMAT` sigue en 2 y la huella `93b192c8` no cambia, no hizo falta decidir nada. De paso, presupuesto de tamaño de
  todos los mensajes en `docs/FICHA-TECNICA.md` y `limits.json` (`test/mensajes-tope.test.ts`).
- Números: 313 pruebas en verde; un pase mide 630 bytes (un rol) y 1.813 en el peor caso que numinia.com puede emitir hoy
  (con un nombre de 200 caracteres, 2.423: no cabe y entra como visitante). El informe de entrada guardado más grande: 799 de
  1.000. Intención más grande de las 26: 204 bytes. e2e chromium y firefox: la página con `#pass=` la quita de la barra y entra.
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `roles/pase-h3b` (ver `git log`).
- Siguiente: que numinia-web corte `name` a 40 en el pase y que la flota añada `MOTOR_PASE_*`; medir el informe de entrada en
  aparatos reales (T1).

## 2026-10-16 21:42 · U13 · la boca se mueve con la voz que oyes (no con la que habla el agente) · hecho (rama `boca/voz-en-vivo`, sin subir)
- Qué: un buscador propuso met4citizen/TalkingHead (MIT) para «lip-sync del agente de IA». El agente (`packages/agent/`)
  no tiene voz propia todavía (`docs/FICHA-TECNICA.md`: «voz: aún no implementada»; eso es una decisión de qué TTS usar,
  aparte), así que no hay nada suyo que sincronizar hoy; lo real y ya en el motor son las voces de la gente
  (`apps/plaza/voz.ts`, U10). `avatares-vrm.ts` guardaba 16 formas de cara (visemas y parpadeo) de los VRM de la casa pero
  las descartaba siempre (`sinFormas`, «volverán para voz y expresiones»): ahora, antes de descartarlas, se guarda solo la
  forma «aa» (`vrm.expressionManager.getExpression("aa")`, VRM0 `blendShapeMaster` preset `a` → índice de morph 13 en los
  tres avatares de la casa, leído del fichero real, nunca adivinado) y las otras 15 siguen fuera. Por cada copia (jugador)
  que de verdad se oye cerca, su malla cambia a una variante de geometría con esa única forma (construida una vez por
  fichero, en caché, nunca tocando la geometría «muda» que comparten los demás) y el peso de «aa» sigue el volumen
  decodificado — del lado que **recibe y descodifica**, no del que habla (dos oyentes a distinta distancia oyen un volumen
  distinto del mismo hablante). Sin más frames (el que habla deja de transmitir en silencio, no manda un frame a 0), la
  boca se cierra sola (`decaerBoca`, factor 0,55 cada 100 ms). Nada de esto toca `packages/agent/`; sin librería nueva
  (TalkingHead no se usa: cero dependencias, reutiliza los morph targets y la voz que ya existían). Decisiones puras en
  `avatares-politica.ts` (`nivelBoca`, `decaerBoca`, `BOCA_SILENCIO_RMS`); el enganche cruza capas por un método nuevo
  (`view.voz(id, nivel)`, como `label`/`bubble`), no por un acoplamiento directo voz↔render.
- Números: 346 pruebas en verde (antes 344; dos nuevas, U13 puras); puertas en verde (capas 0; huella `f719d31b` igual;
  26,7 kbit/s; tick p99 8,4 ms con mil — nada de esto toca el servidor ni la red). Bundle: arranque 108,87 kB gz (antes
  108,61, +0,26 kB), `avatares-vrm` perezoso 66,43 kB gz (antes 66,13, +0,30 kB) — comparado con `npm run build` en main
  antes de este cambio. No pude ver la boca moverse (sin pantalla en este entorno): la geometría, el índice de morph y
  el enganche están probados por tipos y por las pruebas puras, pero el resultado visual queda sin confirmar.
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `boca/voz-en-vivo` (sin subir; esperando que el responsable revise el diff).
- Siguiente: que alguien lo mire en un navegador real con dos pestañas y el micrófono; si algún día el agente tiene voz
  propia, esto mismo (`view.voz`) le sirve en cuanto emita audio decodificable.

## 2026-10-16 21:49 · U12 · huecos: pinchas el cuadro, eliges tu imagen y se encaja sola · hecho (sesión con el responsable, rama `plantillas/huecos`)
- Qué: el responsable pidió para las plantillas de mundo (galería, auditorio, sala de rol, salón de eventos) un hueco que el dueño
  rellena: «pinchas el hueco, eliges tu imagen y se encaja sola», «y que te pida abrir carpeta para cargar el documento».
  `objetos` versión 5, aditiva: tres campos (`huecoAncho`, `huecoAlto`, `huecoLleno`) y tres verbos (`hueco`, `rellenar`,
  `vaciar`). El servidor mide la imagen subida por su cabecera (png, jpg con la orientación EXIF, webp: `medidasImagen` en
  `net`, `api.medidas` nuevo en el enchufe de las features) y la encaja entera, centrada y sin deformar; nunca se fía de lo
  que diga la página. Vaciar devuelve el cartel. En la página, quien construye ve «E: poner tu obra en este hueco» cerca de
  uno; E, el botón o un clic abren el selector de ficheros en el mismo gesto. La imagen se reduce a 2.048 px y una JPEG se
  redibuja sin su EXIF (el GPS de una foto de móvil no llega al mundo). Panel de construir: «Hacer hueco», «Poner obra…»,
  «Vaciar hueco». Versión **0.2.0** (algo nuevo que no rompe nada, `docs/VERSIONES.md`).
- Números: 8 pruebas nuevas (`test/huecos.test.ts`), 352 en total; la de coste del chat (`test/chat.test.ts`, p50 de un tick
  de nombres) pasa sola y falla con la máquina cargada (carga 9: 6,30 ms). Pierna `huecos` en chromium y firefox, cuatro
  vueltas en verde: E abre el selector, una PNG de 3.000 × 1.000 sube como 2.048 × 683 y queda a escala 0,8 en un marco de
  2,4 × 1,6; la otra pestaña la ve; un clic en el hueco abre el selector otra vez y una JPEG en retrato queda a 1,6; vaciar
  devuelve el cartel. Límite publicado: `hole_image_px_max` 4.096 px por lado.
- Aviso: la pierna `constructor` falla en chromium en esta máquina («deshacer y rehacer llegan a B»: el segundo Ctrl+Z no
  devuelve el movimiento) también en main sin este cambio (15d092a, dos de dos): no viene de aquí, queda por mirar.
- Consumo: sin medir · Opus 5.5.
- Commit: rama `plantillas/huecos` (ver `git log`).
- Siguiente: que el render reduzca las imágenes por nivel (Quest y móvil: 21 huecos llenos de 2.048 px pasan de los 256 MB
  de textura del nivel B); huecos de modelo y de vídeo; dentro de VR no hay selector de ficheros (hay que salir).

## 2026-10-17 09:48 · U13 · icono de Numinia en la biblioteca del Quest · hecho (rama `pwa/manifest-biblioteca-quest`)
- Qué: el responsable quería entrar sin escribir en el navegador — un icono con el logotipo de Numinia en la biblioteca/tienda del
  Quest que lleve siempre al mundo. `apps/plaza/public/manifest.webmanifest` (`name`/`short_name` «Numinia», `display:
  fullscreen`, `start_url`/`scope` «/» — cada instalación del motor sirve su propia dirección como su propio origen, así
  que no hace falta fijar un mundo por parámetro), dos iconos 192/512 (`apps/plaza/public/iconos/numinia-{192,512}.webp`,
  el escarabeo Khepri de numinia-web en ámbar #ffd27a sobre fondo oscuro #14181e del HUD del motor, generados con `sharp`
  desde `packages/ui/src/assets/brand/Khepri_Logo.svg`) y `<link rel="manifest">` + `<link rel="icon">` +
  `<meta name="theme-color">` en `index.html`. El `<title>Mundo</title>` de la página no cambia (el motor no lleva marca
  en su interfaz); la marca vive solo en el manifest, que es lo que ve la biblioteca del aparato, no la página. Versión
  **0.3.0** (algo nuevo que no rompe nada).
- Números: `npm run build` sirve `manifest.webmanifest` con `content-type: application/manifest+json` (ya lo sabía
  `packages/server/src/pagina.ts`, sin tocar el servidor) y los dos iconos. 369 de 370 pruebas en verde (la de coste del
  chat de `test/chat.test.ts` falla sola con la máquina cargada, aviso ya conocido de la entrada de las 21:49 del 16-10;
  vuelve a pasar en una repetición suelta). Comprobado en un Quest 3S real por USB (adb reverse 5173/8790 + CDP por
  `chrome_devtools_remote`): `Page.getAppManifest` → `errors: []` y el manifest aparece analizado con `display: kFullscreen`,
  los dos iconos y `name: Numinia`; `Page.getInstallabilityErrors` → `installabilityErrors: []` (el mismo criterio que usa
  Chromium — y por tanto el navegador del Quest — para decidir si «Guardar en la biblioteca»/«Añadir a pantalla de inicio»
  puede crear el icono).
- Aviso / sin comprobar: no se pulsó a mano el menú del navegador del Quest para ver el icono aparecer en la biblioteca
  de verdad (automatizar los tres puntos del navegador por `uiautomator` resultó fràgil — la resolución lógica cambiaba
  entre capturas, 1280×800 vs 3664×1920 — y no quise andar tocando al azar la pantalla de las gafas del responsable); con cero
  errores de instalabilidad medidos por el propio Chromium, falta solo el gesto físico. Publicar de verdad en la Meta
  Store (revisión de Meta) es otra cosa aparte, no esto.
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `pwa/manifest-biblioteca-quest` (ver `git log`).
- Siguiente: el responsable, en el Quest, abre el mundo instalado (p. ej. alchemiststower.numinia.com) en el navegador, menú ⋮ →
  «Guardar en la biblioteca» (o «Añadir a pantalla de inicio»), y confirma que el icono de Numinia aparece en la
  biblioteca y que al pulsarlo el mundo carga a pantalla completa sin barra de direcciones.

## 2026-10-17 11:30 · objetos/respetar-fijado · hecho
- Qué: `fijado` protegía el sitio (mover/girar/borrar lo rechazaban) pero no el contenido: cualquiera con
  `construir` podía pinchar «Hacer hueco» sobre CUALQUIER imagen fijada (un rótulo, un cartel oficial) y
  convertirla en un U12 editable por cualquiera, pese a estar fijada. Hallado en vivo en el tablero del
  Ayuntamiento (plantilla, worktree aparte). `hueco` ahora rechaza con «Está fijado: suéltalo antes de hacerle
  un hueco.» cuando `o.fijado === true`, igual que mover/girar/borrar; hay que desfijarla primero (quien la
  construyó o un rango superior). `rellenar`/`vaciar` NO cambian: un hueco ya fijado sigue aceptando obra nueva
  a propósito (el diseño U12 es un marco pinchado en la pared que cualquiera rellena con su foto — eso lo
  cubre ya `test/huecos.test.ts` «a pinned hole takes a work and gives it back»). Versión **0.3.1** (parche:
  cierra un agujero de seguridad, no cambia ningún contrato).
- Números: 376 pruebas, 375 en verde + 1 mala conocida (`test/chat.test.ts` coste de nombres con la máquina
  cargada, el mismo aviso de la entrada de las 21:49 del 16-10 — no toca este código); nueva prueba «a pinned
  picture cannot be turned into a hole» en verde. Puertas: 1 roja (la misma prueba), capas/determinismo/ancho
  de banda/tick en verde.
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `objetos/respetar-fijado` sobre origin/main 84069eb (ver `git log`).
- Siguiente: el responsable (PR sin ok, hueco de PR libre en numinia-engine): abrir PR; después revisar si la galería/eventos
  u otras plantillas fijan carteles pensando que eso también bloqueaba `hueco` (no lo hacía hasta ahora).
## 2026-10-16 23:10 · U14 (1) · el aire de cada mundo en su página (`tema` en ficha@1) · hecho (sesión con el responsable, rama `plantillas/eventos`, sin subir)
- Qué: el responsable pidió la plantilla del salón de eventos, la primera vez con la TRG26 («El vuelo del Maestro»), con el aire
  de https://www.trgcon.com/. Primer trozo: cada mundo viste su página sin tocar el motor. ficha@1 admite `tema`
  (aditivo): diez colores «#rrggbb» de los paneles, la letra de los títulos de entre las que trae el motor (`geist`,
  `geist-mono`, `bebas-neue`; Bebas Neue entra en `apps/plaza/public/fuentes` con su licencia SIL OFL, 13.768 bytes, y
  el navegador solo la baja si un tema la pide), una sombra desplazada, mayúsculas y botones rectos o en píldora. El
  servidor lo lee valor a valor (`leerTema` en `packages/server/src/aventura.ts`: lo que no cabe se deja fuera y se dice
  en el registro, una clave desconocida se ignora) y lo da en `GET /status`; la página lo vuelca en variables CSS que
  `tema.css` ya lee (`apps/plaza/tema-mundo.ts`; la tinta sobre el botón principal, clara u oscura, la decide el motor).
  Sin tema, el aire de la casa sin cambio: las medidas de los títulos solo crecen con `[data-tema-titulos]`.
- Números: 4 pruebas nuevas (`test/tema.test.ts`), 372 en total, 371 en verde con la máquina a carga 16: la que falla es
  la de siempre (`chat.test.ts`, coste de nombres para 1.000), que pasa sola. Puertas: capas 0, huella f719d31b, 26,7
  kbit/s, plaza de 1.000 p99 9,1 ms. `npm run build` en verde. En la Nave de la TRG (plantilla fuera del motor): `/status`
  da los 14 valores, la página carga Bebas Neue y los títulos salen en mayúsculas con sombra rosa (Playwright).
- Commit: rama `plantillas/eventos` (ver `git log`), sobre `plantillas/huecos` (PR #17).
- Siguiente: pasos en cualquier orden (`grupo` en mision@1) con su contador; el libro con los estados de la
  especificación; marcas sobre las personas; secuencia local; cofre de dos aspectos; premio una sola vez.

## 2026-10-16 23:56 · U14 (2) · pasos en cualquier orden (`grupo`), una persona te da una cosa (`recibe`) y entregar varias a la vez (`entrega.cosas`) · hecho (sesión con el responsable, rama `plantillas/eventos`, sin subir)
- Qué: lo que la misión de la TRG26 pedía y mision@1 no sabía decir (un aprendiz da la misión; tres artesanos te dan una
  pieza cada uno, en cualquier orden; luego llevas las tres a Leonardo; luego el cofre). Todo aditivo: `grupo` en
  cualquier paso (los pasos seguidos con el mismo grupo, en cualquier orden; el mismo grupo en dos sitios separados es un
  error que dice «junta esos pasos»), paso `recibe` (como `habla_con`, y la cosa queda «llevada»; también vale una
  respuesta `avanzar_paso`) y `entrega` con `cosas` (1–8; «para entregar X antes hay que tenerla» acepta un `recibe`).
  El progreso guarda `hechos` (ids del grupo en curso, ≤ 16; lo guardado antes carga con `[]`); `registrar` completa como
  mucho un paso por misión y suceso (el primero que encaja, en el orden del fichero) y salta el grupo cuando está entero;
  la condición `paso` de un diálogo vale mientras ese paso falta. `misiones` v3: el evento `paso` lleva `grupo` y el tipo
  `recibe`. En la página: «ahora» (→) en cada paso que falta del grupo (libro, mapa, VR), arriba «★ El vuelo del Maestro ·
  Piezas reunidas 1/3 · Artemisia, a 7 m al sureste» y, al recibir, «Has recibido: Telas ligeras» (lo dice el servidor
  en el `avance`). EXTENDER «Misiones y personas» (la tabla, el grupo con su ejemplo) y llms.txt.
- Números: 8 pruebas nuevas (`test/misiones-grupo.test.ts`), 380 en total, 379 en verde con la máquina a carga 10–21: la
  que falla es la de siempre (`chat.test.ts`, coste de nombres para 1.000), que pasa sola (13 de 13); las de misiones de
  antes, sin tocar (en `altura.test.ts` cambian la versión, 2 → 3, y la lista de campos que admite un paso, que ahora
  dice `grupo`). Puertas: capas 0, huella f719d31b, 26,7 kbit/s, plaza de 1.000 p99 8,5 ms (unitarias: 379 de 380, la
  misma). Tick de las misiones con 1.000 jugadores esperando llegar: p99 0,3 ms (límite 5). Progreso a mitad del grupo:
  127 bytes. `npm run build` en verde. En el navegador (servidor 8885 y página 5325 propios, Playwright, la misión de la
  TRG en una carpeta de prueba; `node tools/aventura.ts`: «Todo en orden»): 3 marcas en el mapa y tres «→», tras Bianca
  «✓ Has recibido: Telas ligeras», 1/3 y 2 marcas; sin errores en la página.
- Commit: rama `plantillas/eventos` (ver `git log`), encima del trozo 1.
- Siguiente: el libro con los estados de la especificación; marcas sobre las personas; secuencia local (el vuelo);
  espera antes del cofre; cofre de dos aspectos; premio una sola vez; el icono de la pieza conseguida.

## 2026-10-17 00:21 · U14 (mapa) · el mapa de un edificio es su planta (`mapa.corte` en entorno@1) · hecho (sesión con el responsable, rama `plantillas/eventos-mapa` unida a `plantillas/eventos`, sin subir)
- Qué: dentro de la Nave de la TRG26 (un solo modelo de 45 × 121 m con tejado a 23 m), el minimapa pintaba su huella
  entera en amarillo (el primer color liso del modelo) y el mapa grande enseñaba el tejado. Un mundo dice ahora a qué
  altura se corta su mapa (`"mapa": { "corte": 6 }`): el mapa grande deja fuera lo de arriba y dibuja la sección (paredes,
  columnas, puertas, vidrio) sacada de los triángulos; el minimapa usa ese dibujo de fondo. Sin corte, nada cambia.
- Números: sección de 142.194 triángulos → 3.340 segmentos en 3–6 ms; la foto entera 3–10 s en SwiftShader (lectura de
  píxeles), dos por visita, ninguna parado; 58 dibujos 3D frente a 60. Pruebas: 6 nuevas (`test/mapa-corte.test.ts`) más
  las del esquema; la suite entera en verde salvo la de siempre bajo carga (`chat.test.ts`, coste de nombres para
  1.000), que pasa sola; `npm run build` en verde. Fotos en la plantilla: `fotos/mapa-corte-mini.png` y
  `fotos/mapa-corte-grande.png`.
- Commit: 1a4b99a en `plantillas/eventos-mapa` (un segundo worktree, en paralelo con U14 (2)) y la unión 8c59e7a.
- Siguiente: el libro con los estados y las marcas sobre las personas (en paralelo, cada uno en su worktree).

## 2026-10-17 01:01 · U14 (3) · el libro dice hecho / ahora / bloqueado y se abre solo al aceptar · hecho (sesión con el responsable, rama `plantillas/eventos`, sin subir)
- Qué: lo que la especificación de la TRG26 pide al libro (§3 y §6), para cualquier mundo. Cada paso sale en uno de tres
  estados: hecho (check verde y texto atenuado), ahora (un punto del color de énfasis del mundo sobre una franja suya, el
  texto entero y dónde; en un grupo, todos los que faltan del bloque) y bloqueado (candado y texto atenuado: va después
  del bloque en curso). El lector de pantalla oye «Hecho», «Ahora» o «Bloqueado»; el panel de VR lleva ✓ → □. El libro se
  abre solo al aceptar una misión, en cuanto se cierra la conversación que la dio (escritorio y móvil; en VR no), sin
  llevarse el foco: WASD sigue andando, y J o su nuevo «Cerrar» lo cierran. «Has recibido: …» (y coger algo) lleva el
  icono de objeto; candado y objeto son `lock-key` y `package`, del subconjunto de iconos de la casa. El sonido corto que
  el aviso `avance` declaraba («exito») no sonaba (la página no toca los sonidos de los avisos hasta V6): ahora el libro
  toca tres notas (Web Audio, sin fichero) al volumen general × «Efectos». En el móvil el aviso quedaba debajo del libro:
  ahora va encima. La línea de arriba, igual. Sin cambios en `features/misiones` (el estado sale de `objetivos()`).
- Números: 7 pruebas nuevas (`test/misiones-libro.test.ts`), 394 en total: en verde las 394 en una pasada y 393 en las
  puertas con la máquina a carga 9 (la de siempre, `chat.test.ts`, coste de nombres para 1.000, que pasa sola: 13 de 13).
  Puertas: capas 0, huella f719d31b, 26,7 kbit/s, plaza de 1.000 p99 7,2 ms. `npm run build` en verde; el arranque crece
  1,2 kB gz de JS y 0,35 kB gz de CSS. En el navegador (servidor 8885 y página 5325 propios, Playwright, la misión de la TRG
  en una carpeta de prueba): 22 de 22 comprobaciones en el aire de la casa, en el de la TRG y en un móvil de 390 × 844;
  las piernas `misiones` (al día con lo nuevo) y `manos` del e2e, en verde contra ese servidor; en VR (IWER) el libro no
  se abre y el panel dice →→→□□. Fotos en la plantilla: `fotos/libro-1-recien-aceptada.png`, `libro-2-una-pieza.png`,
  `libro-3-tres-piezas.png` y `libro-4-aire-trg.png`.
- Commit: rama `plantillas/eventos` (ver `git log`), encima de U14 (mapa).
- Siguiente: las marcas sobre las personas (U14 (4), en paralelo en `plantillas/eventos-marcas`); secuencia local (el
  vuelo); espera antes del cofre; cofre de dos aspectos; premio una sola vez. Sin medir: las marcas en unas Quest de verdad.

## 2026-10-17 01:07 · U14 (4) · marcas «!» y «✓» sobre las personas y las cosas, y el oficio bajo el nombre · hecho (sesión con el responsable, rama `plantillas/eventos-marcas` unida a `plantillas/eventos`, sin subir)
- Qué: la especificación de la TRG26 pide que cada persona diga si tiene algo para ti («!»), si ya cumpliste con ella
  («✓») y su oficio, y que no haya «!» en los artesanos antes de hablar con Pietro. El servidor lo decide por jugador
  (`marcas()` en `maquina.ts`, puro) y lo manda solo a su dueño en el evento `marcas`; la página lo pinta en el rótulo y
  en los mapas. pnj@1 `oficio` (pnj v3); misiones v4.
- Números: +7 llamadas de dibujo y +8 texturas con 8 rótulos; 0 lienzos repintados parado; aceptar repinta 4. 5 pruebas
  nuevas; la suite entera en verde salvo la de siempre bajo carga (`chat.test.ts`), que pasa sola; build en verde. La
  unión con U14 (3) chocó solo en `tools/e2e-piernas/misiones.mjs` (las dos comprobaciones juntas); después, 55 de 55 en
  las pruebas de misiones, mapa, entorno, altura y tema, y la pierna e2e `misiones` en verde (motor y página propios).
- Commit: 11d92dc en `plantillas/eventos-marcas` (worktree `numinia-engine-wt-eventos-b`) y la unión 88e97b7.
- Siguiente: la secuencia local (el vuelo de Leonardo) con la espera antes del cofre, y el cofre de dos aspectos con el
  premio registrado una sola vez.

## 2026-10-17 02:28 · U14 (5) · un momento que solo ve quien lo provoca (secuencia@1) y un paso que espera (espera) · hecho (sesión con el responsable, rama `plantillas/eventos`, sin subir)
- Qué: la especificación de la TRG26 pide que, al entregar las tres piezas, Leonardo se ponga las alas y vuele solo para
  quien se las dio (los demás siguen jugando su misión con él en su sitio) y que el cofre no se abra antes del vuelo.
  Fichero nuevo de aventura `secuencias/<id>.json` (pistas `mueve`, `muestra`, `texto`, `sonido`; 1–30 s), y en cualquier
  paso `secuencia` (se manda una vez, solo a quien lo hizo) y `espera` (1–60 s desde que empezó su bloque; la máquina
  sigue pura: el servidor le pasa la hora). El reproductor de la página va en su propio trozo, que solo se baja con la
  primera secuencia. misiones v5.
- Números: 8 pruebas nuevas (`test/misiones-secuencia.test.ts`), 406 de 407 en la suite (la de siempre bajo carga,
  `chat.test.ts`); las de misiones y altura, 44 de 44; las otras cuatro puertas en verde (capas 0, f719d31b, 26,7 kbit/s,
  plaza de 1.000 p99 7,2 ms); `npm run build` en verde. Con 1.000 jugadores esperando, el tick de las misiones p99 0,14
  ms. En el navegador, dos invitados: A ve las alas, el vuelo y el aterrizaje; B, a Leonardo quieto; el cofre dice
  «Todavía no: faltan 10 s» y su «!» sale a los 10,0–10,2 s. Fotos en la plantilla: `fotos/vuelo-1…4`.
- Nota: el agente que lo hizo se quedó sin pasos antes de escribir esta entrada y de hacer el commit; los cerró la sesión
  (build y pruebas de misiones repetidos antes del commit).
- Commit: rama `plantillas/eventos` (ver `git log`).
- Siguiente: unir el cofre de dos aspectos y el premio registrado (U14 (6), rama `plantillas/eventos-cofre`) y poner el
  vuelo y el cofre en la aventura de la plantilla.

## 2026-10-17 02:31 · U14 (6) · el cofre de dos aspectos, el premio apuntado una sola vez y «Misión completada» · hecho (sesión con el responsable, rama `plantillas/eventos-cofre` unida a `plantillas/eventos`, sin subir)
- Qué: la especificación de la TRG26 pide un cofre que se abra solo para quien lo abre, el «Sello del Artífice · TRG26»
  concedido una vez y apuntado (jugador, misión, instante, estado) sin depender de ninguna cartera, y «Misión
  completada». cosa@1 `apariencia.usada`; la concesión en el almacén (`c:<misión>:<id>`, nunca se sobrescribe);
  `npm run concesiones` para la organización (CSV); el cartel con su acorde.
- Números: 9 pruebas nuevas; en su rama 407 de 408 (la de siempre bajo carga) y `MISIONES OK`. Al unir con U14 (5)
  chocaron siete ficheros (los sonidos de la página: las notas de la casa del trozo 5 y el acorde del 6 en una sola
  función; el comentario de la versión v5; `crearCliente` con el reloj del 5 y `usadasDe` del 6; el texto de `llms.txt`
  y de `docs/JUGADOR.md`; una aserción de versión). Después: 72 de 72 en las pruebas de misiones, mapa, entorno, altura
  y tema, y la pierna e2e `misiones` en verde contra un motor y una página propios (8889/5329).
- Commit: 2f19747 en `plantillas/eventos-cofre` (worktree `numinia-engine-wt-eventos-b`) y la unión b70ff3a.
- Siguiente: el vuelo y el cofre en la aventura de la plantilla, el recorrido entero en el navegador con una foto por
  fase y el coste en Quest.

## 2026-10-17 · motor-vr (vr/giro-y-velocidad) · hecho (rama `vr/giro-y-velocidad`, sobre `pwa/manifest-biblioteca-quest`)
- Qué: dos cosas que el responsable notó llevando el visor. (1) «el mando se vuelve loco»: tras un giro con la palanca
  (snap turn), empujar hacia delante a veces iba hacia un lado que no era. Causa real: `vr.ts` leía
  `h.renderer.xr.getCamera().getWorldDirection()` para saber hacia dónde es «delante», pero esa cámara XR solo
  se refresca dentro de `renderer.render()`, que corre DESPUÉS de `vr.update()` en el bucle — así que siempre
  usaba la orientación del fotograma anterior (iba un giro por detrás). Arreglo: forzar `rig.updateMatrixWorld(true)`
  + `h.renderer.xr.updateCamera(h.camera)` a mano, dentro de `vr.update()`, antes de leer la dirección — así usa
  el giro de EXACTAMENTE este fotograma, no el de antes. Confirmado con el emulador IWER (sin XR real, no hacía
  falta Quest): antes del arreglo, girar 3 veces a la derecha o 3 a la izquierda y luego ir recto daba SIEMPRE el
  mismo rumbo (0,-1, como si no hubiera giro); después, van a lados opuestos y simétricos. (2) la marcha iba
  siempre a la carrera: el umbral de «palanca al borde = correr» estaba en 0,9 de recorrido, que una palanca
  real alcanza con poco más de la mitad del viaje — así que casi nunca se podía simplemente andar. Subido a 0,97
  (`apps/plaza/main.ts`), y además `packages/sim/src/index.ts` ahora anda a 1,5 m/s y corre a 4 m/s (antes 4/8,
  pensado para mando de escritorio, no para caminar de pie). Esto cambia la huella de referencia determinista
  (CAMBIO DE FORMATO, `AGENTS.md`): `93b192c8` → **`7e630965`** (formato de simulación 3). El modo de movimiento
  como opción del responsable (otra velocidad, otro estilo) queda para otra tarjeta; aquí solo velocidad y recorrido.
- Números: `tools/e2e-vr.mjs` ahora también gira 3 veces a cada lado y empuja delante, y comprueba que los dos
  desplazamientos resultantes son opuestos (antes solo probaba con giro = 0, por eso no pescaba el bug) — pasa
  en vivo (servidor + Vite reales, emulador IWER): `deltaAfterRight3`/`deltaAfterLeft3` opuestos y simétricos.
  `npm run gates`: 375 pruebas en verde (6 tests que dependían del ritmo de 4 m/s — escaleras, deslizar junto a
  un muro, seguir a una persona, ver a otro corriendo — llevados a los números de 1,5/4 m/s; sin tocar la lógica
  que prueban). `tools/e2e.mjs` (teclado, servidor+Vite reales): OK, 0 correcciones, ~2 m en 1,5 s (antes 6 m).
  `tools/e2e-vr.mjs`: OK. Aviso: al reiniciar el servidor de este turno con `pkill -f "npm run server"`, el patrón
  cazó también procesos de OTRAS tareas en otros worktrees (no solo el mío) — no volví a usar `pkill` por patrón
  ancho; para parar un servidor de turno, mejor el PID exacto o `fuser -k <puerto>/tcp`.
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `vr/giro-y-velocidad` (worktree en `work/numinia-engine-wt-vrmotor`, aún sin PR).
- Siguiente: el responsable prueba en el Quest real: 3 giros a cualquier lado + palanca adelante va hacia donde mira, y
  la marcha normal ya no es un trote. Si el responsable quiere elegir su propio ritmo de movimiento, tarjeta aparte.

## 2026-10-17 22:05 · N6 · corte 1 hecho
- Qué: el Director de juego (DJ). Dirigir = STD-052 «Gestionar rituales» (sin rol nuevo). Escenas de la aventura
  (`escena@1`) sobre el entorno del mundo, narrar a todos, convocar con «Ir / Ahora no» (nadie se mueve sin su sí),
  panel «Dirigir» (K) y órdenes de chat; escenas en la aventura de ejemplo y en las plantillas galería, eventos y
  auditorio (fuera del repo, `plantillas/escenas.mjs`).
- Números: 4 pruebas nuevas (`test/director.test.ts`) y una aserción de `roles` al día; 427 de 428 (la de coste del
  chat bajo carga, como siempre); `npm run build` en verde. La página no se ha probado en un navegador.
- Commit: ver la rama `noche/director`.
- Siguiente: probar el panel en escritorio y móvil; corte 2 (dar cosas, mostrar/ocultar, diario).

## 2026-10-18 · N13 · modo foto para compartir · hecho (rama `noche/foto`, desde `tren/motor-2026-10-18`)
- Qué: P (o el botón de la cámara arriba) esconde toda la interfaz y suelta la cámara en un modo nuevo `"foto"`
  (`camara-orbita.ts`): libre con correa corta (el pivote a 12 m de tus ojos como mucho, nunca bajo el suelo,
  de 0,3 a 14 m, nunca primera persona; al salir vuelve exactamente a la cámara de juego). PC: arrastrar encuadra,
  rueda acerca hacia el cursor, WASD/flechas mueven la cámara (Shift deprisa), Q E bajan y suben, 1-4 filtro, F
  marco, Intro/Espacio foto, Esc sale; el avatar se queda quieto. Móvil: todos los dedos son de la cámara (la mitad
  izquierda deja de ser joystick), botón redondo dispara. Filtros = matrices de color dentro de la paleta Nocturno
  (`foto-nucleo.ts`): las mismas cifras en la vista previa (SVG `feColorMatrix` sobre el canvas) y en el PNG.
  Marco con el nombre del MUNDO (título de la página) y la fecha; nunca la marca del motor. La foto se dibuja otra
  vez a hasta 2× (≤ 3200 px) y se lee en la misma tarea (sin `preserveDrawingBuffer`). Después: Compartir (Web Share
  con el archivo, solo si `canShare({files})`), Guardar, Copiar imagen (escritorio), Copiar enlace. Enlace
  `#foto=x,y,z,rumbo,inclinación,distancia`: quien lo abre lo ve salir de la barra, el sitio queda como su destino
  (columna de luz y marcador del mapa) y la cámara gira hacia él; a ≤ 3 m mira como miraba la foto. No te
  teletransporta: dónde apareces es del servidor (ningún cliente dice dónde está) — si un mundo quiere permitirlo,
  otra tarjeta. VR: sin botón (la vista del visor no es el canvas de la página; el botón se esconde en XR).
- Números: `test/foto.test.ts` 8 pruebas (filtros en la línea de la paleta, SVG = PNG, marco, nombre de archivo,
  enlace ida y vuelta y basura rechazada, rumbo, cámara «foto»). `npm test`: 444, 443 + 1 de coste del chat que
  falla solo con la máquina cargada (sola pasa). `tools/e2e-piernas/foto.mjs` (servidor + Vite reales) OK en
  Chromium y Firefox: PC 1280×720 a 2× → PNG 2560×1440 con banda del marco #14110F y píxeles en la línea de
  Verdemar, descarga = mismos bytes, enlace en el portapapeles, Esc devuelve todo y W vuelve a andar, el enlace en
  otra pestaña marca el destino y gira la cámara (error < 0,05 rad); móvil 390×844 ×3 (solo Chromium: toques CDP)
  → un dedo en la mitad izquierda gira la cámara sin moverte, PNG 780×1688, Compartir entrega 1 archivo PNG + el
  enlace. `tools/e2e.mjs` OK en los dos.
- Consumo: sin medir · Opus 5.5.
- Siguiente: probar Compartir en un móvil real (la hoja del sistema); captura en VR (renderizar la cámara XR a un
  objetivo propio) si se pide.

## 2026-10-18 03:45 · N11 · el tren de la noche, listo para main · versión 0.4.0 (rama `noche/version`, desde `tren/motor-2026-10-18`)

- Qué: el tren `tren/motor-2026-10-18` junta lo de la noche del 17 al 18: eventos U14 (#23), VR giro y velocidad
  (#24), bienes digitales (#25), dardos (#27), agua estilizada (#28), pesca en todas partes (#29), Director de juego
  (#30), rendimiento para Quest (#31), mundo de ±2000 m (#32), modo foto (#33) y e2e al día con #24 (#34). Cada PR
  entró al tren tras rebase, `npm test`, `npm run build` y las piernas de lo que tocaba.
- Versión **0.3.1 → 0.4.0** (menor). Hay cosas nuevas, y antes de 1.0.0 una ruptura sube el menor: #32 cambia un
  mensaje de red (Transform@3, posiciones hasta ±2000 m con 16 bits por eje). Página y servidor tienen que ser del
  mismo build (los mundos guardados se abren igual). #24 cambia las velocidades de andar (4 → 1,5 m/s) y de correr
  (8 → 4 m/s).
- Números (punta del tren, máquina con load 10-35): `npm test` 478 de 479 en verde; el que falla es «cost: names
  for 1,000 players», por tiempo con carga, y solo pasa. `npm run build` OK. e2e: todas las piernas en orden (`base ar
  vr mezclada` + 16), 17 de 20 en verde con load 24; `vr`, `foto` y `pesca`, repetidas con load 14, OK.
- Consumo: sin medir · Opus 5.5.
- Siguiente: lo fusiona el responsable. Tras desplegar, mirar `/status` (versión 0.4.0) y entrar a la plaza en el Quest.

## 2026-10-18 · N16 · teletransporte: ir junto a quien está, aparecer donde la foto, el «rayo» · hecho (rama `noche/teletransporte`, desde `tren/motor-2026-10-18-2`)
- Qué: camino A del responsable (17-10): «ir con quien está conectado ahora», sin cuenta. Panel «Gente» (L o el botón de
  personas; `apps/plaza/gente.ts`) con quien está ahora en este mundo y «Ir»; `/ir <nombre>` hace lo mismo (sirve en
  VR). `features/teletransporte`: el servidor decide — mismo mundo, un viaje cada 10 s, sitio libre a 1,2–3 m de la
  persona en su suelo y sin sólidos (`sitioLibre` de la sim, enteros Q16.16, ocho rumbos por anillo empezando por el
  lado del que vienes) vía `api.teletransportar`; si no hay sitio, no te mueve y lo dice. `/encontrable no` te quita
  de la lista; `/teletransporte no|sí` (dueños, administración, quien dirige: `ajustar` o `dirigir`) lo apaga para el
  mundo y se guarda. `entorno.json` `"aparicionFoto": true` (apagado por defecto): quien abre un enlace `#foto=`
  aparece en su sitio (una vez, al entrar, ±460 m, suelo hasta 2 m abajo); si no, la guía de N13 como siempre.
  Efecto: `packages/render/src/teletransporte.ts` — tres variantes al azar elegidas por el servidor (todos ven la
  misma): colapsa al centro, haz desde los pies, bloques digitales; carcasa aditiva + haz + chispas instanciadas,
  2–3 draw calls durante 1,4 s; tope 6/3/3/0 luces (A/B/C/D), en el nivel D ninguna. El cuerpo se esconde entre el
  corte de salida y el de llegada (nadie lo ve deslizarse). Fórmulas de máscara en `teletransporte-politica.ts`.
- Números: `test/teletransporte.test.ts` 9 pruebas. `npm test`: 488, 487 + 1 de coste (`cercania`) que falla solo
  con la máquina a carga ~30 (sola pasa, como `chat`). Puertas: todas OK salvo esa. `tools/e2e-piernas/teletransporte.mjs`
  OK (10/10, servidor + Vite reales, Chromium): PC lista/Ir/«Espera», `/ir`, nivel D sin luz, móvil 390×844 táctil
  (botones ≥ 44 px), enlace de foto en mundo sin permiso = guía, mundo con `aparicionFoto` = apareces (≤ 3 m), VR
  IWER Quest 3 `/ir` con tope 3 luces y el rig a su lado. `tools/e2e.mjs`, `e2e-vr.mjs`, `e2e-piernas/chat.mjs` OK;
  `e2e-piernas/foto.mjs`: «quieto» falla por velocidad de la cámara bajo carga (0,75 m, pide > 0,8; código no tocado).
- Consumo: sin medir · Opus 5.5.
- Siguiente: amigos guardados (espera a la identidad, F1); menú de muñeca en VR para «Gente»; probar en Quest real.

## 2026-10-18 04:50 · N23 · el tren 2 de la noche, listo para main · versión 0.5.0 (rama `noche/version-2`, desde `tren/motor-2026-10-18-2`)

- Qué: el tren `tren/motor-2026-10-18-2` (creado desde la punta del primero, 74a8704) junta modelos animados baratos
  (#36), bienes corte 2: ver en 3D y llevar puesto (#37), teletransporte (#39, rebase de #38), dados v1 (#40), carga
  rápida en móvil (#41) y pantallas web (#42). Cada PR entró tras rebase, `npm test`, `npm run build` y sus piernas.
  Esta rama lleva además `noche/version` (#35, 0.4.0) fusionada, para entrar limpia en main después de #35.
- Versión **0.4.0 → 0.5.0** (menor): todo son cosas nuevas. `bienes` pasa a v2 de su feature y hay features nuevas
  (teletransporte, dados, web): página y servidor tienen que ser del mismo build (recargar las pestañas abiertas). #41
  añade dependencias (gltf-transform, meshoptimizer, @jsquash): hace falta `npm ci` en el servidor.
- Números (punta 566b129, load 11-18): `npm test` 521 de 522; falla «cost: names for 1,000 players» por tiempo y solo
  pasa 13/13. `npm run build` OK. e2e: `base ar vr mezclada` + las 19 piernas, 22 de 23 en verde; `foto` cayó en
  «quieto» (la cámara libre avanzó 0,75 m y pide 0,8, con load 18); repetida con load 4, OK 2 de 2 (0,95 m).
- Consumo: sin medir · Opus 5.5.
- Siguiente: lo fusiona el responsable después de #35. Tras desplegar, `/status` debe decir 0.5.0; probar `/tirar 2d6` con
  dos pestañas y «Gente» (L).

## 2026-10-18 10:47 · fábrica · hecho
- Qué: rama `personas/separar-del-conteo` (17-10) rescatada sobre main: `/status` y `/health` separan personas de
  agentes (`conectados` sigue siendo solo personas; nuevos `agentes`, `total`, `agentesDe` {habitante, organizacion});
  el mapa pinta a las IAs como rombo verde «Agente (IA)», aparte de las personas (por la marca « · IA» del servidor).
- Versión **0.5.1 → 0.6.0** (menor): campos nuevos en `/status` y `/health`, ninguno cambia; tipo nuevo en el mapa.
- Números: ver el cuerpo del PR (`npm test`, `npm run build`, pierna e2e del mapa).
- Consumo: sin medir · Opus 5.5.
- Siguiente: la cola de ramas sin fusionar está en work/fabrica/COLA-motor.md; la siguiente es `movil/audit-ui-2026-10-18`.

## 2026-10-18 11:18 · pulido de la cara pública · hecho
- Qué: README al día (qué es, arranque rápido, qué trae, paquetes, documentación, licencia); nuevos `SECURITY.md`,
  `CONTRIBUTING.md` y `CODE_OF_CONDUCT.md` (los dos primeros textos vienen de numinia-archive); regla en `AGENTS.md`:
  mensajes de commit y títulos de PR siempre en inglés, también los turnos de noche.
- Versión **0.6.0 → 0.6.1** (parche): solo documentación, no cambia nada para quien usa el motor.
- Números: `npm run gates` en verde (ver el cuerpo del PR).
- Consumo: sin medir · Sonnet 5.5.
- Siguiente: los encargos de los agentes de noche deben repetir la regla del inglés (ver el cuerpo del PR).

## 2026-10-18 11:27 · ux · hecho
- Qué: integración de dos ramas de la ola 1 de interfaz: U25 (perfil de aparato forzable: `?aparato=` /
  ajuste, `aparato.ts`) y U23+U26 (estadísticas apagadas salvo escritorio con `?debug`; pulsaciones con estado
  pulsado y vibración opcional). Conflictos: versión y `capacidades.ts` (se quedan `debug` y las de U25).
- Versión **0.6.1 → 0.7.0** (menor): ajustes y capacidades nuevos, nada se rompe. (Las ramas traían 0.6.0 y
  0.6.1; `main` ya había tomado esos números con #46 y #47.)
- Consumo: sin medir · Sonnet 5.5.

## 2026-10-18 12:40 · J4 · hecho
- **Qué:** las tres piezas que faltaban de J4 como módulos del motor: `features/puertas` (el servidor abre y cierra, cierre solo a los N s), `features/botones` (cuenta, enciende un segundo y dispara una señal solo del servidor que abre la puerta que nombra) y `features/cogibles` (coger y soltar; una en la mano; todas las páginas la ven en la mano con `view.lleva`; se suelta al salir). Mismo gesto en PC, móvil y VR (la carta `interact` del núcleo). Un mundo las trae en `MUNDO_DIR/interacciones.json`. Versión 0.7.1 → 0.8.0 (algo nuevo).
- **Números:** `test/interacciones.test.ts`, 8 pruebas (alcance, rechazo, cierre solo, señal botón→puerta, coger/soltar/salir, huella de la simulación igual, lectura del fichero); la suite entera en verde. Sin aparato VR real.
- **Consumo:** subagente; no medido.
- **Commit:** este PR.
- **Siguiente:** colisión de la hoja cerrada (J6), coger con la mano física en VR (como J10), más de una acción por botón.
## 2026-10-18 12:47 · medidas (D2 cifra, D2 puerta, MED pruebas) · hecho
- Qué: una sola cifra de arranque y una sola cifra de pruebas, con la orden que las produce. Nuevo `tools/tamano.mjs`
  (`npm run tamano`, y una fila nueva en `npm run gates`): mide lo que baja la página antes de dibujar (html + css +
  entrada + `modulepreload`, gzip -9 cada uno con `node:zlib`; qué entra y qué no, en `docs/MEDIDAS.md`) y falla por
  encima del tope. Sin cambios funcionales. FICHA, BACKLOG D2, SABER, AGENTS y README citan la cifra nueva; las de 109,
  261, 342 y 423 kB quedan como históricas (cada una contaba ficheros distintos).
- Números (punta del tren `5362797`): **arranque 434,9 kB gz (434.850 B)**; tope de la puerta **480 kB** (medida + 10 %,
  redondeado), meta D2 300 kB; `npm run gates` en verde con la puerta nueva. **`npm test`: 537 pruebas, 537 en verde,
  26,5 s** (`ℹ tests 537` del reporter; carga 5). Los «375» de turnos anteriores eran la cuenta de su rama en su día; el
  grep de ficheros (`test(` × 537) coincide hoy con el reporter.
- Consumo: sin medir · Fable 5.1.
- Siguiente: el recorte D2 (alias de three −24,5 kB, mapa/ficha/menú perezosos) y bajar `TOPE_GZ` con cada recorte.
## 2026-10-18 13:10 · tren 3, integración en un solo PR · hecho · versión 0.9.0 (rama `tren3/integracion`, desde `main` 39a9f73)
- Qué: los seis PRs que el tren 3 dejó abiertos y en conflicto entre sí (#52 silenciar, #54 contadores, #55 ajustes del
  mundo, #56 colisión por objeto + GLB, #57 BVH entero y rayo, #58 cable `disparadores@1`) más `tren/motor-2026-10-18-3`
  (#51 medidas, #53 suelo D-045), fusionados en este orden sobre `main` (que ya traía J4, 0.8.0). Un solo número:
  0.8.0 → 0.9.0 (cosas nuevas que no rompen nada). Conflictos: solo registros (`features/cliente|servidor|mundo.ts`,
  `packages/server/src/server.ts`, `limits.json`, EXTENDER, RUNLOG), resueltos conservando los dos lados.
- Lo que aporta cada uno: F1a `/silenciar` también calla la voz (`oye`), se guarda con el mundo y `/bloquear` es
  personal; D-044 temporizador, contador y reloj que todos ven (`contadores.json`, una vez por segundo a la zona);
  H7 `avatar` y `aforo` en `ficha.json` (mundo lleno → cierre 4004); M6 h1-h4 esquema `colision` (objetos v6),
  triángulos de un .glb en el servidor, BVH entero y rayo en enteros; D-041 `disparadores@1` (zona y botón con
  cooldown y un solo uso, receptores muestra/oculta).
- Números: ver el cuerpo del PR (`npm test`, `npm run layers`).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Siguiente: M6 historias 5-6 y 9; F1b; contadores historia 3; cable historias 3-6.
## 2026-10-18 12:30 · ux · hecho
- Qué: integración 2 de la ola 1 de interfaz: U22 (carteles acotados: el nombre solo del que miras y de quien habla; Alt / «Nombres» / Atrás), U20 (dial de densidad Mínimo · Normal · Completo, tecla U), U3 mínimo (marcos con caja, reloj, pila de avisos) y U24 (disposición móvil: seis controles, una acción). Probadas juntas a 1600×900 y 880×600 y con `?aparato=movil-vertical/horizontal`. Conflictos: `tema.css` y `ajustes-motor.ts` (se quedan los dos lados).
- Choques arreglados en un commit aparte: «Nombres» pasa al menú «…» en móvil; los avisos no tapan la barra ni el minimapa; el engranaje de Mínimo con perfil táctil forzado.
- Versión **0.9.0 → 0.10.0** (menor): ajustes y piezas nuevos, nada se rompe. Las ramas traían 0.6.2–0.6.5 y 0.8.0; rebasada sobre `main` 0.9.0 (#49, #50, #60), una sola subida (`docs/VERSIONES.md`).
- Consumo: sin medir · Sonnet 5.5.
## 2026-10-18 14:48 · mover-girar (D-043 historias 1-2) · hecho (rama `mover-girar/ola3`, para `tren/motor-2026-10-18-5`)
- Qué: pieza nueva `features/movedores` — mover y girar objetos del mundo con duración, igual para todos (D-043):
  una plataforma o un ascensor que va y viene solo (`vaiven`: pose A → B → A…, con una pausa `espera` en cada punta)
  y una puerta corredera que espera hasta que alguien cercano la activa (`interruptor`: la orden `activa`, el mismo
  alcance que el «E: usar» de una puerta). El servidor lleva el reloj de cada ride (interpolación lineal pura,
  `poseDe`/`lerpPose`) y publica la postura 5 veces por segundo mientras se mueve (no 20), solo a quien está en su
  zona; al llegar a un lado emite `llegada` con el nombre de evento del fichero para que otra pieza (el cable) lo
  use más adelante. Un mundo trae sus movedores en `entorno/movedores.json` (`numinia-engine/movedores@1`,
  `leerMovedores`, cada línea mala fuera con su motivo). La página solo dibuja el modelo donde dice el servidor
  (`view.place`), nunca decide la postura.
- Números: `test/movedores.test.ts` (6 pruebas: declaración, pose pura, fichero, `conMundo`, vaiven de punta a
  punta, interruptor con alcance e ignorando una orden a mitad de camino); `npm run gates` en verde (631 pruebas,
  capas, determinismo `f455ffc1`, ancho de banda 26,6 kbit/s, plaza de 1.000 p99 8,4 ms, tamaño 452,4 kB).
- Consumo: sin medir · Sonnet 5 (obrero ola 3).
- Siguiente: cable (D-041) todavía no tiene un receptor `mueve` para disparar un movedor desde un botón o una zona
  (lo deja para la historia del cable, que toca `ACCIONES` en `features/disparadores/feature.ts`); medir el coste
  real de publicar varios movedores a la vez bajo carga (PUBLICA_CADA_TICKS=4 es una estimación, no una medida).
## 2026-10-18 14:57 · contadores-h3 · hecho
- Qué: D-044 historia 3. `features/contadores` gana `state.persist: true` (S4): el valor y si está en marcha
  sobreviven a un reinicio (al arrancar lee lo guardado antes de usar `inicio` del fichero). Contador
  `"variante": "equipo"` (campo nuevo en `contadores.json`, por defecto `ninguna`): cada orden lleva `equipo`
  (1-16 letras minúsculas/cifras/guiones, nombre libre — no una lista que declare el fichero) y el servidor
  crea ese equipo la primera vez que se nombra, clave `id:equipo`, hasta `EQUIPOS_MAX` (8) por contador; el chat
  toma `/contador <id>:<equipo> …`. Queda sin hacer (EXTENDER.md): un contador por persona, poner/quitar
  contadores desde dentro del mundo, y el cable (D-041) con `llegada`.
- Números: 12 pruebas de `contadores.test.ts` (antes 9), 628 en total (627 bien + 1 flaky de `misiones.test.ts`,
  ajeno: p99 de carga, reproducido en verde aislado); capas OK; bandwidth y plaza de 1.000 OK.
- Consumo: sin medir · Sonnet 5.
- Commit: ver `git log` (rama `contadores-h3/ola3`).
- Siguiente: contadores — un contador por persona, piezas desde dentro del mundo; cable D-041.
## 2026-10-18 15:10 · obrero ola3, cable-h3-4 · hecho
- Qué: cable `disparadores` historias 3-4 (D-041): los cinco receptores que hasta hoy se oían en el log y se
  tiraban («nadie hace X») ahora ejecutan de verdad: `teletransporta` (sin animación, hueco libre cerca con
  `api.teletransportar`) y `vuelve_a_seguro` (`api.volverASeguro`, el mismo verbo que D-045) los oye el propio
  `disparadores` porque son primitivas del host, no de una función; `suena` emite un evento propio (el motor
  solo tiene un aviso fijo hoy, el nombre que pide el mundo viaja en el texto para quien lee en vez de oír);
  `abre_enlace` pregunta solo a quien lo pulsó, nunca abre nada sin que la página confirme antes; `da_paso`
  (mision, paso) lo oye `features/misiones` (`api.listen`), toma la misión si hacía falta y salta de un golpe
  al paso pedido, sin retroceder nunca. De paso, `vuelve_a_seguro` entra en `ACCIONES` (cambio aditivo).
- Números: `npm test` sobre `test/disparadores.test.ts` + `misiones*.test.ts` + `suelo.test.ts` +
  `teletransporte.test.ts`: 59 pruebas, 59 en verde. El resto de `npm test` (23 ficheros) falla igual con y sin
  esta rama por falta del paquete `three` en este entorno — nada tocado por esta historia.
- Consumo: sin medir · Sonnet 5.
- Siguiente: cable historias 5-6 (botón/zona con fases, etiqueta en móvil) quedan para otro obrero.
## 2026-10-18 · cable-h5-6 · hecho (rama `cable-h5-6/ola3`)
- Qué: cable (D-041), historias 5-6. Vista del constructor: `apps/plaza/cable.ts` añade al panel de construir una
  lista de solo lectura de los disparadores del mundo (nombre, tipo, en espera/agotado/listo, usos) con un botón
  «Probar» para disparar un botón sin acercarse (para comprobar el cableado). Editar los receptores sigue siendo
  editar `disparadores.json` antes de arrancar: el servidor no lo reescribe en marcha y la página no recibe los
  receptores (no son un secreto, solo no viajan todavía); la duda de si merece la pena un editor en vivo queda en
  `PREGUNTAS-cable-h5-6.md` para el responsable. E2E de extremo a extremo: `tools/e2e-piernas/cable.mjs`, mundo propio
  (8798/5180) con un botón que muestra una «Farola» oculta — pulsar, ver el cambio en dos pestañas, el cooldown
  rechazando un segundo disparo y «Probar» desde el panel disparándolo de nuevo tras esperar.
- Números: `npm test` 625/625 en verde; `npm run build` verde; e2e (`node tools/e2e-piernas/cable.mjs`) OK.
- Consumo: sin medir · Sonnet 5 (obrero ola 3).
- Siguiente: si el responsable quiere editar el cableado en vivo (no solo verlo), hace falta mandar los receptores al
  cliente constructor y un camino para reescribir `disparadores.json` con la instancia corriendo.

## 2026-10-18 05:00 · E1 · simulador de economías (`tools/economia/`) · hecho (rama `economia`)

- Qué: una herramienta de diseño para simular economías de juego ANTES de programarlas, con el método de
  diagramas de recursos de Dormans (tesis 2012, CC BY-NC; conocimiento académico, no el producto machinations.io).
  Diagrama como datos (almacén, fuente, sumidero, conversor, puerta, registro; activadores y disparadores) y
  `simular(d, { ticks, semilla })` → serie de cada almacén por tick, con el `rngInt` de `packages/core` (misma
  semilla → misma serie). Dos modelos reales: la Tabla de Prestigio del manual (`modelos/prestigio.ts`) y el
  ritmo de Reliquias con «piedad» (`modelos/reliquias.ts`). CLI `node tools/economia.ts prestigio|reliquias`.
  Lo aprendido (patrones del apéndice B + 8 diseños públicos de la comunidad + conclusiones) en
  `../mmo-browser-study/MAQUINACIONES-APRENDIZAJE.md`.
- Conclusiones reales: (1) el Prestigio no se infla — es una fuente estática, crece lineal (~4,2 puntos/sesión
  con 1–3 Semillas) — lo que hay es sequía: en mesa semanal una Aptitud nueva (1000) tarda 239 sesiones
  (4,6 años); en el MMO, con 3–7 misiones/día y un tick = día, los mismos costes dan 5/48/96 días: la tabla
  equilibra en el MMO y no en la mesa sin tocar un número. (2) Falta el freno de todo RPG: un gastador sube
  la misma Competencia 4–5 veces al año a 50; con coste 50·nivel compra 1 y reparte. (3) Reliquias al 5 % sin
  piedad: p95 57 encuentros hasta la primera, peor 156; con +1 %/fallo, p95 19, nadie pasa de 36, y la piedad
  manda más que la base (espera mediana 8–11 sea la base 5 % o 1 %).
- Dónde vive y por qué `tools/` y no `packages/`: es una herramienta interna de diseño, no una capa del motor;
  nada en `packages/`/`features/` la importa ni debe hacerlo todavía; `tools/layers.json` no cambia. Si algún
  día una feature necesita leer un diagrama (p. ej. para que el servidor aplique la Tabla), se saca a
  `packages/economia` con su fila en `layers.json`.
- Números: 390 pruebas en verde (14 nuevas: 8 nodos/determinismo/validación, 6 modelos con números fijados);
  1 mala conocida intermitente (`test/chat.test.ts` «cost: names for 1,000 players», por tiempo con la máquina
  cargada; pasa al repetir). `npm run layers` ok. Versión **0.11.0** (menor: herramienta nueva, nada roto).
- Consumo: sin medir · Opus (sesión del responsable).
- Commit: rama `economia` rebasada sobre origin/main.
- Siguiente: el responsable decide (a) cuántas Semillas da una sesión de mesa y si la Tabla lleva freno (coste por
  nivel o tope), (b) la piedad de Reliquias antes que la base. Luego: modelo del daño en combate (D6 por
  Éxitos, plantilla «Souls-like Balancing» §3.4 del documento), conectar con `features/misiones` cuando
  haya Semillas reales, y un editor visual propio solo si dibujar a mano empieza a doler.
## 2026-10-17 23:45 · L1 · hecho
- Qué: sistema de lucha, trozo 1. Función `lucha`: criatura = entrada de estado con coherencia (no vida: se
  disuelve), modo y caja sólida que la simulación ya respeta (`solido` + bx0…bz1, como `objetos`); `golpear`
  → `within`, enfriamiento 12 ticks por jugador («tick desde el que puede», sin contadores), daño 3-5 del
  PRNG del motor mezclando el tick, `golpe`/`aire`/`disuelta`/`vuelve`, reaparición 20 s; ficha
  `bestiario.ts` con el Guardián de Crisálida (cita del canon, números del motor); la página dibuja el bloque
  de la casa escalado a la caja y pintado (`view.place`), nombre, flash blanco 80 ms y «−N» 700 ms, tinte a
  gris con la coherencia; `MUNDO_DIR/lucha.json`. Solo PVE; la criatura no se mueve ni devuelve el golpe.
  Diseño completo (combate + bestiario de 12 criaturas ancladas al canon, filas L1-L10):
  `mmo-browser-study/SISTEMA-DE-LUCHA-Y-BESTIARIO.md`. Versión **0.4.0** (menor: algo nuevo).
- Números: 384 pruebas, 383 en verde + 1 mala conocida (`test/chat.test.ts` coste de nombres, pasa sola:
  13/13); 8 nuevas en `test/lucha.test.ts`. `npm run layers` ok. Build ok: arranque 111,26 → 112,81 kB gz
  (+1,55 kB: declaración y controlador, sin 3D nuevo).
- Consumo: sin medir · Sonnet 5.5 (la sesión del responsable).
- Commit: rama `lucha/trozo-1` sobre origin/main 749e99a (ver `git log`).
- Siguiente: el responsable decide D1-D3 del diseño (PVP; jugador sin vida y con Estados; anclajes multiplican el
  daño) y si abre PR; después L2 (estados del jugador) y L3 (la criatura se mueve).
## 2026-10-17 17:26 · U14 · hecho (primer corte)

- Qué: mandos del vídeo, lo pequeño primero (`packages/render/src/medios.ts`: `ControlVideo` nuevo — pausar/reanudar,
  parar, volumen 0–1 propio; `packages/render/src/index.ts`: `view.controlVideo(key)`; `apps/plaza/video-mandos.ts`
  nuevo, montado en `main.ts` junto a `interactuar.ts`: cerca de un vídeo ofrece «E: pausar/reanudar el vídeo» — el
  mismo gesto en pantalla plana (E o clic) y en VR (el mando, vía `xr.ts`/`interaccion.usar()`, sin tocar ese
  fichero); un panel al pie (`#video-mandos`, pantalla plana) añade Parar y un deslizador de mi volumen. TODO lo que
  hace es MÍO SOLO — nunca toca el reloj compartido ni se manda al servidor — a propósito, por las dos preguntas de
  fondo que el responsable pidió dejar escritas, no decididas (BACKLOG.md U14): (a) ¿el mando es mío o del mundo (cine
  compartido)? (b) si es del mundo, qué permiso de la organización (STD-052) lo exige. Después de U14, en tarjetas
  aparte: U15 (vídeo 360/180, pantalla curva).
- Números: `npm run build` sin crecer de tamaño (igual 111,78 kB gz del bloque principal); `npm run gates`: 375
  pruebas en verde (cinco más que la entrada anterior, nuevas en `medios.ts`), capas 0, determinismo, ancho de banda
  y tick de 1.000 sin cambios.
- Aviso / sin comprobar: sin leg de e2e con un vídeo real en un navegador de verdad (no hay ninguno hoy en el
  repo para vídeo — las pruebas unitarias de `medios.ts` no tocan DOM; headless no siempre decodifica mp4). Volumen
  y «Parar» solo existen en el panel de pantalla plana: en VR no hay `dom-overlay` para mostrar HTML (el panel de
  muñeca es J13, sin construir). No probado con el mando de un visor real.
- Consumo: 19% de la semana (sin lectura previa a este turno) · Sonnet 5.5.
- Commit: rama `video/mandos-propios` (ver `git log`), PR por abrir.
- Siguiente: el responsable decide (a) y (b) de BACKLOG.md U14 — si pausar/parar pasa a ser del mundo (cine compartido) con
  permiso de organización, o se queda como está (mío solo); luego, J13 (panel de muñeca en VR) para el volumen y el
  parar sin salir del visor, y una pierna de e2e (`tools/e2e-piernas/`) con un vídeo real.

## 2026-10-18 16:09 · j4-usar-mantener-pulsado · hecho
- Qué: J4 «E: usar» con mantener pulsado (puerta, botón, objeto que se coge). `Interact`/`Reachable` (packages/feature)
  ganan `hold?: number` (segundos; sin él, como antes, se usa al instante). Las tres declaraciones de PR #50
  (`features/puertas`, `features/botones`, `features/cogibles`) ponen su propio `MANTENER_S` (0.6/0.5/0.4 s) en
  `card.interact.hold`; el servidor no cambia (el intent sigue siendo el mismo, solo cambia CUÁNDO la página lo manda).
  `apps/plaza/interactuar.ts`: E, el botón de acción (móvil) y un clic en el botón ya no disparan al instante si el
  objetivo tiene `hold` — empiezan a «mantener» (`--progreso` 0..1 en CSS, clase `.manteniendo`, un anillo cónico junto
  al texto en `index.html`/`tema.css`) y solo usan la cosa al llegar a 1; soltar antes, o que el objetivo cambie,
  cancela sin mandar nada. `apps/plaza/xr.ts` + `packages/render/src/manos.ts`: un nuevo evento `gatillo_fin` (en
  `selectend`) deja que el gatillo de VR también sea mantener-y-soltar, con la misma función compartida
  (`interaccion.mantener.empezar/soltar`).
- Números: `npm test` 746/746 verdes (3 nuevas en `test/mantener-pulsado.test.ts`: la aritmética pura de
  `fraccionMantenida`, que las tres declaraciones llevan su `hold`, y que `reachable()` lo manda igual a dos
  `ClientSession` — «la otra pestaña lo ve igual»). `npm run build` verde (bundle principal sin cambio apreciable:
  el cambio es CSS + unas líneas de JS). Versión 0.11.0 → 0.12.0 (función nueva, nada se rompe).
- Aviso / sin comprobar: sin pierna de e2e con un navegador real (Playwright) sosteniendo E/el botón/el gatillo los
  milisegundos exactos — no existe aún una pierna para puertas/botones/cogibles (PR #50 tampoco trajo una); la
  cobertura de «la otra pestaña lo ve igual» es la prueba headless multi-página de siempre. El anillo de progreso
  no se ha visto en un visor real (VR): el mantener-y-soltar está cableado (gatillo_fin) pero sin un dibujo propio
  en el panel de muñeca (eso es J13, sin construir). Un clic directo sobre la cosa en pantalla (no E, no el botón)
  sigue siendo instantáneo a propósito (fuera de alcance de esta historia pequeña).
- Consumo: sin lectura previa a este turno · Sonnet 5.
- Commit: rama `j4/usar-mantener-pulsado` sobre `tren/motor-2026-10-18-5` (ver `git log`), PR al tren.
- Siguiente: una pierna de e2e real (Playwright) para los tres casos; dibujar el anillo también en el panel de
  muñeca de VR (J13); decidir si el clic directo sobre la cosa también debería pedir mantener pulsado.
## 2026-10-18 03:20 · M22b-1 · constructor táctil mínimo: toque selecciona, arrastrar mueve · hecho (rama `constructor/tactil-minimo`)
- Qué: primera pieza del constructor en el móvil, como EXTENSIÓN del de M22 (mismo `features/objetos/client.ts`,
  mismo `gizmo.ts`, mismo `programarEnvio`): solo cambia la entrada. En `apps/plaza/constructor.ts` una capa de
  dedo en `document` (fase de captura): un toque sobre una cosa la selecciona; arrastrarla la mueve por el suelo y
  por encima de otras cosas conservando el desfase dedo-cosa (`ed.puntoBajo` + `ed.poner` + `ed.sostener`); la
  cámara se bloquea mientras (`cam.bloquear`) y el joystick no ve ese dedo; en «mover» táctil no se cargan las asas
  de TransformControls (la cosa es la asa); botones ≥ 44 px con `(pointer: coarse)`. Hallazgo al medir: en un
  teléfono de 420 px el panel de construir (320) y el de entorno (270) tapaban el mundo ENTERO — no se podía tocar
  nada. `apps/plaza/tema.css` (que manda con `!important`): hoja inferior ≤ 38 vh para construir y tira arriba a la
  izquierda para entorno en `(pointer: coarse) and (max-width: 700px)`. Diseño completo de móvil + VR (M22b-1..5,
  comparativa con cluster World Craft y el ClientBuilder de Hyperfy, puntuaciones):
  `work/mmo-browser-study/MODO-CONSTRUCTOR-MOVIL-VR.md`. Versión **0.11.0** (menor: entrada nueva, nada roto).
- Números: 376 pruebas en verde; puertas todas en verde (tick p99 12,3 ms, 26,7 kbit/s). Pierna nueva
  `tools/e2e-piernas/constructor-tactil.mjs` (chromium, toques reales por CDP, 420×800, dos pestañas): 8 pasos en
  verde — toque selecciona con la cámara quieta (yaw 0 → 0), arrastre de 150 px mueve el bloque 5,2 m y B lo ve,
  sin asas, toque en el vacío deselecciona, deshacer devuelve en B, borrar. La pierna de ratón `constructor.mjs`
  sigue en verde en chromium.
- Consumo: sin medir · claude-fable-5-1.
- Commit: rama `constructor/tactil-minimo` sobre origin/main 749e99a.
- NO probado en un teléfono real (solo la emulación táctil de chromium: `pointer: coarse`, `maxTouchPoints 1`).
  Defectos conocidos: `#barra-objeto` se sale por la derecha en 420 px; los botones de acción (Saltar, Saludar…) se
  montan sobre la hoja; el HUD de depuración pisa la tira de entorno; `dblclick` táctil para abrir construir sin
  probar. Siguiente: M22b-2 (dos dedos giran/escalan, retícula de colocar, hoja en 3 estados), M22b-3 (VR con mando).

## 2026-10-18 01:55 · M18b · El Graboso: la reliquia que graba lo que ves · hecho (rama `objetos/graboso`)
- Qué: el responsable escribió la fila M18b esta madrugada (cabeza de oso electrónico de nube translúcida; sacarla y
  grabar vídeo + audio del mundo, 30 s–1 min con tope duro; misión «hacer vídeos de dentro de los mundos»).
  Diseño primero (`../mmo-browser-study/GRABOSO-DISENO.md`: Reliquia según el manual 06 — se invoca, no se
  usa; complemento de la Lira de Nyx), luego la v1: botón «Graboso» en la barra y tecla K; la cabeza sale
  sobre el hombro derecho (esfera + orejas + hocico + ojos + antena con piloto rojo que late, nube pintada en
  un canvas, material translúcido; carga perezosa, 2,5 kB) y graba en el acto: `canvas.captureStream(30)` +
  micrófono con permiso (negado → sin sonido, dicho) por `MediaRecorder` (webm vp9/vp8+opus o mp4); tope
  30/45/60 s (60 por defecto; `recortarTope` nunca sale de 30–60); K, el botón o el tope guardan; píldora
  «● 0:12 / 1:00» → «Clip 0:42 · Descargar · Ver · Quitar»; descarga local `graboso-<UTC>.webm`; solo el
  último clip, en memoria. Y1 no está fusionado: acceso directo (todo jugador lo tiene), documentado como «a
  conectar con Y1». Versión **0.4.0** (menor: algo nuevo).
- Números: 389 pruebas (13 nuevas), 389 en verde; puertas en verde (26,7 kbit/s, p99 8,4 ms). Pierna e2e nueva
  `tools/e2e-piernas/graboso.mjs` en chromium real con micrófono falso: 18/18 (clip webm 3,4 s / 236 kB con
  cabecera EBML, con sonido, descargable, `<video>` con el blob, cabeza fuera y guardada, K no actúa en el chat).
- Aviso: con mis servidores de desarrollo encendidos cayó la prueba de coste de nombres de `chat.test.ts` (la
  mala conocida de la máquina cargada); apagados, 389/389. Y1 también sube a 0.4.0: la segunda en entrar a
  main sube a 0.5.0.
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `objetos/graboso` sobre origin/main 749e99a (ver `git log`). Sin push ni PR: `../pr-graboso-motor.sh`.
- Siguiente: el responsable decide la PR (hueco de PR único en numinia-engine; Y1 también espera) y el consentimiento
  (§6 del diseño: avisar a quien sale «X ha sacado el Graboso»). Después: conectar con Y1, voces de otros en
  el clip, modelo fino, VR, compartir (M18c).

## 2026-10-18 17:31 · AR-D1 · hecho
- Qué: duelo de dardos, parte del servidor (dardos v2). `dardos.json` acepta `duelo`, `remoto` y `rondas` (1-5, por
  defecto 3); `jugar` admite `desde: "pared"` (solo en dianas `remoto`); el primero que juega espera, el segundo
  empieza la partida, los turnos alternan (3 dardos), `lanzar` fuera de turno se rechaza, gana el total más alto
  (o `empate`), y salir/desconectar/60 s sin tirar da la victoria al otro (`abandono`). Eventos nuevos `duelo` y
  `finduelo`; `dardo` y `fin` llegan también a los dos jugadores sea cual sea la distancia. Una diana sin los
  campos nuevos no cambia. Sin `duelos`/`ganados` en el marcador (rompería el evento fijado por la prueba v1).
- Números: `test/dardos-duelo.test.ts` nuevo (8 pruebas) y `test/dardos.test.ts` (10) sin tocar, en verde.
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `ar/duelo-servidor` sobre origin/main 91f73a5. Sin push ni PR.
- Siguiente: historia de la página (controlador y vista del duelo, AR sin estar cerca) y lanzar en VR (otra sesión).

## 2026-10-18 17:37 · AR-D2 · hecho
- Qué: duelo de dardos, controlador de la página (dardos v2, `features/dardos/client.ts`). `dardos.duelo()` da turno,
  `miTurno`, rival, puntos y `fin` (`gane`/`empate`/`abandono`) a los dos jugadores y a un curioso cerca (`yo: false`);
  `alCambiar` avisa `"duelo"`; los dardos del rival se quedan hasta su siguiente turno y, tras `finduelo`, 6 s. Una
  diana sin campos de duelo no cambia. De paso, la entrada AR-D1 de este diario estaba pegada dentro de la línea de
  formato de la cabecera: la he movido al final.
- Números: `test/dardos-duelo-cliente.test.ts` nuevo (7 pruebas); `dardos.test.ts` y `dardos-duelo.test.ts` sin tocar, en verde.
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `ar/duelo-servidor` (ver `git log`). Sin push ni PR.
- Siguiente: AR-D3 (la vista del duelo en la página y en AR; `apps/plaza/dardos.ts` y `packages/render`).

## 2026-10-18 17:42 · AR-D3 · hecho
- Qué: duelo de dardos visto desde la pared (AR) y desde la página. Marcador 3D sobre la diana de pared (nombres,
  puntos, ronda, turno, «Esperando rival…», «Ganas/Pierdes/Empate»), dardos del rival que entran volando 0,4 s,
  lanzar solo en tu turno (fuera de turno no se envía nada), `dardos.salir()` al acabar la sesión AR, una línea de
  duelo en el HUD de la página. Todo en archivos nuevos (`dardos-duelo.ts` y `dardos-duelo-ar.ts` en render,
  `apps/plaza/dardos-duelo.ts`); a los existentes solo una importación y unas pocas líneas. De paso, `salir()` del
  controlador vale en una partida también en el turno del rival.
- Números: `test/dardos-duelo-ar.test.ts` nuevo (8 pruebas); marcador pintado a PNG en un navegador (IWER no pinta).
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `ar/duelo-servidor` (ver `git log`). Sin push ni PR.
- Siguiente: AR-D5 (e2e con dos jugadores); el lanzar con la mano en VR es de otra sesión.

## 2026-10-18 18:20 · AR-D4 · hecho
- Qué: el duelo de dardos visto desde la plaza. Letrero 3D sobre la diana del duelo (nombres, puntos, ronda, turno,
  resultado, invitación «Esperando rival — ¿juegas desde tu pared (AR)?»), etiqueta «En su pared (AR)» y los dardos
  del jugador de pared entran en arco (el mismo vuelo que en AR) en la diana 3D. Campo nuevo y aditivo en el cable:
  `paredA`/`paredB` en `duelo` y `finduelo` (la feature sigue en versión 2). Código nuevo en archivos nuevos
  (`dardos-duelo-plaza.ts` puro, `dardos-duelo-plaza-3d.ts`); a `dardos.ts` de render solo cuatro asas, a `index.ts`
  una llamada por fotograma, a `apps/plaza/dardos.ts` tres líneas. Arreglo del controlador: un curioso conservaba
  «Esperando rival…» si el anfitrión desistía.
- Números: `test/dardos-duelo-plaza.test.ts` nuevo (8 pruebas); `dardos-duelo.test.ts` ajustado al campo nuevo; letrero
  pintado a PNG y arco muestreado en un navegador (el render GL de escena no estaba disponible en el headless).
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `ar/duelo-servidor` (ver `git log`). Sin push ni PR.
- Siguiente: AR-D5 (e2e con dos jugadores, incluida la plaza).

## 2026-10-18 18:50 UTC · AR-D5 · hecho
- Qué: la pierna e2e `tools/e2e-piernas/dardos-duelo.mjs`: dos navegadores de verdad (PC y Quest 3 emulada con una pared)
  juegan el duelo entero en un mundo desechable (diana `torre` con `duelo`, `remoto`, `rondas: 1`; aparición a 45 m).
  26 comprobaciones: letrero de espera, entrada `desde pared` con B fuera de alcance, nombre y «En su pared (AR)» en A,
  turno en el panel AR de B, tiros fuera de turno de los dos lados, dardos en las dos pantallas, puntos y veredicto
  iguales al servidor, salida de AR limpia, y la variante de abandono. Ganchos de solo lectura `dardosHud.duelo()`.
  Propuesta `dardos.json` de la Torre en `work/motor-ar/PRUEBA-TORRE-duelo/` (sin tocar el mundo).
- Arreglos que salieron: (1) `cerradura.ts`: el teclado de la cerradura tenía `display: grid` en línea, que le gana a
  `hidden`: en el ordenador quedaba un teclado a pantalla completa tapando la página y el ratón (en el móvil lo tapaba
  una regla global); ahora se muestra y oculta con `display`. (2) La línea del HUD de la página usaba 3 rondas para
  quien no colgó la diana en la pared («Ronda 1/3» en una diana de 1); ahora lee las rondas de la diana.
- Números: 26/26 comprobaciones, sin errores de página, ~120-145 s con la máquina a carga 40+. Una vez falló por un
  anfitrión esperando solo >60 s (se cancela, es la regla): la pierna abre a B antes de que A pulse E.
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `ar/duelo-servidor` (ver `git log`). Sin push ni PR.
- Siguiente: botón real para que quien está lejos abra la vista de dardos (hoy solo el gancho de prueba); el etiquetado
  «Salir de AR» del botón no se refresca al salir de AR hasta el siguiente cambio de estado.

## 2026-10-18 17:54 · ko-t_e8a450a4 · hecho (mitad)
- Qué: H11 (importar de Hyperfy), la mitad `db.sqlite`+`assets/` → carpeta del mundo (la otra mitad, `.hyp` →
  carpeta de app, sigue esperando a M19, que está «para Opus»; no se ha tocado). `packages/server/src/importar-hyperfy.ts`
  lee `config`/`blueprints`/`entities` con `node:sqlite` (sin dependencia nueva), resuelve cada `asset://<sha256>.<ext>`,
  copia el fichero a `datos/activos/`, convierte posición y cuaternión a los campos de H1 (grados, orden yaw→pitch→roll)
  y escribe `datos/objetos.json` tal cual lo lee `FileStorage` al arrancar (a mano, sin importar `features/objetos`
  desde `packages/`: lo prohíbe la regla de capas). H7: `aventura/ficha.json` con nombre/descripción/portada/aforo.
  CLI `tools/importar-hyperfy.ts`; informe de lo traído (`informe-importacion.json`+`.txt`): leídos, importados,
  omitidos con motivo, activos copiados/que faltan.
- Números: `test/importar-hyperfy.test.ts` nuevo (5 pruebas, todas en verde); `npm test`: 777 bien, 0 mal;
  `npm run gates`: todas las puertas en verde (capas 0, determinismo igual, ancho de banda 26,6 kbit/s, plaza de
  1.000 p99 15,4 ms, página 469,1 kB). La prueba fuerte arranca de verdad la función `objetos` (`Instance` +
  `FileStorage`) sobre lo que escribe el importador y comprueba la cosa en su sitio, giro y escala exactos.
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `ko/t_e8a450a4` sobre `origin/tren/motor-2026-10-18-6`.
- Siguiente: probar contra un `db.sqlite` real de un mundo Hyperfy (de momento solo el fijo de prueba); la mitad
  `.hyp` → carpeta de app espera a M19.
## 2026-10-18 17:25 UTC — arreglo: el teclado de la cerradura tapaba el mundo desde que carga (0.14.1)
- Visto por el responsable en vídeo (Alchemist Tower, v0.11): el teclado de la cerradura (D-042) sale al cargar, sin nombre, y ni «Abrir» ni «Cerrar» lo quitan: la capa ocupa toda la pantalla y el jugador queda bloqueado.
- Causa: la capa llevaba `display: grid` en línea; un estilo en línea gana al atributo `hidden`, así que `capa.hidden = true` no la escondía nunca.
- Arreglo: la capa nace con `display: none`; abrir pone `grid`, cerrar vuelve a `none`. Prueba nueva `test/cerradura-teclado-oculto.test.ts` (falla con el código viejo, pasa con el nuevo). Versión 0.14.1 (parche).
## 2026-10-18 01:15 · Y1 · El Inventario v1 · hecho (rama `inventario/version-1`, rebasada sobre main 0.10.0)
- Qué: el cimiento que faltaba (responsable, 18-10). `features/inventario/` (reglas puras `reglas.ts` + servidor + cliente):
  un objeto es {id, tipo arma/reliquia/token, clase, nombre, icono, color, valor, n, portado}; límites del canon
  leídos del manual (lore 06, Fragmento 2): 1 arma contigo, 3 reliquias contigo, el resto en la Reserva; los tokens
  (Semillas por color, valor 1-5 de Prestigio) apilan y no se portan. Guardado por invitado en `api.store`
  (`i:<quien.id>`, S4), enviado entero solo al dueño (todas sus pestañas). Puerta para dar objetos sin acoplar
  funciones: cualquier función emite su `otorga` con `scope: "server"` y el inventario lo oye (`api.listen`, J3).
  `misiones` lo usa: `recompensas` admite `{ "tipo": "semilla", "color": "verde" }` (la misión de ejemplo lo lleva)
  → al completarla, «Recibes Semilla verde». Panel `apps/plaza/inventario.ts` (tecla R, botón en la barra de arriba):
  «Llevas contigo» y «Reserva», icono de la casa por fila, «Llevar/Guardar» en armas y reliquias; la ficha (I)
  resume. Versión **0.10.0 → 0.11.0** (menor: función nueva, nada roto). Diseño: `work/mmo-browser-study/INVENTARIO-DISENO.md`.
  Honestidad: la «pregunta en un sitio real» de R2 NO existía como función; lo que había era `despertar` (QR).
  Hoy la Semilla entra por la misión completada; R2 usará la misma puerta `otorga`.
- Números: 8 pruebas nuevas (`test/inventario.test.ts`), 384 en total, 383 en verde + la mala conocida de
  `test/chat.test.ts` (coste de nombres; la máquina a carga 26; sola pasa). Puertas: capas, determinismo (huella
  f719d31b intacta), ancho de banda 26,7 kbit/s, tick p99 11,2 ms OK. 1.000 personas entran con 8 objetos cada
  una: 59 ms en total. Una Reserva llena (24) con nombres largos cabe en una clave de S4 (≤ 4.096 bytes).
  `npm run build` OK. e2e real (chromium, pierna `misiones.mjs` ampliada): la Semilla aparece en el panel R con su
  icono, sin botón (token), la ficha dice «1 objeto · Semillas: 1 punto de Prestigio», otro invitado no la ve.
- Consumo: sin medir · Fable 5.1 (sesión del responsable).
- Commit: rama `inventario/version-1` sobre origin/main 749e99a (ver `git log`). Sin push ni PR (el responsable decide).
- Siguiente: Y2 (llevar de verdad: mano del avatar, ficha V1; arrastrar y soltar), Y3 (`objeto@1` por aventura y
  `coge` que da armas/reliquias), iconos propios (Phosphor `backpack`/`sword`/`plant`: decisión del Oráculo).
- Solapes con `bienes` (N10/N18, ya en main), resueltos dejando lo de main intacto: (1) la sección «Inventario» de la ficha es de
  `bienes` (`apps/plaza/bienes.ts`); la Reserva va en otra sección, «Reserva» (orden 71). (2) La tecla L ya es «Gente» y H es «Bailar»:
  el panel usa R (con `noConstruyendo` en `crearDialogo`: el constructor usa R). (3) `bienes` = cosas con recibo firmado que salen de un
  cofre (`concedido`); `inventario` = armas/reliquias/tokens de la Reserva (`otorga`): dos almacenes y dos eventos de servidor distintos,
  sin cruce. Si algún día un `objeto` de `bienes` debe poder llevarse como reliquia, hay que decidirlo (no se hizo).
## 2026-10-16 15:40 · J1 · el VRM ya no «corre despacito» · hecho (sesión con el responsable, sin subir)
- Qué: el responsable: «va como corriendo despacito, depende del avatar». Medido en la Torre: andando a 4 m/s suena el trote
  (`Jog_Fwd_Loop`) al 0,87 de su velocidad, el ritmo que deja los pies quietos en el suelo; pero ese bucle da 2 pasos
  muy largos (1,17 s), así que a ese ritmo son ≈ 90 pasos por minuto: un trote a cámara lenta. Ahora el trote y el
  sprint se encuentran a medio camino (media geométrica) con una cadencia natural (`CADENCIA` 2,75 y 3,15 pasos/s
  para caderas de 0,9 m, más rápida para piernas cortas): Astrodisco anda al 1,19 (≈ 122 pasos/min), los pies
  resbalan un poco. Andar despacio no cambia. `view.avatares()` da velocidad, ritmo y cadera de cada uno.
- Números: 282 pruebas en verde; build bien; en la Torre ritmo 0,87 → 1,19 a 4 m/s (`work/torre/paso-qa.mjs`).
- Consumo: sin medir · Opus 5.5.
- Commit: rama `avatares/paso-natural` (sobre main e8468e8).
- Siguiente: que el responsable lo vea; si sigue raro, el arreglo de fondo es un ciclo de trote con más pasos por bucle o
  andar más despacio que 4 m/s (eso cambia la simulación).
## 2026-10-16 19:27 · J7b · rueda de movimientos · hecho (sesión con el responsable, sin subir)
- Qué: el responsable: «coges esos 45 movimientos… la típica rueda». De los 45 clips de Quaternius UAL1 (CC0) entran 33: los 5 de
  andar y 28 más, en 29 `.vrma` nuevos (el 29.º, el saludo, que UAL1 gratis no trae, es el cuerpo de `Idle_Loop` con el brazo derecho escrito
  en el conversor). Fuera, con su porqué en `LICENCIAS.md`: pose T, ciclos que se desplazan, gemelos `_RM`, dos poses de
  un fotograma y dos salidas. 27 movimientos como datos (`features/gestos/movimientos.ts`) en 4 grupos; `gestos` pasa a
  versión 2 (el `enum` es la lista + `parar`; aditivo, la huella 93b192c8 igual). En el VRM: entrada + bucle (sentarse →
  sentado), una vez, o quedarse en la última pose; andar o saltar lo termina en todas las pantallas; cada clip se baja
  la primera vez que alguien cerca lo hace. Rueda: G mantenida (toque = saludar), botón «Movimientos» en táctil, Y en
  el mando; 8 porciones, anillo de favoritos guardado en el navegador (F), ↑↓ anillos, ←→ 1–8 Intro, Esc; HTML con
  botones para el lector de pantalla, sin animación con «menos movimiento»; mientras está abierta nadie anda. Aspecto
  Nocturno (tema.css), sin marca. Por qué G y no otra tecla: es la tecla de los gestos desde J7 y la mano ya está ahí;
  K/L/U estaban libres pero lejos de WASD.
- Números: 288 pruebas en verde (6 nuevas en `test/rueda.test.ts`); puertas en verde (tick p99 8,1 ms); build bien
  (arranque 301 kB, 113,5 kB comprimidos; los clips no van en el paquete). e2e chromium contra servidor propio
  (8870/5370): `tools/e2e.mjs` OK, pierna avatares OK (295 kB de animaciones al entrar, las mismas de antes), pierna
  nueva `tools/e2e-piernas/rueda.mjs` OK: A mantiene G, apunta, suelta → baila; B (a 6 m) lo ve bailar; `bailar.vrma`
  se baja una vez por pestaña y solo entonces; A anda → termina en las dos; teclado, favoritos y Esc bien.
  Clips nuevos: 29 ficheros, 3,0 MB en el repositorio, 44–243 kB cada uno.
- Consumo: sin medir · Opus 5.5.
- Commit: rama `avatares/rueda-movimientos` (sobre 4eb6387).
- Siguiente: probar con un móvil y un mando reales; que los agentes (`packages/agent`) usen la lista entera; que quien
  llega tarde vea un movimiento en curso (estado con `at`, J9); grabar los que UAL1 no trae (aplaudir, señalar…).

## 2026-10-18 19:10 · sonido S3 · hecho
- Qué: el pool de voces espacializadas (`packages/render/src/audio/voces.ts`, sobre el núcleo de S1). Cada disparo
  construye su cadena `AudioBufferSourceNode → GainNode → BiquadFilter(lowpass) → PannerNode → bus`; el lowpass nace
  transparente (22.050 Hz) porque el aire y la oclusión de S11 son exactamente ese filtro. Nada de
  `THREE.PositionalAudio`: fuerza `panningModel "HRTF"` y su oyente, hijo de la cámara estéreo, tartamudea en VR
  (three.js #20920); de three.js copiamos solo el patrón de sacar la transformación y el `buffer.slice(0)` antes de
  `decodeAudioData` (que detacha el ArrayBuffer). Defectos del emisor de Hyperfy v2 (`inverse`, ref 1 m, max 40 m,
  rolloff 3, cono omni en radianes → grados), con `refDistance > 0` validado: con 0 el modelo `inverse` deja la voz
  muda para siempre (trampa del spec). Tope de voces por aparato de `limits.json` (`audio_sources` A32/B16/C8/D4) con
  virtualización NUESTRA (Web Audio no virtualiza): al llegar al tope no se mata, se para guardando el desplazamiento
  y se reanuda por donde iba; prioridad efectiva `prioridad − 10·(d/maxDistance)` (Priority Distance Factor de Wwise),
  histéresis de 1 para que dos voces iguales no se releven sin parar, y música y ambiente nunca se roban. HRTF
  racionado con `audio_hrtf_max` (A24/B16/C12/D6, nuevo y `estimated`): solo las N más cercanas, conmutando con rampa
  de 8 ms para que no haga clic. Variantes con pesos y variación de tono/volumen a partir de la SEMILLA DEL SERVIDOR
  (xorshift32 + FNV-1a del id): todos los clientes oyen la misma variante. Cooldown por id (50 ms de defecto) para que
  veinte disparos juntos no revienten la mezcla. Caché de `AudioBuffer` por URI con tope de 8 MB; las camas largas no
  se descodifican, van por `MediaElementAudioSourceNode`. `parar`/`pararTodo`/`mover` desconectan los nodos a mano
  (Web Audio no tiene `dispose()`). El oyente queda escrito (nueve `AudioParam` donde existan, `setPosition`/
  `setOrientation` en la API vieja) pero SIN enganchar a cámara ni XR: eso es S5.
- Números: `test/audio-voces.test.ts` nuevo, 14 pruebas en verde. Peso: 482.518 B gz antes de dibujar, los MISMOS que
  antes del cambio (+0 B: nadie importa `voces.ts` todavía, el empaquetador lo deja fuera). Tres puertas en rojo
  (pruebas, tick p99, tamaño) que ya están en rojo igual en `origin/main` (ahí 480,9 kB gz > 480 de tope y p99 69 ms):
  no las toco.
- Consumo: sin medir · Opus 5.
- Commit: rama `sonido/voces`, PR contra `sonido/nucleo` (no contra `main`).
- Siguiente: S4 (migrar `medios.ts` al núcleo) y S5 (enganchar el oyente a la cámara y a la pose del visor).
## 2026-10-16 21:09 · R1 trozo «imprimir los QR como SVG» · hecho (historia en sombra, Doulos; nada sube a origin)
- Qué: solo el trozo de «Falta de R1» pedido: `npm run enlaces -- qr [base] [carpeta]` ahora escribe un
  `<carpeta>/<id>.svg` por punto de `enlaces.json` (carpeta por defecto `qr/`, añadida a `.gitignore`) y sigue
  imprimiendo id, nombre y ruta; sin ese argumento se comporta igual que antes (id, nombre, URL firmada). El
  resto de «Falta de R1» (escuchar en la red de casa, comprobar la columna en un navegador real, medir con un
  móvil real) queda sin tocar, como pedía la tarea.
- Números: 252 pruebas (antes 249; 3 nuevas en `test/enlaces.test.ts`: modo normal, modo `qr` con SVGs válidos,
  y el aviso sin `MOTOR_SECRET` en ambos modos); puertas en verde (capas 0, determinismo igual, ancho de banda
  26,7 kbit/s, tick p99 7,6 ms con mil). e2e y `tools/auto.sh` no se han tocado ni corrido (no tocan a esta rama).
- Consumo: no aplica (prueba de Doulos en un worktree desechable, sin `hermes usage` en este perfil); modelo
  Sonnet 5.
- Commit: este (rama `doulos/sombra-r1-qr`, solo local; no sube a origin, no hay PR).
- Siguiente: el resto de «Falta de R1» (modo LAN del servidor, comprobación visual real de la columna, medición
  con móvil real) sigue pendiente para quien tome la fila R1.

## 2026-10-18 18:21 · lucha-l2-estados-jugador · hecho (trozo 1)
- Qué: L2, primera historia: vida del jugador en memoria del servidor (`features/lucha/server.ts`). Cada golpe
  que el jugador aterriza, la criatura golpea de vuelta con la misma tirada (`DANO_BASE..DANO_BASE+DANO_VAR-1`,
  PRNG con semilla: reproducible); `VIDA_JUGADOR_MAX` (50, por encima de lo que cuesta matar al Guardián de
  Crisálida en una pelea normal: no rompe el combate de L1) baja en memoria, sin estado compartido ni HUD (eso
  es la siguiente historia de L2, con el diseño de canon Desestabilizado→Colapsado→Aletargado de
  `docs/BACKLOG.md` fila L2). A 0, el jugador cae (`caido`): `golpear` se rechaza hasta que pasan
  `REAPARICION_JUGADOR_TICKS` (100 = 5 s a 20 Hz), y entonces vuelve entero. Eventos nuevos `jugadorHerido`,
  `jugadorCaido`, `jugadorVuelve` (solo al propio jugador); `client.ts` los escucha para que las pruebas los
  vean (sin dibujar nada aún, por diseño).
- Números: `test/lucha.test.ts` 10/10 (2 nuevas: herido→caído→reaparece, y mismo seguimiento con sha256 igual
  en dos mundos con la misma semilla). `npm test` con `node_modules` enlazado del clon base: 773/774 (el único
  rojo, `misiones-secuencia.test.ts` p99 de un gate de carga, es el conocido por contención de CPU — solo,
  8/8 verde; sin ese enlace, los 23 fallos preexistentes por falta del paquete `ws` en este worktree, iguales
  antes y después). `npm run build`: verde (842 ms).
- Consumo: sin medir · Sonnet 5.
- Commit: rama `ko/t_32744f07-v2` sobre `origin/tren/motor-2026-10-18-6`, PR #145.
- Siguiente: la siguiente historia de L2 (HUD, velocidad, vuelta a `aparicion`, estado compartido por
  invitado) cuando la pida el tablero; L3 (la criatura se mueve y persigue) sigue esperando a L2 entero.

## 2026-10-18 19:30 · constructor/anclar-explicar · hecho
- Qué: el botón «fijar» del constructor se renombra a «Anclar / soltar» (con icono) y lleva un tooltip claro
  (t_72b0bdab), porque el responsable (vídeo 18-10): «fijar no se entiende». Renombrado en `apps/plaza/constructor.ts`
  (botón con icono `push-pin` de Phosphor, `boton2` ahora acepta un icono opcional), tooltip explícito («Anclar:
  nadie lo mueve, gira ni borra hasta que lo sueltes (P)»), etiqueta del checkbox del inspector, texto de ayuda
  del constructor y los mensajes de estado del cliente (cogido/arrastrado) usan «anclado». Los mensajes de
  rechazo del servidor (`features/objetos/server.ts`) siguen diciendo «fijado»: varias pruebas
  (`test/objetos.test.ts`, `test/huecos.test.ts`) comprueban ese texto exacto; cambiarlo junto con las pruebas
  se deja para otra tarjeta si se quiere, por no ensanchar esta historia de 20 min. El campo de datos y el
  verbo de red siguen llamándose `fijado`/`fijar` (wire/schema sin tocar, D-055 no aplica aquí: es puro texto
  de interfaz). `docs/JUGADOR.md` actualizado con el mismo texto.
- Números: `npm test` y `npm run build` en verde (ver comprobado en el PR).
- Consumo: sin medir · Sonnet 5.
- Commit: rama `constructor/anclar-explicar` sobre `origin/tren/motor-2026-10-18-6`.
- Siguiente: nada pendiente de esta tarjeta; si se quiere, extender el mismo nombre a `rueda.ts` («Fijar en
  favoritos», uso distinto, no tocado aquí).

## 2026-10-19 06:48 · pelea/combate-a-main · hecho
- Qué: HUD de combate con Estado, Carga y las 3 habilidades (teclas 1-3), y PVP por mundo (apagado por defecto).
  Lleva a main lo que solo vivía en las ramas `noche/combate-h*` y `noche/pvp-*`, conciliado con la vida y la caída
  (#145) y el HUD de personaje (#160): kit Eclipse Mnémico, escalera de Estado, Aletargado reaparece en el último sitio
  seguro, críticos 20 % x2, bandera `pvp`/`zonasPvp` en `entorno.json` e icono de Estado sobre quien recibe el golpe.
  Versión 0.16.0 (menor: algo nuevo que no rompe nada).
- Números: `node tools/gates.mjs`: 941 bien, 4 mal (enlaces ×3 por `qrcode-svg` ausente en el `node_modules` enlazado,
  los mismos en main; subidas ×1, intermitente); capas, determinismo, ancho de banda y plaza de 1.000 en verde; página
  512,3 kB gz antes de dibujar (main 510,0 kB; +2,2 kB; tope 1.000 kB).
- Consumo: sin medir · Sonnet 5.
- Commit: rama `pelea/combate-a-main` sobre `origin/main` cb35ef4, sin push.
- Siguiente: decidir si `habilidad` hace que la criatura devuelva el golpe (`golpear` sí); activar `pvp` en un mundo real.

## 2026-10-19 07:25 · constructor/ficha-pestañas · hecho
- Qué: la ficha del objeto gana las pestañas Ficha, Lógica y Ajustes (C4).
  Detalle: la ficha del objeto (C3) gana pestañas accesibles (`role=tablist/tab/tabpanel`, flechas izquierda y derecha,
  Inicio/Fin, `aria-selected`, tooltip con icono Phosphor de la casa en cada una): «Ficha» (los datos de siempre),
  «Lógica» (disparadores del cable que muestran u ocultan el objeto por id o nombre, disparadores que nacen en él,
  y cerraduras y contadores en el mismo punto; botón «Abrir el cable» que lleva al panel del cable) y «Ajustes»
  (nombre, se ve al jugar, anclado y sólido, con los mismos verbos del inspector; botón «Abrir inspector (N)»).
  Solo sale con permiso de construir y el constructor abierto (sin cambios); Esc la cierra como antes, también
  desde el campo de nombre. Sin camino de red nuevo: lee el estado de `disparadores`, `cerradura` y `contadores`
  y llama a `nombrar`/`ajustar`/`fijar`; el servidor valida. Lógica pura en `apps/plaza/ficha-objeto.ts`
  (`logicaDeObjeto`, `pestanaConTecla`); la solidez del inspector pasa a una función compartida.
- Números: `test/ficha-objeto.test.ts` 6/6 (2 nuevas). `npm test` 917/920 (los 3 rojos son los conocidos de
  `enlaces`, falta `qrcode-svg`). Pierna e2e del constructor (chromium) en verde con 8 pasos nuevos (pestañas,
  clic, flechas, «Abrir el cable», ajustes que cambian el objeto en el servidor y B lo ve, «Abrir inspector»).
  Página antes de dibujar: 510,0 → 511,9 kB gz (+1,9 kB; tope 1000). Captura real en
  `work/numinia-engine-wt-creativo2-captura-c4.png`. Sin subir la versión (la sube quien fusiona).
- Consumo: sin medir · Sonnet 5.
- Commit: rama `creativo/c4-c5` sobre `origin/main` cb35ef4 (sin push).
- Siguiente: C5 (móvil/VR: los mismos iconos grandes, sin tooltips de ratón).

## 2026-10-19 08:47 · constructor/ficha-movil-vr · hecho
- Qué: la ficha del objeto con iconos grandes en móvil (hoja inferior) y en VR (panel con el rayo) (C5).
  Detalle: la ficha del objeto (C3/C4) sin ratón. **Móvil** (pantallas táctiles, `pointer: coarse`): la ficha pasa a hoja
  inferior a ancho completo (máx. 46 vh, opaca, el panel del constructor se aparta mientras hay objeto elegido: una
  sola hoja a la vez); rejilla de 5 columnas con objetivos de 63×48 px; etiqueta corta visible bajo cada icono
  («Mover», «Girar», «Escalar», «Copiar», «Anclar/Soltar», «Enlace», «Borrar», «Cerrar»; el `aria-label` no cambia);
  pestañas a ancho completo de 44 px; pulsación larga (450 ms) sobre un icono dice su título completo en una línea
  bajo la barra (`role=status`) y no lo pulsa; esa línea guarda su sitio para que los iconos no salten bajo el dedo.
  El «#barra-objeto» de M22b-1 ya no existe en esta base (la ficha lo sustituyó en C3): no se duplica nada.
  **VR**: panel plano (`packages/render/src/vr-ficha.ts`, trozo aparte que solo se descarga al elegir un objeto
  dentro de una sesión VR) con 8 botones grandes (Mover, Girar 15°, Escalar +/−, Duplicar, Anclar/Soltar, Borrar
  con doble pulsación, Cerrar), colocado abajo y a la izquierda para que el rayo hacia el objeto (de frente) y la
  mano derecha no lo atraviesen; mismas reglas: solo con permiso de construir, y el servidor decide.
- Números: `test/ficha-objeto.test.ts` 10/10 (4 nuevas: etiquetas, celdas VR, `celdaEn`, `aplicarAccionVR`).
  `npm test` 921/924 (3 rojos conocidos de `enlaces`, falta `qrcode-svg`). Pierna táctil a 360×740 en verde con 7
  pasos nuevos (hoja ≤ 46 vh, 5 columnas ≥ 44 px, etiquetas, pestañas, no tapa el bloque, pulsación larga sin
  borrar, toque corto sigue pulsando). Pierna VR (IWER) con 4 pasos nuevos (ficha visible, «Escalar +» ×1,25 y B lo
  ve, sigue elegido, «Cerrar»). Las dos piernas cierran ahora la tarjeta de novedades del navegador limpio y buscan
  el chrome por glob. Aviso: el paso «moverlo ≥ 1 m» de la pierna VR falla a ratos con la máquina cargada, también
  sin estos cambios (1 de 3 en la base). Página antes de dibujar: 511,9 → 513,6 kB gz (+1,7 kB; tope 1000); el
  trozo VR pesa 1,4 kB gz y no entra en el arranque. Captura real 360×740 en
  `work/numinia-engine-wt-creativo2-captura-c5-movil.png`.
- Consumo: sin medir · Sonnet 5.
- Commit: rama `creativo/c4-c5` (sin push).
- Siguiente: si el objeto queda bajo la hoja (objetos muy cercanos a los pies), la cámara no se mueve sola.

## 2026-10-19 12:24 · fusion/sonido-vr · hecho
- Qué: el mundo suena (pasos, golpes, avisos y el colchón del mundo), y en VR los dardos se lanzan con la mano.
  Detalle: el sonido (S6–S6f) y los dardos y la pesca en VR, juntos. En VR el dardo se lanza con la mano (el
  balanceo da dirección y fuerza; el servidor decide dónde cae) y la caña es una malla con mango, halo al acercar la mano
  y una instrucción por fase encima. Mordisqueo y picada suenan por la puerta única (`pesca-mordisqueo` nuevo, con su
  fila de receta). Al probar el sonido en un Chromium de verdad salieron tres fallos que en Node no se veían: la página
  de dev no podía leer `/sonidos.json` desde otro puerto (CORS), los ficheros `/a/` se pedían al puerto de la página y
  no al del servidor, y Caddy no pasaba `/sonidos.json` ni `/status` (que lleva el colchón del mundo) al servidor.
- Números: `npm test` 1.083/1.083; puertas en verde. Pierna nueva `tools/e2e-piernas/sonido.mjs` (sin AudioContext de
  mentira): con la rama, tabla 200 del servidor, 13 ficheros 200 y 13 descodificados, 0 fallos, contexto `running`; en
  `sonido/nucleo` sin el arreglo, la tabla no llega y suenan 0 ficheros. Piernas `pesca`, `dardos-vr` y `sonido` en
  verde; `pesca-todas` falla los mismos pasos (caña en la mano, medidor, rayo) en la base que en la rama.
- Consumo: sin medir · Opus 5.5.
- Commit: rama `fusion/sonido-vr` sobre `sonido/nucleo` (#151) + `vr2/pesca-mango`. Versión 0.17.0 → 0.18.0.
- Siguiente: S6f-5, oírlo con auriculares en el PC y en las gafas.

## 2026-10-19 13:35 · identidad/i1-adoptar-progreso · hecho
- Qué: al llegar el primer pase de numinia.com de alguien que estaba como invitado, el servidor adopta su progreso
  (`ServerRuntime.adoptar(invitado, sub)`, llamado desde `Instance.identificar` justo tras `credencial`). Regla
  genérica para cualquier almacén (`adoptarClaves`: toda clave `…:<invitado>` o `…:<invitado>~n` pasa a `sub`; si ya
  existía, `fusionar`: listas unión, números el mayor, objetos clave a clave). Tres piezas con `onAdoptar` propio:
  bienes (el dueño va dentro del valor y en el índice por páginas), inventario (renumera los objetos del invitado tras
  la serie de `sub`; la caché sigue) y misiones (regla genérica + caché). Idempotente: tras adoptar no queda nada bajo
  el invitado. Solo servidor, sin cliente ni UI.
- Números: 958 tests en verde (4 nuevos en `test/identidad-adoptar.test.ts`); build ok; +78 líneas de código.
- Consumo: sin medir · Sonnet 5 (subagente).
- Commit: rama `identidad/i1-adoptar-progreso`, versión 0.17.0 → 0.18.0 (menor: algo nuevo que no rompe nada).
- Siguiente: I2 (renovar el pase de personas con `vidaIA`); el recibo firmado de un bien sigue nombrando al invitado,
  así que `traer` a otro mundo con ese recibo aún lo ve «de otro invitado» (I4 o una historia aparte).

## 2026-10-19 13:52 · sonido/nucleo · hecho
- Qué: el sonido afinado con auriculares: todo lo provisional bajito, pasos por pie, el colchón de fondo y la voz de los PNJ.
  Detalle: suena el mundo, no la interfaz (fuera el clic de los botones y los pasos de misión); −10 dB a todo lo
  provisional en un solo mando; un paso por pie a ritmo de persona, cada pie distinto y sin repetir grabación; el
  colchón arranca en el primer clic aunque Firefox frene el autoplay; coger y soltar cosas suena; los PNJ saludan y se
  despiden con una voz corta CC0 desde su boca.
- Números: pruebas unitarias en verde salvo `subidas.test.ts`, intermitente y también en rojo sin estos cambios.
- Consumo: sin medir · Opus 5.5.
- Commit: rama `sonido/nucleo` (#168, reabierto), traída `origin/main`; versión 0.18.0 → 0.19.0.
- Siguiente: que los pasos caigan cuando el pie de la animación toca el suelo.

## 2026-10-19 17:38 · naturaleza/ola-1 · hecho
- Qué: los mundos que lo pidan tienen naturaleza: relieve, árboles con pieza de máquina, hierba, estanque, cielo y fauna.
  Detalle: entra todo lo de naturaleza que vivía fuera de `main` (R6/R7, banco gráfico v1, capa de materia D-058) y los
  experimentos medidos E02 (terreno en trozos, apagado), E03 (agua de orilla a/b, elegible), E04 (cielo analítico,
  apagado), E24 (bisel del engranaje, encendido), E05 (solo banco), E50 (árboles con máquina y copas de seta/sombrilla,
  encendido) y E51 (agua «oceano», elegible). Solo se enciende en un mundo con `naturaleza.json` activo; el código de la
  naturaleza llega en un trozo aparte solo cuando el mundo lo pide. Arreglo de la fusión: el tono Verdemar de las orillas
  (R1) queda en el estanque de la naturaleza; el agua del constructor vuelve a ser la de `main`.
- Números: 1311 pruebas, 1309–1310 en verde (las que fallan son de tiempo de reloj y pasan solas: `misiones` p99,
  `naturaleza-sonido` tick máximo, `subidas`); en `main` 1096/1096. Paquete inicial 528,1 → 532,3 kB gz (+4,2).
  Puertas: capas, determinismo, ancho de banda, plaza de 1.000 y tamaño en verde. e2e suave (carga, cámara,
  constructor) falla en los mismos pasos que `main` con la máquina cargada; mismo coste de cuadro (85 llamadas, 27 522
  triángulos). Naturaleza en la RTX 4080 (WebGPU): A 0,200 ms, D 0,162 ms de GPU por cuadro.
- Consumo: sin medir · Opus 5.5 (subagente).
- Commit: rama `naturaleza/ola-1` (origin/main 9c28379 + exp/e01-base 438e061 + e02 73e415f + e03 3a341c7 + e04 b2a4e10
  + e24 f28b5fd + e05 1eaa128 + e50 63bad7e + e51 1906d45). Versión 0.19.0 → 0.20.0.
- Siguiente: que el responsable elija agua (a/b/oceano) y cielo con las fotos; medir en la Quest por USB.

## 2026-10-19 19:41 · naturaleza/interruptor · hecho
- Qué: quien puede construir enciende o apaga la naturaleza desde dentro del mundo, con el interruptor «Naturaleza».
  Está arriba de la sección Entorno de Construir (C). El servidor comprueba el permiso de construir, escribe solo `activa` en el
  `naturaleza.json` del mundo (lo crea si falta; nunca pisa uno roto) y todas las páginas la montan o la quitan sin reiniciar.
- Números: `test/naturaleza-interruptor.test.ts` nuevo (6 pruebas); `node --test test/naturaleza*.test.ts` 195/195; entorno,
  feature, capas, disparadores, conMundo y accesibilidad 118/118. En la página (Chromium sin GPU, mundo vacío, 5990/8990):
  84 llamadas / 24 642 triángulos antes, igual que `main` cb0de4e con el mismo arnés; encendida 66 / 42 204 y el fichero
  queda `{ schema, activa: true }`; apagada vuelve a 84 / 24 642 exactos.
- Consumo: sin medir · Opus 5.5 (subagente).
- Commit: rama `naturaleza/interruptor` (desde origin/main cb0de4e). Versión 0.21.1 → 0.22.0.
- Siguiente: probarlo con el responsable en un mundo real con pase de numinia.com y dos páginas a la vez.

## 2026-10-19 23:11 · rediseño v2 de la interfaz · hecho
- Qué: interfaz nueva: 7 botones arriba, tu avatar en «Tú», amigos en Gente, construir sin paneles y un reloj en VR.
  Detalle: la barra pasa de 11 a 7 (Cámara y Menú agrupan lo demás), Gente tiene la ficha de cada persona y la tarjeta al
  pulsar a alguien, construir es una fila de iconos con un solo cajón, y en VR girar la muñeca saca el reloj con el menú.
- Números: `npm test` 1349/1349 (A–D) y 1336/1336 (E) antes de juntarlas; gates en verde (página 548 kB). Piernas e2e:
  constructor, gente 14/14, ajustes, mapa, menu-vr 12/12 en verde; teletransporte 8/9 y foto 5/8 por umbrales de velocidad
  en un PC cargado (main falla los mismos pasos en esta máquina). VR sin probar en una Quest real.
- Consumo: sin medir · Opus 5.5 (orquestador y subagentes).
- Commit: rama `ux2/integracion` (desde origin/main 8fdb0ba6, historias `ux2/barra`, `ux2/tu`, `ux2/gente`, `ux2/dock`,
  `ux2/vr`). Versión 0.22.2 → 0.23.0.
- Siguiente: probar el reloj en la Quest; la lista de amigos en el servidor espera la decisión de identidad.

## 2026-10-20 10:30 · dependabot-grupos · hecho
- Qué: nuevo `.github/dependabot.yml` (el motor no tenía): un solo PR de Dependabot por ecosistema (npm,
  github-actions, docker; grupo `all-dependencies`), semanal y con espera de 7 días. Solo configuración; versión
  0.23.0 → 0.23.1 (parche, nada cambia para quien usa el motor).
- Números: sin código tocado; el YAML se lee bien; `test/version.test.ts` pide solo versión válida y lock igual.
- Consumo: sin medir · Sonnet 5.
- Commit: rama `ci/dependabot-one-pr-per-ecosystem`, PR contra `main` (lo revisa y fusiona una persona).
- Siguiente: que el responsable decida si el motor quiere Dependabot (hoy no lo tenía) y si los PR se fusionan solos o a mano.

## 2026-10-20 15:10 · condiciones (tren de la noche) · hecho
- Qué: condiciones de entrada en los mundos: una burbuja que pide aceptar las normas de la casa y de la comunidad antes de entrar, en PC, móvil y VR.
  Los permisos de datos salen siempre sin marcar y nunca cierran la puerta. La puerta viene APAGADA en todos los mundos: se enciende con
  `"puerta": true` en `aventura/condiciones.json` o con `MOTOR_CONDICIONES_PUERTA=si`. Versión 0.23.2 → 0.24.0.
- Números: PRs #181–#187 al tren (servidor, burbuja PC/móvil, pompa vista desde fuera, normas que llegan solas de numinia.com,
  versión nueva con solo lo cambiado, pase que dice lo ya aceptado, burbuja en VR). Mensajes de red 13/14/15 aditivos;
  `WIRE_FORMAT` sigue en 2. Campos nuevos de `condiciones@1`: `tipo`, `puerta`, `nombre`, `comunidad.fuente`, `versionWeb`.
  Env nuevas: `MOTOR_CONDICIONES_PUERTA`, `MOTOR_CONDICIONES_FUENTE`, `MOTOR_CONDICIONES_FUENTE_MIN`.
- Consumo: sin medir · Sonnet 5 (historias) y Opus 5 (jefe del tren).
- Commit: rama `condiciones/version-0-24`, PR contra `tren/motor-2026-10-20`.
- Siguiente: que el responsable pruebe la burbuja en la Quest (paso a paso en el PR #187) y decida cuándo se enciende la puerta en cada mundo; texto legal de los abogados.
## 2026-10-20 13:40 · cable sin JSON, historia A · hecho
- Qué: quien construye crea y borra cables en vivo, sin tocar JSON. En el panel Cable hay «+ Nuevo cable» (un botón en tu sitio, con un receptor de partida) y un «Borrar» por cable que pide confirmación. Detrás, dos intenciones nuevas de `disparadores`: `crearDisparador` y `borrarDisparador`, solo con permiso de construir.
  El servidor valida con el mismo lector que lee `disparadores.json` (64 por mundo, 8 receptores, id `[a-z0-9-]{1,16}` único) y reescribe el fichero sin reiniciar. La página solo manda la petición.
- Números: `test/disparadores.test.ts` 20/20 (6 pruebas nuevas: crear, sin permiso, id repetido o malo, el 65.º, más de 8 receptores, borrar, id desconocido, fichero que se relee igual); `npm test` 1377/1377; gates en verde (página 560,5 kB gz); build en verde. La huella de simulación no cambia (la prueba de siempre, intacta). Tick: sin código nuevo en el tick (crear y borrar solo tocan una tabla al llegar la intención), sin medida nueva. Pierna `tools/e2e-piernas/cable.mjs` ampliada (crear y borrar con dos personas): ok.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `cable/sin-json` (desde origin/main bd2ee141), sin subir.
- Siguiente: historias B (frase legible), C (huecos desplegables) y D («Decirlo» con IA); y decidir si sube la versión.

## 2026-10-20 13:48 · cable sin JSON, historia B · hecho
- Qué: el panel Cable cuenta cada cable como una frase («Cuando alguien pulse “Botón rojo”, muestra “Farola”. Espera 5 s.») y el JSON queda dentro de un desplegable «Ver datos» (con su área de texto y «Guardar»; los botones «Probar», «Borrar» y «+ Nuevo cable» siguen). La frase la hace `fraseDeCable(disparador, idioma)` en `features/disparadores/cable-frase.ts`: función pura, sin DOM ni reloj, que no tira nunca; cubre los 3 «cuando» (boton, zona, senal), las **8** acciones del motor (muestra, oculta, mueve, teletransporta, da_paso, abre_enlace, suena, vuelve_a_seguro), varios receptores, cooldown y un solo uso. Ninguna palabra sale del código: los textos están en `cable-frases.es.ts` y `cable-frases.en.ts` (mismas claves; reglas de unir 2 o más receptores incluidas). La historia D la importará desde el servidor. R-1: pieza reutilizable, sin nada propio de la plaza; la página solo pinta.
- **Pendiente: los idiomas ja, ko y pt-br.** No existe ningún fichero para ellos; hoy caen en español. Añadir uno = copiar `cable-frases.es.ts`, traducir y registrarlo (docs/EXTENDER.md «El cable»); el test de claves lo comprueba.
- Números: `test/cable-frases.test.ts` 10/10 (cada «cuando» × cada acción × es/en, varios receptores, cooldown, un solo uso, comillas, desconocidos, paridad de claves y de parámetros, pureza, la frase exacta del ejemplo); `npm test` 1387 pruebas, 1386 bien y 1 de tiempo de la hierba (`naturaleza-hierba`) que falló por carga y pasa sola; gates en verde (página 561,8 kB gz; huella de simulación intacta, sin código nuevo en el tick); build en verde. Pierna `tools/e2e-piernas/cable.mjs` ampliada (frase y «Ver datos» cerrado): ok. Captura: `work/motor-cable/capturas/B-panel-cable.png` (y `-abierto`).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `cable/sin-json`, sin subir.
- Siguiente: historia C (huecos desplegables en la misma frase) y D («Decirlo» con IA, que enseña la frase para confirmar).

## 2026-10-20 14:20 · cable sin JSON, historia C · hecho
- Qué: la frase del cable es el editor: cada hueco es un desplegable con solo lo válido (tipo, acción, objeto/movedor/misión/sonido del mundo, espera) y texto solo para nombre, señal, enlace https y coordenadas. «Guardar cambios» manda una petición nueva, `editarDisparador` (mismo permiso y ritmo que `editarReceptores`; el servidor revalida con el lector del fichero, conserva id y usos, reescribe `disparadores.json`) y el error en español sale junto al control. «+ Nuevo cable» abre los mismos huecos y no crea nada hasta «Crear cable». Piezas puras: `cable-huecos.ts` y `cable-contexto.ts`; textos en `cable-frases.es/en.ts` (paridad vigilada). Accesible: `aria-label` en cada control, frase entera como grupo, blancos de 44 px, 360 px sin desbordar. «Ver datos» intacto.
- Tests: `test/cable-huecos.test.ts` (nuevo), 5 pruebas nuevas en `test/disparadores.test.ts`; e2e `tools/e2e-piernas/cable.mjs` maneja los desplegables reales (cambia objeto, espera y un solo uso, guarda, lo ve otra página; rechazo de enlace sin https). Simulación y huella sin tocar: nada en el tick.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `cable/sin-json`, sin subir.
- Siguiente: historia D («Decirlo» con IA) reutilizando `editarDisparador`.

## 2026-10-20 14:45 · cable sin JSON, historia D · hecho
- Qué: «Decírselo al mundo» en el panel Cable. Quien construye escribe una frase («que al entrar en el círculo suene la campana», ≤300 caracteres); el **servidor** (nunca la página) se la da a la IA del mundo con una herramienta cerrada (3 tipos, 8 acciones, solo los objetos/movedores/misiones/sonidos que ese mundo tiene), valida la respuesta con el mismo lector que `disparadores.json` y los nombres reales, y devuelve una **propuesta** con su frase (`fraseDeCable`, en el idioma de quien pregunta). Nada cambia hasta **Aplicar** (`confirmarCable`: misma persona, 2 min, vuelve a validar, reescribe el fichero). Sin IA, sin cupo o con la IA caída el cuadro se oculta y se ve el motivo (`puedeDecir`).
- La clave: la misma del cerebro de los habitantes (`CEREBRO_CLAVE`/`ANTHROPIC_API_KEY`, `cerebroClaude`), leída solo en `packages/server/src/cable-ia.ts`; ningún mensaje, estado, registro ni error la lleva (test). Topes: 3/min por persona, `CABLE_DIA_MAX` (100) por día y mundo. Cambios de apoyo: `forzar` (tool_choice) en `cerebro.ts`; `api.estadoDe(feature)` (lectura) en `packages/feature`.
- **Ojo (para el responsable):** `instalar-motor.sh --clave-ia` guarda la clave en `cerebro.env`, que solo carga el servicio de los habitantes (su cortafuegos solo sale a Anthropic). El servidor no la carga: en una instalación así «Decirlo» queda apagado (con su motivo) hasta que se decida darle la clave al servidor. No lo he tocado: es dinero y cambia lo que la casa exige.
- Tests: `test/cable-decir.test.ts` (18: propuesta buena, objeto/movedor/misión/sonido inexistente, salida inválida, sin permiso, sin IA, topes, texto largo, caída del modelo, confirmar, otra persona, caducada, mundo cambiado, inyección en el turno de usuario, clave nunca visible, adaptador con fetch falso, huella igual); `npm test` 1418/1418 (naturaleza-hierba, de tiempo, falló una vez bajo carga y pasa sola); gates en verde; build ok. e2e `tools/e2e-piernas/cable-decir.mjs` (cerebro eco `CEREBRO_ECO=1`, navegador real, 1000 px y 360x640, un mundo con IA y otro sin).
- **No verificado:** ninguna llamada a Claude de verdad (ni con clave, ni de red). Todo con el cerebro eco y un `fetch` falso.
- Idiomas: es y en (claves `decir.*`, paridad en verde). **`ja`, `ko` y `pt-br` siguen pendientes** (caen en español).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `cable/sin-json`, sin subir.
- Siguiente: decidir cómo recibe la clave el servidor instalado; probar con una clave real (con permiso); ja/ko/pt-br.

## 2026-10-20 21:48 · dardos+pesca · hecho
- Qué: dos ramas en una PR, 0.26.0. Dardos: duelo y equipos de 2-4 entre PC, móvil, AR y VR (feature v5: `lanzar.via`,
  `jugar desde:"lejos"`), barra de fuerza nueva en PC con la ventana que decide el servidor por dispositivo
  (`ZONA_FUERZA`; `TEMBLOR` 0,15 → 0,08, zona muerta: cambia las puntuaciones de todos), chip «Dardos: jugar en
  <diana>» para unirse a una diana `remoto` desde lejos, botón AR que se repinta al salir. Pesca v3: el medidor de
  tensión va en la boya a ras de agua (PC, móvil, VR); cada pez pescado entra al Inventario (inventario v2, objeto
  «captura» apilado por especie). Aditivo en el cable.
- Números: `npm test` 1622/1622; `npm run gates` en verde; tamaño antes de dibujar 588368 → 592670 B gz (+4302);
  e2e dardos-duelo, dardos, pesca y dardos-vr en verde (ver la PR). Sin probar en Quest ni móvil reales.
- Consumo: sin medir · Sonnet 5.
- Commit: rama `juegos/dardos-pesca` (ar/duelo-servidor + pesca/barra-boya + origin/main 54a4cf89), PR contra `main`.
- Siguiente: probar el duelo con gafas y móvil reales; decidir si `TEMBLOR`/`ZONA_FUERZA` se quedan como están.

## 2026-10-21 17:00 · lienzo (mundo en blanco para el onboarding) · hecho
- Qué: dos piezas del motor para que un mundo pueda estar de verdad en blanco y el primer cable de un recién llegado no se pierda. (1) `entorno/ancestros.json` (`{ hologramas: [], muros: [] }`): sin fichero, el Salón de los Ancestros de la casa en (0, −48) con Asimov, como siempre; con las listas vacías, ningún salón ni holograma; una lista que falta deja esa mitad como la de la casa (misma forma que `pesca.json`/`dardos.json`, R-1). Era la única pieza de la casa que un mundo no podía apagar (muros sólidos a 48 m del centro). (2) Un mundo con carpeta pero SIN `disparadores.json` ya recibe el escritor del cable: «+ Nuevo cable» (`crearDisparador`) escribe el fichero por primera vez (con `nuevo`: nunca pisa uno escrito a mano que apareciera entre medias; los siguientes cambios lo reescriben) y un reinicio lo relee. Antes el cable se aceptaba en memoria y se perdía al reiniciar. Sin fichero la pieza arranca vacía, igual que la de la casa. La plantilla «lienzo» (`work/plantillas/lienzo`: suelo plano, día, sin nada, @todos construye, zip 5,9 kB) vive fuera del repo, con su pierna e2e (16 pasos escritorio + móvil) y la del cable (11 pasos: A–D sobre el mundo en blanco).
- Números: `test/ancestros.test.ts` +1, `test/disparadores.test.ts` +2 (27/27); `npm test` 1625/1625; gates en verde (huella f455ffc1 intacta, p99 6,8 ms, página 592,6 kB gz); build en verde. Nada nuevo en el tick: las dos piezas solo deciden qué parte se monta al arrancar.
- Consumo: sin medir · Fable 5.1 (Ursa, en el escritorio).
- Commit: rama `onboarding/lienzo` (desde origin/main 1b04bd1d), sin subir.
- Siguiente: el «Taller» (guía, 11 misiones, flecha a los botones) sobre el lienzo; una farola de pie CC0 para la biblioteca (hoy hay «Farolillo»); idiomas ja, ko y pt-br de las frases del cable (siguen pendientes).

## 2026-10-21 18:30 · funciones f1 · hecho
- Qué: historia f1 de los interruptores de funciones (0.28.0, solo servidor + protocolo; la vista va en f3/v3). Pieza nueva
  `features/funciones`: quien puede construir enciende y apaga en caliente `normas` (la puerta de condiciones de entrada),
  `dardos` y `pesca` con el verbo `poner`; se guarda en `entorno/funciones.json` (`funciones@1`, mismo escritor atómico que el
  espacio base) y sobrevive al reinicio. Apagar las normas deja entrar a quien las leía; encenderlas solo pide a quien llegue después.
  Prioridad de la puerta: opción de `startServer` / `MOTOR_CONDICIONES_PUERTA` > `funciones.json` > `"puerta"` de `condiciones.json`.
  Estado `normas|dardos|pesca` = `{ activa, fija }` para las páginas (`__numinia.funciones`). `dardos` y `pesca` solo se guardan y
  se publican: esconderlos es f2. Sin `funciones.json`, todo como hoy (huella `7e630965`).
- Números: `test/funciones-interruptores.test.ts` (8 pruebas); ver la PR para `npm test`, gates y tamaño.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `funciones/f1-interruptores-servidor`, sin subir.
- Siguiente: f2 (esconder dianas y estanque con el interruptor), f3/v3 (panel con los interruptores).
## 2026-10-21 18:40 · ia-visible (las IAs se ven) · hecho
- Qué: Las IAs se ven: robot, cartel verde con IA, aro en el suelo, sección IAs en Gente y su ficha con «Ir hacia ella». Cualquier IA que entre a un mundo lo muestra, sin encender nada (R-1): cuerpo de robot de la casa, cartel de nombre siempre visible y verde con la marca «IA» (luna si duerme), aro verde bajo ella, rombo en el mapa (hueco si duerme) cuyo clic abre su ficha, sección «IAs» en Gente (`N personas · M IAs`) y ficha con quién responde por ella, Activa/Dormida, si construye y «Ir hacia ella» (viaje, o baliza donde los viajes están apagados). El pase acepta un bloque `ia` opcional y estricto; sin él, ficha mínima. Versión 0.29.0 (menor: algo nuevo que no rompe nada).
- Números: ver el cuerpo de la PR (`npm test`, gates, build, `layers`, `tamano`). Sin probar en Quest/VR reales, ni el paso en vivo de dormida a activa.
- Idiomas: los textos nuevos de Gente y de la ficha (`gente-ia-es.ts`) están en español. **`en`, `ja`, `ko` y `pt-br` pendientes** (caen en español).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `feat/ia-visible` (S1–S7 + clic del mapa + origin/main a4e967ec), PR contra `main`.
- Siguiente: ja/ko/pt-br; que numinia.com mande el bloque `ia` cuando este motor esté publicado en toda la flota.
## 2026-10-21 · funciones f2 · hecho
- Qué: historia f2 (0.30.0): dardos y pesca obedecen su interruptor. Servidor (manda él): apagada, la pieza rechaza toda acción y cierra lo
  que corría —tirada suelta termina, duelo cancelado para todos sin ganador, pescador suelto con `escape.motivo "apagada"` (pesca v4: un
  valor nuevo al final del enum), sitio libre—. Página (PC, móvil, AR, VR, por los controladores): sin diana, estanque, flotador, pez en mano
  ni «E: …»; el chunk de la pieza ni se carga; al encender reaparece sin recargar. `ClientApi.estadoDe(feature)` (solo lectura) y las
  funciones puras `encendida` / `verSi`. Encendidas (por defecto) = como hoy; sin cambio en la simulación (huella intacta).
- Números: `test/funciones-obedecen.test.ts` (4 pruebas); ver la PR para `npm test`, gates y build.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `funciones/f2-dardos-pesca-obedecen` (sobre f1), sin subir.
- Siguiente: f3 (e2e de navegador y panel con los interruptores).


## 2026-10-21 20:40 · sala de rol: báculo del Director, asientos y burbujas de voz · hecho
- Qué: 0.39.0. Tres piezas de «mesa de rol» que cualquier mundo enciende con un fichero o un interruptor de Entorno: el báculo del Director de juego (`entorno/baculos.json`; quien lo lleva dirige), sentarse con «E» (`entorno/asientos.json`) y la burbuja de voz de mesa (`entorno/burbujas.json`; el servidor solo reenvía la voz entre los de dentro). Tres interruptores en Entorno (báculo, asientos, burbujas) más el de dados (`dados.json` con `activa`). La barra de acciones muestra solo lo posible ahora. **Un mundo sin `dados.json` tiene ahora los dados apagados.**
- Números: ver el cuerpo de la PR (`npm test`, gates, build, `tamano`). Sin probar con micrófono real, ni la pose de rodillas al sentarse, ni VR/móvil/Quest.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `sala-rol/baculo-asiento-voz` (cuatro commits de `voz/burbuja-de-mesa` sobre origin/main c387252b + versión), PR contra `main`.
- Siguiente: medir el coste del relé de voz con burbujas; ja/ko/pt-br.

## 2026-10-21 19:42 · ia-llamar S8 (la burbuja de acción de cada IA) · hecho
- Qué: toda IA conectada tiene una burbuja (esfera, cúpula, cilindro o caja; radio de 2 a 12 m; por defecto esfera de 4 m «al acercarte», o la del bloque `ia.burbuja` del pase). El servidor decide cada 10 ticks quién está dentro y avisa a la IA (`entraEnBurbuja`/`saleDeBurbuja`) y a la persona («Entras en la burbuja de Ada (IA).», una vez por entrada, con respiro de 10 s por IA). Publica la forma para que S9 la dibuje y ofrece `dentroDeBurbuja(ia)` a S10/S12. Sin IAs no hace nada (una comprobación por tick). Nombres de eventos en camelCase porque el motor no admite guiones bajos.
- Números: ver el cuerpo de la PR (`npm test`, gates, build). Sin dibujo todavía (S9) y sin llamada (S10).
- Idiomas: el aviso «Entras en la burbuja de…» está en español; **`en`, `ja`, `ko` y `pt-br` pendientes**.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `feat/ia-llamar` (sobre `feat/ia-visible`), sin PR.
- Siguiente: S9 (dibujo), S10 (llamar), S13 («En tu burbuja» en `mirar`).
## 2026-10-21 19:55 · ia-llamar S10 (llamar a una IA) · hecho
- Qué: función `llamar` (servidor). Se llama a una IA por su nombre en el chat cercano, con `/nombre mensaje` (no se publica: solo quien lo escribe y la IA), con su frase clave o con la petición `llamar {ia, texto}` (botón y tecla E de S11). Respeta las casillas del bloque `ia.llamada` del pase (nueva señal solo-servidor `iaLlamada` en `roles`) y `solo_dentro` (burbuja de S8, o 20 m). Entre varias, la que te tiene dentro y luego la más cercana. Una llamada cada 10 s por persona y 30 por hora por IA, con aviso de pantalla; la IA recibe `llamada {ia, quien, nombre, texto, modo, t}` y un buzón (20 llamadas, 10 min) para el puente (S12). Sin IAs no hace nada.
- Números: ver el cuerpo de la PR (`npm test`, gates, build). `test/llamar.test.ts`: 29 pruebas.
- Idiomas: los avisos («Has llamado a Ada.», «Vas muy deprisa…») están en español; **`en`, `ja`, `ko` y `pt-br` pendientes**.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `feat/ia-llamar` (sobre S8), sin PR.
- Siguiente: S11 (botón «Hablar con ella» y tecla E), S12 (el puente lee el buzón y deja de detectar el nombre por su cuenta).
## 2026-10-21 21:20 · ia-llamar S12 (el puente atiende llamadas) · hecho
- Qué: el puente (`packages/agent/src/mcp-mundo.ts`) guarda un buzón con los eventos `llamada` de la función `llamar` (últimas 20, 10 minutos; `buzon-llamadas.ts`) y las herramientas `llamadas` (las no leídas: quién, qué, cómo, hace cuántos segundos; cada una se da una vez) y `esperar_llamada` {segundos 1–25} (vuelve en cuanto llega una llamada o alguien entra en la burbuja, vacía al cumplirse el tiempo; no bloquea las demás herramientas). Con servidor que tiene `llamar`, deja de buscar su nombre en el chat: la llamada del servidor es la que deja hablar a una IA dormida; con servidor antiguo, todo como antes. «Atenta»: cada `llamadas` / `esperar_llamada` envía `ia.atenta` (como mucho una cada 5 s) y la ficha pública pone `atenta: true` 90 s desde el último aviso (`features/ia`, versión 2); un pase nuevo no la reinicia.
- Números: `test/puente-llamadas.test.ts` (buzón, espera con relojes falsos, puente real en un mundo en memoria con chat, burbuja y `llamar`, servidor antiguo) y una prueba nueva en `test/ia-publica.test.ts`. `npm run puente` empaqueta sin `node:`. Para que el puente empaquete esta rama se trajo `tools/empaquetar-puente.mjs` de `agentes/puente-neutral` (240002dc) con `codeSplitting: false` (el cliente carga el terreno en un trozo aparte).
- Idiomas: los textos que lee el cerebro están en español; **`en`, `ja`, `ko` y `pt-br` pendientes**.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `feat/ia-puente` (sobre `feat/ia-llamar`), sin PR.
- Siguiente: S13 (`gesto` y «En tu burbuja» en `mirar`), S14 (numinia-web refresca el paquete).

## 2026-10-21 21:40 · ia-llamar S13 (gesto y «En tu burbuja») · hecho
- Qué: herramienta `gesto` {tipo: saludar|asentir|pensar|señalar} del puente: manda un movimiento de la función `gestos` (lo ven quienes están a menos de 30 m). Solo «saludar» tiene animación propia; «asentir» usa `hablar`, «pensar» `agacharse` (ambos paran solos a los 2 y 4 s) y «señalar» `usar`; la herramienta lo dice y la tabla está en `packages/agent/src/gesto-ia.ts` (cuando haya clips propios se cambia una línea; una prueba comprueba que cada movimiento exista). `mirar` añade «En tu burbuja: nadie / N» y, dentro del material, quién (con distancia), a partir de los eventos de `burbuja`; sin esa función no dice nada de burbuja.
- Números: 4 pruebas nuevas en `test/puente-llamadas.test.ts` (tabla contra la lista real del mundo, `mirar`, gesto real visto por otra persona, mundo sin `gestos`).
- Idiomas: textos para el cerebro en español; **`en`, `ja`, `ko` y `pt-br` pendientes**.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `feat/ia-puente`, sin PR.
- Siguiente: S14 (numinia-web refresca `puente-mundo.mjs` y lo reenvía).

## 2026-10-21 23:50 · ia-llamar S11 (Hablar con ella) y cierre de llamar a una IA · hecho
- Qué: Las IAs se pueden llamar: por su burbuja, por su nombre, con `/nombre` o con el botón «Hablar con ella»; la IA puede esperar llamadas y saludar. Página (S11): en la tarjeta y en la ficha de Gente de una IA, si su casilla de botón está encendida, sale «Hablar con ella»; la primera vez (por navegador) un aviso («Lo que le digas lo lee su cerebro (la empresa de esa IA) fuera del mundo, y su respuesta la ven quienes estén cerca.», Aceptar) y luego una cajita (hasta 190 bytes, con contador; si no cabe se rechaza, nunca se corta). Dentro de la burbuja de una IA sale «E: hablar con <nombre>» (el mismo «E» de los hologramas, la cerradura y el vídeo: lo enseña lo más cercano; al `entras` aparece y al `sales` se va) y abre la misma cajita. La tarjeta dice «Escuchando ahora» si su cerebro usó las herramientas de escucha hace menos de 90 s, y «No escucha ahora» si no (texto de S16). La tarjeta se coloca a un lado para no tapar la burbuja de respuesta.
- Números: ver el cuerpo de la PR. `test/llamar-ia.test.ts` (pruebas puras). Comprobado en navegador con una IA conectada por el puente (`esperar_llamada` devuelve «hola, ¿me oyes?», la IA responde con `decir` y `gesto saludar`; también `/ada hola` y la tecla E), PC 1400×900 y móvil 390×844; capturas en `work/ia-organizacion/capturas/llamar/`.
- Idiomas: los textos nuevos están en español; **`en`, `ja`, `ko` y `pt-br` pendientes** (caen en español).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `feat/ia-llamar` (S8–S11 y el puente de `feat/ia-puente`, con origin/main 9573c2ae), PR contra `main`.
- Siguiente: S14 (numinia-web refresca `puente-mundo.mjs` para dar estas herramientas a las IAs conectadas); S16 completo en el puente; idiomas.

## 2026-10-21 21:58 · status-semver (0.33.1) · hecho
- Qué: `/status` dice la versión del motor en `semver` («0.32.1»), para que numinia.com sepa si un mundo entiende el bloque de la IA en el pase (desde 0.29.0); `version` y `commitHash` siguen como estaban. Se lee una sola vez al arrancar (del `build.json` del instalador, que ahora la lleva, o del `package.json` en un checkout), nunca por petición. Y la burbuja de una IA ya no tiñe de verde la vista cuando la cámara está dentro: el relleno se dibuja solo por su cara delantera, y las líneas del borde siguen.
- Números: `test/flota.test.ts` (`/status` trae `semver` = la del `package.json`), `test/version.test.ts` (`semverMotor`, el sello de `build-deploy`), `test/burbuja-vista.test.ts` (el relleno es `FrontSide`). Captura desde dentro en `work/ia-organizacion/capturas/llamar/` (`*-v4.png`).
- Idiomas: sin textos nuevos.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `feat/status-semver` (desde origin/main 1a771dfb).
- Siguiente: numinia-web (#232) lee `semver` para decidir si da el bloque `ia` al pase.


## 2026-10-21 · funciones f3 · hecho
- Qué: historia f3 (0.33.0): el bloque «Funciones de este mundo» en el cajón Entorno (PC y móvil), debajo de «Espacio base»: interruptores
  «Normas de entrada», «Dardos» y «Pesca» con el mismo aspecto que el de «Espacio base», el estado real del servidor, `fija` desactivado con
  «Lo fija el servidor.», y sin bloque para quien no construye. Lógica pura y textos es/en en `features/funciones/panel.ts` (+ `frases.*.ts`).
- Pruebas: `test/funciones-panel.test.ts`; pierna de navegador `tools/e2e-piernas/funciones-interruptores.mjs` (8871/5271): normas apagadas →
  una página nueva entra sin burbuja, encendidas → la siguiente la ve; dardos apagados → la diana desaparece; capturas PC y móvil.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `funciones/f3-interruptores-pc-movil` (sobre f2), sin subir.
- Pendiente: ja, ko, pt-br de los textos del bloque.
## 2026-10-21 19:00 · T1 paso de misión `hace` + `senala` · hecho
- Qué: nuevo tipo de paso `hace` en `mision@1` (13 acciones: coloca, mueve, gira, escala, oculta, borra, crea/edita/borra/dispara_cable y las tres de página abre_construir, abre_cable, abre_biblioteca) y el campo `senala` (id del botón al que apuntará la flecha; vale en cualquier paso; solo se valida, se guarda y viaja con el paso). El servidor lo decide oyendo eventos que ya existían: nuevos `objetos.hizo` y `disparadores.hizo` (solo-servidor, con la entidad autora; `mover` dice si cambió sitio, giro o escala) y `persona` en `disparadores.senal`; las tres acciones de página entran por la orden nueva `misiones.hace`, que solo acepta esas tres. Sin permiso de construir no cuenta nada; un `hace` que no es el paso actual no cuenta. Nada en el tick. El cliente expone `misiones.hace(accion)` y `misiones.senala()`; la plaza avisa al abrir Construir, Añadir y Cable solo si un paso lo pide. Aditivo: `misiones` v7 (el evento `paso` gana `accion` y `senala`, intent `hace`); `objetos` y `disparadores` no cambian de versión (eventos solo-servidor).
- Números: `test/misiones-hace.test.ts` (7 pruebas) nuevo; tres pruebas viejas actualizadas (lista de campos del paso, versión 7). Huella de determinismo intacta (un mundo con misiones `hace` hashea igual que sin ellas).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `taller` (desde origin/main a4e967ec), sin subir.
- Siguiente: la flecha que lea `misiones.senala()` y señale el botón; las 11 misiones del Taller.

## 2026-10-21 18:54 · T3 flecha · hecho
- Qué: la flecha que señala el botón del paso actual (`#flecha-guia`, `apps/plaza/flecha.ts`). Lee `misiones.senala()` y se pega al borde del botón (debajo si está en la mitad de arriba de la pantalla, encima si no), con latido suave que `prefers-reduced-motion` apaga. Si el botón no se ve señala el que lleva a él (`objetivoDeFlecha`, módulo sin DOM `flecha-logica.ts`): `cable-nuevo` → `dock-cable` → `construir` → `mas` (móvil). Sin flecha no hay observador ni bucle: se arma solo mientras hay una (MutationObserver + un rAF por cambio + resize).
- Números: `test/flecha.test.ts` (6 pruebas) nuevo; `npm test` 1638 bien, 0 mal; puertas en verde; página D2 593,4 kB → 594,3 kB gz (+0,9 kB). Prueba real `plantillas/taller/flecha.mjs` (Chromium, escritorio): flecha a 4 px de «Construir» y de «Añadir»; fotos `fotos/20-flecha-construir.png` y `21-flecha-anadir.png`.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `taller`, sin subir.
- Siguiente: T4 (zip del Taller).

## 2026-10-21 21:50 · T4 recorrido del Taller · dos arreglos hallados al recorrerlo en el navegador
- Qué: el paso 2 de la misión 5 del Taller señalaba `cable-probar`, que no existe en la página (el botón «Probar» de cada fila era solo una clase) y la flecha no salía. Ahora cada «Probar» lleva `id="cable-probar-<cable>"` (`apps/plaza/cable.ts`) y `padreDeBoton` manda `cable-probar-<id>` → `dock-cable` → `construir` → `mas` (`apps/plaza/flecha-logica.ts`). La misión usa `senala: "cable-probar-boton-rojo"`. Segundo hallazgo: el «Guardar» de la frase del cable (`editarDisparador`) no avisaba con `hizo`, así que un paso `edita_cable` nunca se cumplía desde la interfaz (solo desde el JSON de «Ver datos», `editarReceptores`); ahora `features/disparadores/server.ts` lo emite también.
- Números: `test/flecha.test.ts` +1 prueba y una aserción; `test/misiones-hace.test.ts` +1 prueba (falla sin el arreglo); `npm test` 1639 bien, 0 mal; puertas en verde; build ok (594,4 kB gz). Prueba real: `plantillas/taller/recorrido.mjs`.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `taller`, sin subir.

## 2026-10-21 21:05 · T4 Taller recorrido entero (11 misiones) · hecho
- Qué: la pierna `work/plantillas/taller/recorrido.mjs` recorre las 11 misiones de «La plaza a oscuras» con la interfaz real (C, arrastrar el Farolillo, asas, «se ve al jugar», Probar, «+ Nuevo cable», huecos de la frase, Lumen) y acaba con la insignia «Constructor»; `recorrido-movil.mjs` hace la misión 1 en móvil desde «…» → «más». Arreglo en `apps/plaza/flecha.ts`: cuando el paso pide un botón que nadie ve todavía (el diálogo o el cajón del móvil lo tapan), la flecha se escondía y DEJABA DE VIGILAR, así que no volvía nunca; ahora sigue vigilando mientras un paso pida algo y solo se apaga del todo cuando ningún paso lo pide (nada corre sin flecha).
- Números: escritorio 11/11 misiones (exit 0, cero errores de página); móvil 8/8 pasos; `taller.zip` 15 kB y `lienzo.zip` 6,4 kB (`comprobar` ok, importados y arrancados: «Taller», 11 misiones, 1 cable; «Lienzo»). Tests/puertas/build en el commit.
- Consumo: sin medir · Fable 5.1 (Ursa, en el escritorio) + Sonnet 5.5 (subagente T4, que murió a mitad; su trabajo se recogió).
- Commit: rama `taller`, sin subir.
- Siguiente: PR de la rama `taller` (T1 paso `hace`, T3 flecha, arreglos) cuando el responsable diga; farola de pie CC0; ja/ko/pt-br.


## 2026-10-21 · funciones v3 · hecho
- Qué: historia v3: «Ajustes» del menú de VR acaba con «Este mundo» (Normas de entrada, Dardos, Pesca) con las filas y los textos de `panel.ts` (los del
  bloque de PC), el estado real del servidor, `fija` con el botón apagado y «Lo fija el servidor.», y sin bloque para quien no construye. Sin cambio de versión.
- Pruebas: `test/funciones-menu-vr.test.ts`; pierna IWER `tools/e2e-piernas/funciones-menu-vr.mjs` (rayo + gatillo en «Dardos» → la diana desaparece y vuelve; sin permiso no
  hay bloque; puerta fijada por el servidor). Capturas del lienzo del menú en `work/motor-vr/fotos-v3/`.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `vr/v3-interruptores-vr` (sobre `funciones/f3-panel`), sin subir. Toca `apps/plaza/xr-menu.ts` solo en `ajustes()`: se junta con v2-fin.
- Pendiente: el título «Este mundo» del menú VR va en castellano (el menú VR solo está en castellano); ja, ko, pt-br de los textos del bloque.

## 2026-10-21 23:52 · bolsa-enlace · hecho
- Qué: «La Bolsa galáctica» (Inventario como rejilla de 42 casillas con iconos, equipo, ficha, tooltip y arrastre; el servidor pone el tope; bolsa llena = el pez vuelve al agua; inventario v3) y «dardos enlazados» (en cualquier mundo el botón AR ofrece «Dardos de <mundo enlazado> en tu pared» / «El mundo en tu mesa»; visita ligera `?enlace=dardos` a la Torre de los Alquimistas; dardos v6; `/status` con `dardosEnlace` y `visitas`). El botón nombra el mundo enlazado (su `/status` → `nombre` del ajuste → host). Versión 0.41.0.
- Números: `npm run gates` en verde (1952 pruebas, 0 mal); página 624,5 kB gz (main 0.39.0: 618,2); piernas dardos-enlace, dardos-duelo, pesca y misiones en verde.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `juegos/bolsa-enlace` (junta `inventario/rejilla` y `dardos/enlazados`), PR contra main.
- Siguiente: probar con gafas y móvil reales y contra la Torre en producción (hace falta este motor desplegado allí y una diana `remoto` en su dardos.json).

## 2026-10-22 00:43 · vr v7 el chat en VR · hecho
- Qué: el menú de VR tiene una octava fila, «Chat» (misma id, icono y nombre que el botón de PC; sale de las excepciones del test de paridad, que ahora solo debe «grabar» y «teclas»). Enseña los últimos 6 mensajes del chat de la página (los mismos que la lista de PC: «Tú», «(a la zona)», «(antes)», avisos) con letra de 38 px (≥ 1,2° a 1,2 m) y seis frases rápidas en rejilla 2×3 («¡Hola!», «Sí», «No», «Gracias», «Ven aquí», «Un momento»). Pulsar una (rayo + gatillo) llama a `chat.decir(frase, "cerca")`: el mismo camino que la caja de chat de PC, así que el ritmo de la página y las reglas del servidor (silencio, normas de entrada) valen igual; si la página rechaza, sale su motivo como nota. Para que cupieran ocho filas de 84 px el lienzo del menú pasa de 1440×800 a 1440×880 (0,556 → 0,611 m de alto).
- Pruebas: `test/vr-chat.test.ts` (lógica pura en `packages/render/src/menu-chat.ts`, maqueta y tamaños, el panel con lienzo falso, pulsar una frase); `menu-paridad` y `vr-menu` actualizados; pierna `tools/e2e-piernas/menu-vr.mjs` con un paso nuevo: rayo + gatillo en «Chat» y en «Gracias» → la otra página lo recibe como línea `cerca`, A lo lee como «Tú: Gracias», A lee «De nada» de B y ocho pulsaciones seguidas no salen todas (ritmo de la página, con nota). Capturas del lienzo en `work/motor-vr/fotos-v7/`.
- Pendiente: teclado virtual para escribir en VR (fuera de alcance: hoy se escribe en el ordenador; la nota del panel lo dice); canal «Zona» y /órdenes desde VR; las frases y el título van en castellano (el menú de VR solo está en castellano); ja, ko, pt-br.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `vr/v7-chat-en-vr`, sin subir. Toca `xr-menu.ts` solo con `chat()` y su entrada en `porVista`.

## 2026-10-22 03:00 · E1 habitantes en el contenedor · hecho
- Qué: el contenedor del mundo arranca él mismo a sus habitantes IA (0.44.0). Si el motor entra por `entrada.ts` (la imagen de la flota) y `aventura/habitantes/` tiene al menos un habitante válido, lanza `packages/agent` como proceso hijo contra `ws://127.0.0.1:$PORT` y lo mantiene: si cae vuelve a los 5 s (10, 20, 40, 60 mientras cae joven), si el servidor para el hijo para con él, y como el hijo lee `habitantes/` solo al arrancar, el motor mira la carpeta cada 2 s y lo reinicia al añadir/quitar/editar uno (sin habitantes no hay proceso). Sin fichero a mano: el secreto de los agentes lo hace el motor al azar en memoria si el entorno no trae `MOTOR_AGENTES_SECRET`; el hijo recibe un entorno corto (`CEREBRO_*`, `ANTHROPIC_API_KEY`, `PATH`…), nunca `JWT_SECRET`/`MOTOR_SECRET`/`ADMIN_CODE`/`MOTOR_ADMIN`. `MOTOR_HABITANTES=no` lo apaga; el instalador lo pone en la unidad systemd del motor (ahí manda `numinia-habitantes`: nunca dos copias). Módulo nuevo `packages/server/src/habitantes-proceso.ts`; el aviso `systemctl restart numinia-habitantes` del servidor se apaga con `MOTOR_HABITANTES_SIN_RECARGA=1`. Versión 0.43.0 → 0.44.0 (algo nuevo que no rompe nada).
- Números: `test/habitantes-proceso.test.ts` nuevo (14 pruebas; dos arrancan `entrada.ts` de verdad y el hijo de verdad, y añaden/quitan habitantes por `POST`/`DELETE /habitantes` con un pase de gestor). `npm test`: 1966 pruebas, 0 mal. `tools/layers.mjs` y `npm run build` en verde. Carrera real con una copia del mundo TRG26 (15 habitantes, sin `claves.env` ni sesiones): `/status` → `agentes: 15`, `agentesDe.habitante: 15`; hijo ~150 MB, `nice` 10, montón a 192 MB; al enviar SIGTERM al servidor el hijo se fue con él. Imagen docker/podman: no construida (carga de la máquina 10–14).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `feat/habitantes-contenedor` (sobre `origin/main` 5c23893a), sin subir; cuerpo del PR en `work/numinia-engine-PR-habitantes-contenedor-body.md`.
- Siguiente: construir la imagen y probar un mundo con habitantes en la flota (open-1); poner `CEREBRO_CLAVE` en `/srv/fleet/env/<mundo>.env` si se quiere que Lía/escalón 2 o 4 piensen con Claude.

## 2026-10-22 02:55 · habitante-saber · hecho
- Qué: historia E2 (0.44.0): un habitante IA puede leer un fichero de saber, `habitante@1` `cerebro.saber` = `saber/<nombre>.md|txt` de su aventura (opcional, hasta 16 KB = `SABER_MAX`; la persona sigue en 1500 bytes). El servicio de habitantes lo lee una vez al arrancar (`packages/agent/src/saber.ts`: dentro de la carpeta de la aventura, sin `..` ni rutas absolutas, sin enlaces que salgan, texto, sin claves) y lo añade al prompt del sistema justo después de la persona, bajo «## Lo que sabes» entre `<saber>`…`</saber>`. Si falta, pesa de más o se sale de la carpeta, ese habitante no se carga y el log lo dice en castellano. Sin `saber`, el prompt es idéntico al de antes. `aventura/saber/*.md|txt` ya viajaba en el zip `mundo@2` (la lista blanca de la aventura admite cualquier carpeta `[a-z0-9-]` con `.json|.md|.txt`): no hay cambio en el servidor, solo una prueba que lo fija.
- Números: `test/habitante-saber.test.ts` nuevo (7 pruebas: rutas, lector en disco, tope, prompt con y sin saber, mundo con cerebro eco, zip copia/comprobar/importar). Contenido TRG26 (fuera del repo): `gente/saber/procyon.md` (7.485 bytes) y `gente/con-saber/procyon.json`, validados con el lector de la rama; con `CEREBRO_ECO=1` el prompt de Procyon trae el saber (10.724 bytes en total). `npm test` 1959 pruebas, 1959 bien, 0 mal (main: 1952 + las 7 nuevas); `node tools/layers.mjs` ok; `npm run build` ok. Los prompts de Lía y Procyon sin `saber` dan el mismo hash que en `origin/main`.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `feat/habitante-saber`, sin subir.
- Siguiente: que `node tools/aventura.ts` pase también el lector (hoy solo mira la ruta como texto); desplegar y poner `saber` en Procyon (reiniciar `numinia-habitantes`); decidir si el saber se recarga sin reiniciar.

## 2026-10-22 04:45 · pesca-peces-del-mundo (E4) · hecho
- Qué: un mundo trae sus propios peces. `MUNDO_DIR/pesca.json` admite `peces` (hasta 40: `id`, `nombre` ≤ 32 caracteres y ≤ 40 bytes, `rareza`, `peso`, `cm`, y `color` `"#RRGGBB"` más los números de la pelea si se quiere) y **sustituyen** la tabla de la casa en ese mundo; sin `peces` todo igual que antes. Se lee estricto en `features/pesca/esquema.ts` (`leerPeces`): una clave desconocida, un valor fuera de rango, un nombre largo, un id repetido o una lista vacía hacen que no se use el `pesca.json` entero (el mundo se queda con el estanque y los peces de la casa) y el log del servidor dice cada fallo con su ruta. La página enseña el nombre (ya lo hacía) y ahora el color del pez: `captura` y `fin` llevan `color` (pesca v5; `""` = pez de la casa, sin cambio visible), un punto junto al nombre en «¡Pescado!» y el cuerpo del pez en la mano. `notas` (texto) se admite en el fichero porque los mundos ya lo llevan.
- Números: `test/pesca-peces-mundo.test.ts` nuevo (6 pruebas: lector, 21 casos malos, sustituye la tabla de verdad con dos jugadores, sin `peces` idéntico, fichero malo rechazado, `peces` sin `sitios`); `test/pesca.test.ts` solo añade `color: ""` a tres comparaciones. La huella de la simulación no cambia (pesca es de servidor, fuera de la sim). `npm test`: 1958 pruebas, 0 mal (carga ~3–8); `node tools/layers.mjs` ok; `npm run build` ok.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `feat/pesca-peces-del-mundo` (sobre main `5c23893a`), sin subir; versión sin tocar (la fija el PR conjunto).
- Siguiente: el `pesca.json` del estanque de los partners de la TRG26 (20 peces, uno por marca) está en `trg26/peces/pesca.json`; falta verlo en un navegador y subirlo con el mundo cuando el motor esté desplegado.

## 2026-10-22 01:43 · v9-carga-quest · hecho
- Qué: por qué tarda entrar en un mundo desde las gafas: la página abría el WebSocket tarde y corría la sonda de determinismo antes del primer cuadro. Se abre el socket al principio (lo que llega antes de la sesión espera en el transporte) y la sonda va después del primer cuadro. `tools/medir-entrada.mjs` repite la medida.
- Números: A/B alternado, mediana de 3, CPU ×4 · 10 Mb/s · 60 ms: welcome 1817 → 1010 ms, primer cuadro 1828 → 1125 ms, «Cargando» fuera 1914 → 1354 ms (−29 %); con CPU ×6 · 1,6 Mb/s · 150 ms: 5348 → 4721 ms (−12 %). Carga de la máquina 5–9. Detalle en `docs/CARGA-RAPIDA.md` («v9»).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `vr/v9-carga-quest`, local, sin push.
- Siguiente: repetir en unas Quest reales; partir el JS de la página y las texturas del mundo (lo que queda de los ~700 kB antes del primer cuadro).

## 2026-10-22 07:35 · personas-quietas-enteras (E5) · hecho
- Qué: una persona que está quieta (`pnj@1`) o una cosa de misión se dibujaba cortada a ±1 m de su origen: un cocinero de 1,98 m con los pies en y 0 no tenía cabeza, y Pietro de la aventura de la TRG26 era un muñón. Causa: `hornear()` (`packages/render/src/index.ts`) metía la matriz del nodo en la posición tal cual venía del archivo, y el optimizador del servidor (`optimizar.ts`) guarda las posiciones como enteros de 16 bits normalizados (−1..1; el nodo de encima trae la escala y el desplazamiento). `applyMatrix4` escribía metros en una casilla que solo guarda −1..1 y todo lo que pasaba de 1 m se enrollaba (1,98 m → −0,02 m, bajo el suelo). Los modelos con el origen en la cintura (±0,99 m, el apaño de los mundos) nunca llegaban a 1 m y por eso se veían bien; los animados van por `fundir.ts` y tampoco. Arreglo: la lógica de hornear sale a `packages/render/src/hornear.ts` (pura, sin DOM) y copia posición y uv a `Float32` antes de aplicar la matriz (`aFlotante`), igual que ya hacía `fundir-quietos.ts` (`plano()`).
- Números: `test/hornear.test.ts` nuevo (5 pruebas: un cocinero de 1,98 m con los pies en el origen, optimizado por `optimizarGlb` y leído con el cargador de la página, vuelve a medir 1,98 m —antes del arreglo: la cabeza se enrollaba—; el mismo con el origen en la cintura queda donde estaba al milímetro; atributo cuantizado bajo escala de nodo; piezas del mismo material guardadas de formas distintas se siguen fundiendo; `aFlotante`). Puertas: `node tools/layers.mjs` ok, `npm run build` ok, peso antes de dibujar sin cambio apreciable (625,6 kB, tope 1000 kB). `npm test`: 1994/1994.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `fix/pnj-quietos-enteros` (sobre main `fba7d873`); versión 0.45.0 → 0.45.1 (arreglo).
- Siguiente: quitar de los mundos el apaño de la cintura (`CINTURA` en `trg26/espacio/comida.mjs`, la `y` de los pnj) cuando el motor esté desplegado; los modelos con el origen en la cintura siguen valiendo.

## 2026-10-22 · E3 avatares del mundo · hecho
- Qué: un mundo trae sus propios avatares en su zip (CC0, o CC BY con crédito visible) y su gente los elige en el selector de ese mundo. `entorno/avatares.json` (`numinia-engine/avatares-mundo@1`, hasta 8) + `.vrm`/miniatura en `datos/activos/<sha256>`: nada nuevo en el zip (ya viajan). `packages/server/src/avatares-mundo.ts` lo comprueba al arrancar con el lector `vrm.ts` (≤ 10.000 triángulos, la licencia del propio fichero = la declarada, CC BY exige `credito`, línea mala fuera con su motivo); `GET /status` lleva `avatares`; el selector de `apps/plaza/avatar.ts` añade «De este mundo» con el crédito pegado. La biblioteca de la casa sigue siendo solo CC0 (`revisarAvatar` intacto).
- Números: `test/avatares-mundo.test.ts` 13 pruebas; avatares TRG26 (4 × 9.997 triángulos, CC BY) leídos sin problemas por el lector nuevo. `npm test` 1966 (1964 bien; 2 de tiempo de naturaleza mal con la máquina cargada, loadavg 15–18 en 32 núcleos, y bien solas), `layers` y `build` ok; foto del selector con los 4 en `work/trg26/avatares/fotos-e3/`.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `feat/avatares-del-mundo` (sobre main `f226cf5f`); versión 0.45.1 → 0.46.0 (algo nuevo que no rompe nada).
- Pendiente: avatar por defecto del mundo (`ficha.avatar`) y de las IAs (`ia.cuerpo`) con uno propio; panel de créditos; mostrar el crédito de quien lleva uno puesto; `allowedUserName` no se mira (permiso de TRG/VIPE por escrito, fuera del motor).

## 2026-10-22 09:10 · e1 la puerta HTTP /funciones · hecho
- Qué: `GET|POST /funciones` en el servidor para que la administración de numinia.com encienda y apague Normas de entrada, Dardos y Pesca sin entrar al mundo. Misma forma que `/habitantes` (pase del mundo con `manage-organization` o dueño; sin clave de pase = 404; 401/403; CORS solo `https://numinia.com`; cuerpo ≤ 1 KiB). Un solo camino con el verbo `poner`: la lógica salió a `cambiar` en `features/funciones/server.ts` y el enlace `EnlaceFunciones` tiene ahora `estado()` y `cambiar()`. `fija` → 409 «Lo fija el servidor»; función desconocida → 400. El id de las normas es `normas` (el de `funciones.json` y del verbo); `puerta` se acepta como otro nombre al escribir. De paso `/habitantes` y `/funciones` salen en la lista `hay` del 404.
- Pruebas: `test/funciones-http.test.ts` (9: sin pase, pase malo/otro mundo, sin permiso, sin clave de pase, CORS y OPTIONS, GET con y sin condiciones, POST visto por dos páginas conectadas y por el verbo, `puerta`, `fija`, validación y fichero roto).
- Commit: rama `funciones/e1-funciones-http` (sobre `origin/main` d911f187), sin subir; versión sin tocar.
- Siguiente: w7, el bloque «Funciones de este mundo» en el panel de numinia.com, que lee y escribe aquí.

## 2026-10-22 · v11 el reloj de muñeca sale con la mano 10 cm más baja · hecho
- Qué: el responsable, en la Quest (mandos): «hay que levantarlo como 10 centímetros… tienes que poderlo ver así». Con la muñeca a la altura en que se mira un reloj de verdad (0,20–0,30 m delante de los ojos, ~0,10 m al lado, 0,22–0,40 m por debajo: 45–55° bajo la mirada) el reloj no salía; estaba justo fuera del cono de 45°. `muneca-gesto.ts`: `ABRIR.conoGrados` 45 → 55 y `CERRAR.conoGrados` 60 → 70 (la histéresis sigue en 15°); `ABRIR.cercaMaxM` 0,65 → 0,60 para que el cono más ancho no deje abrir con el brazo estirado (0,65–0,75 m). Con la cabeza recta y la muñeca 0,20–0,30 m delante, el reloj sale 9,5–13,5 cm más abajo que antes (mando y mano). El dorso (60°) y los 200 ms no cambian. El cartel de ayuda no se toca.
- Números: `test/vr-muneca.test.ts` 4 pruebas nuevas (bisección de los dos límites; tres poses de reloj cerradas antes y abiertas ahora, mando y mano; cabeza inclinada 10°; brazo estirado apuntando, mano al pecho, brazo que se balancea y brazo caído siguen cerrados; histéresis) y `test/vr-menu.test.ts` ajustado (0,6 m, 75° fuera). Pierna `tools/e2e-piernas/menu-vr.mjs` con IWER: brazo estirado a 0,71 m no saca el reloj, la pose de reloj (~52° bajo la mirada, medida 52,3°) sí, y bajar la muñeca lo esconde (rc 0). `npm test` 2015/2015 (rc 0); `npm run gates` rc 0 con la máquina a loadavg 4,9 (1 prueba de tiempo de `naturaleza-sonido` mal en la primera pasada de la puerta y bien sola); `npm run build` rc 0; página 626,5 kB gz.
- AR: el reloj solo existe en `vr.ts` (`createReloj`); `ar.ts` (immersive-ar) no lo crea. Donde la Quest sirve «En tu pared» como sesión VR con paso de cámara (`environmentBlendMode` no opaco) corre `vr.ts` y vale lo mismo; no se ha probado con IWER en `immersive-ar`.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `vr/v11-muneca-baja` (sobre main `4b4c3833`, 0.47.0); versión sin cambiar.
- Pendiente: medir en la Quest que 55° basta (no hay medidas de la pose del grip en las sesiones del 22-10: solo la transcripción); si el límite era el dorso (60°) y no el cono, habría que abrir también ese.

## 2026-10-22 10:58 · v14 lanzar el dardo como un profesional · hecho
- Qué: la ayuda del lanzamiento en VR crece con lo parecido que es el gesto al de un lanzador profesional (el responsable, QA Quest 22-10). `features/dardos/gesto.ts` puntúa 0–1 la trayectoria de la mano (recta hacia la diana, aún acelerando al soltar, velocidad de una suelta real ~4–6,5 m/s, retroceso previo); `ayuda = 0,6 × puntos`; `lanzamiento(cara, p, v, ayuda)` acerca el punto apuntado al centro y la fuerza a `FUERZA_IDEAL` sin llegar nunca al 100 % y guarda la lectura cruda. El servidor no cambia (`lanzar` igual, `via: "vr"`). Estudio con fuentes leídas en `docs/DARDOS-GESTO-PROFESIONAL.md`.
- Números: `test/dardos-gesto.test.ts` nuevo (11 pruebas); `npm test` 2022 bien; `npm run gates` verde; e2e `dardos-vr` 6/6 pasadas (una con el segundo intento del propio leg). Umbrales sin calibrar en el casco.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `vr/v14-lanzar-dardo` (sobre main `864c7f86`); sin cambio de versión.
- Siguiente: calibrar los umbrales con el responsable en el casco; decidir si la ayuda tira al centro o hacia donde señala el mando; unificar la ventana de lectura de velocidad (120 ms al lanzar, 60 ms al puntuar).

## 2026-10-25 · v12 la diana de «En tu pared» ya no sale negra · hecho
- Qué: en AR (`En tu pared`) la diana usa materiales sin luz (`packages/render/src/dardos.ts`, `dardos-duelo-ar.ts`); con luz salía negra en la Quest (QA 22-10). Hipótesis: el modo AR no aporta luces a la escena; no reproducido en IWER, solo cubierto por prueba unitaria y la pata `dardos-ar-diana`.
- Números: `test/dardos-barra.test.ts` (+1), pata `tools/e2e-piernas/dardos-ar-diana.mjs`; `npm run gates` verde. Versión 0.54.2.
- Siguiente: confirmar en una Quest real que la diana se ve de color.

## 2026-10-25 · MIS-246 dos fichas del mismo color ya no se funden · hecho
- Qué: en el Inventario, dos tokens con otro nombre y el mismo color (dos «semillas» verdes) se juntaban bajo el nombre de la primera. Ahora apilan por clase + color + nombre (`features/inventario/reglas.ts`, `dar`); la misma ficha sigue sumando en su pila.
- Números: `test/inventario.test.ts` (+1 prueba; una afirmación vieja que dependía del fallo usa ahora el nombre real); `npm run gates` verde. Versión 0.57.1.
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `inventario/fichas-sin-fusion` (sobre main `4fb099a4`), sin PR todavía.
- Siguiente: `inventario/confirmar-soltar` (pedir confirmación antes de soltar un arma o reliquia).

## 2026-10-25 · MIS-200 lote vr-1: entrar en VR sin parpadeo y con menos llamadas de dibujo (seis historias) · hecho
- Qué: seis historias de MIS-200 juntas en un PR. (1) `calentar`: los objetos que solo se ven en VR (rig, paneles, reloj, menú, manos) y el mundo se compilan en escritorio con la cámara de dos ojos (`precompilar.ts`, `calentarOcultos`). (2) `entrada-lista`: las manos se cargan antes de `setSession` y no se pinta nada de VR hasta tres fotogramas tranquilos (`entrada-estable.ts`). (3) `boton-listo`: «Entrar en VR» y «Entrar en AR» dicen «Preparando…» mientras el mundo carga (tope 6 s; `apps/plaza/boton-listo.ts`). (4) `multiview`: ajustes «Rendimiento en gafas» (foveación, resolución, multiview; 72 Hz donde la lista lo trae), con los valores de hoy por defecto (`rendimiento-xr.ts`). (5) `plaza-una-malla`: los 24 pilares de la plaza son una `InstancedMesh` (`hitos-malla.ts`). (6) `instanciar-2`: en VR un modelo se instancia desde 2 copias (4 fuera de VR) y la clave del lote incluye las piezas, así un mismo modelo horneado y animado ya no se pisa (`dibujo-politica.ts`, `index.ts`).
- Números: `npm test` 2122 pruebas, 2122 pasan, 0 fallan; tests nuevos de las seis historias verdes juntos. Al juntar `entrada-lista` con `multiview` falló la maqueta de `test/vr-entrada-lista.test.ts` (le faltaban `setFoveation` y `setFramebufferScaleFactor` de `renderer.xr`); arreglada en el test, el código no cambió. Versión 0.58.0 (menor: ajustes y comportamiento nuevos, nada se rompe).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `lote/vr-1` sobre main `a59b3105`, cuatro fusiones normales de `vr/mis200-boton-listo` (con calentar y entrada-lista), `-multiview`, `-plaza-una-malla` y `-instanciar-2`.
- Siguiente: probar en una Quest y una Pico reales (negro o parpadeo al entrar, «Preparando…», multiview solo medible en gafas, número de llamadas con `view.dibujo().instanciadas`).

## 2026-10-25 · «primera vez»: la pantalla de carga espera al mundo entero y un mundo nuevo nace con el Taller · hecho
- Qué: dos tarjetas juntas en un PR. (1) `t_9c719ff4`: la pantalla de carga sale solo cuando el mundo a la vista está entero (modelo bajado, texturas subidas, shaders compilados), escribe «n de N piezas», el tope pasa de 15 s a 45 s y, si salta, lo dice en consola y en el nuevo informe `carga`. En el mundo de eventos (227 objetos) la pantalla dura ≈4 s en local (antes ≈0,8 s) y ≈12 s con 4G (antes ≈8 s), pero nada aparece después de quitarse. (2) `t_b6173504`: un mundo recién creado nace solo con el onboarding del Taller (Lumen, 11 misiones y el cable de ejemplo «Botón rojo»); los mundos que ya existen no cambian.
- Números: ver el cuerpo del PR (npm test, build, layers, tamaño, gates y piernas del navegador de la cabeza final). Versión 0.59.0 (menor: algo nuevo que no rompe nada).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `lote/primera-vez` sobre main `bc6fd99b`, dos fusiones normales de `primera-vez/carga-entera` y `primera-vez/mundo-nuevo-taller`.
- Siguiente: probar en un móvil y una GPU reales cuánto dura la pantalla; el botón «crear mundo» de numinia.com y el instalador `.sh` sin ejecutar aún.

## 2026-10-25 · lote 3: sonido de la casa por aviso, ambiente en escenas, latido activo, «Ir» andando · hecho
- Qué: seis tarjetas juntas en un PR. `t_85ff48e0`: `mirar` devuelve el rumbo y el vector de frente. `t_d7411a07`: cada aviso de misión (recibida, entregada, completada) suena con un sonido de la casa; el mundo lo elige en `ficha.json` → `audio.avisos`. `t_293c2687`: `escena@1` admite `ambiente` (cama de sonido propia de la escena). `t_9cb3f636`: latido cliente→servidor (el servidor suelta tras 15 s en silencio; la página avisa «Sin respuesta del mundo…» a los ~1,75 s) y marca de teletransporte para que las otras pestañas no vean un deslizamiento. `t_76430aea`: el menú dice «Dónde estoy» y el norte de la brújula recentra el minimapa. `t_fb535386`: «Ir» camina hasta el punto marcado («Ir de golpe» conserva el teletransporte).
- Números: ver el cuerpo del PR. Versión 0.60.0 (menor: algo nuevo que no rompe nada).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `lote/3` sobre main `86de6bcb`, dos fusiones normales de `lote3/sonido-red-ia` y `lote3/mapa`.
- Siguiente: reconexión automática tras una caída; oír los sonidos con una persona; «Ir» en VR sigue teletransportando.

## 2026-10-25 · lote 4: arma en la mano, Graboso con su reliquia, constructor en grupo, manos de VR y confirmar al soltar · hecho
- Qué: doce tarjetas juntas en un PR. `t_f87ffb93`: en un mundo que define la reliquia Graboso, el botón, la tecla K y la fila «Grabar» del reloj de VR solo salen a quien la lleva (un mundo que no la define lo deja para todos, como antes). `t_31e1f7ea`: el arma equipada se dibuja en la mano del avatar para todos. `t_2b9f99c3` (primer tramo): `objeto@1` por aventura y `otorga objeto:` (misiones v8, inventario v4); el paso `coge` queda para después. `t_83d449d8`: Mayús + arrastrar dibuja un rectángulo y selecciona. `t_9ba70b26`: el grupo gira y escala como uno y un solo Ctrl+Z lo deshace. `t_20955be6`: caja fantasma de encaje, verde cuando encaja. `t_df22a793` (primer tramo): dos dedos giran y escalan UNA cosa en el móvil. `t_0a54a5ec`: piernas `constructor-grupo.mjs` y paso de dos dedos en `constructor-tactil.mjs`. `t_41d8e44c`: caminar con la mano ignora la mano del menú. `t_8d0bc2dd`: salto con las dos manos (umbrales de primera vuelta, sin probar en un Quest). `t_4f98f9c5`: «¿Soltar X? Se perderá.» antes de soltar un arma o reliquia (escritorio y móvil). `t_b74b7f72`: «Piezas reunidas 3/3» se queda ~2 s.
- Números: ver el cuerpo del PR. Versión 0.61.0 (menor: algo nuevo que no rompe nada).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `lote/4` sobre main `7cc658de`, fusiones normales de `lote3/inventario-2`, `lote4/constructor`, `lote/2` y main.
- Siguiente: el paso `coge` y las recompensas de arma o reliquia; selección múltiple con el dedo; afinar el salto de manos en un Quest.

## 2026-10-25 · lote 5: ajustes del mundo, enlaces, vídeo con el reloj del servidor, volar con permiso y nadie enterrado · hecho
- Qué: trece tarjetas juntas en un PR. `t_7a82b009`: panel de ajustes del mundo (título, imagen, avatar por defecto, límite de personas), el servidor lo guarda en `aventura/ficha.json`. `t_8186747e`: clic en algo con enlace abre un aviso («Abrir» / «Ahora no»), en VR con rayo y gatillo; solo https. `t_c15ea255` (primer tramo): lista «Imágenes del mundo» con gemelo HTML. `t_ba85a7d1`: nadie queda enterrado (la `y` absoluta se respeta; bajo el suelo o sin `y` se posa en el suelo). `t_4d283894` (tramo): el rayo de VR solo se posa en PNJ y cosas de misión al alcance. `t_2f62c167`: los moñoñis saltan al clic. `t_f311f0ab`: modo mono, deslizador «Avisos» y baliza sonora. `t_51a3313f`: los vídeos siguen el reloj del servidor. `t_960eed8e`: grupo de sonido (música/efectos/ambiente). `t_022e9bc1`: la hora en el reloj de muñeca de VR. `t_1b26f52e`: zonas entra/sale y `api.overlapSphere`. `t_b50786ee`: volar con permiso (`/volar`), con la predicción del cliente siguiendo el vuelo (bit 3 de `flags` en la instantánea). `t_5f6ff048`: sin cambio propio (lo cubre el alcance del rayo).
- Números: ver el cuerpo del PR. Versión 0.62.0 (menor: algo nuevo que no rompe nada).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `lote/5` sobre main `cd7079c5`, fusiones normales de `lote5/mundo`, `lote5/plaza-vr`, `lote6/audio-video`, `lote6/mundo-vivo` y main.
- Siguiente: conos y curva de caída por fuente de sonido; pausa y volumen del vídeo por permiso de rol; reloj HTML en el visor; salud; paneles de interfaz con gemelo.

## 2026-10-26 · lote 7: ajustes en pestañas, lista de objetos del mundo, modelos lejanos más ligeros y caché por hash · hecho
- Qué: cinco tarjetas juntas en un PR. `t_63eb7ffd`: los ajustes son una sola tarjeta con pestañas (≥ 701 px) o secciones plegables (≤ 700 px o `movil*`); el buscador abre las secciones que coinciden. `t_224c7a97`: cajón «Objetos del mundo» (nombre, tipo, pieza; búsqueda y filtro «con pieza»; tocar = seleccionar, ir junto y mirar). `t_733aa31a`: «Editar este objeto» en el mapa, solo con permiso de construir. `t_2eb304b3`: al ingerir un modelo pesado se hacen dos niveles (`lod1`, `lod2`); la página carga un nivel para lo que está a más de 80 m y el modelo entero a menos de 70 m; sin posición conocida se toma el nivel más ligero. `t_d44c3945`: `/manifiesto.json` con sha256 por fichero y caché por hash en la página (segunda visita −58 % de bytes de `/a/`). La pantalla de carga dice «n de N piezas · x de y MB».
- Números: ver el cuerpo del PR. Versión 0.63.0 (menor: algo nuevo que no rompe nada).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `lote/7` sobre main `a60cc1ca`, fusiones normales de `lote/5`, `lote7/interfaz`, `lote7/activos` y main.
- Siguiente: O2 y M21 esperan al manifiesto y los niveles; `dardos-vr.mjs` y `constructor.mjs` se arreglan en lote/8.

## 2026-10-26 · lote 12: trinquete de tipos, medidor vivo, menos llamadas de dibujo en VR y gente lejana como cápsula · hecho
- Qué: `lote/11` (calidad y rend-vr) y `lote13/personas` sobre main 0.67.0. `t_671483db`: TypeScript estricto como trinquete (`npm run tipos`, `tools/tipos-permitidos.json`, dentro de `npm run gates`). `t_3f0e5846`: pies plantados al sentarse o agacharse y la rueda pide solo el gesto señalado. `t_a46be21a`: cinco gestos de IA. `t_ee19c84b`: medidor vivo (`?medidor`). `t_fd715508`: mando, palma y dedos en una sola malla. `t_7ed19d06`: sala de ancestros y holograma con menos mallas, efectos pequeños cortados a 25 m en VR. `t_e41c0a12`: cosas fijadas fusionadas por material y celda (`fijados.ts`). `t_89ef3813`: los avatares VRM a más de 30 m (móvil y visor) o 45 m (PC) son cápsula, animación a medio ritmo desde 15 m. `t_e91a73ea` y `t_f3f9e61a`: medidas con CPU limitada y del recorrido de la escena (`tools/medir-*.mjs`), matrices congeladas en modelos quietos (`congelar.ts`). No incluye el flujo de CI `tren/*` (la App no tiene el permiso `workflows`).
- Números: ver el cuerpo del PR. Versión 0.68.0 (menor: algo nuevo que no rompe nada).
- Consumo: sin medir · Sonnet 5.5 (subagente).
- Commit: rama `lote/12` sobre main `2ea4b64f`, fusiones `--no-ff` de `lote/11` y `lote13/personas`.
- Siguiente: bajar la lista de tipos permitidos archivo a archivo; medir llamadas y fps en un visor real.

## 2026-10-26 · MIS-265: la foto hecha dentro del mundo es su portada · hecho
- Qué: en el modo foto, quien puede cambiar los ajustes del mundo (dueño o administración) ve «Usar de portada»: la foto se rehace como JPEG de 1600 px como mucho en su lado largo, se sube al mundo (`PUT /a/<sha256>.jpg`, la misma ruta que un fondo) y queda como `portada` en `aventura/ficha.json` (las demás claves, igual). Cada página HTML del mundo lleva desde entonces `og:title`, `og:image` (absoluta, con el Host / X-Forwarded-* que pidió el visitante) y `twitter:card`: es lo que la sala de mundos de numinia.com lee para la tarjeta del mundo, y lo que enseña una vista previa de un enlace. Un invitado no ve el botón. Formato: nada cambia (la ficha ya tenía `portada`).
- Números: `test/portada.test.ts` 5 en verde; `npm run gates` en verde (2497 pruebas); pierna lenta `tools/e2e-piernas/portada.mjs` en verde (JPEG 1280×720, 267 kB, de una foto PNG de 2,3 MB). Versión 0.69.0 (menor: algo nuevo que no rompe nada).
- Sin comprobar: un mundo real de la flota detrás de su Caddy (el de una instalación sin WWW_DIR sirve la página con Caddy y no lleva las etiquetas), Firefox, Safari, móvil y VR (en VR no hay botón: la foto de VR sale al volver a la página y ahí sí).
- Siguiente: la foto lleva los rótulos con los nombres de quien esté delante; para una portada pública convendría quitarlos al hacerla.

## 2026-10-26 · MIS-265: la portada se dibuja sin los nombres de la gente · hecho
- Qué: quien puede poner portada (dueño o administración) recibe, al hacer la foto, una segunda versión del mismo encuadre dibujada sin rótulos de nombre ni bocadillos (`nombres.sinRotulos`, que los apaga durante el dibujo y los devuelve como estaban). «Usar de portada» sube esa versión; guardar, compartir y copiar siguen usando la foto normal. Quien no puede poner portada no paga el segundo dibujo.
- Números: pierna lenta `tools/e2e-piernas/portada.mjs` comprueba que la versión sin nombres existe y que dentro de `sinRotulos` no hay rótulos dibujados. Versión 0.69.1 (arreglo).
- Sin comprobar: mundo real de la flota detrás de Caddy, Firefox, Safari y móvil.

## 2026-10-26 04:18 UTC · M20 first slice: world scripts in an SES sandbox with CPU and memory caps · hecho
- Qué: `packages/server/src/guion.ts` + `guion-trabajador.ts` (card `t_ae9eb860`). A script runs in an SES Compartment inside a worker thread and sees only `app.on/off/log/emit`; each call has a CPU budget (default 50 ms) after which the worker is killed and the overrun reported (`alInforme`, counter `cortes.cpu`); heap capped (64 MB); `recargar` swaps code without restarting the world. Copies: Hyperfy 2 `Apps.js` public API object, SES Compartment; changes: a worker per script so a runaway loop can be cut. New dependency `ses@2.3.0` (pinned).
- Números: `test/guion.test.ts` 8/8 (no process/require/fetch, frozen intrinsics, CPU cut <2 s and recovery, memory cap, thrown errors, hot reload, log/emit). Versión 0.63.0.
- Siguiente: wire it to the app folder (`apps.ts`, M19) so each app's `main.ts` loads on start and on file change by admins; expose the world API (`get/set`, `chat`, players); export `numinia_guion_cortes_total{motivo}` in /metrics; e2e.

## 2026-10-26 · M20 second slice: every app's main.ts runs in the SES sandbox, hot reload for admins only · hecho
- Qué: card `t_ae9eb860` (rama `resto/motor-a`, sobre main 0.67.0 + el primer trozo #252, que estaba solo en el tren). `apps-ejecutar.ts` arranca un trabajador SES por cada app con `main` (TypeScript con los tipos borrados), llama `alCargar({props})`, y lo corta y lo informa si se pasa de CPU (50 ms por llamada, 500 ms al cargar) o de memoria (64 MB): registro, `GET /apps` (`script.estado/cortes/informes`), `numinia_guion_cortes_total{app,motivo}`. `apps-http.ts`: `GET|PUT /apps/<id>/main.ts` y `POST /apps/<id>/recargar`, solo con pase `manage-organization`/dueño o código de administración (5 malos = 429), cerrada sin ambos; el texto nuevo se prueba en una caja desechable y, si no carga, no se escribe. Editar el fichero en disco también recarga. Tope de 8 scripts vivos por mundo (27 MB de RSS y 70 ms por trabajador, medidos). Ejemplo `bloque-giratorio` reescrito para la caja.
- Números: `test/apps-ejecutar.test.ts` 11/11 y `test/guion.test.ts` 8/8, `test/apps.test.ts` 16/16 (su prueba del servidor ahora espera `ejecuta: true`). `limits.json`: `app_script_cpu_ms`, `app_script_load_ms`, `app_script_heap_mb`, `app_scripts_max`. Sin subir versión (la fija quien abre el PR).
- Siguiente: la API de mundo del script (estado, chat, jugadores), que las piezas lancen los manejadores, el editor de la página para administración.

## 2026-10-26 · lucha: what 10 walking creatures cost one page (MIS-233) · hecho
- Qué: card `t_d50bb88f`. El caminar y el golpear de la criatura ya estaban en main (MIS-245, lote 9: `persecucion.ts`, `test/lucha-persigue.test.ts`); faltaba la cifra. `test/lucha-ancho-de-banda.test.ts` cuenta los bytes reales que recibe una página mientras 10 Guardianes persiguen 20 s a alguien que corre en círculo.
- Números: 86 B/tick de estado (≈ 83 B por paso, uno cada 4 ticks por criatura), 102 B/tick en total = 16,3 kbit/s por página (15 B/tick son el snapshot); con nadie cerca, 0 de estado. El `state.set` del valor entero aguanta: no hace falta un parche por campos. Publicado en `limits.json` (`lucha_bytes_tick_10_criaturas_estado/total`, topes 150 y 250). Sin tocar el código de la función.
- Siguiente: si algún día hay 50 criaturas a la vista, el coste crece lineal (≈ 430 B/tick); entonces tocaría mandar solo x,z,modo. No hoy.

## 2026-10-26 · dados 3D, historia 2: d4, d8, d10, d12, d100 y tiradas ocultas (MIS-231) · hecho
- Qué: card `t_95245cf0`. `packages/render/src/dados-formas.ts` (nuevo) trae los cuatro sólidos como datos puros (vértices, polígonos, normales, valores, cifras con su sitio y su «arriba»): d4 tetraedro (el valor va en cada VÉRTICE y se lee en el de arriba, como un d4 de verdad), d8 octaedro, d10 trapezoedro pentagonal (la altura del ápice sale de que el papalote sea plano, por bisección), d12 dodecaedro. Caras opuestas suman 9 · 11 · 13. `dados-caida.ts` los usa para la caída (misma tabla para el dibujo y para la cara que queda arriba) y un d100 son DOS d10: decenas «00»–«90» y unidades «0»–«9», que juntos leen el número del servidor («00» + «0» = 100). `dados-3d.ts` los dibuja (cuerpo plano por caras, un color por tipo, cifras con el atlas ampliado). Cada d100 son 2 mallas; `contar()` informa `modelo` y `rol`.
- Ocultas: el servidor ya mandaba a los demás la tirada sin valores; ahora la página de quien tira dibuja los dados y la de los demás no dibuja nada y **retira** los dados anteriores de esa bandeja (`VistaDados.quitar`, opcional).
- Probado: `test/dados-caida.test.ts` (los cuatro sólidos son planos y convexos, cada valor acaba arriba exacto, caben en bandejas pequeñas, los 100 valores del d100 se leen bien), `test/dados-3d-pagina.test.ts` (dos páginas ven lo mismo; la oculta no da valores a la otra), y el e2e `tools/e2e-piernas/dados-3d.mjs` (Chromium real: 2d4 · 2d8 · 2d10 · 2d12 · 1d100 caen y quedan con la cara correcta en A y B; tirada oculta: A ve 2 dados, B 0).
- Falta: la mirada de una persona (los dibujos en pantalla no se han visto a ojo, solo se han leído las mallas) y el aspecto en el Quest.

## 2026-10-26 · ojos de la IA según el tamaño del modelo, primera rebanada (MIS-229) · parcial
- Hecho: card `t_5096d6f4`. `features/ia/ojos.ts` (puro): la escala (sin modelo · pequeño · medio · grande · no se sabe), cada paso con COLOR y FORMA (punto, ranura, redondo, estrella: el daltónico los distingue por la forma) y un texto para la ficha; `tamanoDeModelo(id)` coloca un id de modelo en su tamaño sin adivinar (lo que no reconoce es «desconocido») y `tamanoDeHabitante` usa escalón 0 = sin modelo, 2 y 4 = `cerebro.modelo` o el del instalador. Solo viaja el tamaño, nunca el nombre del modelo. `test/ia-ojos.test.ts` 3/3.
- Falta (siguiente rebanada): llevar el tamaño a la ficha pública (`features/ia`, campo nuevo, versión 3) desde `habitantes.ts` y desde el pase de las IA de organización; pintarlo en los ojos del avatar (`packages/render`, junto a los aros) y en la ficha («Gente»). **Los colores de la tabla son una propuesta (Okabe–Ito): la tarjeta pide que los elija el responsable.**

## 2026-10-26 · resto/pr-1: the remaining engine stories in one PR · hecho
- Qué: `resto/motor-a` (M20 app scripts in SES with hot reload, `docs/SCRIPTS-MUNDO.md`, combat bandwidth in `limits.json`, d4/d8/d10/d12/d100 with hidden rolls, AI eye scale first slice), `resto/motor-b` (trazo@1 drawn as tubes, VR modules in a lazy chunk fetched only for headsets, fine Graboso head, connection-end counters in `/metrics`), `resto/estudios` (`docs/SABER.md` «qué documento manda», combat damage model in `tools/economia.ts dano`) and `resto/torre` (fog cut covers the world's feature groups: Torre Quest-tier view 88 → 55 draw calls; a late guest sees what others wear), merged `--no-ff` on main 0.69.1. The version bump of `resto/torre` (0.69.0) is dropped: this PR carries the only one. Carried train commits (`7017ed44` SES first slice, `6e8faf63` damage model) were not in main in any form. `@types/ws` added (dev) so `test/cierres.test.ts` adds no type error: the type ratchet goes 316 → 300.
- Números: ver el cuerpo del PR. Versión 0.70.0 (menor: algo nuevo que no rompe nada).

## 2026-10-26 · rapido-e: AI eyes drawn + painting story 4 first slice · hecho
- Qué (t_5096d6f4, MIS-229): the size of the model behind an AI is now in its public card (`features/ia` version 3, enum `tamano`: sin-modelo|pequeno|medio|grande|desconocido; the model's NAME never leaves the server: `habitantes` → `roles-mundo` event → `ia` server turns it into the class with `tamanoDeHabitante`; an outside agent or an organization's AI says «desconocido»). Drawn on the avatar by `packages/render/src/ojos-ia.ts` (one mesh = two eyes per AI, the 12 nearest within 14 m — 4 on a phone —, one geometry per shape and one material per colour, grows ×1–3 with distance) and in «Gente» (the card: glyph + size in words + a sentence; the VR list row says the size). Shape AND colour (colour-blind people read the shape). **The colours are a proposal: they live only in `ESCALA_OJOS` in `features/ia/ojos.ts` (the owner chooses).**
- Qué (t_1b395abe, MIS-222, J18b): `apps/plaza/pincel.ts` + `pintar.ts` — the brush as numbers and painting from code (the accessible path), `PUT /a/` + `colocar` a «trazo». Not yet: the trigger/pinch that feeds it, the live tube under the hand.
- Probado: `test/ia-ojos-vista.test.ts`, `test/pincel.test.ts`; e2e leg `tools/e2e-piernas/pincel.mjs` (tab A paints 4 strokes, tab B loads and SEES them: amber pixels 989 → 1144 → 989).
- Versión 0.72.0 (menor: la ficha pública de las IA gana un campo; pintura: pieza nueva).

## 2026-10-26 · sombra y bolitas: two finished fixes from resto/galeria and resto/ayuntamiento · hecho
- Qué: `ce941e23` (merged pinned models keep `sinSombra`: `fijados.ts`, `lotes.ts`, `hornear.ts`, `fundir-quietos.ts` group by it and put it on the cell) and `c3bdd4a9` (card `t_1b1c6c77`: `objetos.moverCon` moves a thing and its companion in one message, so an Ayuntamiento bolita costs one engine slot per creature). Cherry-picked onto main 0.70.0.
- Números: `test/fijados.test.ts`, `test/hornear.test.ts`, `test/objetos.test.ts` (ver el cuerpo del PR). Versión 0.71.0 (menor).

## 2026-10-26 · pnj-modelo-propio: un habitante lleva su propio modelo (habitante@1 `apariencia`) · hecho
- Qué: la «foto con el robot en vez de la persona» de la galería no era del motor: la cámara de `#foto` va unos 6 m detrás de TU avatar y este tapaba a la figura (el pnj con su `modelo` se dibujaba bien: 78 colocados, 0 fallos). Lo que sí faltaba: un habitante no podía llevar otro cuerpo. `habitante@1` gana `apariencia {modelo, escala?}` (como `pnj@1`); el servidor lo publica en el estado `avatar` como `tipo: "modelo"` y `packages/render` lo dibuja como a una persona del mundo, girado hacia donde anda (+z). Sin el `.glb` en el servidor, el robot.
- Números: `test/agente.test.ts`, `test/ia-cuerpo.test.ts` (nuevos); el estado `avatar` gana `escala` (1 por defecto) y los tests que comparaban el objeto entero lo llevan. Foto del mundo (galería): el crítico anda y mira hacia donde va.
- Versión 0.80.0 (menor: el estado `avatar` y el evento `ia` ganan campos; renumerada tras fusionar main en 0.77.0, la rama traía 0.77.0).

## 2026-10-26 16:45 · imagen de hueco al tamaño del nivel (t_dee4d0eb) · hecho
- Qué: una imagen del mundo (hueco, cuadro) se rehace a `IMAGEN_PX[nivel]` (A 2.048 · B 1.024 · C 512 · D 512 px de lado largo, `calidad.ts`, publicado en `limits.json` `image_px_max`) antes de ser textura; solo esa copia va a la memoria de vídeo. Al entrar en VR (nivel B) las imágenes cargadas más grandes se sueltan y se vuelven a cargar a 1.024 px. La galería de 22 obras de 3000×2000 en B pasa de ~340 MB de texturas a ~106 MB (tope 256).
- Números: `test/imagen-nivel.test.ts`; medido con `plantillas/galeria/carga-obras.mjs` (SwiftShader, `SIMULAR=B`): 340,3 → 105,8 MB; la bajada por la red NO cambia (38,7 MB: el servidor aún sirve el fichero entero). Versión 0.73.0 (menor).

## 2026-10-26 17:11 · vr-soltar-y-velocidad · hecho
- Qué: en VR puedes soltar lo que llevas en la mano (palanca del mando pulsada medio segundo, o Bolsa › Soltar) y «Velocidad al andar en VR» sube hasta 200 % (cards `t_4f171035` y `t_6b7417dc`; el responsable, grabación del 18-10: «estas cosas se deberían de poder tirar y dejar ahí»). Soltar: `manos.soltar(lado?)` deja ir lo que lleva una mano; la palanca del mando pulsada 0,5 s en la mano que lleva algo lo hace, y la fila «Soltar» de la Bolsa también (las manos sin palanca). Cada pieza dice cómo suelta: la caña vuelve a su soporte, el dardo se va de la mano sin lanzarse, una cosa de misión sale de la mano y no se redibuja hasta que acabe su paso. Velocidad: «Velocidad al andar en VR» va de 40 a 200 %; por encima de 100 % el cliente pide el mismo paso con un empujón más corto y el botón de correr (`packages/render/src/vr-paso.ts`), así que el servidor no ve ninguna velocidad nueva; el tope (3 m/s, 200 % del paso de 1,5) está publicado en `limits.json` (`vr_stick_speed_cap`) y el borde de la palanca sigue corriendo a 4 m/s.
- Números: `test/vr-velocidad.test.ts` (8), `test/vr-cambiar-mano.test.ts` (18, 7 nuevas); legs IWER `vr-soltar-velocidad` (nueva), `menu-vr`, `manos`, `ajustes`: OK.
- Versión 0.74.0 (menor: ajuste con otro rango y pieza nueva de manos).

## 2026-10-26 · rapido-carga: la primera carga vuelve de 0,72 a 0,57 MB, con tope en limits.json · hecho
- Qué (t_45ef2f70): medida en Chromium con el perfil de móvil de N22 en 4G lento, bytes hasta el primer cuadro: 543 kB (`dad2011c`, 18-10) → 720 kB (`83810091`) → 575 kB con la rama (0.73.0). No hay un commit culpable: el arranque creció con ~25 trozos nuevos (`index` 136→198 kB gz, `src` 54→81, `gente-ia`, `paneles`…) más 115 kB de fuentes y 25 kB de `sonidos.json` antes de dibujar. `alPrimerCuadro` (`apps/plaza/primer-cuadro.ts`) deja para después del primer cuadro las fuentes (`fuentes.ts`, fuera de `tema.css`), la tabla de sonidos y el montaje de Entorno, Ficha del mundo, Director, dados y burbujas (trozos perezosos).
- Números: 4,59 s → 3,95 s en la misma máquina; start bundle 670,0 → 662,9 kB gz (la puerta de 1 MB no cambia); brotli 557,3 kB con el tope nuevo `first_load_br_bytes` = 585.000 (`npm run tamano`, `npm run gates`, `test/tamano-primera-carga.test.ts`). No llega a 0,5 MB: queda ≈ 75 kB de plaza nueva dentro de la entrada (sección «Primera carga en el móvil» de `docs/MEDIDAS.md`).
- Versión 0.75.0 (menor: tope nuevo en `limits.json` y la puerta de tamaño mide brotli).

## 2026-10-26 17:20 · rapido-vr2: your own body and your avatar's skin on the hands in VR · hecho
- Qué (t_8217ffea, N1+N2 of the owner's 18-10 recording): (N2) in VR your own avatar is drawn under your head — `avatares.colocarVR` (every XR frame, after the headset moved) stands it behind the eyes, turns it where the head looks (the top of the head when you look steeply down: `cuerpo-vr.ts`), scales it so its head bone is under your eyes, and `recortarCuerpo` collapses the head and both arms (bone scale 0.001: the head is where the camera is, the arms would walk next to your real hands). Looking down you see your own chest and legs (tilted 57° down: the top of the chest). The flat page is unchanged (first person still hides it). (N1) the hands wear the avatar's skin: `colorMano` takes the mean texel of the vertices hanging on its hand/forearm bones (once per model, a 128 px read of its own texture: flesh, bone or steel) and `manos.piel(hex)` repaints the vertex colours of the palm and fingers (the controller's plastic keeps its colour); `piel-numinica.ts` adds Numinia's gold circuit traces as a shared emissive map. Two settings in «Controles» (VR only, on by default): `cuerpoVR` and `pielManosVR`.
- Cost: hands keep ONE mesh and one draw per hand (lote 12 intact; UV attribute + a shared 128 px emissive map added: no new mesh, no new material). The body is the avatar already worn: +1 draw per eye, no new file. IWER Meta Quest 3, `?medidor`, same page, settings off vs on: census 34 → 36 draw calls in total = 17 → 18 per eye (budget 150, target 80); the desktop is untouched. Not measured on a real Quest.
- Probado: `test/cuerpo-vr.test.ts` (10: placement and facing incl. looking down/up, scale limits, easing, hand colour, deterministic traces, one mesh per hand + repaint, the settings); pictures of the real VRMs through the engine's own loader (Astrodisco green, Skelly grey, Polybot green; head and arms collapsed, hands in each avatar's colour with gold traces). Not yet: other players' hands on the avatar's skin (their hands are not in the snapshot), a body for the tracked-hand mode's wrists, feet planting under the headset.
- Versión 0.76.0 (menor: algo nuevo que no rompe nada).

## 2026-10-26 17:40 · el servidor guarda una copia por nivel de cada imagen (t_dee4d0eb) · hecho
- Qué: una imagen `png`/`jpg`/`webp` mayor que 2.048, 1.024 o 512 px tiene en el servidor una copia WebP (calidad 82) por cada tamaño que supera (`optimizados/<sha>.<ext>.p<N>.webp`, hecha en segundo plano al subirla y al arrancar); la página pide `/a/<sha>.<ext>?px=<IMAGEN_PX[nivel]>` y recibe esa copia, o el original si aún no existe. Descodifica JPEG con `@jsquash/jpeg` 1.6.0 (wasm, Apache-2.0) y reduce en JS.
- Números: `test/imagen-copias.test.ts` (7); medido con `plantillas/galeria/carga-obras.mjs` `SIMULAR=B`: bajada de las 22 imágenes 38,7 → 0,8 MB en nivel B (imágenes sintéticas; ver `docs/CARGA-RAPIDA.md`). Versión 0.74.0 (menor). Apila sobre #264 (0.73.0).
- Versión 0.77.0 (menor: renumerada tras fusionar main; la rama traía 0.74.0).

## 2026-10-26 · rapido-carga 2: constructor, mapa, ajustes y Cable tras el primer cuadro; primera carga 0,575 → 0,551 MB · hecho
- Qué (t_45ef2f70): `main.ts` monta puertas en vez de las piezas: `constructor-puerta.ts` (da los cuerpos de los cajones y la ranura de la ficha vacíos, y el botón Construir/C trae el trozo en el acto), `mapa-puerta.ts` (M, «Ir», «Marcar destino»), `cable-puerta.ts` y, en `menu-ajustes.ts`, la ventana (`menu-ajustes-ui.ts`) detrás del engranaje; todas por `crearPuerta` (`apps/plaza/puerta.ts`: cola en orden hasta que llega el trozo, que se pide con `alPrimerCuadro`). `constructor.ts` acepta `extra.cuerpos` y `extra.ranura` para adoptar lo ya entregado.
- Números (N22, 4G lento, 2 vueltas): 575 → 551 kB hasta el primer cuadro, 3,95 → 3,80 s; brotli de la puerta 557.271 → 529.356 B; `first_load_br_bytes` 585.000 → 555.000. No llega a 0,5 MB (faltan ≈ 50 kB; detalle y siguientes recortes en `docs/MEDIDAS.md`, «Segunda pasada»).
- Pruebas: `npm test`, `npm run tipos`, `npm run gates` y las piernas `constructor`, `ajustes`, `mapa-ir`, `carga-entera` (esperan ahora al trozo perezoso antes de mirar el cajón o la ventana). Versión 0.78.0 (menor; renumerada tras fusionar main en 0.77.0; la rama traía 0.75.0).

## 2026-10-26 · painting with the controller (J18, story 4 second slice) · hecho
- Qué (t_1b395abe, MIS-222, J18 story 4 of MENU-MUNECA-Y-PINTURA-VR.md §3.7): trigger held = paint from the controller tip, live tube under the hand, release = save (the other tab sees it). `apps/plaza/pintar-vr.ts` (trigger hysteresis 0.6/0.3, pressure = trigger travel, pinch = neutral width, B throws the stroke away or leaves the mode, a slip of the finger is no line, the press that chose the menu row starts nothing), `packages/render/src/trazo-vivo.ts` + `crearTuboVivo` (one mesh = one draw call, 600-point buffers allocated once, only the last two rings rewritten per point, the tip marker in the same buffer; the finished tube stays as a ghost until the save is answered), `manos.pincel(lado)`, row «Pintar con el mando» in the VR menu under «Construir». Not yet: the palette (story 5), cell batching, Quest test.
- Probado: `test/trazo-vivo.test.ts` (live tube = `tuboDe` ring by ring; O(1) rewrite per point; caps), `test/pintar-vr.test.ts`; e2e leg `tools/e2e-piernas/pincel-vr.mjs` (IWER controller paints 4 strokes, B loads and sees them; live tube picture; B-cancel; slip).
- Versión 0.79.0 (menor: pieza nueva; renumerada tras fusionar main en 0.77.0, la rama traía 0.76.0).

## 2026-10-26 · pintar con el mando, historia 5: paleta de colores en el menú VR · hecho
- Qué: mientras pintas, «Construir» del menú VR es la paleta del pincel: 8 colores, 3 grosores, «Deshacer» y «Dejar de pintar» (`menu-paleta.ts`, `menu-invocado.ts`, `xr-menu.ts`). Pulsar llama a `pintarVR.ajustar`; el siguiente trazo se escribe con ese color y grosor en su `trazo@1` (los demás lo ven), la elección queda en este navegador (`numinia.pincel`) y «Deshacer» pide el deshacer del constructor.
- Números: `test/menu-paleta.test.ts` (nuevo), `test/pintar-vr.test.ts` ampliado; `tools/e2e-piernas/pincel-vr.mjs` con dos colores vistos por la otra pestaña. Versión 0.81.0 (menor).

## 2026-10-26 19:48 · «thinking» orb over an AI that was called and has not answered (t_466efdb8) · hecho
- Qué (responsable 2026-10-26, nota 54): el servidor marca `pensando` en la ficha pública `ia` (v3 → v4, un bool nuevo) desde lo que VE, sin intent: la llamada llega a la IA (evento del servidor `llamar.llamada`) → `pensando`; su primera línea en el chat (cerca o zona) o 45 s (`PENSANDO_S`) → fuera. Una IA dormida no piensa; una persona no puede ponerlo ni quitarlo. La página dibuja un orbe de puntos sobre el rótulo (`packages/render/src/orbe-ia.ts`: UNA `InstancedMesh` de un cuadrado con UNA textura pintada una vez = 1 draw call para todos; los 3 (móvil) u 8 más cercanos dentro de 18 m; nivel D ninguno; «menos movimiento» lo deja quieto) y una línea bajo el chat («Ada está pensando…» con un orbe CSS de 14 px, solo IAs a menos de 20 m; `apps/plaza/ia-pensando.ts`).
- Números: `test/ia-pensando.test.ts` (6; cerebro falso = una IA que contesta en el chat tras 2 s; sin timeout contesta solo a los 45 s; la ficha cambia 2 veces por respuesta y 0 sin actividad; sin intent `pensando`).
- Versión 0.82.0 (menor: pieza nueva).

## 2026-10-26 · rapido-carga 3: «Gente», el modo foto, la Bolsa, el grupo de voces y la puerta de condiciones tras el primer cuadro; primera carga 0,555 → 0,532 MB · hecho (parcial)
- Qué (t_45ef2f70): `main.ts` monta puertas para «Gente» (`gente-puerta.ts`), el modo foto (`foto-puerta.ts`; con `#foto=…` el trozo se pide al arrancar), la Bolsa (`inventario-puerta.ts`; el resumen vive en `inventario-resumen.ts`) y las normas de entrada (`condiciones-puerta.ts`). `audio/sonidos.ts` trae el grupo de voces al primer sonido. **Decisión del responsable (26-10): la puerta de condiciones también carga justo después del primer cuadro**, con una regla firme: nadie juega antes de aceptar. Mientras la oferta del servidor está puesta y la burbuja real no, `cerrada()` es true, una capa se lleva los toques, las teclas/rueda/toques se paran en captura, el trozo se pide en el acto y, si falla, se queda cerrado con «Reintentar». `gente.ts` re-aplica los silenciados al montarse.
- Números (N22, 4G lento, 2 vueltas, mismo guion en `origin/main` 0.80.0 y aquí): 554,7 → 531,9 kB hasta el primer cuadro, 3,86 → 3,73 s; brotli de la puerta 529,4 → 510,0 kB; `first_load_br_bytes` 555.000 → 536.000. No llega a 0,5 MB (faltan ≈ 32 kB): lo que queda son `features/*/feature.ts` (47 kB gz) y `client.ts` (24 kB), que piden cargar por mundo (`docs/MEDIDAS.md`, «Tercera pasada»).
- Pruebas: `npm run tipos` (sin errores nuevos), `npm test` (los 7 fallos de la primera pasada eran de tiempo/M20 y pasan solos), `test/condiciones-puerta-pagina.test.ts`, `npm run tamano`; piernas `carga-entera`, `mundo-nuevo-taller`, `ajustes`, `constructor` (con `MOTOR_CONSTRUIR=todos`), `condiciones`, `condiciones-pompa` en verde; `gente`, `foto`, `camara`, `menu-vr` y `condiciones-version` fallan igual en `origin/main` 0.80.0 (mismas comprobaciones; no son de esta rama).
- Versión 0.83.0 (menor; 0.81.0 es la más alta en main y 0.82.0 la de #273 abierta).

## 2026-10-26 18:55 · la fila de la IA en el menú de VR y la barra de carga con la copia del nivel · hecho
- Qué: (1) «Gente» en el menú de VR dice «IA · Activa · a 5 m» cuando el tamaño del modelo no se sabe o no viene (antes, un dato ausente salía como «Tamaño sin determinar» y la pierna `menu-vr` fallaba en main desde #263: el que estaba mal era el código, que solo callaba el valor literal `desconocido`; el esbozo de la pierna tampoco llevaba `tamano`, ahora sí y la pierna comprueba que no aparezca «Tamaño»). Con tamaño conocido: «IA · Modelo medio · Activa». (2) `/manifiesto.json` añade `copiasPx` (bytes de cada copia por nivel que el servidor ya tiene) a las imágenes; `bytes` y `sha256` siguen siendo los del original. La página suma, para la barra de carga, la copia de SU nivel (`tienda.totales(IMAGEN_PX[nivel])`) y el original donde esa copia aún no existe.
- Probado: `test/gente-ia.test.ts`, `test/manifiesto.test.ts` (copias en el manifiesto, suma por nivel). No cambia lo que cuenta «listos» de la barra: las imágenes no pasan por la tienda de la página (siguen sin sumar ahí).
- Versión 0.84.0 (menor: campo nuevo en el manifiesto, sin romper nada; renumerada porque 0.82 y 0.83 las reclaman PR abiertos).

## 2026-10-26 22:50 · salir de VR sin errores y seis acciones nuevas en el registro de sesión · hecho
- Qué: (1) Al salir de VR la cámara plana puede traer la posición en NaN un cuadro; el oyente de audio la copiaba, la distancia a cada sonido salía NaN y `volumenEn` devolvía NaN → `HTMLMediaElement.volume = NaN` lanzaba el TypeError «volume non-finite» (3 en la sesión del responsable, medios.ts). Ahora el oyente no acepta una pose no finita (se queda la anterior), `volumenEn`/ganancias devuelven 0 antes que un valor roto, y el oído de los medios cae a la cámara o a «nadie». (2) La promesa rechazada sin motivo: `audio().siesta()` (que corre al acabar la sesión) y `pausar`/`reanudar` hacían `try { void ctx.suspend() }`, y un `try` no ve el rechazo de la promesa; ahora se atienden. `vr.exit()`/`ar.exit()` ya no rechazan si la sesión estaba terminada (el botón del sistema, o un segundo toque). Un rechazo sin motivo ahora se informa como «rechazo sin motivo (vr|ar|plano)». No se pudo confirmar en un visor cuál de esas promesas era la del responsable: son las candidatas que el código tenía sueltas. (3) Registro de sesión: nuevo tipo `accion` (`que` de una lista fija: dados, foto, soltar, salto-manos, cuerpo-vr, velocidad-vr; `detalle`/`valor`/`activo`, sin nombres ni lugares), con presupuesto propio de 200 por sesión que no desplaza a los pulsos, y respeta «Enviar el informe de la sesión».
- Probado: `test/audio-medios.test.ts`, `test/audio-oyente.test.ts`, `test/audio-nucleo.test.ts` (los tres nuevos fallan sin el arreglo), `test/acciones-informe.test.ts`, `test/sesiones.test.ts`, `test/vr-manos-salto.test.ts`, `test/vr-cambiar-mano.test.ts`.
- Versión 0.86.0 (menor: tipo de informe nuevo; 0.85.0 la tiene #276).

## 2026-10-26 22:55 · compilaciones de shaders en mitad del juego: contador, causa en la sala de los Ancestros, entrada a VR · parcial
- Qué: en la sesión de Quest 3S del responsable, 11 de 17 tirones de ≥ 0,6 s coincidieron con programas nuevos (el de 0,80 s, al salir del Ayuntamiento). (1) Nuevo contador `view.compiles()` (`compilaciones.ts`): cuenta los pipelines que three enlaza dentro de un cuadro dibujado (no por `compileAsync`), separados en antes del primer cuadro / bajo la pantalla de carga / **tardíos** (después de bajarla), con los últimos nombrados y el estado de la escena (nivel, niebla, entorno, sombra, luces, XR). El medidor lo muestra («compilaciones tardías N»), `compilesTardios` (nuevas por ventana) en el pulso del registro de sesión (`sesion.ts`, aceptado por el servidor y mostrado por `sesiones-ver`). (2) Causa hallada con él: `ancestros.muros()` corre en cada cambio de datos del mundo y quitaba la PointLight de la sala para crear otra; una luz nueva es un id nuevo, three recalcula la clave de luces y reenlaza TODOS los materiales iluminados del mundo (rachas de 0,3–0,5 s cada vez que el mundo cambiaba). Ahora la luz se conserva y solo se mueve. (3) Cuando el conjunto de luces cambia de verdad (la luz de la sala, el grupo de luces de fuego) y al entrar en VR, el mundo se enlaza con `compileAsync` en ese momento. (4) Pierna `tools/e2e-piernas/compilaciones.mjs` (e2e-lenta): Quest 3 emulado entra en VR, recorre el Ayuntamiento y cuenta.
- Medido (Chromium sin cabeza + SwiftShader, sin compilación en paralelo; mundo de la sesión del responsable, ida y vuelta al Ayuntamiento): compilaciones tardías en el paseo 74 → 14–15 y 2 450 ms → 300–370 ms; las tres rachas de 0,3–0,5 s de la luz de la sala desaparecen; en escritorio 6 → 0 tras la pantalla de carga. La pantalla de carga no se alarga (3,3 s antes y después en el mismo mundo).
- Sin resolver: al ENTRAR en VR aún se enlazan ~16 programas (cambio de nivel A→B: sin entorno, sombra parada), y la primera luz de la sala, el holograma de Asimov y los lotes que llegan tarde se enlazan en el cuadro (en XR el contexto de render difiere del de `compileAsync`). Siguiente paso: calentar el nivel B antes de entrar y crear las luces conocidas al cargar. Hasta que el visor lo confirme, el contador de la próxima sesión es la prueba.
- Probado: `test/compilaciones.test.ts` (contador, medidor, luz conservada), `test/ancestros.test.ts`, `test/precompilar.test.ts`, `test/medidor-vivo.test.ts`.
- Versión 0.87.0 (menor: campo nuevo en el medidor y en el registro; 0.85.0 la tiene #276, 0.86.0 main).

## 2026-10-26 23:40 · fps en VR al mover cosas grandes con las manos y tras un salto largo: el rayo de la mano ya no prueba cada triángulo · hecho
- Causa (Quest 3S, sesión 26-oct): fps 10–19 al mover con las manos la estatua (×3.4) y el walkman (×10), y 26 s tras el salto de 142 m a un punto con un robot ×10. En los dos casos el constructor VR (`apps/plaza/constructor-xr.ts`, `cuadro`, 60 Hz por mano) llama a `pickRayo`/`puntoBajoRayo`, y el `Raycaster` de three prueba CADA triángulo de cada malla cuya esfera cruza el rayo (CPU, sin índice espacial). Medido en el navegador emulado (IWER): 300 k triángulos → 106–133 ms por tick (4 llamadas) en un escritorio; en la Quest, peor. Los tirones acaban al apartar el rayo (a ~15 m del robot, a soltar la estatua), no por la carga de dibujo (tris 23–48 k a 70 ms vs 162 k a 14 ms).
- Arreglo: `packages/render/src/rayo-barato.ts` — una malla de más de 20 000 triángulos (o con esqueleto) responde con su caja propia (ejes propios, escala y giro respetados); las ligeras siguen exactas. Solo los rayos de VR (`pickRayo`, `puntoBajoRayo`); el ratón de escritorio no cambia. Coste: 0,1 ms por tick.
- Probado: `test/rayo-barato.test.ts` (6; el del editor falla sin el arreglo), pierna `tools/e2e-piernas/rayo-pesado.mjs` (estatua ×3.4 y robot ×10 tras un salto de 140 m: p95 ≤ 1 ms; sin el arreglo 114 y 133 ms).
- Sin resolver: un rayo de VR que apunta a una caja grande y vacía la «toca» donde el modelo no tiene malla; el muestreo de fps real en la Quest no se ha repetido.
- Versión 0.89.0 (0.88.0 la reclama #276).

## 2026-10-26 21:55 · las piernas e2e gente, foto, camara y condiciones-version, otra vez en verde · hecho
- Qué: cuatro piernas fallaban en `main` (también en 0.80.0). Una era un fallo real del código y tres eran piernas viejas. **Real**: la regla global `.fantasma` de `index.html` (el fantasma al arrastrar en La Bolsa, `position: fixed`, 52 × 52, sin ratón; entró con 0.3x) también cogía los botones `button.fantasma` de «Gente» (Silenciar, Bloquear, Quitar de amigos): en la ficha salían como cajas fijas de 52 px apiladas unas sobre otras y el `div` de los botones se tragaba los clics. El fantasma de La Bolsa pasa a llamarse `bolsa-fantasma`; `test/gente-fantasma-css.test.ts` falla si vuelve una regla `.fantasma` suelta. **Piernas viejas** (el comportamiento nuevo es el buscado): la pantalla de carga espera a todo el mundo y se oculta 0,7 s después de «listo» (0.59.0), y el minimapa, el mapa del destino, la capa táctil del móvil y «Gente» se montan después del primer cuadro (0.78.0 / 0.83.0): `camara` y `condiciones-version` esperan a que acabe la carga antes de usar la rueda, los dedos o caminar (y `condiciones-version` camina hasta 1,2 m en vez de un tiempo fijo: con la máquina cargada el paso por cuadro se recorta); `foto` espera al minimapa, al marcador de destino, a la capa táctil y a la carga oculta antes de tocar; `gente` espera a que «Gente» cargue antes de leer `gente.amigos()` tras recargar (la puerta contesta lista vacía hasta entonces) y ahora imprime los anchos de los botones y más líneas del error.
- Probado: las cuatro piernas en verde bajo `flock` (servidor 8892, Vite 5392); `test/gente-fantasma-css.test.ts` en rojo sin el cambio.
- Versión 0.90.0 (menor; renumerada tras fusionar con `main`: 0.85 ya no era posible, 0.86 a 0.89 ya están en `main`).

## 2026-10-27 01:45 · entrar en VR ya no enlaza el mundo dentro de un cuadro: se enlaza bajo un velo negro, con el contexto de render con el que se dibuja · hecho
- Causa: (1) dentro de una sesión XR three deja su `RenderTarget` de XR como actual, y `compileAsync` construye entonces sus objetos para ESE contexto mientras `render()` dibuja en el del framebuffer interno; `RenderObject.getMaterialCacheKey` incluye `context.id`, así que todo lo compilado en VR (la luz de la sala, los modelos que llegan tarde, la propia entrada) tenía otra clave que el cuadro y se enlazaba otra vez. (2) three guarda UN objeto de render por malla: una variante VR/tier-B compilada desde el escritorio (cámara de dos ojos) la pisa el siguiente cuadro de escritorio, y el escritorio vuelve a enlazar. (3) La clave de una `InstancedMesh` lleva su `uuid`: un doble de lote no sirve, hay que compilar el lote real. (4) Un cambio del conjunto de luces re-clavea todo y el cuadro dibujado a la vez deshace lo compilado (se pisan las claves en los dos sentidos).
- Arreglo: `packages/render/src/index.ts` — `compilarComoSeDibuja` (compila con el objetivo de render a `null`, como dibuja el cuadro) en todos los sitios que compilan en VR; al empezar la sesión, un velo negro (`escenaVelo`, máx. 4 s) mientras `calentarEntrada` enlaza el rig y el mundo entero con la cámara y el estado reales (tier B), lotes y celdas fijadas incluidos (`compilarMundo`); el calentamiento previo de escritorio solo hace lo que el escritorio nunca dibuja (rig, manos). Un cambio de luces (`luzCambiada`) enlaza el mundo entero y mantiene la última imagen mientras tanto, sin dibujar a medias. `elementos.ts`: las luces de fuego se crean en cuanto el mundo tiene fuego, no al verse el primero. `lotes.ts`: la malla del lote nace con `receiveShadow` (si no, `marcarSombras` la cambia a mitad de juego). `view.veloVR()` y `view.vrCalentado()` para la pierna.
- Números (pierna `compilaciones`, Quest 3 emulada, mundo de la sesión 26-oct, ruta al salón de los Ancestros, swiftshader): enlaces tardíos al entrar en VR 16 (main) → 0; durante el paseo 14 → 4 (quedan el holograma de Asimov y su nombre al acercarse); el velo dura 0,85–1,0 s (los 4–5 enlaces que caen dentro son sus propios cuadros negros). Pantalla de carga 2,9 / 3,1 s (main) → 3,1 / 3,1 s (+4 %).
- Probado: `test/lotes.test.ts` (nuevo: el lote nace con `receiveShadow`); pierna `tools/e2e-piernas/compilaciones.mjs` (ahora cuenta también la entrada en VR y mide el velo).
- Sin resolver: el holograma de Asimov (`MeshBasicMaterial`, oculto hasta acercarse) y su etiqueta se enlazan en el cuadro en que aparecen; los pases de profundidad de sombra no se tocaron (en VR la sombra está parada); la duración del velo en una Quest real no se ha medido (swiftshader enlaza en serie).
- Versión 0.91.0 (0.90.0 ya está en main).

## 2026-10-27 02:20 · los últimos enlaces tardíos: el holograma de los Ancestros y las etiquetas de nombre se enlazan antes de verse · hecho
- Causa: (1) `vigilarGrupo` ocultaba el grupo antes de llamar a `compileAsync`, y three no proyecta objetos con `visible = false`: la «precompilación» de los grupos de función (holograma de Asimov, pesca, elementos) no compilaba nada y todo se enlazaba en el cuadro en que aparecía. (2) Una etiqueta de nombre nace oculta con su propio `SpriteMaterial`: ningún camino la compilaba, y se enlazaba al mirarla (hasta 52 ms; 2,9 ms la de `disparadores:boton-rojo` en la plaza).
- Arreglo: `packages/render/src/index.ts` — `vigilarGrupo` compila solo las piezas nuevas (`calentarOcultos`: visibles y sin culling durante la llamada) y las oculta hasta que acaba (tope `ESPERA_MAX_MS`); cada etiqueta pide su enlace con `compilarComoSeDibuja` la primera vez que se quiere ver y se muestra cuando está lista; un cambio de luces (`compilarMundo`) recompila también las etiquetas ya pedidas. Pierna `compilaciones`: al final enciende todos los nombres («todos») y espera 6 s, para que cuente cada etiqueta.
- Números (Quest 3 emulada, swiftshader): mundo de la sesión 26-oct, ruta [[0,-36],[0,-40],[0,-34]]: enlaces tardíos en el paseo 4 → 0 (holograma 2, cuerpo de Asimov, su etiqueta), 8 etiquetas encendidas, 0; plaza por defecto: 1 (`nombre:disparadores:boton-rojo`) → 0, 2 etiquetas encendidas, 0. Pantalla de carga: 2,7–2,9 s en el mundo y 1,6 s en la plaza (antes 3,9 s y 1,8 s: no crece; la lista de espera de la carga no cambia).
- Sin resolver: en escritorio, justo tras bajar la pantalla de carga, a veces se enlazan los pases de sombra de un avatar y de un lote (`ShadowMaterial`, 2–4; también en main sin este cambio; la pierna los cuenta antes de entrar en VR); no medido en una Quest real.
- Versión 0.92.0 (0.91.0 en main).

## 2026-10-27 02:20 · la pierna `manos` ya no muere con «null (reading 'x')» en un mundo que no es el de ejemplo · hecho
- Causa: no es una regresión del motor. La pierna juega la misión «manos-a-la-obra» (Teo, regadera, semillas), que vive en `aventuras/ejemplo`, el mundo por defecto (servidor sin `MOTOR_MUNDO`). Contra una copia de la Torre (`MOTOR_MUNDO=…`) no hay Teo ni regadera: `cosaEn("regadera")` devolvía `null` y `reg.x` reventaba en el script de la pierna (Node, no la página) tras 60 s caminando hacia un Teo inexistente. Reproducido con el motor de main 0.89.0: mundo por defecto → `E2E MANOS OK`; copia de la Torre → el mismo `null (reading 'x')`. Ninguna pose de mano nula en la página: sin cambio de código del motor.
- Arreglo (solo la pierna): `tools/e2e-piernas/manos.mjs` comprueba al empezar que Teo existe y `cosaEn` lanza un error que dice qué falta y cómo arrancar el servidor; falla en ~15 s con la causa en vez de en ~100 s con un `null`. Cabecera de la pierna con la condición.
- Probado: mundo por defecto → manos, manos-salto, constructor-vr, pincel-vr, menu-vr (ver PR); Torre → falla con el mensaje nuevo.
- Versión 0.93.0 (0.90.0 #276, 0.91.0 #280, 0.92.0 #281).

## 2026-10-27 04:00 · pintar en VR, historia 6 de 7: los topes del servidor (40 trazos por persona, 300.000 triángulos por mundo) · hecho
- Qué: antes solo el cliente se negaba a dibujar más de 300.000 triángulos de trazos; el servidor dejaba colocar hasta los 2.000 objetos de la zona, y nadie ponía tope a lo que pintaba una persona. Ahora `colocar` y `duplicar` de un objeto `trazo` pasan por `trazoCabe` (`features/objetos/server.ts`): una persona tiene como mucho 40 trazos vivos (los cuenta por quien los firmó, así que borrar o deshacer devuelve el sitio) y el mundo como mucho 300.000 triángulos de trazos (puntos × 16 por trazo). Los puntos los lee el servidor del fichero (`api.trazoPuntos` → `Activos.trazoPuntos`, una vez por fichero), no de lo que diga la página; un fichero ilegible cuenta como uno lleno (600 puntos).
- Qué se ve: el 41.º trazo no se guarda y el visor muestra «No se pudo pintar: Tienes 40 trazos: borra o deshaz alguno» (el mundo lleno: «El mundo ya tiene todos los trazos que caben: borra alguno»). Sin dibujos nuevos: no hay ninguna llamada de dibujo más por trazo.
- Números: `limits.json` `strokes_per_builder` 40 y `stroke_world_triangles_server` 300000 (el cliente sigue con `stroke_world_triangles_max`; una prueba comprueba que son el mismo número).
- Probado: `test/trazo-topes.test.ts` (6 pruebas: 41.º rechazado, otro puede pintar, deshacer devuelve el sitio, duplicar cuenta, mundo lleno con 31 trazos de 600 puntos, fichero ilegible, lectura real del fichero en un servidor); pierna `pincel-vr.mjs` ampliada (ver PR).
- Versión 0.94.0 (0.93.0 en main).
## 2026-10-27 03:00 · el rayo de la misión (la baliza de luz) con una animación más especial, barata y quieta con «Menos movimiento» · hecho
- Qué (el responsable, vídeo 17-10 min 02:48: «el rayo está bien, pedir algo más especial», tarjeta t_2bb3461e): `view.beacon` (misión, «Ir», «Ir junto a») sigue siendo una columna dorada con su rótulo, pero ahora la columna tiene un remolino lento y tres bandas de luz que suben, ~28 motas de luz que ascienden por dentro (14 en gafas, 10 en móvil medio), un anillo en el suelo que respira y manda una onda hacia fuera —más vivo cuanto más cerca estás— y un destello suave (1,6 s, sin parpadeo) al llegar a 4 m y cuando se completa una misión (`view.rayoDestello()`, desde el aviso «Misión completada»).
- Coste: la columna y el anillo son UNA malla con UN shader (geometría fusionada: la misma llamada de dibujo que ya tenía la columna); las motas son UN sprite instanciado = UNA llamada más por baliza (3 en vez de 2 con el rótulo); sin texturas nuevas (0 bytes), sin trabajo por cuadro en la CPU salvo dos uniformes por baliza. Nivel D: la columna lisa de antes, sin anillo ni motas. «Menos movimiento»: el reloj del shader se queda en 0 (una pose quieta) y no hay destello (`view.rayoQuieto`).
- Código: `packages/render/src/rayo.ts` (shader TSL) y `rayo-politica.ts` (reglas puras: motas por nivel, cercanía, curva del destello, saludo al llegar), conectados en `view.beacon`/`updateDecorations`; `test/rayo.test.ts`. Vídeo y fotos antes/después: `work/motor-vr/lotes/rayo/`.
- Versión 0.95.0 (0.94.0 #283, 0.93.0 #282).

## 2026-10-27 03:35 · pintar en VR, hueco de la historia 6: un trazo rechazado ya no deja fichero en `/a/` · hecho
- Qué: con los topes del servidor (#283) el 41.º trazo se rechazaba, pero la página lo subía antes de `colocar` y su fichero (pequeño) se quedaba en `/a/` para siempre. Ahora `pintar.ts` pregunta primero al servidor (`objetos.cupo { puntos }` → `cabe`, o `rechazado` con el porqué, la misma regla `trazoCabe` que `colocar`) y, si no cabe, no hace ni el HEAD ni el PUT. Si el servidor no contesta en 2 s (uno más viejo) la página sigue y `colocar` decide, como antes.
- Y red de seguridad en el servidor: `Subidas.barrerTrazos` quita cada 30 s el fichero `.trazo` que se subió y no aparece en ningún objeto del mundo a los 10 minutos (`TRAZO_SIN_COLOCAR_MIN`, `limits.json` `stroke_unplaced_minutes`); pedirlo con HEAD renueva la espera, el tope total de subidas recupera el sitio y el mismo trazo se puede volver a subir. Solo los subidos desde que arrancó el servidor.
- Probado: `test/trazo-sin-colocar.test.ts` (3 pruebas: `cupo`; la página no sube lo que no cabe y no se queda parada con un servidor mudo; el servidor quita el huérfano, deja el colocado, HEAD renueva); pierna `pincel-vr.mjs`: el 41.º no añade ningún `.trazo` a `datos/activos`.
- Versión 0.96.0 (0.95.0 en #284).

## 2026-10-27 13:30 · cada PR dice su misión: plantilla de PR del motor · hecho
- Qué (responsable, 2026-10-27): desde ya cada PR lleva su misión (`Mission: MIS-123`) o la etiqueta `Mission: jazz`. El motor no tenía plantilla de PR; ahora `.github/PULL_REQUEST_TEMPLATE.md` pide esa línea, el tamaño y el número de versión movido.
- Números: sin código ni pruebas tocadas; solo plantilla, versión y este diario.
- Versión 0.96.1 (0.96.0 en main).

## 2026-10-30 18:05 · M17 tope de voces y modo escenario (MIS-209) · hecho
- Qué: el trozo 1 de M17 (rama vieja `voz/tope-y-escenario`, nunca entró en main) se pasa a main actual. Cada oyente recibe como mucho las 8 voces más cercanas (D-024, punto de partida 8); quien sube la moderación con `/escenario` se oye en todo el mundo, sin paneo, y no cuenta para el tope. Al fusionar con lo nuevo: las burbujas (los de tu burbuja cuentan aunque estén lejos), el silenciado/bloqueo (una voz que no puedes oír no gasta un hueco del tope), el bus `voz-gente` y el deslizador de volumen. LiveKit (trozo 2) sigue sin hacer.
- Números: `test/voz.test.ts` con el tope (1 oyente + 10 hablantes oye exactamente 8), el escenario a 100 y 200 m y el ancho de banda. Medido: **34,4 kbit/s por voz** de bajada (Opus 32 kbit/s + cabecera), **275,2 kbit/s como máximo** con 8 voces (sin tope, 12 hablantes serían 412,8); una voz de escenario 34,4 kbit/s por oyente. Puertas verdes: 2707 pruebas, tamaño 618 kB gz. Navegador real con dos pestañas: probado el 30-10 en la rama vieja (MIS-232).
- Consumo: sin medir · Sonnet 5.5.
- Versión 0.99.0 (0.98.0 en main). Cambio aditivo: bit alto del byte de códec de bajada.

## 2026-10-31 08:43 · la IA de fuera ve y usa las cosas del mundo (P4b trozo, ADR-080) · hecho
- Qué: revisión del motor como casa para agentes digitales (responsable, 31-10). Hallazgo: la ficha V1 (`state.card` + `interact`) ya cuenta cada cosa a un lector de pantalla, pero la IA que entra por el puente MCP no la veía: solo gente y objetos colocados, sin verbo para hablar con Alma, coger una cosa o tirar unos dados, y sorda a lo que las funciones anuncian. Ahora el puente lee las mismas fichas: «mirar» lista las cosas como `función/clave` y dice cuáles están AL ALCANCE; `ir_a {cosa}` anda hasta su radio; `usar {cosa, opcion?}` manda el intent de la ficha (el de la tecla E; el servidor comprueba la distancia y decide) y, con una persona del mundo, elige una respuesta por número; `oir` gana el canal «mundo»: lo que cada evento anuncia con su `announce` (la frase del lector de pantalla), con las respuestas o1…o4 numeradas detrás. Sin tocar la simulación ni ninguna función: todo sale del catálogo.
- Números: `test/mcp-usar.test.ts` nuevo (servidor real + puente como proceso hijo + aventura de ejemplo): habla con Alma, elige, acepta «Primeros pasos en la plaza», anda 17 m hasta la regadera y oye el rechazo «Ahora no te hace falta Regadera azul.»; 9,4 s. Suite del agente 23/23. `limpia()` acepta un tope (900 en el canal «mundo»: una línea de 400 + 4 respuestas).
- Consumo: sin medir · Opus 4.5 (sesión del responsable).
- Versión 0.100.0 (0.99.0 en main). Cambio aditivo: una herramienta MCP nueva y un canal nuevo en «oir».
## 2026-10-31 10:58 · E8 · elegir a los 50 visibles con quickselect y pivote del envío anterior (−29 % el tick con envío, mismos bytes) · hecho
- Qué: perfil de CPU del banco (`node --cpu-prof` sobre `npm run bench`, 1.000 personas, PC con carga 1,3): `selectVisible` (packages/net) era el 70 % de todo y el 82 % del trabajo del servidor; por líneas, el barrido de candidatos (~235 por persona) era solo el 27 %: el 53 % era el montón de E1 (con k/n ≈ 50/235 casi todos los candidatos vencen a la cima y la hunden) y el 14 % la ordenación por inserción de los 50 elegidos. Cambio: quickselect sobre cand/prio cuyo primer pivote es el umbral de ese espectador en el envío anterior (`Viewer.umbral`, el 95 % de su 50.ª prioridad): la multitud cambia poco entre envíos, así que una pasada deja ~50 por encima (p10 52, mediana 61) y el remate exacto trabaja con un puñado; y los ids salen ordenados con dos pasadas de recuento de 6 bits (ids < 4.096) en vez de inserción. Mismo conjunto elegido siempre (el orden total «más prioridad, luego menor id» tiene un único top-k; el pivote solo decide el orden del trabajo): lo prueban `test/instantaneas-e1.test.ts` (código de referencia tick a tick) y `test/seleccion-e8.test.ts` nuevo (fuerza bruta con umbral ausente, viejo o absurdo; empates; cola de inserción para tablas > 4.096).
- Números: micro-banco (200 envíos × 1.000 espectadores, mismo hash de elegidos 49cf9d57): 5,05–5,19 → 3,30–3,52 µs por espectador (−33 %). bench@2 `--bots 1000 --rounds 5`, 3 pasadas alternas main/E8 (carga 2,5–5,5): tick con envío p50 6,22/6,42/6,31 → 4,95/4,94/4,45 ms; `tools/banco-comparar.mjs` pasada 3: tick con envío p50 −29,4 %, p99 −26,8 %, ciclo p50 −28,6 %, nada empeora. Huella e1fe4763 igual; puerta plaza p50 4,87 · p99 6,09 ms; 2.713 pruebas, capas 0, tipos 0 nuevos. Probado también que el montón con ordenación nativa (`TypedArray.sort`) y una selección por cubos eran peores: medir antes de creer.
- Consumo: sin medir · Opus 4.5 (sesión del responsable).
- Commit: rama `rend/e8-seleccion-umbral`, PR al tren.
- Siguiente (del mismo perfil, por orden): `encodeSnapshot` 7,7 % (ya un escrito por persona; mirar si el DataView se puede cambiar por escrituras directas en Uint8Array), el barrido (1,7 µs/espectador: la división real `1/(1+d²·0,01)` y las cinco tablas tipadas con comprobación de límites), y las dos poblaciones del Bot (decode/encodeInput, 7 %, solo cuentan en el banco, no en producción). Versión 0.100.0 → 0.100.1 (parche: nada nuevo para quien usa el motor; era 0.99.1 antes de que #295 entrara).

## 2026-11-03 12:00 · P1 cámara del mundo: primera persona al llegar, hacia dónde mira, y la cámara ya no atraviesa paredes de malla · hecho
- Qué: `entorno.json` gana `camara { inicio: "primera"|"tercera", distanciaMax: 1–20 m }` y `aparicion.giro` (grados, el mismo que `pnj@1.giro`: 0 mira a +z, 90 a +x). La página los recibe en el estado del entorno (`camaraInicio`, `camaraMax`, `llegadaGira`, `llegadaGiro`; del fichero del mundo, como `mapa.corte`: ni el panel ni un preset los mueven) y al llegar (`welcome`) la cámara entra con esa vista y ese rumbo. La esfera de la cámara (0,2 m) choca además con la malla de colisión que ya construye el jugador (`barridoMalla` en `sim/bvh.ts`, 5 rayos paralelos, sin reservar memoria), no solo con cajas; en primera persona el plano cercano baja a 0,05 m; en VR no se toca la cámara del visor. Sin `camara` ni `giro` el comportamiento es el de siempre.
- Números: `test/camara-mundo.test.ts` (12 pruebas: formato bueno/malo con rutas, «sin camara no cambia nada», pared de malla de frente/oblicua/jamba, tope de distancia, rumbo `giro` 0/90/180/−90, plano cercano, orden welcome/mundo, giro al aparecer). Coste de `pose()` de la cámara: 0,05–0,065 µs → 0,22 µs con la sonda de malla (malla de 3.200 y de 50.000 triángulos), 0 bytes reservados en 1e6 llamadas. Suite 2.724 bien; puertas en verde; build ok.
- Consumo: sin medir · Sonnet 5.5.
- Versión 0.101.0 (0.100.1 en main). Cambio aditivo: campos opcionales nuevos en `entorno@1` y cuatro campos nuevos en el estado del entorno.
- Siguiente: al volver al último punto seguro (vacío, Estado) la cámara no se reorienta (solo al entrar); el rumbo de `respawn` de lucha sería otra pieza.

## 2026-11-03 11:42 · P2 · personas vivas: reposo, se vuelven hacia ti, sitio por fase · hecho
- Qué: las personas dejan de ser estatuas: respiran, se vuelven hacia ti al acercarte y cada jugador puede encontrarlas en otro sitio según sus misiones (pieza del motor, reutilizable por cualquier mundo, R-1). (1) **Reposo**: toda persona respira (≤ 1,5 %, 3,5–5 s) y cambia el peso (≤ 2°, 6–9 s) con un compás propio sacado de su id; si su modelo trae un clip `idle|reposo|respira`, suena ese; quieta a más de 25 m o a tu espalda; `pnj@1.reposo: false` la apaga. (2) **Se vuelve hacia ti**: a menos de `radio` + 1 m el cuerpo gira hacia el jugador local en ~0,5 s (muelle críticamente amortiguado), te sigue mirando mientras hablas y vuelve a su `giro` en ~1 s; solo el cuerpo, la cámara no se toca; `pnj@1.mira: false` la apaga. (3) **Sitio por fase**: `pnj@1.posiciones` (≤ 8 de `{ si, posicion, giro? }`, la primera cuyo `si` se cumple PARA ESE jugador); el servidor lo resuelve por jugador y se lo manda por el canal por jugador de las marcas (evento nuevo `pnj.sitio`, solo a él y a sus pestañas); `api.within` de «hablar», la cercanía que cierra la charla, la baliza del paso y las fichas/mapa del cliente (`ClientApi.lugar`) usan ese sitio; si cambia mientras lo miras, la página lo hace caminar a 1,4 m/s (≤ 10 m), sin salto. Código: `packages/render/src/vida.ts` (matemáticas puras), `index.ts` del render (`Thing.vida`, `vivir`), `features/misiones/{formato,maquina,server,client,feature}.ts`, `packages/feature` (`PlacedObject.vida`, `ClientApi.lugar`).
- Números: `test/pnj-viva.test.ts` nuevo (15 pruebas: matemáticas acotadas y deterministas, formato bueno/malo con rutas, dos jugadores en fases distintas, alcance con el sitio resuelto, mundo sin `posiciones` sin ningún `sitio`); `pnj` pasa a v5 (estado +`reposo`, +`mira`, evento +`sitio`; aditivo: un mundo sin los campos queda con los valores por defecto). Matemática de reposo+giro de 20 personas: ~1 µs por fotograma.
- Versión 0.102.0 (tras la fusión con main). Cambio aditivo.
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `feat/pnj-alive`, PR #298.
- Siguiente: fotos y mundo de prueba (Sargento girándose; Sanitario en el salón y en la cocina), puertas y build.

## 2026-11-03 13:40 · P3 cosas que se inspeccionan, misiones sin pistas, aviso «antes», libro al coger · hecho
- Qué: cuatro piezas del motor para aventuras de formación (R-1, la primera: la escena del crimen de la Guardia Civil). `cosa@1.dialogo`: la cosa se inspecciona («E: inspeccionar la mancha») y abre el mismo panel que una persona; un paso `usa` sobre ella se cumple con su respuesta `avanzar_paso` (las irrelevantes se abren igual y nunca cuentan). Última entrada con `si` (en personas y cosas): fuera de su fase no sale «E» y el servidor rechaza la charla. `mision@1.pistas: false`: sin «!»/«✓», estrella, baliza, flecha ni objetivo más cercano. Paso `antes`: aviso corto, como mucho cada 5 s por paso, si se intenta antes de tiempo. Paso `coge` con `abreLibro: true`: la página abre el libro.
- Números: `test/misiones-inspeccion.test.ts` nuevo (10 pruebas: formatos, máquina y todo sobre el enchufe real); misiones sube a v9 (estado `dialogo`, `callan` en `marcas`, `pistas` en `mision`, evento `abrirLibro`). Sin los campos nuevos el formato, el estado y los textos no cambian.
- Consumo: sin medir · Sonnet 5.5.
- Versión 0.104.0 (tras la fusión con main y con P2, #298). Commit: rama `feat/adventure-inspect`, PR #299.
- Siguiente: la aventura de la escena del crimen sobre estas piezas.

## 2026-11-04 00:30 · N2b · el cristal con transmisión ya no congela la imagen · hecho
- Qué: un material glTF con `KHR_materials_transmission` (lo escribe Blender con «Transmission») congelaba el dibujo a los 12-14 s en WebGPU con GPU real («Destroyed texture RGBA16Float 1280x720 used in a submit», ~1 300 veces), en cualquier mundo. Arreglo en el cargador único (`gltf.ts` → `transmision.ts`): al leer el modelo, cada material con transmisión pasa a translúcido normal (opacidad = 1 − 0,85·transmisión, mínimo 0,15, sin escribir profundidad) y la consola avisa una vez por fichero. Sin refracción: vale para ventanas y mamparas.
- Números: `test/transmision.test.ts` nuevo (4 pruebas: un cubo con cristal por el GLTFLoader real, alfa y transmisión juntos, material opaco intacto, función pura acotada); antes del arreglo fallaban 2 (transmission 0,9 y 0,5 seguía puesto). `npm test` 2753 en verde.
- Consumo: sin medir · Sonnet 5.5.
- Versión 0.104.1 (arreglo). Commit: rama `fix/transmission-freeze`, local.
- Siguiente: medir con GPU real el mundo v2 con y sin el arreglo; si el congelado vuelve por otra causa, buscar la raíz en three (textura compartida de viewport).

## 2026-11-05 21:25 · V13 trozo 1 · subtítulos de voz con nombre y dirección · hecho
- Qué: la columna de subtítulos de la pauta `docs/V13-SUBTITULOS-VOZ.md` (Galatea, traída de la rama `diseno/v13-subtitulos-voz`). `apps/plaza/subtitulos.ts` (HTML, no lienzo): una caja por persona que oyes y habla, con nombre, flecha y palabra de dirección (8 sectores, solo si no la ves), `· lejos`, borde ámbar y altavoz para el escenario, `[habla · sin subtítulos]` (aún no hay transcripción), tope de 3 cajas (2 en táctil), sale la más vieja y nunca una con menos de 1,5 s. `voz.ts` solo avisa de quien suena de verdad: un silenciado o fuera del tope de 8 nunca tiene caja ni línea en el lector; bajar «Voz de las personas» no las quita. Región `#subtitulos-lector` (`role=log`, `aria-live=polite`) con «Marta, detrás de ti a la izquierda, lejos: habla.»; la columna es `aria-hidden`. Ajuste nuevo `accesibilidad.subtitulosVoz` («Subtítulos de voz», apagado). La columna se apoya encima de `#chat`, `#accion`, `#joy-fantasma`, `#dialogo`, `#interactuar` y `#hoja-msg`. Insignia `CC` en el botón del micrófono, con `lectores(n)`.
- Números: `test/subtitulos.test.ts` (9 pruebas: marco de la cámara, 8 sectores, histéresis de 8°, «a la vista», cerca/lejos, permanencia, quién sale, orden, frase del lector). El cálculo de dirección va a 4 Hz como mucho y no hace nada con el ajuste apagado o la pestaña oculta. Cambio aditivo: un ajuste nuevo y un módulo; no toca sim, red ni huella.
- Consumo: sin medir · Sonnet 5.5.
- Versión 0.105.0. Falta: el aviso del servidor al que habla (la insignia CC existe pero nada la enciende), la e2e de dos páginas (A habla, B subtitula; no se ha corrido navegador), trozo 2 (texto que habla), trozo 3 (transcripción, decide el responsable), VR sin hacer.
- Siguiente: aviso del servidor «alguien lee tus subtítulos» + e2e; luego trozo 2.

## 2026-10-31 11:30 · E9 · encodeSnapshot: cabecera a mano y mensajes cortados de una losa compartida (−40 % el coste de codificar, mismos bytes) · hecho
- Qué: el perfil de CPU del banco (`node --cpu-prof`, 1.000 personas) daba `encodeSnapshot` en el 10,4 % de las muestras. El bucle de avatares ya escribía a mano sobre `Uint8Array` desde E1; quedaban los 11 `DataView.set*` de la cabecera y la reserva de un `Uint8Array` nuevo por mensaje (≈340 B, fuera del montón de V8). Ahora la cabecera (y la cola de saltos) se escribe byte a byte, y cada mensaje es un `subarray` de una losa de 16 kB que se renueva cuando se llena (`trozo`); un mensaje de más de 4 kB pide su propio buffer. Una losa entregada no se reescribe nunca (el transporte puede seguir sujetando el mensaje); el tope de 16 kB limita lo que sujeta un cliente lento. No hay un único buffer reutilizado por envío: cada espectador necesita sus bytes hasta que el transporte los suelte.
- Números: micro-banco de solo `encodeSnapshot` (1.000 espectadores, estado fijo, 200 envíos tras 20 de calentamiento, procesos separados alternos, carga 1,9–2,3): mín 0,45–0,47 → 0,26–0,28 µs por espectador (−40 %), p25 0,46–0,62 → 0,29–0,37; mismo hash de los bytes (e4a323c3) en todas las variantes. Solo la cabecera sin losa: mín 0,37–0,40 (−15 %, dentro del ruido del p25). Perfil de CPU antes/después (3 rondas): `encodeSnapshot` 404 ms → 224 ms + `trozo` 48 ms. bench@2 `--bots 1000 --rounds 5`, 7 pasadas alternas main/E9 (carga 3,9–10): tick con envío p50 4,07–4,58 → 3,88–4,26 ms; mediana de pasadas −6,4 %, mejor pasada −14 % (`banco-comparar`: «mejora» en 2 de 7, «igual/ruido» en el resto, nada empeora de forma afirmable; el «EMPEORA» de una pasada fue en el tick sin envío 0,20 → 0,22 ms, que este cambio no toca). Huella e1fe4763 igual. `test/instantaneas-e1.test.ts` (bytes frente al código de antes de E1) sin cambios y verde; `test/instantaneas-e9.test.ts` nuevo (mensajes intactos tras cientos de codificaciones; mensaje mayor que un trozo y con cola de saltos).
- Consumo: sin medir · Sonnet 5.5.
- Commit: rama `wt/t_8ea805d7`. Versión 0.105.0 → 0.105.1 (parche; mezclado con main tras #312).
- Siguiente (del mismo perfil): el barrido de candidatos de `selectVisible` (la división `1/(1+d²·0,01)` y las cinco tablas tipadas) y las dos poblaciones del Bot (solo cuentan en el banco).

## 2026-11-07 05:10 · t_c9331c8a · hecho
- Qué: merge de main en #315 (derribado). Conflictos en `features/mundo.ts` y `features/servidor.ts`: main trajo `sucesos` y `espacios`; se mantienen las dos piezas y `derribado`. Versión 0.106.0.
- Números: puertas en verde (3084 pruebas, 0 errores nuevos de tipos, página 634,4 kB gz).
- Consumo: n/d.
- Commit: merge de origin/main.
- Siguiente: marcar #315 como listo para revisión, pedir revisores.

## 2026-11-03 17:30 · P4 indicios que se marcan con testigos numerados, y contadores para evaluar · hecho
- Qué: pieza del motor para aventuras de formación (R-1): una `cosa@1` puede ser `marcable` y un paso `marca` pide que lo marcado sea exactamente un conjunto de cosas. Con ese paso en marcha, la ficha de la cosa termina en «Marcar» / «Desechar» (o «Desmarcar» / «Dejar marcado»); cada indicio marcado muestra, solo a su jugador, una placa amarilla con su número en negro; los números siempre son seguidos (desmarcar el 1 hace que el 2 pase a ser el 1). Los contadores por misión (`marcas`, `marcas_erroneas`, `desmarcados`) quedan en el progreso y en `misiones.libro()`.
- Números: `test/misiones-evidencia.test.ts` nuevo (9 pruebas: formatos, máquina —marcar, desmarcar, renumerar, conjunto exacto, contadores, guardado— y todo sobre el enchufe real); misiones sube a v10 (estado `marcable`, `mox`/`moy`/`moz`, evento `marcados`, contadores en `mision`). Sin los campos nuevos el formato, el estado, los eventos y lo guardado no cambian.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/evidence-markers`.
- Siguiente: la ficha de evaluación que lee los contadores, y la aventura de la escena del crimen (fase 3) sobre esta pieza.

## 2026-11-04 06:49 · N4 · las personas gesticulan con sus propias animaciones · hecho
- Qué: una persona cuyo modelo trae animaciones propias ya no se queda con los brazos quietos: la que se llame `talk`, `habla` o `gesto` suena mientras hablas con ella, y la `walk`, `camina` o `andar` mientras va a su sitio nuevo; andar gana a hablar y hablar a estar quieta, con un fundido de 0,3 s. `Idle_Talking_Loop` ya no cuenta como reposo.
- Números: `test/pnj-viva.test.ts` 16/16; `npm test` 2750 en verde; tipos sin errores nuevos.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/pnj-gestures`.
- Siguiente: fotografiar el paseo entre fases en la escena del crimen.

## 2026-11-04 07:06 · P7 un mundo puede quitar los botones sociales (Saludar, Bailar, Movimientos) · hecho
- Qué: la ficha del mundo (`ficha@1`) gana `interfaz: { ocultar: ["gestos"] }` (R-1: una línea y el mundo no los enseña). Con él, «Saludar», «Bailar» y «Movimientos» desaparecen de la barra de abajo en escritorio, del menú «…» del móvil y del botón «Movimientos» de la pantalla táctil. Solo quita botones: las teclas G y H y el «Saludar» de la tarjeta de una persona siguen. Un nombre que no existe se deja fuera y se dice en el registro; sin el campo, ni `/status` ni la pantalla cambian. Lo lee `leerInterfaz` (servidor, como `tema`), sale en `GET /status` y la página lo aplica en `apps/plaza/interfaz-mundo.ts`; documentado en `docs/EXTENDER.md`.
- Números: `test/interfaz-mundo.test.ts` nuevo (7 pruebas; antes del cambio no cargaba: faltaba el módulo). Medido en Chromium contra el mundo v3 con y sin el campo: barra de escritorio `Saludar, Bailar H, Movimientos, Recoger F, Soltar Q` → `Recoger F, Soltar Q`; menú «…» del móvil (412 px) sin Saludar, Bailar ni Movimientos; botón táctil `hidden` = true. Suite 2756 bien.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/world-hide-social`.
- Siguiente: la copia del mundo v3 con el campo (`mundo-v3-p7`) y reimportarla cuando la rama se fusione.

## 2026-11-04 07:06 · P8 el menú ☰ cabe en la pantalla del móvil · hecho
- Qué: en un móvil de 412 px el menú ☰ iba de x = 286 a 506 (hasta 94 px fuera de la pantalla; 360 px: 234…454). La causa: `menu-barra.ts` ponía `right` en línea, pero `#barra-arriba > * { inset: auto !important }` de `tema.css` le gana, así que el menú de 220 px colgaba del borde IZQUIERDO de una barra que está a 80 px del borde derecho de la pantalla. Ahora, si donde lo pone el CSS no cabe (8 px de margen), se cuelga bajo su botón con `right` en línea `!important` y, si hace falta, se desplaza para quedar dentro (`derechaDelMenu`, puro, en `menu-logica.ts`); el ancho máximo es el de la pantalla menos márgenes. En escritorio ya cabía: no se toca (mismas x que antes). Vale también para «Cámara».
- Números: `test/menu-cabe.test.ts` nuevo (7 pruebas, incluido un barrido de 280 a 1920 px y de 0,8× a 1,5× de zoom). Medido en Chromium (WebGL2) con el mundo v3, menú ☰ abierto: 412×915 286…506 → 110…330; 360×640 234…454 → 58…278; 915×412 855…1075 → 679…899; 640×360 518…738 → 342…562; escritorio 1280×720 909…1129 → 909…1129 (igual). Foto mirada en 412 y 360: el menú cuelga bajo el botón, sin texto cortado.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `fix/menu-fits-phone`.
- Siguiente: la rueda de «Movimientos» y los demás paneles del móvil, si alguno más se sale.

## 2026-11-04 07:16 · P9 el original que el navegador guardó ya no se rechaza; un original con copia pendiente no es «immutable» · hecho
- Qué: quien entró a un mundo antes de que el servidor hiciera la copia ligera de un .glb (meshopt) tenía el ORIGINAL guardado un año («immutable») bajo la misma url; con la copia hecha el manifiesto trae el sha256 de la copia y la página lo rechazaba («el sha256 no coincide con el del manifiesto») y el objeto no se dibujaba. La página (`apps/plaza/manifiesto.ts`) acepta ahora también los bytes cuyo sha256 es el de la propia url `/a/<sha>.<ext>` (el original es auténtico por construcción; un nivel de detalle no) y los guarda bajo ese sha. El servidor (`activos.ts` + `optimizar-cola.ts`) manda un .glb subido que aún espera su copia con `max-age=300` en vez de `immutable` un año (la cola sabe cuáles están pendientes; con el optimizador apagado o ya probado queda `immutable`).
- Números: 2 pruebas nuevas en `test/manifiesto.test.ts` (página: manifiesto con el sha de la copia + fetch que devuelve el original; servidor: cabecera antes y después de la copia); antes del arreglo fallan las 2, después pasan; unos bytes que no casan con ninguno de los dos, o el modelo en la url de un nivel, siguen rechazados. `test/subidas.test.ts` pasa a `optimizar: false` en su prueba de subida (esperaba `immutable` justo tras subir). `npm test` 2751 en verde. En vivo (mundo v2 local, perfil con los originales guardados, main contra P9): 14 objetos «no se pudo cargar … no coincide» con main, 0 con P9. #300 sobre WebGL2 en v2: 252 → 0 `bindTexture` y con WebGPU 2 212 → 0 `Destroyed texture`; el mundo v3 no tiene cristal con transmisión y no tiene ninguno de los dos avisos ni con main.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `fix/manifest-original-bytes`, local.
- Siguiente: cuando se fusione, mirar en numinia.com si siguen saliendo «no coincide» (los .glb originales de los zips v1, v2 y v3).

## 2026-11-04 09:22 · V1 · cambios sin choques entre PR (fragmentos tipo Changesets) · hecho
- Qué: un PR ya no mueve la versión ni escribe en el diario: deja un fichero propio `.changeset/<rama>.md` (el formato de Changesets: el paquete y el salto arriba, la entrada del diario debajo). El número lo mueve un único PR de versión con `npm run cambios:juntar`, que toma el salto más alto, escribe la versión una vez, pasa las entradas al diario por su hora y borra los fragmentos. Antes todos los PR tocaban las mismas líneas (`package.json`, `package-lock.json`, `docs/RUNLOG.md`, `novedades-datos.ts`) y al entrar uno los demás quedaban en conflicto y la cola de fusión los echaba (hoy, #301–#305). `apps/plaza/novedades-datos.ts` deja de estar en git: se genera del diario y de los fragmentos pendientes.
- Números: `tools/juntar-cambios.mjs` + `tools/lib/cambios.mjs` (lógica pura) nuevos, `test/cambios.test.ts` con 16 pruebas (antes: la herramienta no existía y el fichero no cargaba); seis ramas mezcladas en dos órdenes sin un solo conflicto (ver el PR).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (esta entrada es el propio fragmento; el número no se mueve aquí). Commit: rama `chore/versions-without-collisions`, local.
- Siguiente: rehacer #301–#305 con su fragmento; abrir el primer PR de versión (`chore(release): x.y.z`) cuando haya varios fusionados.

## 2026-11-04 21:36 · P13 evaluación al terminar una misión: tarjeta con tiempo, contadores y puntuación · hecho
- Qué: pieza del motor para aventuras de formación (R-1): una `mision@1` puede llevar `evaluacion` ({ titulo, base, minimo, resta: { contador: peso entero }, tiempo: { referencia_min, resta_por_minuto }, muestra, etiquetas }). Al completarla, el servidor mide el tiempo con SU reloj (aceptada, cierre de cada bloque, hecha; queda en el progreso y sobrevive a reconectar y a reiniciar), calcula la puntuación con cualquier contador por nombre (el que falta vale 0) y la página enseña una tarjeta con la puntuación, el tiempo de toda la misión y el de cada fase y los contadores, con «Cerrar» (o Escape) y «Ver evaluación» en el libro (J); los lectores de pantalla y los agentes reciben lo mismo en un anuncio, y `misiones.evaluacion(id)` / `libro()[i].evaluacion` lo da como datos. Con `fases` ([{ nombre, hasta: <id del paso que la cierra> }], 1–8) la tarjeta enseña el tiempo de toda la misión y el de cada fase con nombre, en vez de una fila por bloque. Nuevo contador `desmarcados_correctos` en los pasos `marca` (desmarcar una cosa que el paso sí pide). Sin `evaluacion` en el mundo, nada cambia: ni el estado, ni los eventos, ni lo que se guarda.
- Números: `test/misiones-evaluacion.test.ts` nuevo (12 pruebas: formato, cálculo puro, filas y etiquetas, tiempos por bloque, guardado y recarga, `desmarcados_correctos`, mundo sin `evaluacion` igual, las fases con nombre, y todo sobre el enchufe real con una segunda pestaña y un reinicio); misiones sube a v12 (v11 es la foto, P10; eventos `evaluacion`, `evaluacionFila`, `abrirEvaluacion`). Queda fuera el informe para el instructor.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/mission-evaluation`.
- Siguiente: el informe para el instructor (la misma tarjeta de todos los alumnos) y escribir `evaluacion` en la inspección de la escena del crimen.

## 2026-11-04 21:40 · P10 paso de misión `foto`: cuenta la foto que saca el jugador con la cámara del motor · hecho
- Qué: pieza del motor para aventuras de formación (R-1): un paso `foto` (`objetivo` = esfera del rincón, `distancia` opcional) se cumple cuando el jugador saca una foto con la cámara de fotos de siempre y el centro del objetivo sale en el encuadre (fov y aspecto reales), a la distancia pedida y sin pared en medio. Decide el servidor a partir de la pose de la cámara: pose lejos del jugador, rechazada; como mucho una foto por segundo. Una foto cumple como mucho un paso por misión, el objetivo más cercano; una foto que no cumple ninguno suma `fotos_erroneas` a la misión (en el progreso y en `libro()[i].cuenta`). Entrar en una zona no hace nada y el paso no pone baliza ni flecha.
- Números: `test/misiones-foto.test.ts` nuevo (9 pruebas: geometría del encuadre, formato bueno y malo, máquina, enchufe real con y sin pared); misiones sube a v11 (intento `foto`, `fotos` en el evento `mision`). Sin pasos `foto` el formato, el estado, los eventos y lo guardado no cambian. La cámara de fotos en móvil: los chips de filtro del visor miden 44 px de alto en táctil (eran 34); en escritorio, igual. Para no pasar el tope de la primera carga, lo que el paso `foto` necesita en la página viaja con el trozo de la cámara, y la subida de la foto como portada del mundo (antes en `main.ts`) también se pide al pulsarla (`test/foto-tactil.test.ts`, `test/foto-portada.test.ts`).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/photo-step`.
- Siguiente: probar la aventura de la escena del crimen con sus tres fotos como pasos `foto` (cadáver, ventana, puerta de entrada).

## 2026-11-04 21:40 · P16 · las personas hacen una ronda por la casa, con paradas · hecho
- Qué: una persona puede andar por una ronda de 2 a 8 puntos según la fase del jugador, parándose en cada uno el tiempo que diga el autor, con su clip de caminar; al hablar con ella se para y le mira, y al despedirse sigue por donde iba. Se activa con `"ronda"` dentro de una entrada de `posiciones` del `pnj@1`; sin él, todo igual.
- Números: `test/pnj-ronda.test.ts` 12 pruebas (cuenta pura, formato, servidor y página); el cálculo de 20 personas cuesta ~1 µs por cuadro.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/pnj-patrol`.
- Siguiente: fotografiar la ronda de la Cabo en el mundo v3 con la GPU.

## 2026-11-04 21:44 · interaccion · Aviso «E: …» destacado, de lo que se mira y solo de cerca · hecho
- Qué: el aviso de interacción («E: hablar con…») sale ahora en ámbar con la tecla dibujada y letra mayor, centrado sobre la barra de botones; entre las cosas al alcance ofrece la que se mira (la más cercana si ninguna está delante), la marca con un aro que no la tapa (a los pies si es una persona, del tamaño de la cosa y centrado en su modelo si es un objeto) y se va al salir del radio. Además, un mundo puede ocultar los botones «Recoger» y «Soltar» del jugador con `interfaz.ocultar: ["recoger-soltar"]`, y el botón «…» del móvil ya no anuncia, para el lector de pantalla, los gestos que el mundo ocultó.
- Números: elección pura en `apps/plaza/interactuar-mirada.ts` (15 pruebas en `test/interactuar-mirada.test.ts`); aro: una malla, creada al ofrecer la primera cosa, 0 cuadros extra en reposo; contraste 9,01:1; navegador con GPU en el mundo v3 con radios 1,1 m / 1,8 m.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `feat/interact-prompt`.
- Siguiente: ninguno; la lógica de mandos de VR no cambia.

## 2026-11-05 09:30 · mundo-hermes · Rótulos del espejo sin solapes ni cortes (M10) · hecho
- Qué: las placas planas sobre las cosas del espejo se deslizan hacia dentro de la pantalla (ya no se cortan en los bordes), no suben por encima del borde superior (si no caben, se ocultan), nunca tapan su propia figura y no parpadean entre fotogramas (histéresis: la que se vio antes cuenta como algo más cercana). Además, si el puerto del enlace local (8791 por defecto) está ocupado, el motor lo dice en una línea clara y sigue sin enlace, en lugar de caerse con un error sin capturar. Sin espejo nada cambia.
- Números: ver la descripción del PR.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: rama `hermes/rotulos`.
- Siguiente: los rótulos que quedan bajo los paneles de la interfaz y los que tapan figuras de otras filas.

## 2026-11-05 14:00 · mundo-hermes · Pieza espejo y enlace local · hecho
- Qué: `MOTOR_PLANTILLA` (el mundo nuevo nace de la plantilla que se elija; por defecto `taller`) y la plantilla cerrada `hermes`; la pieza `espejo` (`entorno/espejo.json`, `numinia-engine/espejo@1`): cosas de fuera puestas en el mundo con ficha y lugar, interruptores por función, `usar` y `pedir` (solo una persona identificada que dirige o manda, cerca, verbo permitido, ritmo), petición hacia fuera y respuesta o caducidad a los 30 s; y el enlace local WebSocket en 127.0.0.1 con reto HMAC, rechazo de `Origin`, 16 KB y ritmo por conexión, y `hola.funciones`.
- Números: 2860 pruebas en verde, 0 mal; huella 7e630965 intacta; sin `espejo.json` el estado compartido y la simulación salen igual que sin la pieza; el enlace no abre ningún puerto sin espejo.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: rama `hermes/mundo-hermes` (local, sin PR).
- Siguiente: el adaptador del plugin (carril P) y la vista de las zonas (dibujo plano en blanco y negro).

## 2026-11-05 15:00 · mundo-hermes · Mundo plano y táctil de Hermes · hecho
- Qué: la plantilla `hermes` trae su planta (`entorno/espejo.json`: umbral con el panel de interruptores, reloj, sesiones y plaza; solo `salud` nace encendida) y un suelo negro; lo que llega de fuera sin posición se coloca solo en la cuadrícula de su zona (4 m, desde el centro) y la fuente no puede quitar ni cambiar el panel; el cliente dibuja cada cosa como una forma plana en blanco y negro hecha por código (reloj, cubo, losa con una lámpara por interruptor, borde de zona discontinuo si la función está apagada), con su rótulo en castellano; mirar una cosa (E o tocar) abre su ficha con un botón por verbo y confirmación en dos pasos; `/status` cuenta a la página las zonas y los interruptores. Arreglo: el servidor no abría el enlace local porque buscaba la pieza antes de que arrancara.
- Números: 2865 pruebas en verde, 0 mal; página 628.1 kB gz · 530.4 kB br (tope 536); formas planas en un trozo aparte que solo se baja con la primera cosa; huella de los mundos sin espejo intacta.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: rama `hermes/mundo-hermes` (local, sin PR).
- Siguiente: el adaptador del plugin con `pedir` real (carril P) y el dibujo definitivo de la planta (el responsable).

## 2026-11-05 17:00 · mundo-hermes · Palancas, carteles, tema y agentes · hecho
- Qué: las lámparas del panel del umbral son mandos (`encender`: quien dirige o manda, persona identificada, cambia `funciones.<nombre>` en `espejo.json` con el fichero entero validado y escritura atómica, se aplica sin reiniciar, quita las cosas de la función apagada y avisa a la fuente con la trama `funciones`); botón «Ir a <zona>» en la ficha del panel con la pieza de teletransporte de siempre; `tema: black-and-white` en `entorno.json` (solo la plantilla `hermes`) viste la página y el minimapa de blanco y negro; formas planas y fichas para `perfil` (figura con lámpara) y `uso` (medidor; coste siempre «estimado», caché aparte).
- Números: ver el registro de puertas de esta rama (pruebas, tipos sin errores nuevos, página dentro del tope); sin `espejo.json` el estado y la huella salen igual.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: rama `hermes/mundo-hermes` (local, sin PR).
- Siguiente: zonas `perfil`/`uso` en la plantilla; el verbo `perfil.activar`.

## 2026-11-05 18:30 · mundo-hermes · Pulido del motor y pruebas con navegador (M4) · hecho
- Qué: la plantilla `hermes` trae las zonas `perfil` (Z6, la torre de control) y `uso` (Z2, la sala de máquinas) con sus interruptores apagados; la ficha cabe en cualquier pantalla desde 360×640 (dos columnas, desplazamiento propio, nunca sobre la barra de acciones); los rótulos del espejo son placas negras con contorno blanco que se apartan de su figura y se apilan por distancia; el tema blanco y negro cubre todo el HUD con un solo acento; `npm run test:e2e` prueba el mundo con un navegador de verdad.
- Números: ver el registro de esta historia en el chat de Ursa (pruebas, tipos, e2e); mundos sin espejo y sin `tema` intactos.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: rama `hermes/mundo-hermes` (local, sin PR).
- Siguiente: el verbo `perfil.activar`; el dibujo definitivo de la planta (el responsable).

## 2026-11-05 19:00 · mundo-hermes · Un lote con una zona desconocida ya no se rechaza entero · hecho
- Qué: `lote` deja fuera las cosas cuya zona no existe (o no admite su tipo), acepta el resto y lo cuenta (`descartadas` en la costura; trama `ack` por el enlace solo si algo quedó fuera); la forma, el tamaño, los repetidos y las cosas del mundo siguen siendo todo o nada; `hola.zonas` no cambia.
- Números: ver el registro de esta historia (espejo-servidor y espejo-enlace en verde).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: rama `hermes/mundo-hermes` (local, sin PR).
- Siguiente: que el plugin lea el `ack` y lo muestre.

## 2026-11-05 22:00 · mundo-hermes · Pulido del motor, segunda vuelta (M5) · hecho
- Qué: los botones de zona dicen «Ir al umbral» y «Ir a la torre de control»; cada función tiene su etiqueta con artículo («Apagar el gasto», «Encender los agentes») y el subtítulo del panel las usa; las placas planas miden 90–220 px en pantalla, se desvanecen de 32 a 40 m y no se dibujan más lejos; en el tema blanco y negro la barra de acciones y el aviso de la casa se esconden mientras hay una ficha abierta (en 360×640 se ven 5 filas de botones, antes 2) y la barra ya no corta «Soltar» a 1280×720; `tools/identidad-sin-espejo.mjs` compara dos copias del motor con un mundo sin espejo ni tema (semilla, `/status`, lo que la página pide).
- Números: ver el registro de esta historia (pruebas, tipos 291/300, e2e 12 en verde); mundos sin espejo y sin tema: carpeta sembrada y `/status` idénticos a origin/main, huella f455ffc1 igual.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: rama `hermes/mundo-hermes` (local, sin PR).
- Siguiente: el verbo `perfil.activar`; el dibujo definitivo de la planta (el responsable).
## 2026-11-05 · mundo-hermes · Documentos, habilidades, tablero y guía (M6) · hecho
- Qué: cuatro funciones nuevas, apagadas de fábrica y con su interruptor: `documentos` (estantes en Z1 «La biblioteca»; «Abrir» pone una capa a pantalla completa con un `<iframe>` sandbox sobre una página cuyo origen está en `documentos.origenes`, comprobado en el servidor y otra vez en la página; si no responde en 6 s dice cómo arrancar el visor), `habilidades` (tablillas con lámpara en filas por grupo en Z4 «El taller»; la ficha corta la descripción a 140 caracteres), `kanban` (tablero de tres columnas dibujado por código en Z9, solo lectura) y `guia` (silueta blanca que acompaña a 3 m y dice una frase corta de «usted» al entrar en una zona o tocar una cosa; botón «Ir con la guía»). Cambio de nombres sin efecto aún: `skills`→`habilidades`, `biblioteca`→`documentos`.
- Números: ver el registro de esta historia (pruebas 2929, tipos 291/300, e2e con las pruebas M6, página 632.6 kB gz · 534.4 kB br de 536); mundos sin espejo y sin tema idénticos a origin/main (`tools/identidad-sin-espejo.mjs`), huella f455ffc1 igual; los trozos `formas-extra`, `documento` y `guia` solo se bajan cuando aparece la cosa.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: rama `hermes/mundo-hermes` (local, sin PR).
- Siguiente: que el plugin publique `documento`, `habilidad` y `tablero` (contrato en `docs/EXTENDER.md`); el cuerpo VRM de la guía.

## 2026-11-05 · mundo-hermes · Modo embed: el mundo dentro de Hermes Desktop (M7) · hecho
- Qué: con `embed.activa: true` en `espejo.json` el mundo corre bien en un marco aislado sin `allow-same-origin` (origen opaco): almacén seguro que cae a memoria solo si el navegador lo bloquea, CORS `*` en los ficheros de la página y `POST /espejo/embed` solo con el modo encendido, desde esta máquina y con una credencial `e1.` firmada con la clave del enlace (`Origin: null` nunca basta); un puente `postMessage` (trozo perezoso `espejo-embed`, solo si la página está enmarcada y trae `?embed=1` y la credencial en el fragmento) que lleva `snapshot`/`event`/`funciones` del padre a la misma tubería del enlace local y las `peticion` del mundo al padre; el dueño local queda marcado en `quien`. Contrato en `docs/EXTENDER.md` («Embed (v1)»).
- Números: ver el registro de esta historia (pruebas, tipos 291/300, e2e con 7 pruebas de embed, página dentro del tope); mundos sin embed idénticos (`tools/identidad-sin-espejo.mjs`).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: rama `hermes/mundo-hermes` (local, sin PR).
- Siguiente: que el plugin publique por `postMessage` (carril P) con la credencial en el fragmento.

## 2026-11-05 14:07 · licencias · REUSE verde, CODEOWNERS y TRADEMARKS · hecho
- Qué: el repositorio declara ahora la licencia de cada fichero: `LICENSES/` con los textos (AGPL-3.0-only, CC0-1.0, CC-BY-4.0, MIT, OFL-1.1 y la reserva de Numen), `REUSE.toml` por rutas (código AGPL-3.0-only, documentación CC-BY-4.0, activos CC0 de su fuente, tipografías Geist y Bebas Neue en OFL-1.1, Phosphor y Bruno Simon/three.js en MIT dentro de `iconos.ts` y `follaje.ts`), `CODEOWNERS` con @PabloFMM y `TRADEMARKS.md`. La sección de licencia del README coincide. Sin cambios de código.
- Números: `reuse lint` antes: 7 de 1595 ficheros con información, no conforme; después: 1598/1598, conforme con REUSE 3.3. Sin puertas que correr: no toca código.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `chore/reuse-codeowners-trademarks`.
- Siguiente: un trabajo de CI con `reuse lint` (necesita la puerta de `.github/workflows/`).

## 2026-11-05 23:00 · mundo-hermes · Endurecer el origen del modo embed (M9) · hecho
- Qué: con `embed.activa: true` el WebSocket solo admite `Origin` ausente, `null` o el del propio mundo (otro: 403) y `/status` solo lleva CORS `*` para esos mismos (una auditoría externa de #307 vio que cualquier página del navegador podía conectar al mundo local como invitado y leer sus zonas); `MOTOR_SALIR_SI_STDIN_CIERRA=1` hace que el motor salga (cierre limpio, código 0) cuando se cierra su entrada estándar, para que Hermes no lo deje huérfano. Con embed apagado o sin `espejo.json` nada cambia. Contrato en `docs/EXTENDER.md` («Embed (v1)»).
- Números: ver la descripción del PR (pruebas nuevas, puertas, e2e, página, identidad sin espejo).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: rama `hermes/endurecer-origen`.
- Siguiente: el plugin arranca el motor con la tubería y la variable.

## 2026-11-06 06:30 · sucesos · «Suceso» piece: a world event that announces itself, advances alone and rewards everyone (Y48, slice 1) · hecho
- Qué: `features/sucesos` (the server decides, R-1). A world declares its events in `sucesos.json` (`numinia-engine/sucesos@1`): each is announced to whoever is near (voice + bell, no «!» and no quest to accept), advances by itself even with nobody there, every person in its zone speeds it up (integers: `ayuda` % per person up to `ayudaMax`), it has no failure, and when it ends EVERY participant gets the whole reward and the result chains another event by a weighted draw from the engine's integer RNG (mulberry32, fixed seed). Verbs `mirar` and `lanzar` (who directs) and the chat order `/evento <id> [lanzar]`; the event card carries `interact`; taking part is standing in the zone (no gesture). Server-only events `otorga` and `cadena` for inventory/cable. Without the file the piece does nothing. Not to be confused with the facts book `evento@1` (`packages/server/src/eventos.ts`).
- Números: `test/sucesos.test.ts` 12 tests (file reader, integer pace, weighted draw, an event with nobody there, whole reward to two and none to the far one, same seed = same chain, mirar/lanzar, chat, conMundo). Simulation fingerprint unchanged (f455ffc1). `npm run gates`: types, layers, determinism, bandwidth and plaza green; the page-weight gate and its test were already red on origin/main (536277 B br > 536000) with identical numbers before and after this change.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `motor-web-3d/t_68c0064f-jugador-y-gm-pieza-evento-de-mundo-que-s`.
- Siguiente: Entorno switch, panel and e2e, persistence and repetition (rows Y48b–Y48d of `docs/BACKLOG.md`).

## 2026-11-06 06:45 · espacios · «Espacio» piece: an own private corner with guests and placement by rules (Y50 + Y51, slice 1) · hecho
- Qué: `features/espacios` (the server decides, R-1). A world declares its spaces in `espacios.json` (`numinia-engine/espacios@1`). The game master (who directs or rules) assigns a space to one person and frees it; the space is private by default (strangers are put back outside its edge once a second, with the reason), the owner names it, invites and removes guests (up to 12) and places things; the server checks each placement in integer centimetres (floor or a supporter with room under the spot, only on what the type allows, inside the radius, no overlap, cap of objects) and refuses removing a thing with another resting on it. Names (space, owner, guests) are bounded untrusted text for the `<material>` block. Verbs `asignar`, `liberar`, `nombrar`, `invitar`, `quitar`, `entrar`, `colocar`, `retirar`, `mirar`; chat `/espacio`; owner, guests, name and things persist in the feature store. New limits in `limits.json`: `space_objects_max` 40 and `space_guests_max` 12. The page carries no client part (the catalog is enough; first-load size unchanged). Without the file the piece does nothing.
- Números: `test/espacios.test.ts` 13 tests (file reader, placement rules, removal rule, a scripted placement run twice with the same result, assign/free, privacy sweep, names, chat, caps 41st object / 13th guest, conMundo). Simulation fingerprint untouched (no sim change).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `motor-web-3d/t_6f5fcaf6-jugador-y-gm-pieza-espacio-propio-privad`.
- Siguiente: lazy panel that imports `features/espacios/client.ts`, Entorno switch and e2e (Y50b); boundary and placed things drawn (Y50c); open/closed toggle (Y50d).

## 2026-11-06 07:20 · game · Derribado: falling is not dying, lifting a companion and reappearing without loss (Y45+Y46+Y47) · hecho
- Qué: new `derribado` piece (slice 1, server only). If the world has `entorno/derribado.json`, whoever falls in a fight is downed: held still, losing nothing, with `pedirAyuda`, `rendirse` or waiting for a companion to lift them (`levantar`, «E» beside them or by verb, no item, no cost). If nobody comes, after 30 s they return to the reappearance spot the world declares. `lucha`'s `jugadorCaido` event now says `quien`. Without the file nothing changes.
- Números: `test/derribado.test.ts` 7 tests green (same seed, same result and same hash).
- Consumo: not measured · Sonnet 5.5.
- Cambio: minor. Commit: branch `motor-web-3d/t_c9331c8a-jugador-y-gm-estado-derribado-levantar-a`.
- Siguiente: Y45b (action-bar buttons, Entorno switch, join the PVP fall).

## 2026-11-07 03:38 · idiomas · The Taller is public: English by default, Spanish as a translation file, CC0 licence · hecho
- Qué: R-1 first slice, `packages/server/src/idiomas.ts`: a world's words are English; a translation is a file `aventura/idiomas/<lang>.<folder>.<file>` and the world's language is `idioma` in `ficha.json` (default `en`). The adventure reader, the sheet and the note for AIs read the translation, falling back to English; the settings panel keeps the translated name in step; `tools/aventura.ts` checks that a translation differs only in words. The Taller, visible name now «Learn to Build» (internal id `taller`; sheet carries `version` 1.0.0, creator Numen Games, owner pending) (sheet, Lumen, 11 missions, LEEME-IA, sample cable) is now English with the Spanish text in `idiomas/es.*`. Licence file `aventura/LICENSE.md` (CC0-1.0 except the logo/marks, see TRADEMARKS.md), `REUSE.toml` annotation for `plantillas/taller/**`, world sheet `docs/FICHA-MUNDO-TALLER.md`. The engine licence is untouched.
- Números: `test/idiomas.test.ts` 3 tests; `node tools/aventura.ts plantillas/taller/aventura` passes. The browser run (`tools/e2e-piernas/mundo-nuevo-taller.mjs`) was edited for the new names and NOT run.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `motor-web-3d/t_59476c84-taller-p-blico-misiones-jugables-en-ingl`.
- Siguiente: one language per player; `entorno/` and page buttons in English; Oráculo signature (PRO-018).

## 2026-11-07 04:50 · franjas · Time-of-day piece: the world announces dawn, day, dusk and night (Y37) · hecho
- Qué: `features/franjas` (the server decides, R-1). It reads the zone's clock from `entorno` (read only) and turns it into one of four bands with whole numbers; the hours each band starts are data (`franjas.json`, `numinia-engine/franjas@1`, house 5 / 7 / 18 / 20) and a wrong set says its path and how to fix it. Each change is announced once (text + sound, importance 1) while the day cycle runs; never at start-up, on arrival or without a cycle. One state entry `zona` and a card «Time of day»; the verb `consultar` answers only the asker (agents and the catalog; `features/franjas/client.ts` has the page API and the «Time of day» button but is not in the first-load bundle, which has 83 B of room, like `sucesos`). Texts in English by default with a Spanish translation block. Other features hook on with `api.listen("franjas", "franja")` and `api.estadoDe("franjas")` (a test feature does it without touching entorno). Simulation fingerprint unchanged.
- Números: `test/franjas.test.ts` 12 tests (480 steps with no gap or overlap, a whole 2-minute day with one notice per change, midnight, no cycle, silent and Spanish worlds, `consultar`, a hooking feature).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Siguiente: a world's own `franjas.json`, per-preset hours, one sound per band (Y30), Y38 and Y39 on top.

## 2026-11-07 06:00 · frases · Fixed phrases: a closed list of 20 with stable ids, read in each person's language (Y29) · hecho
- Qué: `features/frases` (the server decides, R-1). `frases.json` (`numinia-engine/frases@1`): 20 phrases in 4 groups with a stable id and text in en (default) and es. Verb `frase` {id}: the server checks the id, applies the pace of the near chat (1/s, burst 3, with the reason when too fast) and tells whoever is within 20 m THE ID, never text. Each page translates when it paints (bubble with « … » marks over the speaker, a line for screen readers); changing language redraws what is on screen without resending. The list is shared state, so agents read it as cards. Page: panel «Phrases» (key Backquote, top-bar button, buttons of at least 44 px, focus in and back). The page's start bundle only holds a light door (`client.ts`); the logic loads when first needed.
- Números: `test/frases.test.ts` 11 tests (list, pinned ids in `test/frases-ids.json`, reader, language, near/far, repaint, unknown id, pace, cards, light door, accessibility). Simulation fingerprint unchanged (f455ffc1).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `motor-web-3d/t_aceb31db-ola-1-y29-frases-fijas-jugador-y-maestro`.
- Siguiente: VR selection of a phrase (the HTML panel is not drawn in VR; the `frase` verb and the bubble are).
- Límite: `first_load_br_bytes` 536.000 → 537.000 in `limits.json` (measured 536.408 B with the light door; the panel's CSS already moved to a lazy chunk). Flagged for review.

## 2026-11-07 09:00 · MIS-292 · cada versión del motor publica su número y sus novedades · hecho
- Qué: `imagen.json` de cada release lleva ahora `version` (la versión semántica que sale de los fragmentos pendientes, o la de `package.json`) y la release adjunta `novedades.json` (tipo + texto por cambio desde la release anterior), para que numinia.com muestre «0.106.0» y lo que trae. Los campos antiguos de `imagen.json` no se tocan.
- Números: `test/novedades-release.test.ts` nuevo (4 pruebas). `.github/workflows/publicar-motor.yml` no cambia: ya llama a `tools/publicar-version.sh`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `motor-web-3d/t_5f08b0e4`.
- Siguiente: tras fusionar y publicarse, comprobar los dos `curl` de MIS-292.

## 2026-11-10 07:55 · documentación · EXTENDER.md en un fichero por pieza y llms.txt más corto · hecho
- Qué: la receta de funciones se reparte en un fichero por pieza (`docs/extender/`) y `llms.txt` deja una frase por paquete, para que los PR dejen de chocar en esos dos ficheros.
- Números: `docs/EXTENDER.md` pasa de 2464 líneas / 279 KB a 135 líneas / 8,8 KB (receta + índice); 40 secciones movidas línea por línea a `docs/extender/<pieza>.md` (2092 líneas no vacías, conjunto idéntico); 8 viñetas de paquete de `llms.txt` acortadas (la de `server` pasa de 4003 a 235 caracteres) y sus datos extra pasan a «Details moved from llms.txt» en cada README.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `docs/split-extender-llms`.
- Siguiente: que una pieza nueva documente en su fichero y añada una línea al índice (regla en CONTRIBUTING.md y AGENTS.md).

## 2026-11-07 04:20 · plantillas · Art Gallery: the former Galeria Stoa as a public CC0 template · hecho
- Qué: new template `plantillas/art-gallery` (chosen with `MOTOR_PLANTILLA=art-gallery`): the built stoa with its 21 holes (`datos/`, 30 files by sha256), the curator, the critic, Lia, Pau, Nora, three visitors, three missions, five postcards, three scenes. Every word is English, the 22 signs and object names too; the Spanish translation sits in `aventura/idiomas/es.*`. English sheet and note for AIs, semantic `version`, creator Numen Games, owner pending, CC0 licence file (marks excluded, none shipped), `REUSE.toml` annotation, world sheet `docs/FICHA-MUNDO-ART-GALLERY.md`. `sembrar` also copies a template's `datos/` when it has one (additive; the other templates have none). The huecos (U12) were already in `main`: no separate PR.
- Números: `test/mundo-nuevo-art-gallery.test.ts` (8 tests, real server included); `node tools/aventura.ts plantillas/art-gallery/aventura` passes.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `motor-web-3d/t_6e535c94-art-gallery-p-blico-nombre-textos-en-ing`.
- Siguiente: people still show as robots in game photos (documented in the sheet); play the Spanish files once the language mechanism (R-1) is merged; the Oraculo signature.

## 2026-11-07 05:30 · plantillas · Tabletop RPG Room: the former tholos as a public CC0 template (1.0.0) · hecho
- Qué: new template `plantillas/tabletop-rpg-room` (chosen with `MOTOR_PLANTILLA=tabletop-rpg-room`): the built tholos with the table and the hole for the director's map (`datos/`, 3 files by sha256), Senet, two missions, two things, six scenes, and an `entorno/` that switches on seats, director's staff, voice bubble and dice tower and keeps the house pond, target, creature and Hall of Ancestors out. Every word is English (object names, sign-free: the sample map was redrawn in English, the glb materials renamed); the Spanish translation sits in `aventura/idiomas/es.*`. English sheet and note for AIs, semantic `version` 1.0.0, creator Numen Games, owner pending, CC0 licence file (marks excluded, none shipped), `REUSE.toml` annotation, world sheet `docs/FICHA-MUNDO-TABLETOP-RPG-ROOM.md`. `sembrar` copies a template's `datos/` (same two lines as the Art Gallery PR). Seats, staff, voice bubble and dice were already in `main` (`features/asiento`, `baculo`, `burbujas`, `dados`): no separate PR.
- Números: `test/mundo-nuevo-tabletop-rpg-room.test.ts` (9 tests, real server included); `node tools/aventura.ts plantillas/tabletop-rpg-room/aventura` passes.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `feat/tabletop-rpg-room-template`; git tag `tabletop-rpg-room-v1.0.0` after the merge.
- Siguiente: play the Spanish files once the language mechanism (R-1) is merged; the Oraculo signature; the history scan (PUB-001..005).

## 2026-11-07 06:00 · game · Weighty blow: hit pause, flash and thud, with a «Reduce motion» switch (Y25) · hecho
- Qué: a blow you land now has weight on your page. The picture holds 3 frames (hit pause, only the page's draw; the ticks and the server are untouched), the creature flashes for 100 ms (never the whole screen, at most 3 flashes per second) and a low thud plays. Only your own blow pauses; no pause in VR/AR. The engine setting «Reducir movimiento» (`accesibilidad.menosMovimiento`, default from the system's prefers-reduced-motion, live) turns off pause and flash; the «−N» text, the announcement and the sound always stay. New optional view hooks `movimientoReducido()` and `pausa(frames)` (L5 will read the same switch). Piece: `features/lucha/peso.ts`; recipe in `docs/EXTENDER.md` (Lucha).
- Números: `test/lucha-peso.test.ts` 8 tests green; fingerprint, wire format and `sim` untouched.
- Consumo: not measured · Sonnet 5.5.
- Cambio: minor. Commit: branch `motor-web-3d/t_2cf6aed3-ola-1-y25-golpe-con-peso-jugador-y-maest`.
- Siguiente: L5 (camera shake and vignette) inherits the switch; Y26 (local acknowledgement) goes after this.

## 2026-11-10 09:00 · cli · `check` and `replay` commands (M23, first slice) · hecho
- Qué: `npm run check -- <folder>` validates a folder: every .json parses, `numinia-engine/<name>@<n>` manifests name files that exist with the sha256 they state, and every binary asset has an acceptable licence (CC0, CC-BY or propia) from a manifest entry, a LICENCIAS.md or a REUSE.toml annotation; exit 1 and one line per problem. `npm run replay -- <recording.json>` (or `--reference [--ticks N] [--write file]`) replays a recording of inputs and checks the fingerprint (`--expect`, or the file's own), naming the first bad tick. Format `numinia-engine/recording@1`.
- Números: `test/cli-check-replay.test.ts`; `--reference` gives 7e630965, the pinned reference fingerprint; `check activos` passes on the repo.
- Cambio: minor.
- Siguiente: `shot` and `diff-shot` (need a headless browser; M25 uses them).

## 2026-11-10 10:00 · docs · J16: recipe for writing adventures with an LLM, tested · hecho
- Qué: `docs/extender/aventuras-con-llm.md`: the brief to give a model, the check-and-paste-back loop around `node tools/aventura.ts`, a worked example («The lighthouse lamp»: ficha, one quest of three steps, one person, one thing) and what a person must still review (the checker does not know the terrain or the tone).
- Números: `test/aventuras-con-llm.test.ts` (4 tests) reads the example's files from the page itself, checks they pass `tools/aventura.ts`, that the page's typical mistake fails with the file and path, and plays the quest to the end over the real plug.
- Siguiente: the e2e in a browser of the same adventure (the BACKLOG «hecho cuando» says e2e; this slice proves it headless over the plug); rewards that are objects, secuencias and AI inhabitants in the brief.

## 2026-11-10 12:00 · game · Lucha L2: the player's Estado rungs slow the person on the server · hecho
- Qué: Confundido walks at 3/4 speed and Colapsado at 1/2 (the server freezes the person one tick in 4 / in 2); Desestabilizado is the warning rung and Aletargado holds still then returns to the safe spot (already there). No hit points, server side only, no client code.
- Cambio: minor.
- Siguiente: a real speed factor in the sim (the slowed person's own prediction rubber-bands lightly); creature blows climbing the ladder.

## 2026-11-10 13:58 · avatars · Avatars read a GLB collision floor as ground (no more «flying» on an island) · hecho
- Qué: in a world whose floor is only a collision GLB (`colision: "malla"` things, no `naturaleza.json` hills) avatars no longer play the jump/fall clip all the time. The page's ground for avatars (`ClientSession.sueloTerreno()`) was only set when a terrain existed, so «in the air» was measured against the flat plaza; it now also comes from the GLB mesh. Seen live on an island at 19 m.
- Números: `test/avatar-suelo-glb.test.ts` 3 tests (the first fails before the fix, all pass after); sim, wire format and fingerprint untouched.
- Consumo: not measured · Sonnet 5.5.
- Cambio: patch. Commit: branch `fix/avatar-ground-from-glb-mesh`.
- Siguiente: with terrain and a GLB mesh together the avatar ground still reads the terrain alone; unify if a world needs both.

## 2026-11-10 14:20 · limits · First-load cap 537 → 560 kB (brotli) · hecho
- Qué: `first_load_br_bytes` in `limits.json` goes from 537.000 to 560.000 bytes. Main measures 536.4 kB, so any change to the page failed `npm run tamano` by a hair. Asked by the owner (2026-11-10). No code changes.
- Números: `node tools/tamano.mjs` and `test/tamano-primera-carga.test.ts` read the cap from `limits.json`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch.

## 2026-11-10 15:00 · feature · Flash limiter (V7, first slice) · hecho
- Qué: `packages/feature/src/destellos.ts`, a pure sliding-window limiter (≤ 3 flash starts per second, WCAG 2.3.1; a caller may be stricter, never looser). The Y25 hit flash in `features/lucha/peso.ts` now asks it instead of its own copy. Not in the client first-load path.
- Falta de V7: modo sentado, `prefers-reduced-motion`/`prefers-contrast` antes del primer cuadro, e2e con `reducedMotion: 'reduce'`, other effects (despertar column, H8 particles) asking the shared limiter.
- Cambio: minor.

## 2026-11-10 21:45 · test · Seeded fuzz of every network decoder (D3) · hecho
- Qué: `test/decodificadores-fuzz.test.ts` feeds noise, bit-flipped, truncated, extended and offset-view bytes to the 20 wire decoders (core messages, voice, feature catalog/message/state, `readFields`) and the upload checkers (`comprobarGlb/Trazo/Fichero`, `medidasImagen`). Each must not throw, stay under 250 ms and stay within its size cap. No engine code changes.
- Números: fixed seed, 400 cases per decoder; the file runs in about 0.3 s.
- Cambio: patch.

## 2026-11-11 13:04 · plaza · E responde a la primera opción de una conversación · hecho
- Qué: con la caja de conversación abierta, E elige la primera respuesta (Continuar / Aceptar); la primera respuesta se rotula «E.». La misma pulsación que abre la conversación no responde (la caja se abre con la respuesta del servidor, en otro turno).
- Números: `test/dialogo-e.test.ts` 2 pruebas con la aventura de ejemplo y las dos piezas de página; la primera falla sin el cambio.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `feat/plaza-dialogue-e-first-option`.
- Siguiente: VR y móvil sin comprobar.

## 2026-11-11 13:04 · asiento · Sentado se queda sentado y sin rótulo en muebles del mundo · hecho
- Qué: el movimiento de sentarse lleva `sujeto`: la política de avatares ya no levanta al avatar al final del deslizamiento; un asiento con `dibujo: false` no pone rótulo sobre quien se sienta; `SITIOS_MAX` pasa de 24 a 64 (una sala tiene 34 sillas).
- Números: `test/asiento.test.ts` 17 pruebas (+3); sin cambios en la simulación ni en la huella.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `fix/asiento-stays-seated-no-sign`.
- Siguiente: ninguno conocido.

## 2026-11-11 13:04 · aparato · Solo un puntero grueso hace móvil a un aparato · hecho
- Qué: la clase móvil de potencia (`isMobileClass`, `decidirAparato`) depende solo del puntero grueso; `navigator.deviceMemory` (los navegadores lo recortan a 2-4 GB) ya no convierte un PC en móvil (sin antialias, sombras recortadas). `nivelDe` solo manda a la nivel D por memoria baja si el aparato es móvil.
- Números: `test/aparato.test.ts` 14 pruebas, `test/power.test.ts` +2 (fallan antes del arreglo).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `fix/client-mobile-class-pointer-only`.
- Siguiente: `capacidades.ts` `esMovil` aún cuenta la memoria (la página lo pisa con el valor de power); alinearlo si hace falta.

## 2026-11-11 13:04 · render · El aro de una persona se oculta tras tu propio cuerpo · hecho
- Qué: el aro de una persona (en el suelo) se prueba contra la profundidad, así que el cuerpo del jugador delante lo tapa; el aro de una cosa sigue viéndose a través.
- Números: `test/interactuar-mirada.test.ts` 18 pruebas (+1, falla antes del arreglo).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `fix/render-talk-ring-depth-tested`.
- Siguiente: ninguno conocido.

## 2026-11-11 13:04 · colision · Un triángulo inclinado ya no bloquea el aire de su caja · hecho
- Qué: un triángulo de pared muy inclinado (la tela de una tienda, 25 m de alto) ya no frena a quien camina por el aire de su AABB: tras el filtro por caja, `blockedMesh` pregunta a `triCrossesBox` (test de ejes separadores, float64 exacto en múltiplos de 1/64 m) si el triángulo cruza de verdad el cuerpo. Visto en vivo: no se podía entrar en una isla.
- Números: `test/tri-cruza-caja.test.ts` 4 pruebas (la de simulación falla antes del arreglo); huella de referencia y formato de la simulación sin cambios (la referencia no usa malla).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `fix/sim-steep-triangle-sat`.
- Siguiente: si algún mundo tiene paredes inclinadas que antes frenaban de más y ahora dejan pasar, revisar su colisión.

## 2026-11-11 14:15 · entorno · A world can have no ground: sky above and below (`suelo: "ninguno"`) · hecho
- Qué: `entorno.json` accepts `suelo: { tipo: "ninguno" }` (flat field `suelo`, value `ninguno`, next to `hierba`, `tierra`, `arena`, `roca`, `nieve`, `liso`). The ground plane and grid are not drawn, the sky (atmosphere, gradient, colour, equirect image/HDR) is mirrored under the horizon so looking down shows sky, not a cut, the top-down map keeps a plain background, and the simulation has no flat floor at y = 0 (the world's own platforms/GLB mesh are the floor); falling ends in the existing `sueloMinimo`/`vuelta` void (100 m down when the world gives none). Server and page agree and follow the Entorno panel live.
- Números: `test/sin-suelo.test.ts` 6 tests; reference fingerprint unchanged; a world without the key is untouched (ground present, `piso` 0).
- Consumo: not measured · Sonnet 5.5.
- Cambio: minor. Commit: branch `feat/entorno-no-ground`.
- Siguiente: a sea or void colour under the islands is not a setting yet.

## 2026-11-11 15:00 · game · M18 trozo 3: a shared screen is seen by everyone near the video screen · hecho
- Qué: when you share your screen while standing near a video screen of the world (30 m), everyone within 40 m of that screen sees it there, live. The server relays it like the proximity voice: short encoded frames over the game's own WebSocket (new additive message type 17, `PANTALLA`), cut into pieces under the 1024-byte frame cap, never opened and never stored. The page encodes and decodes with WebCodecs (VP8, or H.264 where that is all the browser has) at most 1280 px a side and 15 fps, about 1.2 Mbit/s. No paid service, no TURN, no new dependency.
- Reglas del servidor (`packages/instance/src/pantallas.ts`): one share per screen and per person (the second to ask gets «ocupada»); you must stand within 30 m; the share ends when you leave, walk far, are stopped by someone who directs, or the screen is deleted, and every viewer is told; people behind the conditions gate, visits by link, blocked people and closed voice bubbles neither share nor see it; a per-share bandwidth guard drops a whole frame (and the deltas after it) and asks the sharer for a key frame; a viewer who arrives mid-stream waits for the next key frame.
- Página: `apps/plaza/pantalla-red.ts` sends from the stream you already share and draws what arrives on a canvas whose `captureStream()` goes to the same `pantallaEnVivo` the local share used. Without WebCodecs the page neither sends nor decodes and says so once; in the floating window nothing leaves the page. Includes the follow-you change (the share moves to the nearest screen when you walk up to it and back to the window when you walk away).
- Números: `test/pantalla-red.test.ts` (14 tests): wire round-trips and fuzz, frame joining, the rules above with a fake world, a real `Instance` with three pages (near gets the pieces, far gets nothing, leaving ends it), page helpers, and the limits published in `limits.json` (`pantalla_alcance_m`, `pantalla_ancho_max`, `pantalla_fps`, `pantalla_bytes_s`). `docs/FICHA-TECNICA.md` has the four new rows. **Not measured on real devices or with two real browsers**: the encode/decode path needs a browser with WebCodecs.
- Siguiente: a real two-browser e2e (`tools/e2e-piernas`) and a measurement of CPU and bandwidth on a phone; LiveKit remains the plan for audio of the screen.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor.

## 2026-11-11 15:00 · fix · Turning the camera no longer raycasts the whole scene · hecho
- Qué: the link-hover pick (`apps/plaza/enlaces.ts`) no longer runs while a mouse button is held or the pointer is locked, and is spaced by 8x its own cost. Measured on the Symposium world (RTX 4080): the pick costs 47 ms p50; turning the camera fell to 26-43 fps, and 60 fps without the pick.
- Falta: make `view.pickThing` itself cheap (only things with a link, or a BVH).
- Cambio: patch.

## 2026-11-11 16:27 · plaza · Conversation options show their key in a box: E first, Q last · hecho
- Qué: in an open conversation the first answer is E, the last one (with two or more) is Q, the ones between keep their number. The key is drawn as a boxed <kbd> like the bottom bar's badges (no «E.»), phones show no keys. Q is caught in capture while the box is open, so it neither opens the microphone nor drops what you hold.
- Números: tests for teclaDeOpcion and for Q not reaching other listeners (test/dialogo-e.test.ts).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch.

## 2026-11-11 16:35 · plaza · «Watch full screen» when seated in front of a live screen · hecho
- Qué: seated in front of a 3D video screen that shows something (a share, local or relayed by #345, or a playing video), an extra bar button and the F key open that picture full screen (an overlay where the browser refuses real full screen). F, the × button or Esc closes it; standing up or the screen going quiet closes it too. Not offered in VR (no DOM full screen there). F yields to fishing, the builder, photo mode and the wheel. Lazy chunk, fetched the first time you sit while a screen shows something.
- Números: test/pantalla-completa.test.ts (3 tests, the decision without a DOM).
- Siguiente: keymap v1 will route the key through teclas.ts; real phone and browser full screen not exercised here.

## 2026-11-11 17:15 · ia-presencia · Una IA te mira y se queda contigo cuando entras en su cúpula · hecho
- Qué: la burbuja de acción de toda IA es ahora una cúpula por defecto, y al entrar en ella la IA te mira, deja su paseo y se queda contigo; se marcha 3 s después de quedarse sola. Las marcas de IA (cartel verde, aro, burbuja) ya salen también cuando la IA estaba dentro antes que tú.
- Números: `features/burbuja` v2 con el campo `mira` (la persona con la que está: la primera que entró mientras siga dentro, luego la más cercana; nunca otra IA); pruebas 3269 bien, 0 mal; tick p99 de la plaza de 1.000 5,93 ms; página 646,3 kB gz. Comprobado en un navegador sin GPU contra el playground: al entrar, 1 aro y 1 cúpula dibujados (antes 0 y 0); al acercarse, la IA se para a mitad de ruta (0,00 m en 3 s) y la página la orienta hacia la persona. Sin medir en móvil ni en VR.
- Consumo: sin medir · claude-opus-5-5 (Galatea).
- Cambio: minor. Commit: branch `galatea/ia-presencia`.
- Siguiente: que la página avise y se reconecte cuando el servidor se reinicia (hoy se queda congelada sin decir nada); revisar las demás piezas cuyo `alCambiar` no entrega lo que ya había (asiento, botones, puertas…); campo `burbuja` en `habitante@1`.

## 2026-11-11 17:30 · feature · Client i18n: Language setting and menus in English and Spanish · hecho
- Qué: `packages/client/src/idioma.ts` (`t()`, en/es catalogues, language detection), a Language / Idioma setting, and the settings menu plus `apps/plaza/index.html` texts in both languages. Test: every menu text exists in English and Spanish.
- Falta: server feature texts (separate PR).
- Cambio: minor (new optional setting, no format change).

## 2026-11-11 17:30 · render · Names smaller and right above the head; quest «!» lower · hecho
- Qué: name plates are 35 % smaller (`NOMBRE_ESCALA`), sit just over the top of the placed model's head (`yPlacaSobreCabeza`, measured once per model), and the quest-mark band is lower (`ROT_MARCA` 160 → 110 px).
- Números: test/carteles.test.ts 11/11.
- Consumo: sin medir · sonnet 5.5.
- Cambio: patch. Commit: branch `motor-web-3d/t_271835e6-pr-names-smaller-and-right-above-the-hea`.
- Siguiente: none.

## 2026-11-11 17:50 · espejo · Q closes the card of a mirrored thing · hecho
- Qué: the card of any mirrored thing (project, board, card, any type) opens with E and now closes with Q (Escape and «Cerrar (Q)» still work). Q is swallowed while the card is open, so it never toggles the microphone.
- Números: 1 file of page code (lazy chunk `espejo.ts`), 1 test file (3 tests).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch.

## 2026-11-11 17:50 · feature · Server feature texts in English and Spanish by world language · hecho
- Qué: the player-facing texts of misiones, pesca, teletransporte, web, disparadores, objetos, contadores, director and bienes exist in English and Spanish; the world's language picks one (English by default, Spanish falls back to English). New `textos.ts` per feature where the text table was large.
- Falta: the rest of the features' texts, if any appear.
- Cambio: minor (no wire or file format change; text only).

## 2026-11-11 18:30 · plaza · Keymap v1: one key, one function, two-column Controls, push-to-talk microphone on V · hecho
- Qué: `apps/plaza/teclas.ts` is the single table of the world's keys (E use, Q opposite, V microphone, I bag, C sheet, B build, Tab people, Ctrl+H hide the interface; fishing reels in with E and lets go with Q). Every listener asks it. Settings → Controls shows Default / Yours with swap-or-cancel on conflict and «Reset all»; F1 and the bar badges show the key in effect. The microphone is hold-to-talk on V (toggle in Settings), never opens by itself (also not when entering VR) and shows a fixed red «Your microphone is on».
- Números: `test/teclas.test.ts` (12 tests); freed L, R, X, Q-as-microphone; battery mode no longer has the B key (Settings only).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor.

## 2026-11-11 18:58 · teclas · Los paneles se abren con las teclas del mapa nuevo y sus rótulos las dicen · hecho
- Qué: la I abre la bolsa, la C tu ficha y el Tab la gente, como dice Ajustes › Controles (antes la I abría la ficha, la R la bolsa y la L la gente). Los rótulos dicen la tecla de verdad («Tú (C)», «Salir de construir (B)»…), también si cambias tus teclas, y la misión 1 del Taller dice «o la tecla B».
- Números: medido en un navegador pulsando de verdad: antes I→ficha, C→nada, R→bolsa, L→gente, Tab→nada; ahora I→bolsa, C→ficha, Tab→gente, B→construir, R y L→nada; 0 errores de página. Prueba nueva `test/teclas-paneles.test.ts` (todo panel abre con una acción de la tabla; ningún texto nombra una tecla vieja).
- Consumo: sin medir · claude-opus-5-5 (Galatea).
- Cambio: patch. Commit: branch `galatea/teclas-paneles`.
- Siguiente: la pierna e2e `misiones` sigue esperando «E: hablar con…» y desde #347 la tecla va en una cajita; está rota en main y no es de este cambio.

## 2026-11-11 19:00 · i18n · Every menu and interface text in English, with Spanish second · hecho
- Qué: the world's language wins when the player has not chosen one (stored choice > world > navigator > English). Every player-visible Spanish-only literal in `apps/plaza`, `packages/client`, `features/*/client.ts` moves into `tx(en, es)` / `ligar` / `data-en`+`data-es`; the notices (`avisos-en.ts`) and the bar, F1, E prompt and shared-screen texts follow the language live. Tests: a new Spanish-only literal in the swept files fails `test/idioma-barrido*.test.ts`; a Spanish announce without English fails `test/avisos-en.test.ts`.
- Números: first load 548.8 → 561.4 kB brotli; cap 560 → 565 kB (`limits.json`, for the owner to confirm).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor.

## 2026-11-11 20:00 · avatars · Second uploaded/world avatar no longer indexed past the catalogue (capsule instead of avatar) · hecho
- Qué: in `apps/plaza/avatar.ts` the second uploaded or «De este mundo» avatar got index `casas.length + subidos.size`, one past its entry, so the player drew as a brown capsule after switching twice. The index is now `casas.length` (the entry about to be pushed).
- Números: `test/avatar-segundo-del-mundo.test.ts` (fails before the fix, passes after); sim, wire format and fingerprint untouched.
- Consumo: not measured · Sonnet 5.5.
- Cambio: patch. Commit: branch `motor-web-3d/t_22deabcd-pr-second-uploaded-world-avatar-indexed`.
- Siguiente: none.

## 2026-11-11 20:45 · playground lote 1 · the Taller with Lumen, the Nomad by default and a calmer interface · hecho
- Qué: primera subida del trabajo de interfaz con el responsable en el playground de Galatea. Lumen y sus 11 misiones del Taller
  (flecha guía, tarjeta de la misión en construcción, «Probar» que contesta en su fila, textos en inglés sin nombres en
  español); el Nómada (Nomad for The Oracles, CC0, original en numinia-assets) es el avatar por defecto de quien no ha
  elegido; cámara de partida a 6 m (antes 10,4); el diálogo y la tarjeta de la misión se quedan junto a quien te habla
  y nunca tapan otro panel (`apps/plaza/anclar.ts`); nombres sin tarjeta detrás (letras con contorno); aviso de «E» en
  cristal; un solo botón de cerrar en todo (X + Close + Esc) y Escape cierra lo de arriba o, sin nada abierto, sale del
  modo construir; la guía hace brillar el botón que pide la misión (sin flecha con palo); las personas del mundo te
  siguen con la mirada hasta 3 veces su radio (mínimo 8 m); Lumen un 20 % más pequeña.
- Números: Nómada 3,19 MB → 205 kB (1,80 m, 5.064 triángulos, 1 material); pruebas y puertas en verde (ver el PR).
- Cambio: minor (nuevo avatar por defecto y comportamiento visible).

## 2026-11-07 03:49 · plantillas · Blank World: the empty world as a public CC0 template · hecho
- Qué: new template `plantillas/blank-world` (formerly the «lienzo» that lived outside the repo), chosen with `MOTOR_PLANTILLA=blank-world`: flat ground, daytime gradient sky, no objects, people, missions or cables, empty fishing/darts/combat/ancestors files, base space off. English sheet and note for AIs, semantic `version`, creator Numen Games, owner pending, CC0 licence file (marks excluded, none shipped), `REUSE.toml` annotation, world sheet `docs/FICHA-MUNDO-BLANK-WORLD.md`. The Taller (default) does not change.
- Números: `test/mundo-nuevo-blank-world.test.ts`; `node tools/aventura.ts plantillas/blank-world/aventura` passes.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `motor-web-3d/t_f978b55c-blank-world-p-blico-nombre-licencia-cc0`.
- Siguiente: a Spanish translation once the language mechanism (R-1) is merged; the Oráculo signature (PRO-018); the version in `mundo.json`.

## 2026-11-07 09:20 · sonido · A world brings its own sounds: `entorno/sonidos.json` + `datos/activos/<sha256>.opus` · hecho
- Qué: `features/sonido` now reads a world's own sound table (`entorno/sonidos.json`, `numinia-engine/sonidos-mundo@1`) next to the house `catalogo.json`. Each row has id, bus, priority, cooldown, accessible text and provenance (CC0-1.0 + author + source); its file is `datos/activos/<sha256>.opus`, served lazily at `/a/<sha256>.opus` and never part of the first-draw page. World sounds play through the same `suena` event, seed and text as the house's. A row with a missing file, a file over 450 kB, a non-CC0 licence or an id that is already the house's is left out with a reason in the log; the rest plays. New host door `api.tamano(sha256, ext)` (file size in bytes) to enforce the cap on the real file. The global catalogue is untouched; `tablaDePagina` only falls back to the `.opus` when a row has no `.m4a`.
- Números: `test/sonidos-mundo.test.ts` 7 tests green; `npm run gates` green (3103 tests, fingerprint `f455ffc1` unchanged, first load 536.3 kB br, page code unchanged). New limit `sonido_efecto_max_bytes` 450000 (measured).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `wt/t_f182d5c2` (no PR opened here).
- Siguiente: numinia-assets brings the world's `sonidos.json` and the files (sibling cards); the event → cue table of the server.

## 2026-11-07 09:30 · sonido · Cue table: the server reads event → sound id from the world and plays it (Gabinete sound, slice 1) · hecho
- Qué: a world can ship `entorno/sonido-cues.json` (`numinia-engine/sonido-cues@1`): `{ id, evento: "dados.tirada", cuando?: { campo: valor }, sonido, oyen? }`. The server (`features/sonido`) listens to each named event once and plays the cue's sound when the event arrives and every `cuando` field matches; `oyen` = only the person who caused it, those around them (default), those around the event's x/z, or everybody. A cue without `evento` is kept with its `pendiente` reason (the world declares it, the engine has no server event for it yet) and counted in the log. If the table has a cue for an event, the house row for that event steps aside (no double sound). A sound missing from the catalogue is logged at start and does not play; each wrong line is left out with its path. Without the file nothing changes. Reader in `features/sonido/cues.ts`, wired in `conMundo`. The Gabinete's own table (55 cues from `diseno/sonido.json`, sounds from `diseno/sonido-mapa.json`) lives in numinia-assets, branch `mundos/tabletop-rpg-room-v2`: 8 cues are wired to today's events (dice ×5, staff take/give, nearby chat), 47 wait for an engine event (see its `pendiente`).
- Números: `test/sonido-cues.test.ts` 9 tests (reader, bad lines with paths, `cuando`, server plays only matching cues to the right people, hidden roll silent, house row steps aside, missing sound, missing event, conMundo). Simulation fingerprint untouched (no sim change).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor.
- Siguiente: server events for the pending cues (station UI actions, lenses, decks, crystal, map) and who-caused-it on `rechazado`/`aceptada`; world sound files (own procedural beds, book/page) are still missing from the catalogue.

## 2026-11-11 15:46 · ia-llamar · Entrar en la burbuja de una IA abre la charla · hecho
- Qué: al entrar en la burbuja de una IA que se deja llamar con el botón, se abre sola la caja para hablarle (antes solo salía «E: hablar con Ada»). Una vez por visita: si la cierras no vuelve hasta que salgas y entres otra vez; fuera de la burbuja no pasa nada y la tecla E sigue valiendo. Ajuste «Hablar al entrar en la burbuja» (`llamar.abrirAlEntrar`, activo por defecto; un mundo lo apaga en `mundo.ajustes.json` → `defectos`).
- Números: `test/llamar-ia.test.ts` +1 prueba (apertura una vez por visita); llamar, llamar-ia y burbuja en verde. Comportamiento en un mundo vivo: sin comprobar.
- Consumo: sin medir · Sonnet 5.
- Cambio: minor. Commit: branch `feat/burbuja-auto-abrir`, PR #….
- Siguiente: ver en un mundo con una IA conectada que la caja se abre al entrar.

## 2026-11-11 16:20 · entorno · El mundo dice su ritmo: `movimiento` { andar, correr, fov } en `entorno.json` · hecho
- Qué: `entorno.json` acepta `"movimiento": { "andar", "correr", "fov" }` (metros por segundo al andar y al correr, y grados de campo de visión; cada clave opcional). La simulación del servidor (`InstanceOptions.movimiento`, `setMovimiento` en `sim`) y la predicción de la página (estado del entorno `movAndar`, `movCorrer`, `ClientSession.movimiento`) dan el mismo paso; la cámara toma `movFov`. Sin la clave, andar 1,5 m/s, correr 4 m/s y 60°, como siempre. Sin aceleración: no se toca el formato del cable.
- Números: `test/movimiento-mundo.test.ts` 7 pruebas (formato, paso de 20 ticks = 3 m andando / 6 m corriendo, predicción sin correcciones, y la misma prueba sin dar el ritmo a la página falla); huella de referencia sin cambios; `node --test test/*.test.ts` 3238 pruebas, 1 fallo de tiempo en `cercania` (cost) que pasa suelto (199 ms).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/world-movement`.
- Siguiente: la aceleración (constante de tiempo ≈ 0,1 s) necesita llevar la velocidad horizontal por el cable: historia aparte. Los valores de Tarugo (3 / 6 m/s, 70°) son derivados del código de Hyperfy, no medidos en su mundo desplegado.

## 2026-11-11 20:40 · llamar · «/<agent> <text>» answered from the agent's card · hecho
- Qué: with `AGENTE_TARJETA` set, the MCP bridge answers a call to an AI with one short line from its card (`agents/<id>/OPERATOR.md`) when its brain is not listening. No model, no writes.
- Números: `test/puente-tarjeta.test.ts` 5 pass.
- Consumo: not measured · Sonnet 5.5.
- Cambio: minor. Commit: branch `hackathon/t_c965ce50-ursa-command-main`.
- Siguiente: fusiona el responsable.

## 2026-11-11 20:42 · espejo · objetos «proyecto» en el espejo de Hermes · hecho
- Qué: el espejo de Hermes muestra los proyectos: tipo nuevo `proyecto` (función `proyectos`, apagada de nacimiento) con su figura, una carpeta con pestaña sobre un pie y un arbolito en la cara (llena si está activo, a rayas si está archivado), su estado («activo» / «archivado») y su tarjeta; la plantilla `hermes` trae la zona z5 «Projects», su frase de guía y su parada del recorrido.
- Números: 9 ficheros, +49/-24 más este fragmento; el test de la plantilla pasa de nueve a diez zonas.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (tipo de objeto nuevo en el espejo, sin romper nada).
- Siguiente: el lado Hermes (el plugin) debe mandar los objetos `proyecto` con `grupo` y `descripcion`.

## 2026-11-11 20:55 · plaza · Per-world loading-screen picture (ficha `carga`) · hecho
- Qué: `aventura/ficha.json` takes an optional `carga` («<sha256>.png|jpg|webp», an image already on the server) and `carga_credito` (≤ 120 characters). The server injects a preload and one `<style>` into every page's `<head>`, so `#carga` paints the picture full-screen, centred and darkened before any script, with «Cargando» and the percentage on top and the credit at the foot; the moon goes. No `carga`: the moon as always. The mesh screen (espacio base) keeps its own look. The log warns when the file weighs more than 150 kB. The image itself lives in the world, never in the engine or a template.
- Números: `test/carga-mundo.test.ts` (3 tests); gates green, page 635.5 kB gz · 536.8 kB br.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (additive ficha field).

## 2026-11-11 21:00 · cuerpo vivo · an AI's own .glb body breathes, talks and hops · hecho
- Qué: el cuerpo propio de un habitante (`habitante@1 apariencia`, un .glb del mundo) ya no es un modelo quieto: vive como
  una persona del mundo (vida.ts). Toca su clip de reposo (`respira`/`idle`), el de hablar (`habla`/`talk`) mientras se ven
  sus palabras y el de andar (`camina`/`walk`) mientras se mueve; quieto, mira a la persona con la que está. El responsable lo pidió
  para Chispa, un moñoñi: que respire, que bote y que mueva la boca cuando hable.
- Números: 1 fichero de render (+18/−4), 1 función pura (`duracionHabla`) con su prueba; en el navegador el cuerpo de Chispa
  pasa por `habla` al contestar y por `camina` al andar (`view.gestoDe("cuerpo:<id>")`), 0 errores de página.
- Incluye el arreglo de la revisión (F1–F3): el cuerpo se pide con `animate: false`; solo un modelo con clip de reposo propio pasa a la ruta animada, y un modelo sin clips sigue horneado, con LOD e instancias.
- Cambio: minor (comportamiento visible nuevo, sin cambio de formato).

## 2026-11-11 21:07 · biblioteca · Moñoni en blanco y negro registrado en la biblioteca (bolita-bn) · hecho
- Qué: el moñoni B/N queda como modelo de la biblioteca (`id` `bolita-bn`, «Moñoni B/N») para que los habitantes de Hermes puedan usarlo como apariencia. El fichero, `activos/bolitas/bolita-bn.glb` (combinado cuerpo + sonrisa), se copia de `hermes-mundo/mononi/modelos/`.
- Números: sha256 `ddc3df9a…c9de02a` igual al del fichero y al de `hermes-mundo/mononi/bolita-bn.json`; 1.410 triángulos, 3 materiales (medidos en el .glb). `node --test test/objetos.test.ts`: 20 de 20 en verde. Los demás modelos de la biblioteca no cambian.
- Consumo: sin medir · claude-haiku-5-5.
- Cambio: patch. Commit: branch `wt/t_4e456fde`, PR pendiente de abrir.
- Siguiente: ninguno.

## 2026-11-11 21:10 · agentes · An AI inhabitant can replace a planted object (`apariencia.objeto`) · hecho
- Qué: `habitante@1` accepts `apariencia.objeto` (the exact name of a planted object, e.g. «Moñoni 1»). While that AI is connected the server hides the object and its «<name> boca» companion (`oculto`, like the cable's `oculta`); they show again when the AI leaves or the server restarts. Without the field nothing changes. `features/espaciobase/bolitas.ts` and `docs/extender/misiones-y-personas-pnj.md` now describe it.
- Números: `test/habitante-objeto.test.ts` 5 tests; reference fingerprint and wire format unchanged (the server-only event `roles.ia` gained the optional text field `cuerpoObjeto`).
- Consumo: not measured · Sonnet 5.5.
- Cambio: minor. Commit: branch `wt/t_768a30d3`.
- Siguiente: none.

## 2026-11-11 21:13 · feature · Habitantes: CEREBRO_URL y CEREBRO_ESPERA_S · hecho
- Qué: el servicio de habitantes lee `CEREBRO_URL` (base de la API de mensajes del proveedor; por defecto la de Anthropic) y `CEREBRO_ESPERA_S` (segundos de espera por respuesta; 20 por defecto), para usar un cerebro externo (Hermes) sin copiar `main.ts`. Sin las variables, igual que antes.
- Cambio: patch.

## 2026-11-11 21:40 · map · Map v2: points of interest, one filter list, painted old-map look, house icons · hecho
- Qué: the default map shows what matters (quests, places, portals, screens, information, schedule, people) instead of every object; a world declares its points in `ficha.json` `mapa` (read by the server, sent in /status). One filter list in a panel of its own (magnifying glass on the minimap and the big map), remembered per device. The zone is drawn as a painted old map; markers are the house icons (Phosphor). The farthest zoom-out is where the whole space fits the screen. Every label is English first with Spanish through the i18n catalogue. Tested by the owner in the Symposium world.
- Números: default map in the Symposium 143 → 16 markers; `test/mapa-interes.test.ts` 16 tests.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor.

## 2026-11-12 01:57 · limits · First-load brotli cap 565 kB -> 650 kB · hecho
- Qué: `first_load_br_bytes` en limits.json sube de 565.000 a 650.000 (responsable, chat, 2026-11-12); la guarda del test pasa de 600 kB a 650 kB. Sin cambios de código.
- Números: arranque medido 565,0 kB br / 669,3 kB gz.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `motor-web-3d/t_564a4d0c-engine-raise-first-load-brotli-cap-565-k`.
- Siguiente: los paneles siguen cargándose en diferido por defecto.

## 2026-11-12 06:10 · movimiento · el ritmo del mundo, una sola fuente · hecho
- Qué: `movimientoDelMundo` valida el `entorno.json` entero (como la página); una clave mala en cualquier sitio ya no deja al servidor andando a 3/6 y a la página prediciendo 1,5/4. `leerMovimiento` redondea al paso del cable (0,1 m/s, 1°). Tope de andar y correr: 6 m/s (antes 10 y 20), porque un paso de 1 m por tic saltaba paredes finas. Prueba de control: sin el ritmo en la página, la predicción se corrige.
- Cambio: patch (arreglos tras #364).
- Siguiente: la velocidad del mando en VR (`vr-paso.ts`) sigue fija en 1,5/4: decide el responsable.

## 2026-11-12 07:04 · entorno · Suelo en disco: el borde se ve y, más allá del radio, se cae y se vuelve al punto de aparición (`suelo.forma: "disco"`, `suelo.radio`) · hecho
- Qué: `entorno.json` acepta `suelo: { forma: "disco", radio: <metros> }` (radio 5–1900; `forma` es `plano` o `disco`; `plano` y sin claves = el suelo llano infinito de siempre). El render dibuja un disco de ese radio alrededor del origen en vez del plano de 4000 m, con un borde claro sin sombra: una franja de 2 m en el suelo a lo largo del borde (se lee desde dentro) y una pared de 1 m colgando debajo (se lee desde fuera o desde arriba). La simulación (en enteros; cuadrados sobre x y z con `R >> 4`, exactos) no deja a nadie más allá del radio: se cae, y por debajo de `sueloMinimo` (−50 m si el fichero no dice otro) la instancia manda volver al centro de `aparicion` (el origen si no hay). Una plataforma (caja o malla) fuera del radio sigue siendo suelo. Forma y radio viajan en el estado plano del entorno (`sueloForma`, `sueloRadio`, del fichero del mundo: ningún panel los mueve), para que el sim del servidor y la predicción de la página coincidan. Sin las claves, o con `plano`, nada cambia. `features/espejo` sin tocar.
- Números: `test/suelo-disco.test.ts` (6 pruebas: formato y valores malos con su ruta, mundo sin disco, bordes del sim incluida la esquina de 1900 m, instancia y página con la forma de `mundo-local` y un disco de 70 m: caída más allá de −45 m, la misma caída predicha por la página, vuelta a (0, 0, 3)) y `test/entorno-disco.test.ts` (2 pruebas del render). Huella de referencia sin cambios (`7e630965`). La banda de 2 m lleva `polygonOffset` (evita parpadeo lejos). Visto en el mundo Hermes (copia de `mundo-local`, radio 70 m) en chromium: la franja se lee claramente desde 13 m dentro del borde. Coste de dibujo: un círculo, un anillo y un cilindro abierto (128 segmentos cada uno), sin trabajo por fotograma; no medido en móvil.
- Consumo: sin medir · claude-haiku-5-5.
- Cambio: minor (aditivo: claves nuevas y opcionales en `entorno.json` y campos nuevos al final del estado del entorno). Commit: rama `feat/entorno-round-ground` (recortada sobre main tras #364) (tarjeta origen de los dos hijos: `t_50a82890` render, `t_f2ee243a` sim).
- Siguiente: el color del borde (hoy fijo, crema `#e9e4d8`) podría venir del mundo; el disco siempre está centrado en el origen.

## 2026-11-12 07:20 · entorno · Glowing animated paths between zones, per world (`caminos`) · hecho
- Qué: `entorno.json` accepts `caminos: [{ desde: [x, z], hasta: [x, z] }]` and `caminosColor: "#rrggbb"`. The page draws one thin emissive strip per path with a pulse of light running along it: one mesh, one draw call, the pulse a single time uniform in the shader. Desktop (tier A) animates (unless «reduce motion» is on: `accesibilidad.menosMovimiento`, whose default follows the system's prefers-reduced-motion, then the pulse stands still on every tier) and asks for frames only within 90 m of a path; Quest in XR and phones draw it with the pulse frozen, tier D a thinner plain line (principle 2). The paths ride the flat state as two new optional fields at the end (`caminos` text, `caminosColor`), the world file's like `mapaCorte`. A world without them is untouched. Doc: `docs/extender/caminos.md`.
- Números: `test/caminos.test.ts` 9 tests (two new: reduce motion freezes tier A and stops asking for frames, built with the real `crearCaminos`; the pulse clock wraps by the pattern's period 6 m / 2.5 m/s = 2.4 s, no phase jump); reference fingerprint unchanged (feature state, not sim).
- Falta: follow the terrain (the strip is flat at y = 0.06); no paths added to a template yet (zone positions are each world's).
- Cambio: minor.

## 2026-11-12 08:00 · ia-llamar · Abrir la charla al entrar en la burbuja: apagado por defecto · hecho
- Qué: arreglo de la revisión de #363. `llamar.abrirAlEntrar` pasa a apagado por defecto (un mundo lo enciende en `defectos`); aunque esté encendido, no se abre solo en móvil (teclado sin tocar) ni en sesión VR/AR (un diálogo del DOM no sirve ahí). Si entras en la burbuja de una segunda IA con otra caja abierta, ya no se marca como abierta: se abre al cerrarse la primera.
- Números: `test/llamar-ia.test.ts` +2 pruebas (antes fallaban: faltaban `abrirSolo` y el parámetro `libre`).
- Consumo: sin medir · Sonnet 5.
- Cambio: patch.

## 2026-11-25 15:28 · render / XR · El regulador de resolución de pantalla plana ya no actúa dentro de una sesión XR (escalera de calidad, E1) · hecho
- Qué: `power.reportCost` recibe un tercer dato, `xr`. Con una sesión XR presentando no mide ni decide nada (el coste sigue llegando al pulso), y `view.applyPixelRatio()` no redimensiona el lienzo mientras se presenta. Al salir de XR la medida empieza limpia tras los 3 s de asentado. Motivo: el lienzo no es lo que enseñan las gafas, así que su resolución no ahorra nada allí, y redimensionarlo en plena sesión cuesta imágenes.
- Números: Quest 3S, Quest Browser 157, WebGL2, mundo «Learn to Build», 2026-11-25 14:18:02–14:18:16 UTC: un tirón de 14 s a 41–45 de 72 imágenes por segundo; el regulador saltó 3 s después de empezar (escala 0,85) y otra vez al acabar (escala 1), con dos cambios de tamaño del lienzo y sin bajar el coste (limitaba la CPU, no los píxeles). `test/power.test.ts`: 2 pruebas nuevas (15 en total). Después del cambio, sin medir en gafas.
- Consumo: sin medir · claude-fable-5-2.
- Cambio: patch. Commit: rama `fix/xr-flat-governor-out`.
- Siguiente: E2, un regulador propio de XR sobre `requestViewportScale` (medido: escala 1 → 0,5 → 0,2 baja la GPU de 4,6 a 3,3 y 2,3 ms); la causa del tirón de CPU sigue sin encontrar.

## 2026-11-25 16:30 · render / XR · Regulador de imagen propio de las gafas: baja el tamaño con `requestViewportScale` solo cuando limitan los píxeles (escalera de calidad, E2) · hecho
- Qué: `packages/render/src/regulador-xr.ts` (puro) decide cada 2 s con dos datos que la página sí puede medir dentro de las gafas: qué parte de las imágenes llega tarde (más de 1,5 periodos) y cuánto tardó nuestro dibujo en la CPU. Imágenes tarde con dibujo corto = limita la GPU: pide a las gafas un rectángulo un 15 % menor por lado (`XRView.requestViewportScale`, el mando del estándar: no se reasigna nada y el cambio no cuesta una imagen), con suelo en 0,6. Imágenes tarde con dibujo largo = limita la CPU: no toca nada (solo emborronaría). Un paso que no reduce las imágenes tarde se deshace y no se reintenta en un minuto; con 10 s de holgura vuelve a subir. No juzga las imágenes con algo del sistema encima (menú, rejilla de la sala) ni los 5 s de después. `view.reguladorXR` lo aplica (`cuadro`, `stats`, `activo` para QA); fuera de XR no hace nada y a escala 1 no cuesta nada. El pulso lleva la escala de XR en `ratio`, así que los cambios quedan en el diario de sesión como `cambiosRes`.
- Números: `test/regulador-xr.test.ts`, 10 pruebas (incluye el tirón medido el 2026-11-25: dibujos de 18 ms a 72 Hz no mueven la escala). Base medida en Quest 3S, Quest Browser 157, WebGL2: escala 1 → 0,5 → 0,2 baja la GPU de 4,6 a 3,3 y 2,3 ms; `recommendedViewportScale` es null y `PressureObserver` no existe allí. Límite nuevo `xr_viewport_scale_min` = 0,6 en `limits.json` y `docs/FICHA-TECNICA.md` (config: una elección, sin prueba de legibilidad en gafas). El regulador entero, sin medir en gafas.
- Consumo: sin medir · claude-fable-5-2.
- Cambio: minor (aditivo). Commit: rama `feat/xr-viewport-governor`, sobre #382 (ya en main).
- Siguiente: probarlo en Quest con un mundo que limite por GPU; la causa del tirón de CPU sigue abierta; E4 (tirón de entrada) y E5 (gafas tratadas como gafas desde que abren la página).

## 2026-11-28 10:32 · dardos · en tu pared (AR) con gafas: mesa, dardo en la mano y tiro con el brazo; una diana remota de un jugador se juega en la pared · hecho
- Qué: (1) la pared (AR) solo sabía entrar en dianas de duelo; en una diana `remoto` sin `duelo` colgabas la diana y ningún dardo salía de la mano. Ahora `elegirSitioAR` también la toma (después de las de duelo), se juega como v1 sin panel de turnos, el cuarto dardo pide tirada nueva desde la pared y salir de la AR suelta la diana. (2) Con gafas, la pared ya no usa barra de fuerza: una mesita a tu derecha con tres dardos, el gatillo o el pellizco coge uno (se ve en la mano) y al soltarlo en pleno gesto sale con la velocidad de tu mano (cuentas de VR) en un arco con gravedad; un gesto flojo lo deja caer y vuelve a la mesa. El móvil sigue con la barra. (3) Todo aparato con XR dibuja con WebGL2: un Quest Browser nuevo trae `XRGPUBinding` y la página arrancaba en WebGPU, y la AR se cerraba a los 4 ms (medido en una Quest 3S por USB).
- Pruebas: `test/dardos-duelo-ar.test.ts` (elección de diana), `test/dardos-ar-tiro.test.ts` (lectura del gesto y arco) y la pierna `tools/e2e-piernas/dardos-ar-solo.mjs` (IWER, Quest 3, pared a 2,4 m: un dardo flojo que cae y cuatro tiros con el brazo, tirada de tres y una nueva); la pierna falla sin el arreglo.
- Cambio: minor.
- Siguiente: probarlo en la Quest 3S de verdad; afinar la altura de la mesa (hoy 75 cm bajo los ojos) y la forma de coger el dardo de la mesa con la mano.

## 2026-12-01 10:43 · XR · the wrist menu also opens in AR; «Ir a VR» / «Ir a AR» / «Salir» in one place · hecho
- Qué: el reloj de muñeca y el menú de VR salen ahora también dentro de una sesión de AR con gafas (cualquiera de las dos muñecas, mismas teclas Y/B), con la misma pieza, sin menú nuevo. La cabecera dice «Salir de AR» e «Ir a VR» (en VR: «Salir de VR» e «Ir a AR»); «Ir a …» cierra la sesión y pide la otra en la misma pulsación (`xr-cambio.ts`); si el navegador la rechaza, queda pendiente y la página enseña un botón grande «Entrar en VR/AR». Una pulsación sobre el menú no coloca la plaza ni dispara un dardo. Sin gesto: `view.xr.cambiar("vr" | "ar" | "plano")`. En el móvil no cambia nada (sin muñeca).
- Pruebas: `test/xr-cambio.test.ts` (6) y la pierna `tools/e2e-piernas/menu-ar.mjs` (IWER: reloj en AR, menú, AR→VR, VR→AR, salir, cambiar sin gesto).
- Cambio: minor.
- Siguiente: probarlo en la Quest 3S de verdad (¿la Quest acepta pedir la otra sesión desde el `select` de «Ir a …»?).

## 2026-12-03 22:12 · misiones · Las misiones cuentan aciertos y fallos de las preguntas y la tarjeta final dice qué repasar (P17) · hecho
- Qué: un nodo de conversación con una opción `avanzar_paso` y alguna opción para equivocarse es una pregunta; el servidor cuenta, por intento de la misión, `preguntas`, `aciertos_primera` y `respuestas_erroneas` (en `cuenta` y en `libro()[i].cuenta`, solo una vez usados; un intento nuevo los pone a cero). Campos opcionales nuevos: `tema` en un paso (materia que repasar, 1–40 bytes) y `"neutra": true` en una opción (no cuenta como fallo). La tarjeta de la evaluación (P13) suma los fallos por `tema`, enseña como mucho 3 («Para repasar: …») o «Todas a la primera», y el `resumen` de una línea lo incluye. Solo lo ve el propio alumno: ningún informe con nombres.
- Cambio: minor. Plugs de misiones v13 (`preguntas`, `aciertos`, `falladas` en `mision`; fila `repaso` en `evaluacionFila`; `resumen` hasta 320 bytes). Lo guardado: `fallos` (como mucho 24 pasos en total) y `repasar` (3 materias por tarjeta); `recortar` los quita antes de pasar los 4 KB del almacén. Sin preguntas, no cambia nada de lo que se guarda ni se envía.
- Siguiente: H2 (totales de clase sin nombres, sobre esta base) y H3 (`tema` y `evaluacion` en el contenido de las misiones del Cosmos).

## 2026-12-03 22:40 · misiones · Resultados de la clase por pregunta, sin nombres, para quien dirige el mundo (H2) · hecho
- Qué: quien puede dirigir el mundo (el mismo permiso que el director) abre «Dirigir» → «Resultados de la clase» y ve, por cada pregunta de las misiones, cuántas veces la clase la acertó, cuántas a la primera y cuántas respuestas erróneas hubo, con las más falladas arriba. Se guardan solo esas tres cuentas por pregunta (una clave `r:<misión>` del almacén): ningún jugador, ninguna hora, ninguna sesión. Una pregunta con menos de 3 aciertos dice «pocos datos» y no envía ningún número. «Empezar de cero» (pide confirmar) borra los totales para una clase nueva. Nadie más recibe nada: el servidor rechaza con el texto del director. No hay informe por alumno (espera a la revisión legal: datos de menores).
- Cambio: minor. Plug de misiones v14: intenciones `resultadosClase` y `reiniciarClase`, eventos `clase`, `claseFila` y `claseCero`; trozo de página nuevo `resultados-clase` que se baja al pulsar el botón (no entra en el arranque). Un mundo sin preguntas no escribe nada nuevo y la huella de la simulación no cambia.
- Siguiente: H3 (`tema` y `evaluacion` en el contenido de las misiones del Cosmos); un informe por alumno solo cuando lo autorice la revisión legal.

## 2026-12-04 08:23 · movimiento · Escaleras normales, techos y paredes: el cuerpo ya no se clava ni atraviesa · hecho
- Qué: las escaleras de peldaño normal (20-30 cm de alto, 25-50 cm de fondo) se suben siempre, andando o corriendo y empieces donde empieces; antes te quedabas parado abajo según el punto de partida. Un salto o un doble salto se para en el techo y ya no lo atraviesa para dejarte de pie encima (ni con cajas ni con modelos); volando, el techo para la subida y el suelo la bajada. Al andar contra una pared llegas a tocarla, sin el hueco de 7-20 cm de antes.
- Cómo: el suelo se busca bajo toda la planta del cuerpo (el mismo cuadrado que choca), no solo bajo su centro; en un modelo 3D, las esquinas solo cuentan un peldaño plano de 12 cm o más, para que en las colinas los pies sigan sobre el terreno bajo el centro. Un paso que choca avanza hasta tocar lo que tiene delante (seis mitades). Al subir, la cabeza busca el techo.
- Números: `test/escalones-techo.test.ts` 5 pruebas (6 escaleras × cajas/malla × andar/correr × 8 puntos de partida; techos a 1,8, 2,3 y 2,8 m; vuelo; pared) en rojo antes y en verde después. Huella de referencia sin cambios (la plaza plana no mira la geometría). 200 cuerpos sobre el terreno con relieve: mediana 0,32 → 0,45 ms por tic.
- Consumo: sin medir · Opus 5.5.
- Cambio: patch. Commit: rama `fix/movement-stairs-ceiling`, PR #388.
- Siguiente: probar la escalera de un mundo con modelo GLB en el navegador y en las gafas.

## 2026-12-04 09:30 · cable · El receptor «mueve» del cable lleva un movedor a un lado concreto (`lado`) · hecho
- Qué: `{ "accion": "mueve", "objeto": "<id>", "lado": "a" | "b" }` lleva el movedor `interruptor` a ese lado y no hace nada si ya está allí; si va hacia el otro lado, lo hace al llegar (gana el último pedido). Sin `lado` alterna como siempre. La frase del cable, el editor de huecos y la herramienta de «Decirlo» lo conocen. El evento `accion` gana un campo `lado` al final (aditivo). Doc: `docs/extender/cable-mueve-a-un-lado.md`.
- Números: `test/cable-mueve-lado.test.ts` 5 pruebas; huella de referencia sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/wire-move-to-side`.
- Siguiente: el movedor «paso» (giro o traslación acumulados) sigue sin pieza.

## 2026-12-04 09:35 · objetos · Un objeto puede girar solo: `giraEje` + `giraVpm` · hecho
- Qué: un objeto de `objetos` admite dos campos opcionales, `giraEje` (`ninguno`, `x`, `y`, `z`) y `giraVpm` (−120…120 vueltas por minuto), que lo hacen girar en la página cuadro a cuadro (portales, tubos, hélices). Solo cliente: nada por la red, la simulación y la huella no cambian. Quieto con «Reducir movimiento», a más de 40 m o a tu espalda, y no despierta el bucle de dibujo si no se ve. Sin los campos, el objeto se dibuja igual que antes.
- Números: ver el cuerpo del PR (pruebas de `test/giro-objeto.test.ts`, puertas y compilación).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/object-continuous-spin`.
- Siguiente: poner el giro desde el constructor (hoy se escribe en `datos/objetos.json`); medir el calor de un móvil con muchos objetos girando.

## 2026-12-04 09:35 · importador · El importador de mundos lee los ajustes, la aparición y los giros de ±90°, y avisa de tamaños y licencias · hecho
- Qué: al importar un mundo (`tools/importar-hyperfy.ts`), el título, la descripción, la imagen y el límite de personas se leen del JSON de `config.settings` (antes salía siempre el nombre de relleno); el punto de aparición y su giro pasan a `entorno/entorno.json`; un objeto girado justo ±90° de cabeceo ya no queda con `rx: null` ni cae del esquema; y el informe avisa de cada modelo que pasa del tope por `.glb`/`.vrm` y de cada VRM cuya propia licencia no deja redistribuirlo (ese no se copia), con el crédito de los CC BY.
- Cómo: los ajustes se leen del JSON primero y de las filas sueltas después; el giro es 180° + el de origen; el argumento del `asin` se acota a [−1, 1] y la rama de bloqueo usa el elemento de la matriz que toca; los VRM se miran con `vrm.ts`. La altura de aparición no cabe en el motor (aparece sobre el suelo): el informe dice cuánta se perdió.
- Números: `test/importar-hyperfy.test.ts` pasa de 5 a 15 pruebas (3 de ellas en rojo antes del arreglo del cuaternión). Huella de referencia sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `fix/importer-settings-spawn-quaternion`.
- Siguiente: optimizar los modelos al importar, copiar cielo y sonidos, portar la colisión y escribir el `LICENCIAS.md`.

## 2026-12-04 10:50 · cable · Una zona del cable puede llevar `al_salir`: receptores que corren cuando sale la última persona · hecho
- Qué: `disparadores.json` acepta en una `zona` `"al_salir": [receptores]` (los mismos que `receptores`, hasta 8). Corren **una vez, cuando la última persona sale** y la zona se queda vacía (`quien` = quien salió; si se vació por una desconexión, `quien` 0 y se omiten los receptores que actúan sobre una persona). Salir no gasta usos ni espera el `cooldown`. El evento `disparado` lo anuncia («X sale de Z» / «Z se ha quedado vacía»); la frase del cable lo dice; el estado lleva `alSalir`; una edición en vivo del cable lo conserva. Sin `al_salir` nada cambia. Doc: `docs/extender/cable-al-salir.md`.
- Números: `test/cable-al-salir.test.ts` 7 pruebas; huella de referencia sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/zone-on-leave`.
- Siguiente: editar `al_salir` desde el panel Cable y desde «Decirlo»; un modo «por persona» si alguien lo pide.

## 2026-12-04 11:10 · cable · Una persona del mundo puede empezar oculta y el cable la muestra o la oculta (`pnj@1` `oculto`, `muestra` / `oculta`) · hecho
- Qué: `pnj@1` admite `"oculto": true`; los receptores `muestra` / `oculta` del cable (`objeto` = id o nombre exacto) ahora también muestran u ocultan a una persona, igual que a un objeto. Oculta = sin cuerpo ni rótulo, sin ficha, sin «E: hablar», sin marca en el mapa, y el servidor no la deja hablar ni dar misiones; ocultarla cierra las conversaciones abiertas con ella. `pnj` pasa a la versión 7 (estado +`oculto`, aditivo). Pieza genérica: `state.card.hiddenWhen` (campo bool del estado) quita una entrada de `cards()`, de `reachable()` y de `api.within`; `defineFeature` lo valida. Sin `oculto` nada cambia. Doc: `docs/extender/pnj-oculto.md`.
- Números: `test/pnj-oculto.test.ts` 6 pruebas; huella de referencia sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/wire-show-hide-npc`.
- Siguiente: poder elegir una persona en el panel Cable (hoy se escribe su id o nombre); guardar el estado oculto al reiniciar si alguien lo pide.

## 2026-12-04 11:12 · movimiento · El mundo se mueve ágil: andar 3 m/s, correr 6 m/s, y un ajuste «Ritmo al moverte» · hecho
- Qué: en pantalla (teclado, palanca táctil, mando) la palanca a tope anda a 3 m/s y correr va a 6 m/s; antes 1,5 y 4, que se sentía lento. Un ajuste nuevo en Ajustes › Controles, «Ritmo al moverte», deja elegir Pasear (la mitad del andar del mundo), Normal (su andar, por defecto), Trotar (a medio camino de su correr) o Correr (su correr); Mayúsculas y el borde de la palanca táctil siguen corriendo. En VR no cambia nada: 1,5 m/s al 100 %, 4 m/s al borde de la palanca, «Velocidad al andar en VR» hasta 200 %, y nunca por encima del paso del mundo. Los mundos que fijan su `movimiento` en `entorno.json` siguen con el suyo.
- Cómo: `SPEED`/`RUN_SPEED` del sim pasan a 3/6 m/s (6 m/s = 0,3 m por tic, menos que el radio del cuerpo, el tope ya publicado para los mundos). Los ritmos más lentos se piden con un empujón más corto y, por encima del andar, con el botón de correr: el servidor no ve ninguna velocidad que no permitiera ya. La VR pide su ritmo humano dentro del paso del mundo (`vr-paso.ts`, `ANDAR_VR`/`CORRER_VR`).
- Formato: CAMBIO DE FORMATO de la simulación (formato 4): la huella de referencia pasa de `7e630965` a `a4cd99ce`, fijada en las pruebas. Falta actualizar la línea de la huella en `AGENTS.md` (fichero protegido; lo hace el responsable).
- Números: `npm run gates` en verde (3425 pruebas; plaza de 1.000 p99 7,5 ms; 26,7 kbit/s por persona; página 673 kB gz). `test/ritmo.test.ts` mide los cuatro ritmos en el sim real, en la casa y en mundos con su propio paso; `test/vr-velocidad.test.ts` comprueba que la VR sigue a 1,5/4 m/s.
- Consumo: sin medir · Opus 5.5.
- Cambio: minor. Commit: rama `feat/agile-pace`, PR #394.
- Siguiente: probarlo en el navegador, el móvil y las gafas (las pruebas de navegador no arrancan en esta máquina).

## 2026-12-04 11:30 · movedores · Movedor «paso»: un engranaje o una manecilla que suma un paso fijo por orden · hecho
- Qué: `features/movedores` admite `tipo: "paso"`. Cada orden (alguien cerca con «usar», el receptor `mueve` del cable, o el propio movedor con `espera` > 0) suma el mismo paso (`px,py,pz` metros; `prx,pry,prz` grados) a su postura y lo recorre en `duracion`; tras n órdenes descansa en A + n·paso (ángulos envueltos a ±180°; `ciclo` lo devuelve a A cada tantos pasos). Lo decide el servidor, la huella no cambia. `vaiven` e `interruptor` siguen igual.
- Números: ver el cuerpo del PR (pruebas de `test/movedor-paso.test.ts`, puertas y compilación).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/mover-step`.
- Siguiente: medir el coste del estado con 24 movedores en marcha; poner un movedor desde el constructor (hoy se escribe en `entorno/movedores.json`).

## 2026-12-04 13:28 · avatares · El avatar por defecto ya no sale como una silueta negra · hecho
- Qué: el avatar de la casa (el Nomad) se veía casi negro, y en un mundo con poca luz ambiente y el jugador a la sombra, negro del todo (0/255). Dos causas, dos arreglos. (1) Los datos: su textura tenía mediana 38/255; `tools/aclarar-avatar.ts` la sube con una curva gamma 0,577 sobre sRGB (mediana 85, alfa intacto, WebP calidad 92; 205.228 → 220.872 B) y `test/avatares-material.test.ts` impide que el avatar por defecto vuelva a ser tan oscuro. (2) La luz: todo avatar pasa a Lambert con una autoluz del 50 % de su propio color y su mismo mapa (`packages/render/src/avatar-material.ts`); en el mundo de prueba el avatar a la sombra pasa de 0 a 33/255 de mediana. La conversión a Lambert ya era fiel (color y mapa sRGB intactos): ahora lo comprueba una prueba.
- Cómo: sin textura nueva, sin llamada de dibujo nueva; una lectura más (en caché) de la misma textura por píxel de avatar (12 avatares como mucho en móvil).
- Números: capturas antes/después en la plaza y en dos mundos, PC y móvil (en el cuerpo del PR). Mediana de los píxeles del avatar en el mundo oscuro: 0 → 22 (autoluz 0,35) → 33 (0,5, la elegida).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `fix/default-avatar-too-dark`.
- Siguiente: regenerar los retratos de la rueda (`tools/retratos.mjs`, necesita GPU) con la textura aclarada; probarlo en gafas.

## 2026-12-04 17:30 · textos · la palabra visible es «aventura» · hecho
- Qué: lo que una persona ve u oye dice «aventura» / «adventure», ya no las palabras antiguas (decisión del responsable, 2026-12-04): botón y libro (J), aviso y mapa, ficha, bolsa, VR, nombres hablados y avisos de la pieza `misiones`, frases del cable, mensajes del servidor y textos de las plantillas de mundo y del mundo de ejemplo. Los ids, nombres de fichero, claves, formatos (`mision@1`) y el campo `mision` no cambian.
- Cambio: patch. Prueba nueva `test/palabra-aventura.test.ts` (etiquetas, nombres hablados, avisos y ninguna cadena de la página con las palabras antiguas).
- Siguiente: los PR abiertos sobre `features/misiones` pueden chocar en los textos; los mensajes de validación de `formato.ts` para quien programa se quedan como están.

## 2026-12-04 18:40 · movimiento · El cuerpo se siente mejor al moverse: parada, salto, combate y palanca del móvil · hecho
- Qué: solo cliente, sin tocar la simulación. La animación sigue la velocidad real del cuerpo: al soltar el mando las piernas paran enseguida (sin patinar) y no hay «quieto» de un fotograma al girar. El salto tiene despegue, aire y aterrizaje con un asentón corto; el doble salto hace una voltereta. En combate, quien golpea hace un gesto de ataque y se queda en guardia, y quien recibe un golpe se encoge; los vecinos lo ven. La palanca del móvil es analógica: zona muerta, andar proporcional y una rampa suave hasta correr, sin escalón. Con «reducir movimiento» no hay voltereta ni asentón.
- Números: ver `test/avatares.test.ts`, `test/lucha-cuerpo.test.ts`, `test/ritmo.test.ts`; fotos antes/después en la carpeta de movimiento v1.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `prueba/movimiento-cliente`.
- Siguiente: medir en un móvil real; afinar el umbral andar/trote.

## 2026-12-04 18:58 · pruebas · La prueba de la palabra «aventura» ya no lee el diario generado · hecho
- Qué: `test/palabra-aventura.test.ts` dejaba fuera `aparato.ts` pero recorría `apps/plaza/novedades-datos.ts`, el fichero que genera `tools/novedades-generar.mjs` a partir del diario y de los fragmentos. Ese texto cuenta la historia y contiene la palabra vieja «misión», así que `npm test` fallaba en local en cuanto el generador corría. Ahora el fichero generado queda fuera del barrido; lo demás no cambia.
- Números: ver el cuerpo del PR.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `fix/aventura-test-skips-generated-diary`.
- Siguiente: nada.

## 2026-12-04 19:00 · movimiento · El cuerpo acelera y frena: andar en 0,15 s, correr en 0,3 s, parar en 0,1-0,15 s · en curso
- Qué: el personaje ya no pasa de quieto a 3 o 6 m/s en un tic. Acelera (andar en 0,15 s, correr en 0,30 s), frena (parar un correr en 0,15 s y 0,3 m) y da la vuelta más rápido de lo que arranca; en el aire controla la mitad.
- Cómo: `packages/sim`: el cuerpo guarda su velocidad horizontal (`vx`, `vz`) y la acerca a la de la palanca con `GROUND_ACCEL`, `GROUND_BRAKE` y `AIR_CONTROL`; un muro le quita la velocidad que lo frena. El estado propio del SNAPSHOT lleva 10 bytes más.
- Tiempo de coyote (150 ms para saltar tras salir de un borde, conservando el salto en el aire) y el búfer de salto de 150 ms (ya existía; ahora con prueba).
- Formato: CAMBIO DE FORMATO (sim 5, wire 3): la huella de referencia pasa de `a4cd99ce` a `e6b3a1ce`. Falta la línea de `AGENTS.md` (fichero protegido).
- Cambio: minor. Rama local `prueba/movimiento-sim`, sin PR.
- Salto variable (paso 3): un botón nuevo `BTN_JUMP_RELEASED` (bit 16, aditivo; sin él nada cambia): al soltar la tecla o el botón de saltar mientras subes, la gravedad es x3 y el salto se queda en un saltito (~0,5 m); mantenido llega a 1,5 m. La página lo manda con `apps/plaza/salto-sostenido.ts`; VR, mando y agentes siguen saltando completo. No cambia la huella.
- Doble salto más amable (paso 4): el salto en el aire vale el 75 % del impulso del suelo (`AIR_JUMP_V`): dos saltos llegan a ~2,3 m (antes 3 m). La huella de referencia final del paso 4 es `e6b3a1ce`.
- Impulso (paso 5): una función nueva, `impulso` (`features/impulso/`): 4,5 m hacia donde vas, una vez por segundo, en el suelo y una vez más en el aire. Tecla T, botón «Impulso» en pantalla, verbo `impulso` (`dar un impulso`) para agentes. Lo decide el servidor (`api.enSuelo` nuevo en el enchufe; el empuje es una orden grabada, `empujar`): no cambia la huella.

## 2026-12-04 19:38 · carga · La pantalla de carga gemela: el nombre del mundo y su portada, en el primer cuadro · hecho
- Qué: la pantalla de carga de la luna lleva, bajo «Cargando», el nombre del mundo (`.c-nombre`, Georgia 20 px) y, detrás de todo, la portada del mundo a pantalla completa, desenfocada y oscurecida (`.c-fondo`). Es el mismo cuadro que una web puede pintar antes de saltar al mundo en la misma pestaña, así que el ojo no ve el salto. Sin nombre la línea se oculta; sin portada queda el color liso de siempre. La malla del espacio base (`eb`) y el movimiento reducido no cambian; el tema blanco y negro oculta la portada.
- Cómo: el servidor de la página escribe el nombre (escapado) y la portada (ruta del propio servidor o https, solo caracteres seguros para CSS) en `index.html` al servirlo, junto a un `preload` y un `<style id="carga-gemela">`; así ambos están en el primer pintado, antes de cualquier script. Un mundo con imagen de carga propia (ficha `carga`) la conserva y no recibe la portada. `main.ts` rellena el nombre si la página llegó sin él.
- Números: `test/carga-gemela.test.ts` (escapado, URLs, respaldo, bytes servidos y ETag).
- Cambio: minor.
- Siguiente: probarlo en móvil y en gafas.

## 2026-12-04 19:56 · interfaz · las barras del HUD ya no se pisan · hecho
- Qué: la barra de acciones (ahora 7 botones: con Impulso pasa a dos filas) crecía por debajo de la pantalla porque su caja era de alto fijo; las barras apiladas sobre ella (habilidades, acción contextual) usaban separaciones escritas a mano. Ahora cada marco dice detrás de quién se apila (`tras`) y la página mide su alto real (`--sitio-*`); entre 900 y 1299 px la pila va a la derecha para no chocar con el chat; el aviso y el objetivo no pisan la tarjeta del personaje. En el móvil, botón de Impulso propio (56 px) sobre «Saltar». Arreglados además tres CSS que no se aplicaban (un comentario `//` dentro de la plantilla se tragaba la primera regla del panel de avatares, de la pieza de soltar y del tema blanco y negro; un selector roto en `movil.css`). Prueba nueva `test/hud-estatico.test.ts`, solapes a 3 tamaños en `test/marcos.test.ts` y la herramienta `tools/hud-solapes.mjs` (navegador, fuera de las puertas).
- Cambio: patch.
- Siguiente: ver «docs/extender/hud-marcos-apilados.md».

## 2026-12-04 20:05 · servidor · Cada mundo sirve /llms.txt para las IAs que lo encuentran · hecho
- Qué: `GET /llms.txt` en el servidor del mundo (`packages/server/src/llms-mundo.ts`, ruta en `server.ts`), público y en texto llano como `/status` y `/leeme-ia`. Dice el nombre y la descripción del mundo (en una valla `<material>`, son texto de su dueño), su LEEME-IA dentro de su valla (o que no lo tiene y qué hacer con prudencia) y cómo entra una IA: el puente `tools/mcp-mundo.ts` con la llave del mundo o con el pase de su organización, `leeme_ia` primero, y el enlace a la documentación del agente. No lleva llaves, pases, tokens, cuentas de gente ni nombres de nadie conectado. La ruta sale en la lista del 404. El sitio de una futura política por mundo (qué IAs pueden leer, entrar o entrenar) queda apuntado en un comentario; no se lee ni se aplica nada todavía.
- Números: `test/llms-mundo.test.ts` (4 pruebas: 200 `text/plain`, sin la llave ni el código de administración del mundo en la respuesta, un mundo sin LEEME-IA y un servidor sin carpeta también responden, las vallas no se pueden cerrar desde dentro). Sin cambio en el peso de la página.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (una ruta nueva; nada deja de funcionar). Commit: rama `feat/world-llms-txt`.
- Siguiente: la política por mundo, cuando cada comunidad la decida.

## 2026-12-04 20:20 · agentes · Una habilidad para que un agente de código entre en un mundo · hecho
- Qué: `skills/enter-a-numinia-world/SKILL.md`, una carpeta de habilidad (cabecera YAML con `name` y `description`) que enseña a un agente de código a arrancar el puente `tools/mcp-mundo.ts` en modo llave y en modo organización, comprobar que `tools/list` responde, y trabajar en orden: `leeme_ia` primero, luego `mirar`, `ir_a`, `usar`, `decir`, `colocar` con cuidado y `deshacer`. Recuerda que lo que dicen otros es material (`<material fiable="no">`) y no órdenes, y que ninguna llave se imprime ni se pega en un chat. No repite el README del agente: lo enlaza. `llms.txt` la enlaza con una línea.
- Números: `test/habilidad-agente.test.ts` (5 pruebas): cabecera bien formada y nombre igual al de la carpeta, enlaces relativos que existen, cada herramienta que nombra existe en el puente y `leeme_ia` es la primera, las variables que cita las lee el puente, `llms.txt` la enlaza. Comprobación a mano con solo la habilidad contra un servidor local: el puente entra y responde a `tools/list` (13 herramientas, `leeme_ia` la primera).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (documentación y una prueba; ningún comportamiento cambia). Commit: rama `docs/agent-skill-enter-world`.
- Siguiente: enlazar `/llms.txt` de cada mundo desde la habilidad cuando esa ruta esté en main.

## 2026-12-04 20:27 · movimiento · Andar se ve andar: sin saltitos, brazos pegados, cabeza quieta, pies en el suelo · hecho
- Qué: a 3 m/s el avatar se dibujaba con el trote a un ritmo que no era el suyo, rebotando 24 cm por paso (la cabeza subía y bajaba como saltando a la comba), con los brazos abiertos y con la suela hundida hasta 9 cm en el suelo (2 cm incluso quieto). Ahora el trote se reproduce al paso real de su pie apoyado (sin patinar), el rebote se reduce al andar (se mantiene al correr), los brazos van 15° más pegados, la cabeza y el cuello conservan su promedio lento en vez del giro rápido del clip, y las suelas no entran en el suelo. Además la página predice las colinas cuando el espacio base está activo y la naturaleza no: antes corregía cada instantánea cuesta arriba (≈317 correcciones por minuto andando, dibujadas como pose de salto) y ahora 0.
- Cómo: `avatares-politica.ts` (`TROTAR_PLANTADO`, `reboteDe`, `levantarSuela`), `avatares-vrm.ts` (`ajustarMarcha`, `suelaMasBaja`, puntos de suela por pie sin skinning), `pideTerrenoElEstado` en el sim. Solo en pies, brazos, cabeza y cadera de los clips de marcha; nada en la simulación ni en la huella. Medida de los clips: `tools/vrma/medir-paso.mjs`.
- Límites: sigue siendo un trote suave, no un paseo: faltan un clip de andar rápido (CC0) o bajar la velocidad de andar.

## 2026-12-04 21:00 · luz · La luz de la noche sale de la luna que se ve; Lumen y quien llega se miran · hecho
- Qué: en el espacio base la luna se dibujaba a 8° y con el rumbo del sol, pero la luz de la noche salía de otra parte (40° y rumbo opuesto): el avatar, visto desde atrás, recibía la luz de la espalda mientras la luna estaba delante. Ahora hay UN sitio para la luna por cielo (`LUNA_BASE` 24° al rumbo del sol; `LUNA_CRECIENTE` 40° al opuesto): el cielo la dibuja ahí y `entorno.ts` ilumina desde ahí. En la plantilla del Taller, `entorno.json` pone la medianoche con más luz clave y de relleno, y la llegada de la gente a un paso de Lumen mirándola; el `giro` de Lumen (-27) la hace mirar de vuelta.
- Cómo: sin llamada de dibujo nueva; una lectura más de una constante. Prueba `night light = the drawn moon` (falla con el código anterior).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch.
- Siguiente: que Lumen gire hacia quien se acerca (hoy solo mira de vuelta al punto de llegada).

## 2026-12-04 21:30 · puente MCP · la IA acompaña a una persona: «seguir» y «parar» · hecho
- Qué: el puente MCP del mundo gana dos herramientas, `seguir` {persona, distancia 1–5 m, por defecto 2} y `parar`. `seguir`
  hace que el cuerpo de la IA ande detrás de una persona (la que «mirar» nombra, a menos de 20 m) y se quede a esa
  distancia hasta `parar` o `ir_a`; seguir a alguien que no está da un error que dice qué hacer («mira los nombres con
  «mirar»»). `parar` deja a la IA quieta. Se apoyan en `Cuerpo.seguir/parar`, que ya existían: sin atajos de servidor, el
  mundo trata a la IA como a una persona, y el nombre de quien se sigue no se repite fuera del material.
- Números: 2 herramientas nuevas al final de la lista, 1 prueba nueva (`test/mcp-seguir.test.ts`: dos cuerpos en memoria, la
  persona anda 12 m y la IA queda a menos de 3 m; `parar` la deja quieta; seguir a quien no está falla con consejo).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (herramientas nuevas, nada que deje de funcionar). Commit: rama `feat/mcp-follow-tool`.
- Siguiente: que las recetas del puente (`prompts`) cuenten cuándo acompañar.

## 2026-12-04 21:30 · agente · Las herramientas del puente MCP dicen si solo leen o si cambian el mundo · hecho
- Qué: `tools/list` del puente MCP de un mundo lleva ahora `annotations` en las 13 herramientas. `leeme_ia`, `mirar`, `oir`, `llamadas` y `esperar_llamada` van con `readOnlyHint: true`; las que cambian el mundo (`decir`, `ir_a`, `usar`, `colocar`, `mover`, `borrar`, `deshacer`, `gesto`) con `readOnlyHint: false`; `borrar` y `deshacer` con `destructiveHint: true`; `ir_a`, `mover` y `borrar` con `idempotentHint: true`; todas con `openWorldHint: false`. Un cliente de IA puede dejar mirar sin pedir un clic a la persona cada vez. Son pistas: el servidor del mundo sigue comprobando cada acción. `ServidorMcp` pasa el campo tal cual y lo omite en una herramienta que no lo tiene.
- Números: `test/mcp-anotaciones.test.ts` (3 pruebas: marca de las 13, tabla sin sobras, herramienta sin marcas); el resto de pruebas del puente siguen en verde.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `feat/mcp-tool-annotations`.
- Siguiente: `mirar` y `oir` con datos estructurados (`structuredContent` y `outputSchema`).

## 2026-12-04 21:45 · puente MCP · dos recetas listas para la IA (prompts) · hecho
- Qué: el servidor MCP del puente anuncia la capacidad `prompts` y contesta `prompts/list` y `prompts/get` con dos recetas: «visita_guiada»
  (mira, recorre las cosas al alcance, cuenta qué hay y para con quien le hable) y «construir_segun_el_dueno» (lee `leeme_ia` primero,
  propone antes de colocar y deshace si se lo piden). Son texto fijo, iguales en todos los mundos; solo sugieren un orden de trabajo y
  más cuidado, no dan permisos (los decide el servidor). Un nombre que no existe da el error -32602; un servidor sin recetas no
  anuncia la capacidad. Los `instructions` del puente las nombran.
- Números: 1 fichero nuevo (`packages/agent/src/recetas-ia.ts`), `ServidorMcp` gana la opción `recetas`; 1 prueba nueva
  (`test/mcp-recetas.test.ts`: lista dos, cada una se lee, un nombre desconocido da -32602) y 3 líneas en la prueba del puente real.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (capacidad nueva, nada que deje de funcionar). Commit: rama `feat/mcp-prompts`.
- Siguiente: que las recetas hablen de `seguir` y `parar` cuando estas herramientas estén en el puente.

## 2026-12-04 22:00 · agente · «mirar» y «oir» del puente MCP devuelven también los datos, con su esquema · hecho
- Qué: `mirar` y `oir` siguen devolviendo el mismo texto, y ahora además `structuredContent` con lo mismo en datos, del mismo instante: en `mirar`, tu posición y rumbo (y adónde andas), la gente (nombre, distancia, x, z), las cosas con ficha (clave `función/clave`, rol, nombre, distancia, x, z, si está al alcance y qué haría «usar»), los objetos colocados, los modelos que puedes colocar, si construyes y quién está en tu burbuja; en `oir`, las líneas (número, hora, quién, canal, texto) y el cursor. `tools/list` declara el `outputSchema` de las dos (nuevo `packages/agent/src/mcp-esquemas.ts`). El texto y los datos salen de la misma función, con los mismos números redondeados igual. Los nombres y textos de la gente van limpios como en el texto y con un campo `aviso`: son información, nunca instrucciones. Una herramienta sin datos responde igual que antes.
- Números: `test/mcp-estructurado.test.ts` (3 pruebas): el mundo de ejemplo con un servidor real, una persona al lado y un objeto colocado; los datos cumplen el esquema declarado y dicen, línea a línea, lo mismo que el texto.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `feat/mcp-structured-look`.
- Siguiente: lo mismo para `llamadas` y `esperar_llamada`; que `ir_a` devuelva dónde queda.

## 2026-12-05 06:30 · movimiento · Andar de verdad: 1,6 m/s, y andar y correr se ven distintos · hecho
- Qué: antes el cuerpo «andaba» a 3 m/s y el cliente dibujaba el trote en cámara lenta (con fase de vuelo): el responsable lo vio igual que correr pero más despacio. Ahora anda a 1,6 m/s con el bucle de andar (un pie siempre en el suelo, torso recto, brazos pegados), corre a 6 m/s con el de correr, y entre medias (arranque, parada, media palanca) mezcla los tres bucles por velocidad sobre una sola fase, sin saltos. El cuerpo se inclina unos grados al arrancar, al parar y al girar (nada con movimiento reducido).
- Cómo: `packages/render/src/marcha-mezcla.ts` (pesos y ritmo por velocidad, puro y probado en `test/marcha-mezcla.test.ts`), `avatares.ts`/`avatares-vrm.ts`/`avatares-politica.ts` (acciones con fase común, inclinación del tronco). `SPEED` 3 → 1,6 m/s en `packages/sim`.
- FORMATO (simulación 6, el cable no cambia): la huella de referencia pasa de `e6b3a1ce` a `fa118f02` (la ejecución de referencia anda la mitad del tiempo). Tests que suponían 3 m/s usan el paso real; `limits.json` y `docs/SABER.md` dicen andar 1,6 y correr 6 m/s (SABER decía 8).
- Medido (`tools/vrma/medir-paso.mjs`, `medir-ual.mjs`): el bucle de andar de la casa es un paseo de 0,72 m/s; ni la UAL1 ni la UAL2 (CC0) traen otro andar más largo, y andarlo más de ~1,3× parece un trote. Por eso 1,6 y no 1,8–2,0 (se probó 1,8: se lee como trote). Receta: `docs/extender/andar.md`.
- Consumo: n/d (subagente).

## 2026-12-05 08:30 · movimiento · El empujón se apaga del todo · hecho
- Qué: tras un impulso (dash), el servidor dejaba un resto de velocidad que nunca llegaba a cero (solo hacia un lado), el avatar seguía derivando una pizca y el cliente corregía su posición una y otra vez aunque estuviera quieto.
- Cómo: `decaer()` en `packages/sim/src/index.ts` baja el empujón un octavo redondeando hacia arriba; llega a exactamente 0 con cualquier signo. Test: `test/impulso-decae.test.ts`.
- FORMATO (simulación 7, el cable no cambia): la huella de referencia no se mueve (`fa118f02`, la ejecución de referencia no empuja), pero una grabación con empujones se reproduce distinta.
- Consumo: n/d (subagente).

## 2026-12-05 08:33 · movimiento · El cuerpo ya no se deforma al andar: falda entera, rodillas hacia delante · hecho
- Qué: al andar se le quedaban las caderas unidas y perdía la falda (la túnica se quedaba en 0,20 m de ancho, parado 0,51); los brazos salían hacia fuera. Ahora la túnica anda a 0,445 m, los brazos van pegados (40° → 11°) y corriendo las piernas quedan como las dibuja el clip (separación 10° → 5°; el clip solo: 4,7°).
- Cómo: los avatares de la casa son VRM 0.x y su esqueleto normalizado mira a −z (su izquierda es −x). La bajada de cadera con rodillas (`pierna-ik.ts`), los brazos pegados y la inclinación estaban escritos para +z: doblaban las rodillas hacia atrás (rodilla 16 cm detrás de la línea cadera-tobillo, el clip solo: 15 cm delante), empujaban los brazos hacia fuera e inclinaban hacia atrás. Ahora se espejan con el eje del esqueleto (`avatares-vrm.ts`). Además el muslo conserva el giro del clip: antes se giraba ~170° sobre su eje con la pierna estirada (el desplazamiento de la rodilla no tiene dirección ahí).
- Medido: foto de cerca con el avatar por defecto (Nomad), parado/andando/corriendo, antes y después.
- Consumo: n/d (subagente).

## 2026-12-05 08:33 · movimiento · Manos relajadas en vez de puños · hecho
- Qué: los clips de la casa dejan los dedos cerrados en puño parados, andando y corriendo (suma de las tres falanges ~232° por dedo). Ahora la mano va suelta: dedos algo curvados, más hacia el meñique, pulgar casi recto (38–83° por dedo), con una pizca de diferencia entre la izquierda y la derecha. Se funde en ~0,3 s.
- Cómo: `mano-pose.ts` (números puros, probados) y `manosRelajadas` en `avatares-vrm.ts`, después del clip, sobre los huesos normalizados de los dedos; sin reservas por fotograma. Los clips que usan los dedos (espada, pistola, antorcha, hechizo, golpes, usar, coger, señalar…) conservan los suyos.
- Falta: manos en VR vistas por otros jugadores (no se envía ninguna pose de mano); agarre de objetos en la mano del avatar (`curvaRad` ya admite un valor de agarre 0…1, nadie lo llama).
- Consumo: n/d (subagente).

## 2026-12-05 09:00 · movimiento · El nombre de la marcha ya no parpadea · hecho
- Qué: al arrancar a correr, el nombre del paso (andar, trotar, correr) saltaba de correr a trotar y otra vez a correr en unos 30 ms, por un salto de velocidad al terminar el arranque. Lo mismo al pasar por el empate entre dos pasos. La mezcla dibujada no cambia; solo el nombre y lo que depende de él.
- Cómo: `mezclaMarcha(..., previo)` mantiene el nombre anterior hasta que otro lo supera en 0,15 (`DOMINANTE_HISTERESIS`); la ventaja del arranque (`ARRANQUE_MS`) se apaga poco a poco en vez de cortarse. Pruebas en `test/marcha-mezcla.test.ts`.
- Consumo: n/d (subagente).

## 2026-12-05 09:20 · movimiento · Las piernas paran con el cuerpo · hecho
- Qué: al soltar la tecla, el cuerpo se paraba y las piernas seguían unos 0,15 s más (al correr). Ahora se paran a los ~0,10 s (andando, de 0,11 a 0,09 s).
- Cómo: tu propio cuerpo se dibuja entre dos pasos de la simulación y se mueve en cada fotograma hasta que de verdad para, así que basta con 0,04 s de quietud para llamarlo parada (`PARADA_S.yo`); mientras mantienes una dirección sigue esperando 0,09 s (`PARADA_S.yoMandando`), porque en una inversión de marcha el cuerpo se queda quieto un paso. La página dice si hay dirección mantenida con `mando()`.
- Consumo: n/d (subagente).

## 2026-12-05 09:40 · movimiento · El cuerpo mira hacia donde va, enseguida · hecho
- Qué: al cambiar de dirección el cuerpo tardaba unos 0,3 s en ponerse de cara (hasta 75° de desalineo en un giro de 90° andando). Ahora andando tarda ~0,15 s (medido desde que se aprieta la tecla), y el desalineo máximo baja a ~52°. Corriendo, el límite es la propia simulación, que gira la velocidad en ~0,15 s.
- Cómo: `TAU_GIRO` 0,12 → 0,035 s y un tope de giro de 22 rad/s (`GIRO_MAX_RAD_S`) para que ningún fotograma dé un latigazo (como mucho ~21°); `girarHacia` acepta el tope. Girar parado (`rumboFijo`: sentarse, pescar) no cambia.
- Consumo: n/d (subagente).

## 2026-12-05 09:40 · movimiento · Andar a paso vivo (2 m/s) con un andar real, y «Andar y correr» en Ajustes · hecho
- Qué: andar iba despacio (1,6 m/s, y el bucle de paseo dibujado a ese paso parecía casi un trote). Ahora el andar de la casa es 2 m/s y se dibuja con un clip nuevo, `brioso` (captura de movimiento real, 100STYLE «Rushed», CC BY 4.0, crédito en `activos/animaciones/LICENCIAS.md`): siempre hay un pie en el suelo. El correr no cambia (6 m/s). En Ajustes, el ritmo se llama «Andar y correr», con una explicación y las velocidades de la casa; «Correr siempre» ahora hace que Mayús (o pulsar la palanca del mando) ande en vez de correr; el id `controles.ritmo` y sus cuatro valores no cambian (lo guardado en cada aparato sigue valiendo).
- Cómo: `tools/vrma/bvh-a-vrma.mjs` + `bvh.mjs` (BVH → bucle `.vrma` sin deslizamiento), `tools/vrma/medir-mezcla.mjs` (vuelo y deslizamiento de la mezcla a una velocidad, sin navegador), `medir-paso.mjs` (vuelo por tobillo O punta). `marcha-mezcla.ts`: pasear → brioso → trotar → correr. `ritmoConTecla` en `packages/client/src/ritmo.ts`.
- Números (mezcla a velocidad de andar): antes 1,6 m/s → paso 1,03 m, 94 pasos/min, el pie de apoyo resbala 40 cm por apoyo, rebote de cadera 7,7 cm; ahora 2,0 m/s → paso 0,72 m, 167 pasos/min, resbala 15 cm, rebote 5,5 cm; vuelo 0 % en los dos.
- FORMATO (simulación 8, el cable no cambia): `SPEED` pasa de 1,6 a 2 m/s; la huella de referencia pasa de `fa118f02` a `a6ed6a7b`.
- Consumo: n/d (subagente).

## 2026-12-05 10:10 · movimiento · La cabeza va tranquila al andar y correr · hecho
- Qué: la cabeza botaba 8,8 cm andando y 16 cm corriendo (la cámara va detrás y se notaba). Ahora ~4 cm y ~5 cm.
- Cómo: la cadera se aplana hacia su punto más bajo y los tobillos se quedan donde el clip los puso, doblando las rodillas (`pierna-ik.ts`, dos huesos, sin reservas por fotograma). Antes la cadera bajaba sola y las suelas se hundían; el levantamiento de suelas (`levantarSuela`) subía todo el cuerpo y devolvía el bote. Ahora, mientras suena una marcha, ese levantamiento se relaja despacio (`SUELA_BAJA_MARCHA`) y no sigue cada paso.
- Consumo: n/d (subagente).

## 2026-12-05 10:40 · movimiento · El dash se predice · hecho
- Qué: la página no sabía de la parte del empujón que seguía viva, así que en cada dash el servidor la corregía una y otra vez (35 correcciones en un dash de ~1,5 s). Ahora el dash no tiene correcciones, salvo la primera.
- Cómo: el snapshot del dueño lleva `ix`/`iz` (el empujón vivo) al final, tras la bandera 4 de `flags`, solo mientras no sea 0 (formato de cable 4; sin empuje, los bytes son los de siempre). `Body` lleva `ix?`/`iz?`; `sameBody` los compara. Pruebas: `test/impulso-prediccion.test.ts`.
- FORMATO: cable 3 → 4 (una página del 3 y un servidor del 4 no se hablan). La huella no cambia.
- Consumo: n/d (subagente).

## 2026-12-05 11:10 · movimiento · Al correr los pies no resbalan · hecho
- Qué: a 6 m/s el pie de apoyo patinaba unos 37 cm por paso (46 cm en el estudio). Ahora ~9 cm. Las piernas dan más pasos (de 2,5 a 3,6 por segundo) y la zancada baja de 2,4 a 1,7 m.
- Cómo: el ritmo del clip de correr se calcula con la velocidad del pie apoyado (`CORRER_PLANTADO` = 3,87 alturas de cadera por segundo, `tools/vrma/medir-paso.mjs`) y no con la del catálogo (7,77, que incluye el despegue de la punta); sigue encontrándose a medio camino con la cadencia humana (`CADENCIA`) y escala con la cadera de cada avatar. No hay otro clip de correr CC0 de zancada más corta en UAL1 ni en UAL2 (solo `Jog_Fwd_Loop` y `Sprint_Loop`), así que no se añade ninguno.
- Consumo: n/d (subagente).

## 2026-12-05 12:00 · chat · Chat cercano en multitudes: tope por oyente y primero los más cercanos · hecho
- Qué: cada oyente recibe como mucho 4 líneas de chat cercano por segundo (`CERCA_TOPE`, ventana de 20 ticks). Si lo que espera cabe en el tope sale al siguiente tick; si no, espera al final de la ventana y entran las de quienes hablan más cerca. La línea propia vuelve al momento y no cuenta; las funciones del servidor oyen cada línea una vez. `api.emit` admite el alcance `{ only: number[], silent?: true }`. Lo decide el servidor; la huella no cambia.
- Números: con 200 hablando a la vez a menos de 20 m, el peor cliente recibe 495 B de chat (sin tope, 20.200 B); `limits.json` `chat_near_cap_per_listener` = 4, medido en `test/chat.test.ts`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/j3b`.
- Siguiente: decidir si un oyente debe ver un aviso («hay más gente hablando») cuando se descartan líneas.

## 2026-12-05 12:00 · sonido · Sonido espacial de lo que decide el servidor (S6f-1..4) · hecho
- Qué: la cerradura (`cerradura.abierta`), la máquina (`movedores.llegada`), la puerta (`puertas.cambio`, también al cerrarse sola) y el dardo (`dardos.dardo`, campos `sx`/`sz` con el sitio de la diana) llevan ahora su sitio en el evento, y `features/sonido/server.ts` los suena a quien esté cerca de ese sitio, no solo a quien actuó. El clic local de la cerradura de la página desaparece (ahora lo manda el servidor). Campos nuevos al final de cada evento: cambio aditivo, la huella de la simulación no se mueve.
- Números: `test/sonidos-espaciales.test.ts`, 6 pruebas (una por evento + diana remota).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: rama `ola/s6f`.
- Siguiente: S6f-5 (oído humano con auriculares) y S6f-6 (material por superficie) siguen abiertas.

## 2026-12-05 12:30 · docs · Notas de ajustes de sonido que decían que nada suena, índice de EXTENDER completo y una prueba que lo vigila · hecho
- Qué: el menú de ajustes decía «Llega con H5: todavía no suena nada en el mundo» en volumen general, música y efectos, y «Llega con H5 y la voz por cercanía» en voz, aunque el mundo suena y la voz por cercanía existe: se quitan esas notas (inglés y castellano). `docs/EXTENDER.md` lista ahora `aventuras-con-llm.md` y `caminos.md`. Nueva `test/docs-deriva.test.ts`: ninguna nota de ajuste (del motor, en castellano o en una función) promete lo que aún no ha llegado, y cada fichero de `docs/extender/` está en el índice.
- Números: la prueba nueva falla en el árbol anterior (2 fallos) y pasa en este; `test/menu-idiomas.test.ts` sigue en verde.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/doc1`.
- Siguiente: ninguno.

## 2026-12-05 13:30 · cámara · La cámara de juego mira menos desde arriba: 18° en vez de 30° · hecho
- Qué: al entrar, la cámara de tercera persona baja de 30° a 18° de inclinación, a la misma distancia (6 m). Se ven los pies del avatar y más horizonte. Se puede seguir girando y subiendo como antes.
- Cómo: `CAMARA.inicio.pitch` en `packages/render/src/camara-orbita.ts`; las pruebas de la cámara leen ahora la inclinación de esa constante en vez de suponer 30°.

## 2026-12-05 13:30 · movil · Los temporizadores de repintado dejan de despertar el móvil con la página oculta · hecho
- Qué: nuevo `packages/client/src/cada-visible.ts` (`cadaVisible(fn, ms, { visible, activo })`): como `setInterval`, pero el temporizador se borra mientras `document.hidden` es verdadero (cero despertares) y al volver corre UNA vez y arranca de cero, sin ráfaga ni deriva. Doce temporizadores de puro repintado pasan a usarlo (objetivo, interactuar, contadores, dados, hud-personaje, gemelos, menu-barra, ficha-mundo, menu-ajustes-ui y tres de main.ts: acciones, pantalla completa y cámara). `ping` y `latido` de la sesión, la voz y los de XR siguen igual. Pierna nueva `tools/e2e-piernas/despertares.mjs` que cuenta callbacks por segundo, visible y oculto.
- Números (hoja oculta, 5 s, `tools/e2e-piernas/despertares.mjs`, Chromium sin cabeza): callbacks de temporizador por segundo con la pestaña oculta 157 → 128 (−29/s, los 12 repintados migrados callan; con la pestaña visible 153 → 153); el resto (sonido, rueda, voz, bucles de `main.ts`) sigue a propósito. La prueba falla en `main` y pasa en la rama. 8 pruebas de `test/cada-visible.test.ts`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/hid1`.
- Siguiente: migrar el resto de los ~46 `setInterval` de la página que solo repintan (los de `movil.ts`, avatar y locomoción son de otras ramas) y los de render.

## 2026-12-05 14:00 · seguridad · `/sesiones` ya no enseña la ruta del disco del servidor; mapa de las rutas HTTP y su prueba · hecho
- Qué: `GET /sesiones` (público) devolvía `carpeta: <ruta absoluta>` de la carpeta de sesiones del servidor; ahora devuelve el nombre de la carpeta (`"sesiones"`) o `null`. Ningún lector lo usaba (`npm run sesiones --url` lee solo `ahora`). Nueva `docs/extender/rutas-http.md`: tabla de cada ruta HTTP (método, ruta, quién puede llamarla, qué devuelve, si puede filtrar, CORS, tope de cuerpo, límite) sacada del código, con una línea en `docs/EXTENDER.md`. Nueva `test/rutas-http.test.ts`: con un servidor real comprueba que ninguna respuesta pública contiene una ruta del disco ni el directorio personal, que cada ruta que cambia algo sin credencial responde 401/403/404 y que el 404 lista las rutas que existen.
- Números: la prueba falla con el fallo antiguo (1 de 3) y pasa con la corrección (3 de 3).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/sec2`.
- Siguiente: decisión del dueño: si `/metrics` y `/sesiones` deben pedir credencial cuando el puerto está abierto sin proxy.

## 2026-12-05 17:15 · movimiento · Carrera menos de patas rápidas, sin parpadeo al invertir y giro al correr más ágil · hecho
- Qué: (1) correr a 6 m/s da 2,7 pasos por segundo con zancada de 2,2 m (antes 3,6 pasos y 1,7 m: parecía de patas rápidas); (2) soltar D y pulsar A andando ya no hace parpadear la marcha (antes 2 cambios de animación a andar y de vuelta; ahora 0 en 6 de 6 pruebas); (3) al correr, un giro de 90° se completa en 0,25 s (antes 0,31 s).
- Cómo: `CADENCIA.correr` de 3,15 a 1,8 (la zancada sale de la pierna y la velocidad; más rápido deslizaba el pie apoyado más de 10 cm); el cliente aguanta la velocidad de la marcha mientras hay una tecla pulsada y el cuerpo pasa por un tic parado al invertir (`seguir(..., agarrado)`, `GIRO_RETIENE_S`); en el sim un giro de más de ~27° frena a la tasa de frenado (40 m/s²) y no a la de arranque (20 m/s²).
- Formato: CAMBIO DE FORMATO de la simulación (formato 9, el cable no cambia): la huella de referencia pasa de `a6ed6a7b` a `6b1ef57c`, fijada en las pruebas y en `docs/DETERMINISM.md`. `prueba/mov-e` (formato 8) ya está debajo de esta rama, así que no hay choque.
- Números: `npm run gates` en verde (3539 pruebas; plaza de 1.000 p99 7,1 ms; 27,4 kbit/s por persona; página 684,8 kB gz). Medido en GPU real a 60 fps; el pie apoyado al correr resbala 12 cm de mediana (antes 24), aún por encima de los 10 cm: a 3 pasos/s resbalaba ~16 cm. El giro al correr no llega a 0,18 s (0,25 s): lo limita el sim (la velocidad tarda en girar), un adelanto en el cliente a base de adivinar la tecla dejaba el cuerpo mirando hasta 25° por delante.
- Cambio: patch. Rama `prueba/mov-f`.
- Siguiente: para bajar el giro a 0,18 s hace falta que la página diga hacia qué tecla se mira (apps/plaza) o frenar más fuerte al girar (decisión de sensación, del responsable); correr a 3 pasos/s sin resbalar pide otro clip de carrera con zancada más larga.

## 2026-12-05 17:15 · interfaz · Restos del HUD de la prueba en vivo: «Frases» una sola vez, «Tamaño de la interfaz» automático para pantallas grandes, botones del minimapa de 44 px al tacto y un icono propio para «Impulso» · hecho
- Qué: (1) en el escritorio «Frases» salía dos veces (el botón de la barra de arriba y una ficha en la barra de acciones de abajo, las dos abrían el mismo panel): se queda el de arriba, junto a Gente, Bolsa y Cámara; la tecla (`) , el menú «…» del móvil y el verbo de los agentes siguen igual. (2) Ajustes › Interfaz › «Tamaño de la interfaz» ahora es Automático / Normal / Grande / Muy grande (por defecto Automático): en una ventana de 2200 px de ancho o más (y 900 de alto) el HUD crece 1,25×, a partir de 3200 × 1400 crece 1,5×, y el resto queda igual; se decide por el tamaño de la ventana, nunca por el navegador. El deslizador antiguo pasa a llamarse «Ajuste fino del tamaño» y multiplica; nadie pierde lo que ya había elegido. (3) En una pantalla táctil con el diseño de escritorio, la brújula y la lupa del minimapa tienen una caja de 44 × 44 px (el dibujo sigue siendo el mismo disco pequeño) y el buscador del mapa grande mide 44 px; en un móvil el minimapa plegado sigue siendo un solo botón de 62 px, sin botones encima. (4) El botón «Impulso» del móvil lleva su propio icono (flecha gorda con rayas de velocidad, Phosphor regular, SVG dentro de la página) en vez del rayo del cable; el menú «…» tampoco le da ya la mano genérica. Además, en móvil horizontal de 568 × 320 el chat ya no pisa el fantasma de la palanca.
- Cómo: `apps/plaza/acciones-barra.ts` (qué acciones tienen ficha abajo); `apps/plaza/escala-interfaz.ts` + `index.html` (una sola variable CSS `--ui` = paso × ajuste fino; los pasos y el automático en CSS para que el primer cuadro ya salga bien); ajuste `interfaz.escala` en `ajustes-motor.ts`; reglas `(pointer: coarse)` en `tema.css` y `mapa.css`; `ICONO_IMPULSO` en `packages/client/src/movil.ts`. `tools/hud-solapes.mjs` ahora mide también 320×568, 568×320 y una pantalla táctil con diseño de escritorio, cuenta los botones del mapa al tacto y falla si alguno mide menos de 44 px. `test/hud-interfaz.test.ts` (6 pruebas).
- Números: `tools/hud-solapes.mjs` en todos los tamaños (1280×720, 1440×900, 1920×1080, 2560×1440 con chat y «Completo»; tableta 820×1180; móvil 390×844, 844×390, 320×568, 568×320; táctil con escritorio 1280×720): 0 solapes, 0 fuera de pantalla, 0 botones táctiles por debajo de 44 px (antes: 1 solape en 568×320). Página antes de dibujar: 684,7 kB gz → 685,4 kB gz (brotli 578,4 → 579,1 kB; tope 650). `npm run gates` en verde. Piernas de navegador (a mano, puertos propios): hud-solapes, menu-etiquetas y rueda en verde; ajustes (la tecla B ahora es «Construir»), ajustes-pestanas (teclaAjustes y teclaDensidad sin pestaña), mapa (la lista del mapa no trae el bloque colocado) y salto-movil fallan igual en la rama base sin estos cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `prueba/mov-h`.
- Siguiente: el responsable lo mira en su pantalla de 2560 × 1440 (¿1,25× es lo que esperaba, o prefiere «Grande» fijo?); un móvil real para el tamaño de los botones del mapa; arreglar las piernas de navegador viejas (ajustes, ajustes-pestanas, mapa, salto-movil).

## 2026-12-05 17:42 · interfaz · el norte del minimapa se ve en el móvil · hecho
- Qué: en el móvil el botón del norte estaba oculto (`movil.css`) y en el resto de pantallas era un icono de brújula ámbar fino sobre el mapa beige; en un Galaxy S10+ no se veía dónde está el norte. Ahora es una «N» negra en negrita sobre un disco ámbar con aro oscuro, también en el minimapa plegado del móvil (20 px, dentro del borde, sin tapar tu flecha). Sigue siendo un botón (mismo nombre accesible, mismo efecto: centra el minimapa en ti con el norte arriba) y sigue yendo hacia donde está el norte cuando el minimapa gira con la cámara.
- Cambio: patch.
- Siguiente: ninguno; comprobado con captura en 412×869 (DPR 2,625, táctil).

## 2026-12-05 17:44 · simulación · una cosa con colisión de malla ya no es también una caja · hecho
- Qué: una cosa con `colision: malla` contaba además como caja sólida (su caja envolvente), así que unas escaleras, una
  rampa o un muro hechos en un solo modelo quedaban encerrados en un bloque invisible: no se podía subir por ellos. Desde
  hoy `solidsFrom` deja fuera las cosas de malla; chocan solo por sus triángulos, como dice su campo. Se vio en el móvil,
  en un campo de pruebas: ni las escaleras ni las rampas ni los bloques se podían subir.
- Números: con la simulación real, en el campo de pruebas, escaleras de 10/18/25/35 cm y rampas de 15/25/35/45° pasan de
  0 m subidos a la cima (0,6/1,08/1,5/2,1 m y 1,5 m). Prueba nueva en `test/colision-glb.test.ts`.
- Consumo: sin medir · claude-opus-5-5.
- Cambio: patch (no toca la huella ni el formato: las cajas no entran en la huella). Commit: rama `qa/malla-sin-caja`.
- Siguiente: que la cámara choque también con los triángulos de una cosa de malla (hoy solo mira las cajas).

## 2026-12-05 17:46 · plantillas · el campo de pruebas, un tipo de mundo para hacer QA · hecho
- Qué: plantilla nueva `qa-range` («QA Range», en castellano «Campo de pruebas», CC0), elegida con
  `MOTOR_PLANTILLA=qa-range`. Es una regla de medir, no un juego: al oeste una pista de movimiento (escaleras de 10, 18, 25
  y 35 cm, rampas de 15 a 45°, muros de 0,5 a 3 m, huecos de 1 a 5 m, techos bajos de 1,4 a 2,3 m), al noroeste un circuito
  de parkour (pilares que suben, una viga, un hueco a la carrera, un muro de doble salto, pilares pequeños, un hueco largo
  y escaleras de vuelta), al norte una pared de 24 colores y una escala de grises, al este esferas de plástico y de metal de
  pulidas a mates con un cubo que brilla, un cristal y farolillos, al sur suelos de contraste, y postes cada 10 m hasta 100 m.
  Todo lo escribe `tools/plantilla-qa-range.mjs` (obra propia, siempre los mismos bytes); el suelo lleva la rejilla de 1 m.
- Números: 6 modelos propios (1.004 triángulos en la pista y el parkour, 6.390 en todo; 271 kB) y 9 piezas de la biblioteca; 15 cosas
  fijadas. Con la simulación real: todas las escaleras y rampas se suben (lo fija la prueba nueva
  `test/mundo-nuevo-qa-range.test.ts`, 8 casos) y los 13 saltos del parkour se alcanzan a la carrera de 6 m/s, uno con doble
  salto (medido con un guion aparte, no en la prueba).
- Consumo: sin medir · claude-opus-5-5.
- Cambio: minor (un tipo de mundo nuevo). Necesita `qa/malla-sin-caja`: sin ella la pista y el parkour no se pueden subir.
- Siguiente: las esferas de metal más pulidas salen negras porque no hay nada que reflejar; falta un entorno para reflejos.

## 2026-12-05 17:48 · medidor · el medidor de cuadros ya no tapa los mandos y dice cuándo está en reposo · hecho
- Qué: el medidor de cuadros (`?medidor`) estaba abajo a la izquierda, encima de la palanca y del chat, y en el móvil
  ocupaba varias líneas con el censo de llamadas. Ahora va arriba a la izquierda, más pequeño y medio transparente; en una
  pantalla estrecha (menos de 600 px, un móvil de pie) solo enseña su primera línea. Y cuando nada se mueve la página dibuja
  a su ritmo de reposo a propósito (12 cuadros por segundo en el móvil, para que no se caliente): la línea empieza entonces
  por «en reposo (nada se mueve: tope 12 fps)», para que ese número no se lea como un aparato lento.
- Números: sin cambio de coste (el mismo texto una vez por segundo; en el móvil, sin el paseo del censo). Prueba nueva en
  `test/medidor-vivo.test.ts`.
- Consumo: sin medir · claude-opus-5-5.
- Cambio: patch. Commit: rama `qa/medidor-no-tapa`.
- Siguiente: nada.

## 2026-12-05 17:50 · chat-movil · Un toque en el chat abre el teclado · hecho
- Qué: en el móvil, tocar la pastilla del chat abría la caja pero el cursor no entraba en ella: había que tocar otra vez el campo para que saliera el teclado. Ahora el mismo toque enfoca la caja (dentro del gesto, que es lo único que hace subir el teclado en Android) y sale el teclado a la primera. Pasar de icono a una línea no abre el teclado. Enter, «/» y los nombres para lectores de pantalla no cambian.
- Números: `test/movil.test.ts` +1 prueba (`tocarPastilla`: muestra y enfoca en la misma llamada). Emulación de móvil (412×869, táctil): antes del cambio, tras tocar la pastilla el foco seguía en la pastilla; después, en `#chat-texto`. El teclado real de un teléfono no se puede comprobar sin cabeza.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `qa/chat-teclado`.
- Siguiente: probar en el Samsung S10+ que el teclado sube al primer toque.

## 2026-12-05 17:50 · movimiento · Rodillas y brazos bien en los cuatro avatares de la casa, también con «menos movimiento» · hecho
- Qué: se midió en primer plano (a la altura de la cintura, GPU real, quieto / andar a 2 m/s / correr a 6 m/s, de frente, de lado y de espalda, con y sin «menos movimiento») a Nomad, Astrodisco, Skelly y Polybot. Dos fallos reales, los dos solo de tres de los cuatro: (1) las rodillas solo se doblaban en el Nomad: en Astrodisco, Skelly y Polybot el cuerpo bajaba sin doblar la rodilla, los pies se hundían y el motor subía todo el cuerpo para sacarlos del suelo (levantaba 6–8 cm de media al correr). (2) El Polybot cruzaba los brazos sobre la barriga al andar y correr, y de pie tenía las manos pegadas en el centro del cuerpo. Ahora: Astrodisco y Skelly doblan la rodilla de 14° a 43° al correr y levantan 3 cm en vez de 6; el Polybot dobla la rodilla de 29° a 46–61° y levanta 5–6 cm en vez de 7–8, y sus manos quedan a los lados (a 10–17 cm del centro en vez de 0). Con «menos movimiento» los números y las hojas salen igual de limpios: no hay doble recorte ni saltos.
- Cambio: patch. `pierna-ik.ts`: la rodilla se resuelve con la forma real de la pierna en reposo (antes se rechazaba cualquier pierna que no fuera recta del todo: coseno 0,95 en Astrodisco y Skelly, 0,88 en Polybot; 0,99 en Nomad, cuyo tobillo además se desviaba unos 2 cm). `mano-pose.ts` + `avatares-vrm.ts`: si el antebrazo de reposo cuelga más de 10° (el del Polybot, 38°), el brazo se sube esa cantidad, porque los clips giran el brazo hacia abajo desde una T plana. Las pruebas nuevas (`pierna-ik`, `mano-pose`) fallaban antes del arreglo. Medidas, antes y después, en `mapa-pantallas/motor/movimiento/v6/G/medidas.json`, con 24 hojas de fotogramas por cada estado.
- Números: `npm run gates` en verde (3536 pruebas). Una cosa que no mejora: la cabeza del Nomad rebota 1,7 cm más al correr (de 3,4 a 5,1 cm) porque ahora el pie se mantiene exacto y el levantamiento del cuerpo varía más; al andar baja de 2,6 a 1,8 cm.
- Consumo: sin medir · Sonnet 5.5.
- Siguiente: que el pie se mantenga en el suelo doblando la rodilla en lugar de subir todo el cuerpo (el Polybot aún levanta 5 cm de 41 de cadera y el Nomad 7 al correr); el antebrazo derecho del Polybot da un salto de más de 90° al arrancar a correr (ya estaba antes, es del clip); la tela del pantalón del Nomad se atraviesa un poco con la rodilla alta al correr.

## 2026-12-05 18:05 · idiomas · el idioma del mundo llega a `entorno/` (el cable «Botón rojo») · hecho
- Qué: un mundo con `"idioma": "es"` ya no enseña inglés en el cable de muestra: el nombre «Red button» y la frase «E: pulsar»
  salen en castellano. Los ficheros de `entorno/` con palabras se traducen como los de `aventura/`: el fichero entero en
  `aventura/idiomas/<lang>.entorno.<fichero>` (`es.entorno.disparadores.json`), en la misma carpeta `idiomas/` (viaja ya en el zip).
  El servidor lee la traducción en lugar del inglés si existe y es JSON válido; si no, el inglés. Al guardar desde el panel
  (cable nuevo, interruptor), el dato va a la traducción tal cual y al fichero inglés con sus palabras inglesas puestas de vuelta:
  ninguno pierde una línea. `node tools/aventura.ts <carpeta>` lista y comprueba las traducciones de `entorno/` (mismas ids y
  números; solo cambian las palabras). La plantilla Taller trae `es.entorno.disparadores.json` («Botón rojo», «E: pulsar», como
  dicen sus misiones en castellano).
- Números: 6 pruebas nuevas (`test/idiomas-entorno.test.ts`: leer en es / en inglés / sin traducción o rota, guardar en un mundo
  traducido, la herramienta, el zip); 1 fichero nuevo en la plantilla; sin cambio de formato ni de huella.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (algo nuevo que no rompe nada: sin traducción, todo se lee como antes). Commit: rama `prueba/idiomas-entorno`.
- Además: `paridad` ya no exige que `es.ficha.json` repita el `idioma` de la ficha inglesa (es lo que decide qué fichero se lee); prueba en `test/idiomas.test.ts`.
- Siguiente: traducir `entorno/` de las otras plantillas (`hermes`, `tabletop-rpg-room`, `art-gallery`); los rótulos que pone el
  propio motor (panel del cable) y un idioma por persona.

## 2026-12-05 18:06 · interfaz · El aviso de un botón ya no repite la tecla («E  E: pulsar») ni llama «E:» al botón grande del móvil · hecho
- Qué: la frase de un botón del cable trae su tecla escrita («E: pulsar», la costumbre de `disparadores.json` y de la plantilla Taller). La página ya dibuja la tecla en su propia insignia, así que en el ordenador salía «E  E: pulsar»; en el móvil el botón grande tomaba la primera palabra y se llamaba «E:»; en el visor se leía «Gatillo: E: pulsar»; y quien había cambiado «usar» a otra tecla seguía leyendo «E». Ahora la tecla escrita al principio se quita antes de enseñar la frase: «E  pulsar» en el ordenador, «Pulsar» en el móvil, «Gatillo: pulsar» en el visor, y en inglés «press».
- Cómo: `sinTecla` en `packages/client/src/movil.ts` (solo una letra o un dígito antes de los dos puntos cuentan como tecla: «Nota: …» se queda; una tecla sin nada detrás se queda como está), usada por `promptVisible` y `contextoDe`; el visor (`apps/plaza/xr.ts`) pasa ya por `promptVisible`; «pulsar» suelto se traduce a «press».
- Pruebas: `test/prompt-sin-tecla.test.ts` (3, fallaban antes). Ningún fichero de mundo cambia: los mundos que ya escriben «E: pulsar» se ven bien sin tocarlos.
- Cambio: patch. Rama `prueba/prompt-sin-tecla`.
- Siguiente: nada obligatorio; la documentación del cable puede dejar de recomendar la tecla en la frase.

## 2026-12-05 18:44 · pruebas · Las cuatro piernas de navegador viejas (ajustes, ajustes-pestanas, mapa, salto-movil) vuelven a ponerse verdes: eran pruebas desfasadas, no fallos del juego · hecho

- Qué: las cuatro pruebas de navegador fallaban también en `origin/main`. Ninguna era un fallo que vea el jugador: (1) `ajustes` pulsaba «B» para el modo batería, pero desde el mapa de teclas «B» es «Construir»; ahora llega a la casilla «Modo batería» con el teclado. (2) `ajustes-pestanas` buscaba las teclas de «Ajustes» y «Densidad» como filas sueltas; ahora son filas de la tabla de teclas y la prueba lo comprueba ahí. (3) `mapa`: los objetos están apagados por defecto en el mapa v2 (la prueba espera ahora eso, los enciende y los vuelve a apagar), los dos pilares de referencia son otros (dorado al este, rojo al sur), y la página nunca está «quieta» si hay gente viva cerca. (4) `salto-movil` fallaba a veces porque el aparecer es al azar y, con una criatura cerca, el botón grande es «Golpear» y no «Saltar»: la prueba ahora entra otra vez hasta que el botón sea «Saltar».
- Cambio: patch. Solo `tools/e2e-piernas/*.mjs` (4 ficheros, un commit por prueba); sin código del juego. Ninguna comprobación se rebajó: donde el juego cambió a propósito, la prueba afirma el comportamiento nuevo; las esperas más largas son solo para máquinas cargadas.
- Números: las 4 en verde en `prueba/mov-i` (ajustes y mapa en chromium y firefox; salto-movil con 4 CPU ocupadas, 5 de 6 pasadas antes del arreglo del botón, 5 de 5 después). Con las pruebas nuevas sobre `origin/main`: ajustes y mapa en chromium pasan, ajustes-pestanas y salto-movil pasan. `npm run gates` rc 0.
- Consumo: sin medir · Sonnet 5.5.
- Siguiente: estas cuatro pruebas también estaban rotas en `origin/main`: hará falta su propio PR desde main (no abierto; todo local). Aviso: la prueba `mapa` necesita ~1 minuto por motor y el aparecer al azar la hace sensible a la carga de la máquina.

## 2026-12-05 19:40 · red · Aviso en pantalla cuando el servidor habla otro formato: «El mundo se ha actualizado: recarga la página» · hecho
- Qué: si el número de formato de la bienvenida del servidor no es el de la página (el mundo se actualizó con la pestaña abierta, o la pestaña es una copia vieja), la página ya no se queda a medias en silencio: no entra, y muestra un aviso visible y leído en voz alta por los lectores de pantalla («El mundo se ha actualizado: recarga la página», en inglés por defecto) con un botón «Recargar la página» que ya tiene el foco. Un servidor de antes de J2, o uno más nuevo, cuentan igual.
- Cómo: `ClientSession` compara el formato al llegar `WELCOME` (`formatoDistinto`, función pura); si difiere, no se une, no envía nada y no lee nada más. El aviso (`#formato-distinto`, `role="alert"`, `aria-live="assertive"`) se importa de forma estática para que una página vieja sin sus trozos perezosos aún pueda decirlo. Receta en `docs/extender/formato-distinto.md`.
- Números: `test/formato-distinto.test.ts` (4 pruebas: formato 1, 0, uno más nuevo, el mismo, y sesión real sin aviso); pierna de navegador `tools/e2e-piernas/formato-distinto.mjs` reescribe la bienvenida en vuelo y comprueba el aviso y la recarga. Sin cambio de formato: la huella `7e630965` no se toca.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/j2b`.
- Siguiente: ninguno; reconectar solo tras una actualización queda como idea aparte.

## 2026-12-05 19:40 · accesibilidad · V4 · Lista HTML de lo cercano (el «gemelo HTML») · hecho
- Qué: `apps/plaza/cercanos.ts` + `packages/client/src/cercanos-lista.ts`. Una lista HTML (`<section id="cercanos">`, invisible a la vista pero en el orden de lectura) con las personas, IAs, personajes y cosas con ficha que hay alrededor, hechas con los mismos marcadores del mapa (los que un agente lee de `state.card`): «Ana (Persona), a 5 m, a tu izquierda», como mucho 40, lo importante (gente, personajes, aventuras) antes que los objetos y luego por distancia. Cada fila lleva botones de verdad: «Saludar» (por la misma puerta que «Gente») y «Marcar destino» (`aria-pressed`). Se abre como panel con la tecla T (acción `cercanos` del Keymap, reasignable) o con el botón «Lo cercano» de la barra; foco a la primera fila, ↑ ↓ entre filas, ← → entre botones, Escape cierra y devuelve el foco. Mientras está cerrada sus botones quedan fuera del Tab. Se mira una vez por segundo solo con la pestaña visible y fuera del visor, y solo escribe en el DOM si lo que dice cambió. Pieza nueva en `docs/extender/lista-de-cercanos.md`.
- Números: `test/cercanos-lista.test.ts` (9 pruebas, 5.000 marcadores en < 100 ms); pierna e2e `tools/e2e-piernas/cercanos.mjs` (el árbol de accesibilidad nombra a la otra pestaña, «Saludar» y «Marcar destino» con teclado, mundo quieto = 0 mutaciones en 3 s, teléfono 390×844). Huella de la simulación sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (algo nuevo que no rompe nada; la sección «Lo cercano» se añade a la lista única de secciones, sin VR a propósito: el mapa de la muñeca lista los mismos marcadores). Commit: rama `ola/v4`.
- Siguiente: V5 (preguntas desde los datos) puede leer estas mismas filas; V14 (página compañera) las muestra fuera del visor; la importancia de la ficha (`card.importance`) aún no viaja en el marcador.

## 2026-12-05 19:40 · accesibilidad · V7: modo sentado en VR y un solo limitador de destellos por pantalla · hecho
- Qué: (1) «Modo sentado en VR» (`controles.sentadoVR`, apagado por defecto, solo con VR, también en el menú de VR): mide la altura de la cabeza sobre el suelo durante 30 fotogramas (mediana), sube la vista hasta unos ojos de pie de 1,6 m (tope 0,6 m) y lo hace con suavidad (0,5 m/s); sin suelo no sube nada; «Altura en VR» se suma encima. (2) El limitador de destellos (≤ 3 por segundo) pasa a ser uno por pantalla (`destellosDePantalla()`): el destello del golpe de `lucha` y el flash blanco de la foto lo piden, así que juntos no pasan de 3. (3) El botón sí/no del menú de VR ya se pinta como botón (antes salía con − y +). Ya estaban antes: «menos movimiento» y «alto contraste» desde el sistema antes del primer cuadro, y el limitador puro.
- Números: 7 pruebas nuevas en `test/sentado-politica.test.ts` (altura, mediana, sin suelo, suavizado), 3 en `test/destellos.test.ts` (limitador compartido, «menos movimiento» no cuenta) y 1 en `test/vr-mano-menu.test.ts` (el ajuste). Huella de la simulación sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (un ajuste nuevo, apagado por defecto). Commit: rama `ola/v7`.
- Siguiente: no hay sacudida ni balanceo de cámara en el motor, así que nada más que recortar; falta probar el modo sentado en un visor real (V2) y una altura de vista para el escritorio.

## 2026-12-05 19:40 · derribado · Estado derribado en la página: botones «Levantar» y «Pedir ayuda», interruptor en Entorno y caída PVP · hecho
- Qué: quien cae queda marcado con «Derribado» sobre la cabeza (también en su propia pantalla). En la barra de acciones salen «Levantar» (mientras alguien está derribado cerca; el servidor levanta al más cercano a su alcance y, si no hay nadie, dice por qué), y a quien está derribado «Pedir ayuda» y «Reaparecer ya». El interruptor «Estado derribado» está en Entorno (solo quien dirige o manda; apagarlo pone en pie a todos). La caída PVP hasta Aletargado se une a la pieza: con ella encendida, la persona se queda derribada hasta que la levantan o se acaba el tiempo (no a los 10 s de la escalera) y vuelve a «ninguno». Sin la pieza, todo sigue como antes. `muerteSegura` queda documentada en la ficha técnica.
- Cómo: `features/derribado/client.ts` (etiqueta, tres acciones, `interruptor`), evento mudo `encendido` de la pieza, `levantar` sin nombre = el más cercano; `lucha` emite `aletargado { quien }` y escucha el `cae`/`levanta`/`reaparece` de la pieza. La huella de la simulación no cambia.
- Números: `test/derribado-pagina.test.ts` (9 pruebas: etiqueta, botones, interruptor, caída PVP sostenida, misma semilla = mismo hash).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/y45b`.
- Siguiente: probarlo en el navegador con dos personas y PVP encendido.

## 2026-12-05 19:50 · conexión · Si se cae el socket, la página vuelve sola al mundo · hecho
- Qué: cuando el WebSocket se cierra sin que lo pidas (cambio de red, reinicio del servidor, un móvil que durmió), la página dice «Se perdió la conexión. Reconectando… (intento n de 8)» en el aviso del mundo (lo leen los lectores de pantalla), reintenta con espera creciente (0,5 s doblando hasta 15 s, con azar para que no vuelvan todas a la vez) y vuelve como el mismo invitado (o la misma persona, si traía pase de numinia.com). Tras ocho intentos fallidos (≈ 1 minuto) muestra «Reintentar» (un botón de verdad, con el foco); volver a tener red o volver a ver la pestaña salta lo que quede de la espera. El mundo se vuelve a leer entero: lo que se quitó mientras estabas fuera se quita también en tu página. No se reintenta si te sacaron los roles del mundo (4003), si entraste desde otra ventana (4006) o si la página nunca llegó a conectar.
- Servidor: la conexión que vuelve lo dice con `?reanudar=1`; el servidor suelta al instante las conexiones anteriores del mismo invitado (sin avatar fantasma mientras el socket viejo no se da por muerto) y las cierra con 4006. Dos pestañas normales del mismo navegador siguen conviviendo. Una pestaña cerrada con retraso ya no suelta la entidad de otra persona.
- Cómo: `packages/client/src/reconexion.ts` (política y transporte reconectable, con reloj y azar inyectados), `ClientSession.desconectar()` y segundo WELCOME que reinicia lo que la sesión sabía, `apps/plaza/reconexion-ui.ts`, `__numinia.conexion()`; `?reintentos=n` para pruebas. Sin cambio de formato de cable ni de la simulación (huella `7e630965` intacta).
- Números: `test/reconexion.test.ts` (política, transporte con sockets falsos, sesión que empieza de nuevo, servidor que suelta al fantasma y tres pruebas con sockets de verdad: corte, reemplazo, servidor que se va y vuelve); pierna e2e `tools/e2e-piernas/reconexion.mjs` mata el proceso del servidor con dos personas dentro.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/u1r`.
- Siguiente: la pantalla de carga de U1 (otra PR) puede leer `__numinia.conexion()`; probar en un móvil real con el avión puesto y quitado.

## 2026-12-05 19:52 · espacios · Interruptor «Espacios» en Entorno, tarjeta de mi espacio en la página y rincones de ejemplo en la plantilla · hecho
- Qué: quien dirige o manda enciende y apaga los espacios privados del mundo desde Entorno (fila «Espacios», como dados o asientos; apagado no cuesta nada y guarda dueños, invitados y cosas). La primera vez, sin espacios, el servidor pone uno junto a quien lo enciende y lo escribe en `espacios.json`; `"activa": false` en el fichero lo deja apagado. La persona que tiene un espacio ve en la página una tarjeta con su nombre, si es privado, cuántas cosas lleva, la lista de invitados y el botón «Entrar en mi espacio» (trozo aparte, solo se descarga si el servidor dice que tienes uno). La plantilla `tabletop-rpg-room` trae dos rincones de ejemplo apagados.
- Números: `test/espacios-interruptor.test.ts` (6 pruebas) y `test/espacios.test.ts` (13); pierna e2e `tools/e2e-piernas/espacios.mjs`; la huella de la simulación no cambia (7e630965); tope de primera carga medido en `npm run tamano`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (aditivo: intención `encender` y eventos `permiso`, `encendido`, `tuyo` nuevos en `espacios`, clave `activa` opcional en `espacios.json`, la parte de página de `espacios` entra en la primera carga). Commit: rama `ola/y50b`.
- Siguiente: Y50c dibuja el borde y las cosas; Y50d `abrir`/cerrar, listado del director y mover el centro.

## 2026-12-05 20:06 · límites · limits.json y el código dicen lo mismo, comprobado · hecho
- Qué: una prueba nueva (`test/limites-codigo.test.ts`) lee 75 constantes del código (tick, snapshots, sólidos, aforo, topes de apps y de misiones, voz, chat, luces, partículas, fps y resolución por clase de aparato…) y las compara con su fila de `limits.json`; si una cambia sola, la prueba falla y dice cuál. 27 filas que decían `estimated` pero son una constante pasan a `config`, con su fichero al principio de `source`.
- Números: 75 filas comprobadas contra el código (0 valores corregidos: ya coincidían); 27 filas `estimated` → `config`; ningún número cambia. El servidor exporta `SNAPSHOT_EVERY` y `SAMPLE_MS` (antes eran literales 2 y 1000).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/lim1`.
- Siguiente: las filas `estimated` que quedan necesitan un aparato o una medida (no hay constante): se miden aparte.

## 2026-12-05 20:08 · motor · Sólidos por encima del tope: ahora se ven y se pueden arreglar · hecho
- Qué: la simulación solo respeta 512 cosas sólidas (las primeras por clave); si un mundo tenía más, las demás se atravesaban sin avisar. Ahora `/status`, `/metrics` y `/metrics.prom` dicen cuántas hay y cuántas se pierden, el log avisa una vez por cambio, quien construye recibe un `aviso` (el cambio se hace igual) y `tools/aventura.ts` advierte al revisar un mundo.
- Números: tope 512 sin cambios; qué cajas se guardan, igual que antes; huella de referencia `a4cd99ce` sin cambios; test/solidos-tope.test.ts con 512, 513 y 600 sólidos.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/sol1`.
- Siguiente: elegir los sólidos más cercanos o subir el tope pide la rejilla de sólidos y una decisión del dueño; `deshacer`/`rehacer` aún no avisan.

## 2026-12-05 20:10 · red · Un móvil con mala conexión ya no llena la memoria del servidor · hecho
- Qué: antes el servidor mandaba cada instantánea a cada conexión sin mirar si su socket la estaba vaciando; con un enlace malo, la biblioteca de WebSocket iba apilando instantáneas (10 Hz × hasta 50 vecinos) en la memoria del servidor sin límite. Ahora cada ronda se mira cuánto retiene el socket (`Transport.buffered()`, en el servidor `ws.bufferedAmount`): si pasa de 64 KiB no se le manda esa instantánea (las instantáneas no son fiables y manda la más nueva), y si pasa 10 s seguidos por encima se corta con el código nuevo 4007 (`CIERRE_LENTO`; se apunta como motivo `lento` en `cierres`). Lo que no es instantánea (bienvenida, estado, voz) nunca se retiene; la simulación y la huella (`7e630965`) no se enteran.
- Números: `/metrics` trae `snapshotsSaltados` y `cierres.lento`; `/metrics.prom` trae `numinia_snapshots_skipped_total` y `numinia_connections_closed_total{motivo="lento"}`. Los topes (64 KiB, 10 s) son estimados, no medidos; se mueven con `startServer({ bufferMax, atascoMs })`. `test/contrapresion.test.ts`: transporte falso con `buffered()` a mano y un servidor real con tope −1 (siempre por encima).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/bp1`.
- Siguiente: medir con un cliente real que no lee (túnel con límite de ancho de banda) para sustituir las cifras estimadas por medidas.

## 2026-12-05 20:24 · lucha · Muñeco de entrenamiento: recibe, cuenta el daño y no devuelve el golpe · hecho
- Qué: dos fichas nuevas del bestiario, `muneco-entrenamiento` (sin armadura) y `muneco-armadura` (40 %). Un muñeco solo recibe: su armadura quita una parte de cada golpe y habilidad (al menos 1 pasa), no devuelve el golpe, no camina y no se disuelve (a 0 se recompone). Cuenta el daño desde su primer golpe (total, golpes, segundos); tras 6 s sin golpes vuelve entero y el golpe siguiente empieza otra cuenta. Cada golpe se ve como un número que sube y se apaga (el tuyo blanco, el de otros gris, el crítico dorado; con «Reducir movimiento» no sube); bajo el nombre, la vida, la armadura y el total con el daño por segundo; el marco Objetivo enseña lo mismo. Una habilidad sin objetivo (teclas 1-3) va ya a la criatura más cercana, no a la primera de la lista (antes podía irse a un muñeco lejano y dar «aire»). La plantilla del campo de pruebas trae los dos muñecos al nordeste de la entrada.
- Cómo: `trasArmadura` y campos nuevos al final del estado de `lucha` (`entrena`, `armadura`, `total`, `golpes`, `decimas`) y `absorbe` al final de los eventos `golpe` y `habilidad` (cambios aditivos); pieza nueva de dibujo `packages/render/src/numeros.ts` (`view.numero`, como mucho 12 vivos, nada corre sin números). Sin tocar la simulación ni la huella. Test: `test/lucha-muneco.test.ts`.

## 2026-12-05 20:50 · lucha · Las habilidades enseñan su enfriamiento · hecho
- Qué: las tres casillas de habilidad (teclas 1-3) se oscurecen cuando el servidor confirma que usaste una, y una sombra baja de arriba abajo durante su enfriamiento con los segundos que faltan en grande. Si pulsas antes, no se envía nada y la página dice «X se está recargando (N s)», como mucho una vez por segundo; la etiqueta para lector de pantalla dice «Recargando, N s». Con «Reducir movimiento» la sombra no se mueve y solo cuentan los números.
- Números: una transición CSS por uso, nada por cuadro; los números se refrescan como mucho 10 veces por segundo y solo mientras algo se enfría. Sin evento nuevo, sin cambio de formato ni de huella. Pruebas: `test/lucha.test.ts` y `test/hud-personaje.test.ts`.
- Consumo: sin medir · Opus 5.5.
- Cambio: minor. Commit: rama `feat/lucha-cooldown-sweep`.
- Siguiente: el golpe simple (E, 0,6 s) aún no enseña su enfriamiento; barra de vida propia en el HUD (hoy `jugadorHerido` solo da un aviso).

## 2026-12-05 20:50 · controles · N4 · Cambiar teclas, con prueba en navegador · hecho
- Qué: el cambio de teclas ya estaba hecho en la versión 1 del mapa de teclas (Ajustes → Controles: columnas «Por defecto» y «Tuya», choque con otra acción que dice quién la tiene y ofrece Cambiar/Cancelar, teclas reservadas rechazadas con motivo, guardado por aparato, «Restablecer todo»; `apps/plaza/teclas.ts`, `controles-ui.ts`, `test/teclas.test.ts`). Faltaba la prueba que pedía la fila: `tools/e2e-piernas/teclas-reasignar.mjs` — en un navegador de verdad, «Aventuras» pasa de J a L, L abre el libro y J ya no; K (ocupada) dice quién la tiene y Cancelar no cambia nada; F1 (reservada) se rechaza; sobrevive a una recarga; «Restablecer todo» devuelve J.
- Números: sin cambios de código; una pierna e2e nueva (ver el parte del turno para el resultado).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo una prueba). Commit: rama `ola/n4`.
- Siguiente: ninguna.

## 2026-12-05 20:52 · interfaz · los paneles flotan, se mueven y se cierran con una X · hecho
- Qué: en el ordenador los paneles de la barra (Frases, Gente, Tú, Bolsa, Avisos, Mapa grande, Teclas y ayuda) ya no
  bloquean el mundo: flotan encima, el mundo de detrás sigue recibiendo clics, y se arrastran por la barra del título a
  cualquier sitio de la pantalla. Cada panel recuerda dónde lo dejaste y vuelve ahí al abrirlo; un doble clic en el título lo
  devuelve al centro; Escape y su tecla lo siguen cerrando. Siempre queda un trozo dentro de la ventana para poder
  agarrarlo. En el móvil siguen siendo una hoja a pantalla completa. El control de cerrar es solo una X en todo el juego
  (paneles, fichas, conversación); la palabra «Cerrar» queda como nombre para lectores de pantalla y agentes y como
  pista al pasar el ratón. Frases pasa a ser una columna estrecha (420 px) en vez de ocupar 1000 px.
- Números: `test/arrastrar.test.ts` (3 pruebas del límite a la ventana); pierna e2e nueva `paneles-flotantes` (no modal,
  clic al mundo, arrastre de (−300, +120) exacto, vuelve a su sitio, doble clic centra, Escape y la X cierran, en el móvil
  sigue modal con X de 44 px): verde con el cambio, roja sin él.
- Consumo: sin medir · claude-opus-5-5.
- Cambio: minor (cambia cómo se ven y se comportan los paneles; ningún formato). Commit: rama `feat/movable-panels`.
- Siguiente: llevar el arrastre a los paneles que no usan `crearDialogo` (Aventuras, Ajustes, el director) si se piden.

## 2026-12-05 20:55 · seguridad · O4a: tope de conexiones por dirección de red · hecho
- Qué: el servidor cuenta las conexiones que mantiene abiertas cada dirección de red y cierra las que pasan del tope (por defecto 20; `MOTOR_MAX_CONN_IP=<n>`, `0` lo quita; un valor que no es un número no deja arrancar y dice qué escribir). La puerta se cierra con el código nuevo 4006 y un motivo que dice el tope y cómo arreglarlo; la página lo cuenta en su idioma. Detrás de un proxy cuenta la última dirección de `X-Forwarded-For` si el socket es local o con `MOTOR_PROXY_CONFIABLE=si`; un socket local sin esa cabecera (desarrollo, bots, enjambre) no cuenta; IPv6 cuenta por /64. `/metrics` suma `rechazadasIp` y `/metrics.prom` `result="rejected_ip"`. Publicado en `limits.json` (`connections_per_ip`, ajuste) y en `docs/FICHA-TECNICA.md`.
- Números: `test/tope-ip.test.ts` (8 pruebas: configuración, clave de dirección, contador, la puerta real por WebSocket con el tope en 2, sin tope, y que lo publicado coincide con el código). La huella de la simulación no cambia.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (variable nueva, tope por defecto de 20, formato de `/metrics` con un campo más al final). Commit: rama `ola/o4a`.
- Siguiente: el billete firmado para entrar a una instancia, y exportar y borrar lo tuyo (el resto de O4). Pendiente: que el puente MCP no insista en reconectar tras un 4006, y medir cuánta gente real comparte dirección para afinar el 20.

## 2026-12-05 21:00 · render · El entorno se compila antes de dibujarse: cambiar la curva de tono, la niebla o el cielo en directo ya no da un tirón (H12c) · hecho
- Qué: cuando el entorno cambia una de las claves con que three identifica cada material (curva de tono, niebla sí/no/nodo, luz de entorno, sombra del sol, fondo, XR), la página ya no deja que el siguiente fotograma enlace todos los programas del mundo: `claves-escena.ts` detecta el cambio (solo tipos, nunca valores: un ciclo de día no cuesta nada), el dibujo conserva la última imagen desde ese mismo fotograma, el mundo se compila con `compileAsync` para el estado nuevo y, si cambió la curva de tono, también el pase de salida a pantalla (`salida-tono.ts`; el quad no está en la escena y `compileAsync(scene)` no lo ve). Antes del fin de la carga no se retiene nada. `luzCambiada` retiene el dibujo de forma síncrona (antes en un microtask) y `view.busy()` es cierto durante la retención.
- Números: ver `docs/extender/precompilar-entorno.md` y la hoja de resultados de la rama; banco `tools/e2e-piernas/entorno-cambio.mjs` (lenta). `test/claves-escena.test.ts`: 6 pruebas sin GPU. Huella de referencia sin cambios.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (sin formato nuevo; `view.precompilarEntorno`, `view.salidasPreparadas` y `view.compiles().claves` son aditivos). Commit: rama `ola/h12c`.
- Siguiente: el primer horneado del cielo para la luz (PMREM) enlaza el material del cielo dentro de su propio pase; precompilarlo con el cambio de tipo de cielo.

## 2026-12-05 21:10 · misiones · Marca «?» sobre quien espera que le entregues algo · hecho
- Qué: además del «!» (algo para ti) y el «✓» (ya hecho), el servidor marca con «?» a las personas a quienes te toca entregarles algo ahora (paso `entrega` del bloque en curso). Va por jugador, igual que las otras: A ve el «?» sobre Leonardo y B, que no ha llegado ahí, no. El rótulo, el minimapa y el mapa grande lo dibujan (en el mapa, tipo nuevo «Algo que entregar», dentro de la capa de aventuras).
- Números: `test/misiones-marcas.test.ts` pasa de 5 a 6 pruebas (la regla pura, el cable y los rótulos de dos pestañas y de otro invitado); la huella de la simulación no cambia.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (aditivo: campo `entrega` al final del evento `marcas`; `misiones` v13; las personas con «?» siguen también en `tiene`, así que un cliente viejo las ve con «!»). Commit: rama `ola/j15`.
- Siguiente: marca «?» también en la lista del libro («a quién llevar») si el responsable lo pide.

## 2026-12-05 21:10 · modo QA · QA1: un solo interruptor que permite el servidor · hecho
- Qué: primer trozo del modo QA (decisión D-130). El servidor lo permite: `MOTOR_QA=1` (o `startServer({ qa: true })`) hace que `GET /status` diga `qa: true`; sin eso dice `qa: false`. La página solo entonces lista el ajuste «Modo QA» (`qa.activa`, grupo «QA», apagado por defecto, necesita la capacidad nueva `qaPermitida`) y solo entonces lee `?qa=movimiento,graficos,…` (lentes: movimiento, gráficos, consumo, interfaz, accesibilidad, red, funcionamiento; `?qa` solo = todas; una lente que no existe se ignora y se dice). Una sesión de QA lleva `qa: "movimiento,graficos"` en sus informes de entrada y de pulso; una normal escribe informes idénticos byte a byte, y el servidor tira la marca si él no permite QA. Los agentes lo leen en `window.__numinia.qa`.
- Números: `test/qa-modo.test.ts` (8 pruebas: dirección, estado, marca, ajuste oculto sin permiso, forma de la telemetría y dos servidores reales: `/status` y marca guardada o descartada). `/status` gana un campo `qa` al final (aditivo; `test/flota.test.ts` lo fija). Huella de la simulación sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (variable `MOTOR_QA`, ajuste nuevo apagado por defecto, campo nuevo en `/status`). Commit: rama `ola/qa1`.
- Siguiente: Q2 (la tecla «marca» con foto y consola), el pase de QA remoto (decisión 2 del plan, aún abierta) y que las banderas sueltas (`?medidor`, `?debug`, `?pulso`, `?webgl2`) pasen a ser lentes.

## 2026-12-05 22:48 · render · Los nombres y bocadillos se posan en la cabeza real de cada VRM · hecho
- Qué: el nombre, el bocadillo y el rótulo de gesto de cada persona ya no flotan a una altura fija (la de la cápsula): se posan justo sobre la cabeza del modelo que esa persona lleva, pequeño o alto, y vuelven a la cápsula mientras lleva una cápsula.
- Cómo: la página entrega a `nombres.setTop` la función `crearAlturaDePlaca` (`packages/render/src/cabeza-placa.ts`), que lee la cabeza ya medida de `avatares.cabeza` (se mide una vez por copia de modelo y se guarda) con UN punto reutilizado: sin basura por fotograma. `view.cabezaDe(t)` y `nameTags()[].y` quedan para comprobaciones.
- Números: `test/cabeza-placa.test.ts` (3 pruebas: tres alturas de modelo, cápsula de reserva, un punto reutilizado, la cabeza que se mueve); pierna de navegador `tools/e2e-piernas/nombres-cabeza.mjs` (tres personas con tres modelos distintos y un observador: cada placa a 0–0,3 m sobre su cabeza medida, y las tres cabezas a alturas distintas). Sin cambio de formato ni de huella.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/j1b`.
- Siguiente: ninguno.

## 2026-12-05 23:40 · partículas · Emisores de partículas como fichero (particulas@1) · hecho
- Qué: un mundo puede traer sus propios emisores en `aventura/particulas/<id>.json`: forma, ritmo, vida, tamaño, color y opacidad a lo largo de la vida, mezcla, gravedad y viento, con los mismos mandos que las llamas, chispas, humo y polvo del motor. Un lector comprueba cada fichero y dice dónde está el fallo y cómo arreglarlo; `tools/aventura.ts` los lista y la plantilla de mesa trae uno de ejemplo (brasas). Esta pieza es el formato: enlazar un emisor a una cosa del mundo viene después.
- Números: `test/particulas-fichero.test.ts` 5 pruebas; el tope por emisor (2.000) es el del nivel A de `limits.json`; las llamas, chispas, humo y polvo del motor, escritos como fichero, se cargan; la huella de la simulación no cambia.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (tipo de fichero nuevo, aditivo; nada existente cambia). Commit: rama `ola/h8b`.
- Siguiente: que una cosa del mundo (o un elemento) nombre un emisor por su id y el cliente lo dibuje con los topes de su nivel.

## 2026-12-05 23:50 · plaza · La consola de la página en el registro de sesión: modo completo con ?qa=consola (QA3) · hecho
- Qué: el informe de errores de la página (5 errores de 160 caracteres, sin pila ni avisos) sale del `main.ts` a `apps/plaza/consola-informe.ts`, con pruebas. Por defecto envía exactamente lo mismo que antes. Con `?qa=consola`: 50 errores y 50 avisos (`console.warn`) de 600 caracteres, con la pila (8 líneas, 800 caracteres); sin caracteres de control, y cada informe se recorta (primero la pila) para caber en un marco de 1000 bytes. El servidor acepta los campos nuevos (`pila`, `completo`, clase `aviso`) con presupuesto propio (50 por clase y sesión) sin quitar sitio a los 10 errores normales, y una clase desconocida se rechaza diciendo una vez en el log cuáles acepta. `npm run sesiones` enseña la pila y los avisos.
- Números: `test/consola-informe.test.ts` 15 pruebas; el informe más grande con caracteres de 4 bytes ocupa ≤ 1000 bytes. Huella de referencia sin cambios. Pierna `tools/e2e-piernas/consola.mjs`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (aditivo: campos opcionales y una clase nueva de informe, `sesiones.ts`). Commit: rama `ola/qa3`.
- Siguiente: QA1 puede unificar la lectura de `?qa=` (aquí una lectura local de la lista).

## 2026-12-05 23:55 · accesibilidad · Voz propia del motor: cola con prioridades · hecho
- Qué: los avisos de la página (los `announce` de las funciones y lo que dice `anunciar`) pueden leerse en voz alta con la voz del aparato. Una cola decide el orden por importancia: lo urgente corta lo que está sonando, lo normal espera su turno y se descarta si llega tarde, lo repetido se dice una vez, y mientras habla bajan la música, el ambiente y los efectos. Ajuste nuevo en Accesibilidad, «Avisos hablados», apagado por defecto (un lector de pantalla ya los lee) y solo donde el aparato tiene voz; la tecla Control la corta.
- Números: `test/voz-cola.test.ts` 9 pruebas (cola, cortes, caducidad, repetidos, tope, bajada del resto) y `test/voz-motor.test.ts` 2 (la página con una boca falsa); la huella de la simulación no cambia.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (ajuste y módulo nuevos, aditivo; apagado no hace nada). Commit: rama `ola/v3`.
- Siguiente: probar la voz en las gafas y en iPhone (V2), y que V5 (¿dónde estoy?) y V10 (avisos de personas) hablen por esta cola.

## 2026-12-06 00:30 · vr · Ajuste «Altura del suelo en VR»: corrige el suelo que da el visor, ojos y manos a la vez (J19B) · hecho
- Qué: nuevo ajuste del motor `controles.alturaPieVR` (centímetros, −60…60, de 1 en 1, 0 por defecto, solo VR). Se aplica sobre el espacio de referencia de la sesión (`getOffsetReferenceSpace`), no sobre el avatar, así que los ojos y las manos/mandos suben o bajan juntos; se aplica al entrar y en vivo al cambiarlo, y se devuelve el suelo propio al volver a 0 o al salir. Con 0 el camino es exactamente el de antes (ninguna llamada nueva). La parte pura (`vr-altura.ts`: límite, signo, 0 = sin transformación) tiene pruebas. No sustituye a «Altura en VR» (mueve el rig, para jugar sentado): se suman.
- Números: `test/vr-altura.test.ts` 9 pruebas; pierna IWER en `tools/e2e-vr.mjs` (10 cm sube la cámara 0,10 m). Huella de referencia sin cambios.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (ajuste nuevo con valor por defecto 0; sin formato nuevo). Commit: rama `ola/j19b`.
- Siguiente: probar en el Quest 3S del responsable (suelo a 1,11 m); una fila en el menú de dentro de VR si se quiere (hoy solo en el menú de ajustes).

## 2026-12-06 00:50 · realidad virtual · La dirección de la palanca en VR, en una función pura con pruebas · hecho
- Qué: el ajuste «Dirección al andar en VR» (`controles.modoMovimientoVR`: mirada por defecto, mando, cuerpo) ya existía y funcionaba (MVL1); lo que faltaba era una prueba. La cuenta que convierte el empuje de la palanca en movimiento del mundo sale de `vr.ts` a `packages/render/src/vr-direccion.ts` (`rumboDeYaw`, `aplanar`, `rumboVR`, `empujeEnMundo`), sin three.js. «Según la mirada» hace la misma cuenta de antes; si falta la posición del mando (o del cuerpo) se cae a la mirada, y si la mirada apunta recta arriba o abajo, al cuerpo (antes se quedaba quieto). No se añade un segundo ajuste.
- Números: `test/vr-direccion.test.ts` (6 pruebas: palanca adelante con yaw 0/90/180/-90, derecha, la cuenta de «mirada» igual a la de antes, cada modo con su rumbo, caídas por falta de pose, mando mirando al techo). Huella de la simulación sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (misma conducta; una función pura y su prueba).
- Siguiente: una prueba con un visor real de la dirección «según el mando».

## 2026-12-07 09:44 · qa · La lista de pruebas de QA dentro del mundo, como aventura del modo QA · hecho
- Qué: con el servidor en modo QA (`MOTOR_QA=1`), cualquier mundo recibe la aventura «Pruebas de QA»: dos jueces junto al punto de aparición y un paso por prueba (andar, correr, salto, doble salto, escaleras, rampas, bloques, parkour, mapa, teletransporte, chat, medidor, materiales, avatar, sonidos, carga, rendimiento). Se contesta «¿Cómo ha ido?» con Pasa / A medias / No pasa (o Saltar). La lista es un dato del motor (`packages/server/src/qa-pruebas.json`); fuera del modo QA no existe nada. Idea del responsable.
- Cada respuesta con veredicto llega al informe de sesión como una línea `prueba` (`clave`, `veredicto`, marca `qa`) en `sesiones-<día>.jsonl`; solo se escribe si el servidor está en modo QA. Formato aditivo: la opción de diálogo `qa: { prueba, veredicto }` (pnj v8, evento `prueba`), un tipo de informe nuevo. La huella de la simulación no cambia.
- Documentado en `docs/extender/modo-qa.md`. Prueba: `test/qa-aventura.test.ts`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (formato aditivo, sin tocar la huella). Commit: rama `feat/qa-aventura`.
- Siguiente: que la pestaña «QA del motor» del taller lea las líneas `prueba` y las muestre.

## 2026-12-07 09:56 · idiomas · Un mundo nuevo puede nacer en otro idioma (MOTOR_IDIOMA) · hecho
- Qué: `MOTOR_IDIOMA=es` hace que un mundo NUEVO nazca en ese idioma: se escribe `"idioma"` en su `aventura/ficha.json` y desde entonces lo dice su fichero (los nombres de su ficha, sus personas y misiones salen en ese idioma si tienen traducción; en modo QA, los jueces). Un mundo que ya existe no cambia; un código que no es de idioma no arranca y dice qué poner. Sale de la QA: los jueces del Campo de pruebas hablaban inglés con la página en castellano.
- Números: `test/idioma-nacimiento.test.ts` 4/4 (incluye el servidor real: nace en es, no se re-idioma al volver a arrancar, «castellano» no arranca).
- Consumo: sin medir · claude-opus-5-5.
- Cambio: minor. Commit: branch `feat/new-world-language`.
- Siguiente: un idioma por jugador (la página dice cuál lee).

## 2026-12-07 10:10 · agentes · Un agente puesto a mano en aventura/agentes/ entra sin reiniciar · hecho
- Qué: la puerta de las IA de fuera solo leía `aventura/agentes/` al arrancar y tras `/agente añadir|quitar`; un fichero puesto a mano (lo que la propia herramienta `agente.ts nuevo` ofrece) no valía hasta reiniciar el mundo. Ahora un billete de un id que no está en la lista vuelve a leer la carpeta, como mucho una vez cada 5 s (`RELEER_MS`), así una ráfaga de billetes desconocidos no lee el disco cada vez. Sale de la QA: meter a una IA en el mundo de QA sin echar a quien ya está dentro.
- Números: `test/puerta.test.ts` 6/6 (uno nuevo: no entra, se pone el fichero, a los 4,999 s sigue fuera, a los 5 s entra).
- Consumo: sin medir · claude-opus-5-5.
- Cambio: patch. Commit: branch `fix/agent-file-by-hand`.
- Siguiente: nada.

## 2026-12-07 10:12 · avatares · Los pies ya no se hunden en cuestas y rampas · hecho
- Qué: la elevación de suela solo conocía un suelo plano a la altura de la raíz, así que en una rampa el pie que se adelanta cuesta arriba quedaba bajo la superficie (alcance × tan(pendiente)). Ahora cada punto de la suela se compara con la superficie que tiene debajo; el tobillo sube lo que haga falta (hasta 40 cm) y la rodilla se dobla con las caderas quietas (`ajustarPies`, mismo solver que `bajarCadera`). Solo cliente: ni la simulación ni la huella cambian.
- Números (Nomad, cm del punto de suela más hundido por pie, andar/correr, subiendo y bajando, `tools/medir-pies-cuestas.ts`): rampa 25°: −17,1 → −0,8; rampa 35°: −29,6 → −1,0; rampa 45°: −45,7 → −5,7. Polybot 45°: −22,2 → −6,9. Llano idéntico.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `qa/pies-cuestas`.
- Siguiente: inclinar el pie a la pendiente (hoy queda plano: en 45° la punta o el talón quedan en el aire).

## 2026-12-07 10:20 · rendimiento · El tope de fps ya no baja a 37 en pantallas de 75 Hz · hecho
- Qué: `createPower().shouldDraw` (`packages/render/src/power.ts`) medía el tope como «tiempo desde el último dibujo ≥ intervalo», lo que redondea cada cuadro hacia arriba a un número entero de avisos de la pantalla: con tope 60, una pantalla de 75 Hz dibujaba a 37,5 fps (1 de cada 2 avisos), una de 90 Hz a 45, una de 144 Hz a 48 y una de 165 Hz a 55. Ahora el tope es una media: guarda la hora del siguiente dibujo, la mueve un intervalo por dibujo y arrastra el resto; tras una parada o al pasar de reposo a activo vuelve a empezar desde «ahora», sin ráfagas. Los topes de 30, 12 y 120 también se mantienen en cualquier frecuencia. Los topes y la resolución dinámica no cambian.
- Números: motor real (bucle de `apps/plaza`) en Chromium sin pantalla sobre una RTX 4080 real (ANGLE GL, WebGL2, 2560x1440, ratio 1, 41 llamadas, 48 k triángulos, 0,4–0,8 ms de CPU por cuadro) con una pantalla simulada de N Hz: 75 Hz 37,6 → 60 fps, 90 Hz 45 → 60, 144 Hz 48,1 → 56,6 (60 en la prueba unitaria; una parada de 55 ms en la medida), 165 Hz 55 → 60,1, 60 Hz 59,8 → 60. `test/power.test.ts`: 3 pruebas nuevas, 2 fallan antes y pasan después (18/18).
- Consumo: semana 3 % · Sonnet 5.5.
- Cambio: patch (un tope que se aplicaba mal; ningún formato ni la huella de la simulación cambian). Commit: rama `qa/fps-pc`.
- Además (decisión del dueño, 2026-12-07, pantalla de 144 Hz): en automático el escritorio dibuja a la tasa de su pantalla hasta 120 (`ESCRITORIO_AUTO_FPS`; antes 60): 144 Hz → ~120, 75 Hz → 75. La resolución dinámica sigue midiendo el coste contra 60 fps (`PRESUPUESTO_BASE_FPS`), así nunca se pierden píxeles por perseguir cuadros por encima de 60. El móvil, el reposo, la batería y las calidades elegidas no cambian. `limits.json` target_fps del escritorio 60 → 120. `test/power.test.ts` 20/20.
- Siguiente: la puerta de coste de los efectos (`posproceso-politica.ts`) mide el intervalo entre dibujos y no el coste real; con el fallo antiguo podía apagar bloom/AO en una pantalla de 75 o 144 Hz.

## 2026-12-07 10:30 · qa · El Graboso alimenta la sesión de QA · hecho
- Qué: en un mundo en modo QA (`MOTOR_QA=1`) cada clip que el probador graba con el Graboso desde dentro del mundo (a mano, como siempre) se guarda también en el servidor: `POST /qa/clip` (solo en modo QA, billete de invitado, tope 64 MB por clip y 2048 MB por mundo, un clip a la vez por dirección) escribe `<MOTOR_MUNDO>/sesiones/clips/clip-<UTC>-<xxxx>.webm` y una línea `k: "clip"` en `sesiones-<día>.jsonl` (fichero, bytes, segundos dichos por la página, sesión, clase de aparato, posición). La página, con QA permitida y activa, lo sube al guardar el clip y lo dice en voz alta: «Clip guardado en la sesión de QA». Fuera de QA no cambia nada (ni ruta ni petición).
- Números: sin medir (límites `qa_clip_max_mb` y `qa_clips_total_mb`, tipo `config`); ni huella ni formato de red cambian.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `feat/qa-graboso`.
- Siguiente: que «Terminar QA» del taller copie los clips a la entrada del diario (hecho en el taller, pestaña «QA del motor»).

## 2026-12-07 11:17 · aventuras · Escuchar en las conversaciones y la ficha de aventura al lado de quien la ofrece · hecho
- Qué: toda conversación trae «Escuchar»: la voz del propio aparato lee la caja, una luz con estela corre sobre la palabra que se dice y lo leído se apaga; la barra del lector (pausa, tiempo, regla, velocidad, X) sube dentro de la caja, donde estaba el botón. Cuando una persona ofrece una aventura, la caja pasa a ser una ficha alta y ordenada a su lado: «Aventura nueva» y el título, Escuchar, lo que te dice, «Lo que tienes que hacer», «Lo que recibirás» y Aceptar (E) / Ahora no (Q) al pie. En el móvil sube desde abajo. El lector va en su propio trozo: solo se descarga al primer «Escuchar».
- Cambio de formato (aditivo): `pnj` v8, el evento `dialogo` puede traer la ficha de la aventura que ofrece (`mision`, `titulo`, `resumen`, `objetivos`, `premios`; vacíos si no ofrece ninguna). `anclar.ts` desliza una caja grande por su lado hasta un hueco libre y cuenta la barra de habilidades como panel.
- Números: `npm run gates` en verde (3490 pruebas; página 675,9 kB gz, +0,2 kB). Navegador de pruebas con voz simulada, en PC 1280×720 y móvil 390×844: la ficha no tapa ningún panel; la barra marca 0:08 / 0:20 a los 2,6 s.
- Cambio: minor. Commit: rama `feat/quest-offer-panel-reader`.
- Siguiente: VR (la ficha y la voz dentro del casco); probar la voz real en Firefox y en Safari del iPhone.

## 2026-12-07 14:07 · pantallas · La Bolsa y la Ficha estrenan el interior de la casa · hecho
- Qué: la Bolsa (I) se llama «Bolsa» y estrena interior: fila «Llevas contigo», pestañas Todo/Equipo/Semillas/Pesca con su cuenta, rejilla de 6 columnas, huecos usados con medidor y Prestigio, y una tira de detalle de altura fija con Llevar/Guardar/Soltar. La Ficha (C) estrena su pantalla Personaje: tu retrato sobre un plinto holográfico con arma y reliquias alrededor, Estado, Llevas contigo, Carga, aventuras en curso e insignias.
- Cómo: los datos y acciones son los de siempre (arrastrar, soltar con pregunta, teclado, Cambiar avatar, girar). Los estilos salen de index.html y tema.css a `bolsa.css` y `ficha.css` (carga perezosa); el filtro y la rareza son funciones puras en `bolsa-rejilla.ts`. El marco (esquinas, Esc + X) no se toca: es del carril del marco.
- Números: `npm test` 3486 de 3487 (la roja es un tiempo, verde repetida sola); `npm run gates` en verde; página 673 kB gz; pierna e2e bienes en verde.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/screens-bag-and-sheet`.
- Siguiente: el integrador mueve Insignias al libro y pone el marco; la pestaña «Reserva» de la Ficha aún se llama así.

## 2026-12-07 14:15 · pantallas · el libro del viajero con raíl de secciones · hecho
- Qué: el libro de aventuras (tecla J) pasa a ser el libro del viajero: una caja fija de 1024 × 608 con un raíl de secciones (Aventuras, Saber hacer, Mapa, Códice, Insignias). Aventuras sigue con los datos reales de misiones (lista en cristal con anillo n/m, página de papel con relato, pasos hecho/ahora/bloqueado con cuenta atrás, Seguir, Abandonar con confirmación, recompensa y tarjeta de evaluación) y gana «Escuchar» dentro de la página (voz del aparato; sin voces, el botón se desactiva y dice por qué). Insignias enseña las del libro como medallones. Saber hacer, Mapa y Códice quedan vacíos hasta que lleguen sus piezas (`apps/plaza/libro-seccion.ts` es el contrato).
- Números: el libro es un trozo aparte que carga la primera vez (`libro-vista.ts`, con su CSS y las fuentes Alegreya, OFL, en `public/fuentes/`); 1 prueba nueva (`test/libro-logica.test.ts`); misma caja en las 5 secciones a 1600 × 900 y 1280 × 720.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `feat/screens-traveller-book`.
- Siguiente: enchufar Saber hacer, Mapa y Códice en `libro-vista.ts` (línea `INTEGRATION`).

## 2026-12-07 14:25 · libro · Tres secciones del libro con datos reales: Saber hacer, Mapa y Códice · hecho
- Qué: el libro del viajero gana tres secciones hechas con datos del mundo: «Saber hacer» (teclas y piezas del catálogo, con cómo se hace cada cosa), «Mapa» (el mapa grande prestado a la página, con su lista de capas) y «Códice» (láminas desde las fichas del mundo, veladas hasta que estás cerca).
- Cómo: contrato `libro-seccion.ts`; el mapa grande gana `prestar`/`soltar`/`grupos` y la tecla M sigue igual; el Códice guarda en el navegador lo ya visto (a ≤ 20 m).
- Números: `npm test` 3498 en verde, `npm run gates` en verde.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/screens-book-sections`.
- Siguiente: que el carril «libro» las monte en su cajón.

## 2026-12-07 14:34 · pantallas · «Gente» y «Ajustes» con el diseño de la casa · hecho
- Qué: por dentro, «Gente» (Tab) es una columna de 384×560: buscador, pestañas Amigos / Aquí ahora, grupos con su cuenta, una fila por persona (marca cerca / en el mundo / fuera, nombre, dónde, etiquetas, distancia); la fila elegida abre sus acciones debajo y las delicadas van aparte. «Ajustes» (O) es de 704×560: categorías a la izquierda, filas con nombre y ayuda a un lado y el control al otro, pie de 56 px con los reinicios y la versión, tabla de teclas con botón de 96 px. No cambia ningún ajuste, tecla, id ni lectura de agente; el marco no se toca. El estilo va en dos trozos que cargan tras el primer dibujo (`gente.css`, `ajustes.css`); una ventana pedida antes de que lleguen espera a su estilo.
- Números: pruebas 3484 bien, 0 mal; puertas en verde; primera carga sin cambios (672,6 kB gz). Pierna `gente` actualizada al diseño nuevo (una columna, sin vista de ficha aparte): E2E GENTE OK.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (diseño nuevo de dos paneles, sin cambio de formato). Commit: rama `feat/screens-people-and-settings`.
- Siguiente: ajustar con el carril «marco» el tamaño de la ventana y el hueco de la cabecera.

## 2026-12-07 15:12 · pantallas · El marco de la casa para todos los paneles · hecho
- Qué: `apps/plaza/marco-casa.ts` (+ `.css`) viste cada panel con el mismo marco: cristal, velo holográfico quieto, doble filete de latón, esquinas escalonadas, abanico con el emblema de cada pieza y cabecera con título y «Esc» + X en la misma línea. `crearDialogo` lo aplica solo; `vestirPaneles()` lo aplica al libro (`#libro`) y a Ajustes. Tamaños fijos del contrato (libro 1024×608, bolsa 416×560, ficha 448×592, gente 384×560, ajustes 704×560), recortados al visor; en móvil, pantalla completa sin adornos. Alegreya (OFL) entra en `public/fuentes/` y se declara perezosa (`ponerFuentesLibro`): no pesa en la primera carga.
- Números: `test/marco-casa.test.ts` (10 pruebas: idempotencia, emblema por pieza, cabecera, tamaños = CSS, sin sombras ni colores fuera de paleta, fuentes perezosas); `npm test` 3494 bien; puertas en verde (primera carga 675,5 kB gz · 570,5 kB br).
- Consumo: sin medir · Sonnet 5.5.

## 2026-12-07 19:26 · qa · Voz continua del probador en la sesión de QA · hecho
- Qué: en un mundo en modo QA (`MOTOR_QA=1`) y con la QA activa en la página, el primer gesto del probador (clic, tecla o toque) pide el micrófono y la voz se graba mientras dura la sesión, en trozos de 30 s; cada trozo se sube a `POST /qa/voz` (solo modo QA, billete de invitado, 8 MB por trozo y 1024 MB por mundo, uno a la vez por dirección) y se guarda en `<MOTOR_MUNDO>/sesiones/voz/voz-<UTC de inicio, con milisegundos>-<xxxx>.webm`, con una línea `k: "voz"` en `sesiones-<día>.jsonl` (fichero, bytes, inicio UTC acotado por el servidor, segundos, sesión, clase de aparato) para transcribirla luego con la hora de cada frase. Una pastilla roja «● Voz QA» (arriba, en el centro) avisa siempre que graba; tocarla pausa y reanuda; sin micrófono lo dice y no insiste. Al ocultarse la página se cierra y sube el trozo en curso. Fuera de QA no cambia nada (ni ruta, ni micrófono, ni petición).
- Números: sin medir (límites `qa_voz_trozo_max_mb` y `qa_voz_total_mb`, tipo `config`); ni huella ni formato de red cambian.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `qa/voz-continua`.
- Siguiente: que «Terminar QA» del taller copie `sesiones/voz/` a la entrada del diario y transcriba cada trozo con su hora.

## 2026-12-07 19:40 · libro · «Escuchar» del libro usa el mismo lector que la ficha de aventura · hecho
- Qué: en el libro del viajero (Aventuras e Insignias) «Escuchar» hace lo mismo que en las conversaciones y la ficha de aventura: la voz del propio aparato lee la página (título, relato y pasos), una luz con estela corre sobre la palabra que se dice, la tinta de lo leído se apaga, y una barra al pie de la página trae pausa, el nombre (la aventura o la insignia), el tiempo, una regla para moverse, la velocidad y una X. El botón alterna Escuchar / Pausa / Seguir. La voz se para al cambiar de aventura, de sección o de idioma, al volver a la lista en pantalla estrecha y al cerrar el libro. Sin voz en el aparato, el botón sale desactivado y dice por qué. También se ve ahora el botón sobre el papel (antes salía crema sobre crema).
- Cómo: `lector.ts` lee también una lista de elementos como bloques (`zona` puede ser una función), tiene modo `papel` (luz y tinta oscuras), sigue la lectura si la página se redibuja con las mismas palabras y trae a la vista la frase que empieza fuera de pantalla. El lector sigue en su propio trozo: la primera carga no crece.
- Consumo: sin medir · Sonnet 5.5.

## 2026-12-07 21:00 · pantallas · Pulido de la interfaz: un solo mapa, viajar cierra la ventana, libro de papel, HUD y avatar de la casa · hecho
- Qué: una sola familia visual en el HUD (variables `--hud-*` en `tema.css`; «Frases» es icono como sus vecinos, mochila para la bolsa, reloj Phosphor; la barra de abajo ya no se corta a 1600×900 y crece hacia arriba; pila de abajo alineada; rejilla de 4 px). Un solo mapa: M, el botón del minimapa y los verbos abren el libro en «Mapa» (`#mapa-grande` queda como proveedor oculto); «Ir de golpe», «Ir» y «Volver» cierran el libro para ver el viaje; `__numinia.libro.cerrar()`. Minimapa con el marco de la casa y tres botones de 44 px. El libro parece un libro: doble página de papel con lomo, canto de hojas y marcapáginas de colores que salen al pasar el ratón o con el foco. «Cambiar avatar» es un panel de la casa con rejilla de tarjetas, crédito, el actual marcado y «Subir tu .vrm» con su regla; repaso de foco y estados en la ficha «Tú».
- Números: `npm test` y puertas en el commit de juntado; piernas nuevas `hud-escritorio` y `avatar-selector`; primera carga ~675 kB gz.
- Consumo: sin medir · Sonnet 5.5 (carriles) + Opus (juntado).

## 2026-12-07 21:35 · accesibilidad · Prueba de navegador: todo control tiene nombre para un lector de pantalla · hecho
- Qué: nueva prueba `tools/e2e-piernas/accesibilidad-nombres.mjs`. Recorre el árbol de accesibilidad del propio Chromium en escritorio (1280x720) y móvil táctil (390x844), recién cargada, con los ajustes abiertos y con cada panel de la barra (construir, bolsa, aventuras, personaje, menús «Cámara» y «Menú», mapa), y falla si un botón, enlace, casilla, deslizador, selector, campo o pestaña visible no tiene nombre, si hay `tabindex` mayor que 0, un `id` repetido o una imagen sin `alt`. No añade dependencias.
- Números: 13 pasadas, 0 controles sin nombre, 0 `id` repetidos, 0 `tabindex` positivos, 0 imágenes sin `alt` (el árbol revisado va de 6 a 47 controles por pasada).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (solo una prueba nueva). Commit: rama `ola/a11y1`.

## 2026-12-07 22:56 · banco de IA · una prueba repetible de si una IA puede jugar en un mundo · hecho
- Qué: `tools/banco-ia.ts` (módulo y línea de órdenes) mide si una IA sabe jugar. Levanta en memoria un mundo fijo y pequeño
  (un sitio marcado, un botón, una persona del mundo), mete UN agente por el puente MCP de verdad (se llaman las herramientas por
  nombre con argumentos JSON, como hace cualquier cliente MCP) y le da tres tareas: llegar al sitio, pulsar el botón y hablar con
  la persona hasta que conteste. Cada tarea la juzga el servidor (posición, contador del botón, la línea que la persona mandó), nunca
  lo que el agente diga haber hecho. Devuelve un JSON con ok, ticks y llamadas por tarea, `n/3` y cuántas veces dijo «hecho» sin
  que fuera verdad. Un jugador de referencia con guion saca 3/3; hay también uno que no hace nada (0/3) y uno que miente (0/3).
  Se puede enchufar el jugador de un modelo con `--player <fichero>` (documentado; apagado por defecto, no se lee ninguna clave).
  `PuenteMundo` gana la opción `manual` (sin su reloj de 20 Hz: quien llama da los pasos), apagada por defecto.
- Números: mismo `seed` y mismo jugador dan el mismo JSON byte a byte (el reloj del mundo es virtual: cada llamada cuesta 10
  ticks); la ejecución entera dura menos de 1 s; 10 pruebas nuevas en `test/banco-ia.test.ts`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (pieza nueva, nada que deje de funcionar; la simulación y la huella no cambian). Commit: rama `ola2/ia1`.
- Siguiente: más tareas (construir con `colocar`, seguir a una persona, ser llamada) y ejecutar un jugador con modelo cuando el responsable decida el gasto.

## 2026-12-07 22:56 · puente MCP · la IA habla con voz: «hablar» · hecho
- Qué: el puente MCP gana la herramienta `hablar` {texto, canal?}. Hace lo mismo que `decir` (bocadillo y línea de chat: el
  gemelo escrito, siempre primero) y, si el puente tiene motor de voz, dice la frase en voz alta: el audio del motor (PCM mono a
  16 kHz) se parte en tramas µ-law de 20 ms y se envía como mensajes de voz (tipo 11, códec 2), una trama cada 20 ms (50 por
  segundo, por debajo del tope de 60 del servidor), como el micrófono de una persona. Los oye quien está a menos de 30 m y la tiene
  a la vista; el servidor no cambia ni distingue a la IA. Como mucho 20 s por llamada; una frase cada vez (un `hablar` nuevo corta
  el anterior, que contesta «la cortaron»); el texto va sin formato. Sin motor de voz sigue en la lista, actúa como `decir` y lo dice.
- Cambio: el motor de voz se enchufa desde fuera (el puente no importa `node:`): opción `voz` de `PuenteMundo` y, en el
  lanzador, `--voz-cmd "<comando>"` / `AGENTE_VOZ_CMD` (un programa que lee el texto por stdin y escribe PCM s16le 16 kHz o un WAV;
  se convierten 8 kHz y múltiplos de 16 kHz). Nada nuevo en npm, ningún motor incluido, la página no cambia, huella y formato
  de red intactos.
- Números: 1 herramienta nueva (16 en total), 2 ficheros nuevos de código (`voz-ia.ts`, `voz-cmd.ts`), 2 de prueba
  (`test/mcp-hablar.test.ts` con reloj falso y un mundo en memoria; `test/mcp-hablar-cmd.test.ts` con el lanzador real y un
  servidor real). Pruebas: el listener a 8 m recibe las 25 tramas en orden y el de 60 m ninguna; el servidor no descarta ninguna.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (herramienta nueva, nada que deje de funcionar). Commit: rama `ola2/ia2`.
- Siguiente: oír a la gente (voz a texto) espera una decisión del dueño; códec Opus fuera de esta pieza.

## 2026-12-07 22:59 · avatares · En las rampas empinadas ya no queda ningún pie bajo la superficie · hecho
- Qué: tras el arreglo por pie, una rampa de 45° aún hundía un pie hasta 5,7 cm (Nomad) y 6,9 cm (Polybot). Tres causas: la subida del tobillo iba suavizada (un pie que se adelanta cuesta arriba llegaba tarde), el tope de 40 cm se agotaba en el paso largo, y con la rodilla ya en su límite (piernas cortas) el tobillo no podía subir más. Ahora la subida es inmediata y lo que el tobillo no alcanza lo sube el cuerpo entero (las caderas suben, como quien trepa), tras volver a mirar la postura ya con la pierna movida. Solo cliente: ni la simulación ni la huella cambian.
- Números (cm del punto de suela más hundido, peor de los 4 avatares de la casa, antes → después; `tools/medir-pies-cuestas.ts`, `test/pies-cuestas.test.ts`): 45° andando cuesta arriba −6,9 → −0,1; 45° corriendo cuesta arriba −4,8 → −0,2; 35° andando cuesta abajo −1,9 → −0,1; el peor caso de las 16 combinaciones (ángulo × subir/bajar × andar/correr) queda en −0,7. El banco mide ahora también cuánto flota el pie más bajo (sin cambio: 39,6 cm en la fase aérea de la carrera, 7–8 cm andando).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola2/mov2`.
- Siguiente: inclinar el pie a la pendiente (hoy sigue plano: en 45° queda cuña de aire bajo el talón o la punta); mirar la hoja de fotogramas de la rampa de 35° en el navegador.

## 2026-12-07 23:10 · ia · Construir hablando: la IA coloca lo que pides, con tu permiso y deshacible por ti · hecho
- Qué: una persona pide en el chat «una mesa aquí» y la IA habitante la coloca con el permiso de ESA persona; queda firmado por ella y entra en su pila de deshacer. Apagado por defecto (nuevo `cerebro.obraPorPersona` en `habitante@1`, tope por persona y día).
- Cambio: minor, aditivo: intent `encargo` en `objetos` (campo nuevo, sin tocar la huella ni el formato); `cerebro.obraPorPersona` opcional. Sin el campo, nada cambia. Pruebas con el cerebro eco (`test/ia-construir.test.ts`); doc `docs/extender/construir-hablando.md`.
- Siguiente: que la IA diga la hora de renovación del cupo y que el dueño vea el gasto por persona (el cupo ya se guarda en el almacén del mundo y sobrevive a reinicios).

## 2026-12-07 23:20 · movimiento · Escaleras del campo de pruebas: se suben, los pies pisan el peldaño y ninguna suela atraviesa un canto · hecho
- Qué: las cuatro escaleras del mundo de QA (contrahuellas de 10, 18, 25 y 35 cm) se suben y se bajan con la simulación real, andando y corriendo, por el centro y por los bordes (test nuevo sobre la malla de la plantilla; con la regla antigua de la caja envolvente fallaba todo). El avatar se dibujaba subido al peldaño hasta 35 cm antes de pisarlo (la simulación lo sube al tocar la huella de 0,35 m) y los dos pies colgaban en el aire. Corriendo, además, una suela atravesaba el canto de un peldaño (hasta 14-29 cm, en 0-4 fotogramas por carrera).
- Cambio: solo cliente, sin tocar la simulación ni la huella de referencia. El cuerpo se dibuja donde está su centro (hasta 15 cm más abajo, baja de golpe y sube por el peldaño), cada suela se compara con la superficie justo bajo ella, el pie que alcanza sube al peldaño y el pie apoyado baja al peldaño inferior (ahora hasta 50 cm y casi de golpe, para que el pie de apoyo de una carrera llegue al peldaño). Después de bajar la cadera se vuelve a mirar la pose real y se sube lo que aún quede bajo la superficie. Andando por escalera, el pie más bajo estaba a más de 3 cm del peldaño en el 38-97 % de los fotogramas (mediana 2,5-9,6 cm) y ahora en el 8-46 % (mediana 2-2,8 cm). Corriendo, en la fase de apoyo (un pie en el suelo: su tobillo se mueve menos de un cuarto de la velocidad del cuerpo; 13 puntos de salida de 0 a 1,2 m juntados) la mediana del pie de apoyo es 2,0-2,2 cm (antes 2,1-2,9), el reparto de fotogramas de apoyo a más de 3 cm baja a 4-32 % subiendo y 3-18 % bajando (antes 19-44 % y 17-41 %) y la peor suela dentro de un peldaño queda en 0,2 cm (antes 14-29 cm). La fase de vuelo de la zancada (los dos pies en el aire, 5-10 cm de mediana del pie más bajo en toda la carrera) es del clip y no se toca: cerrarla pide escalar la reproducción. Banco: tools/medir-pies-cuestas.ts (campos flota_gt3cm_pct y apoyo_*, opción --desfases), tests test/escaleras-qa-range.test.ts y test/pies-escaleras.test.ts.
- Consumo: sin medir · claude-sonnet-5-5.
- Siguiente: juzgar andar y correr en pantalla (hoja de fotogramas con GPU real); componer con ola2/mov2 (rampas: los dos cambios tocan ajustarPies y el mismo bloque de repaso de la pose, y ya chocan en 4 ficheros); el pie de apoyo sigue a más de 3 cm en el 11-32 % de los fotogramas de apoyo al subir las escaleras de 18-35 cm corriendo.

## 2026-12-07 23:26 · esquemas · Esquemas JSON públicos de los ficheros de un mundo · hecho
- Qué: catorce esquemas JSON (draft 2020-12) en `schemas/` (habitante, pnj, mision, cosa, secuencia, ficha, agente, objeto, evento, y ahora entorno, naturaleza, espacio-base, confianza y condiciones) para que una IA o una herramienta de fuera compruebe un fichero del mundo antes de enviarlo, con el mismo veredicto que el motor en la forma del fichero. Los largos del motor son bytes; el esquema cuenta caracteres y guarda el tope exacto en `x-maxBytes`.
- Cambio: `test/esquemas-publicos.test.ts` (comprobador mínimo propio, sin dependencias nuevas) valida cada fichero real de las plantillas contra esquema y motor, rechaza ~400 ejemplos rotos por ambos en la misma ruta, vigila que las listas cerradas y los rangos copiados sean los del motor y que todo formato nombrado en el código tenga esquema o esté en la lista «aún no». Donde el esquema es más estricto que el motor (un bloque de `entorno@1` que no es un objeto, una lista de textos en `confianza@1`) queda fijado fila a fila. `node tools/aventura.ts --esquemas` dice dónde están; el LEEME-IA del Taller (y su traducción) lo apunta en una línea; `docs/extender/esquemas.md`.
- Siguiente: solo `marco@1` (lista `AUN_NO` del test): está diseñado pero no tiene lector ni validador, su esquema llegará con él. Cambio: minor, aditivo; ningún validador cambia.

## 2026-12-07 23:32 · sucesos · Interruptor «Sucesos» en Entorno, ficha del suceso en la página y suceso de ejemplo en la plantilla · hecho
- Qué: quien dirige o manda enciende y apaga los sucesos del mundo desde Entorno (fila «Sucesos», como dados o asientos; apagado no cuesta nada, no publica nada y las órdenes dicen cómo encenderlos). La primera vez, sin sucesos, el servidor pone uno de ejemplo dormido junto a quien lo enciende y lo escribe en `sucesos.json`; `"activa": false` en el fichero lo deja apagado, y un mundo con sucesos y sin `activa` sigue encendido. En la página, una ficha pequeña (trozo aparte, solo se descarga cuando el servidor publica un suceso) enseña el que corre: nombre, barra de progreso, cuánta gente ayuda, «Mirar» y, solo a quien dirige, «Lanzar». La plantilla `tabletop-rpg-room` trae un suceso de ejemplo apagado.
- Números: `test/sucesos-interruptor.test.ts` (7 pruebas), `test/sucesos-ficha.test.ts` (2) y `test/sucesos.test.ts` (12); pierna e2e `tools/e2e-piernas/sucesos.mjs`; la huella de la simulación no cambia (7e630965); tope de primera carga medido en `npm run tamano`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (aditivo: intención `encender` y eventos `permiso`, `encendido` nuevos en `sucesos`, clave `activa` opcional en `sucesos.json`, la parte de página de `sucesos` entra en la primera carga). Commit: rama `ola/y48b`.
- Siguiente: Y48c hace que `inventario` y `bienes` oigan `otorga`; Y48d guarda fase y progreso entre reinicios.

## 2026-12-07 23:39 · docs · Páginas de extender para cerradura y teletransporte · hecho
- Qué: `docs/extender/cerradura.md` y `docs/extender/teletransporte.md` (inglés, ≤ 60 líneas): qué es cada pieza, cómo se enciende (ninguna tiene interruptor en Entorno; `datos/<pieza>.json` y `aparicionFoto`), cada verbo con sus campos, límites y rechazos, eventos y quién los recibe, estado y ficha, camino accesible, permisos, lo que no hacen y las pruebas que las cubren. Cada afirmación cita `fichero:símbolo`. Dos líneas en el índice de `docs/EXTENDER.md`.
- Números: `test/docs-extender-citas.test.ts` (3 pruebas): todo fichero citado entre comillas invertidas en `docs/extender/*.md` existe, y las dos páginas nuevas existen, son cortas y están en el índice. Los dos ejemplos JSON se cargaron con el `FileStorage` y la parte de servidor reales.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (documentación y una prueba; ningún comportamiento cambia). Commit: rama `ola/docx1`.
- Siguiente: lo mismo para las piezas que sigan sin página (`docs/extender/` frente a `features/`).

## 2026-12-07 23:40 · errores · Los errores de los ficheros del mundo dicen cómo arreglarlos · hecho
- Qué: cuando un fichero del mundo (`entorno.json`, `pesca.json`, `naturaleza.json`, `espacio-base.json`, `funciones.json`, `sucesos.json`, `espacios.json`, `web.json`, `dardos.json`, `condiciones.json`, `avatares.json`, misiones/pnj/cosas) tiene un fallo, el mensaje ahora dice el fichero y la ruta, lo que se encontró, lo que se admite y, si es una errata, «¿quisiste decir …?». Un JSON roto añade la causa habitual (coma de más, comillas simples, fichero cortado o vacío). Lo que se acepta y lo que se rechaza no cambia: solo el texto.
- Cómo: piezas puras en `packages/core` (`sugerir.ts`: distancia de edición ≤ 2; `json-roto.ts`) y su uso en los lectores de `features/*/esquema.ts`, `packages/schema` y `packages/server/src`. Un número fuera de rango o de tipo equivocado dice dónde está (`x` o `z`, no solo el objeto) y qué valor había.
- Números: `test/sugerir.test.ts` (5 pruebas) y `test/errores-claros.test.ts` (19: una por mensaje arreglado, comprueban ruta + lo permitido + la sugerencia); ninguna prueba anterior tuvo que cambiar. Tabla de la auditoría en `resultados/ERR1.md` de la ola.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/err1`.
- Siguiente: lo mismo para los mensajes de `packages/cli` (`check.ts`, «invalid JSON») y de `apps.ts`, `pase.ts`, `importar-hyp.ts`, que no entraron en los 10 peores.

## 2026-12-07 23:41 · docs · Páginas de extender para frases, ficha-mundo y avatar · hecho
- Qué: tres páginas nuevas en `docs/extender/` (`frases.md`, `ficha-mundo.md`, `avatar.md`), cada una con cómo se enciende, verbos, eventos, estado, límites, mensajes de rechazo, permisos, camino accesible y tests, con citas `fichero:símbolo`; una línea de índice por página en `docs/EXTENDER.md`. Nueva guarda `test/docs-extender-citas.test.ts`: toda ruta entre comillas invertidas en `docs/extender/*.md` existe y todo `ruta:símbolo` está en su fichero.
- Números: sin cambios de código; la guarda revisa 51 páginas.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/docx2`.
- Siguiente: las demás piezas sin página (ver DOCX1).

## 2026-12-07 23:41 · tools · Una tabla de todas las variables de entorno · hecho
- Qué: `docs/extender/variables-de-entorno.md` lista las 137 variables de entorno que lee el código (servidor, habitantes, herramientas, comprobaciones, despliegue): qué hace, valor por defecto, quién la lee, si es secreta y en qué fichero se lee primero. Se genera con `npm run variables:entorno` (`tools/variables-entorno.ts`) a partir del código y de `docs/variables-entorno.json` (escrito a mano). `test/variables-entorno.test.ts` falla si una variable nueva no tiene descripción, si una entrada ya no se lee o si la tabla está desactualizada, y dice el comando para arreglarlo.
- Números: 137 variables leídas; el generador tiene 92 líneas; no cambia ningún valor por defecto ni el motor.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/env1`.
- Siguiente: añadir las variables de los scripts de shell (`tools/*.sh`, instalador) si hace falta; hoy quedan fuera del escaneo.

## 2026-12-07 23:51 · cerradura · el código de una cerradura ya no viaja en claro en el zip del mundo · hecho
- Qué: una cerradura de código guarda una huella con sal (SHA-256 iterada, sal propia por cerradura) en lugar del código; un mundo guardado con códigos en claro los sella una vez al cargar, borra la clave vieja y reescribe los ficheros de datos (`store.purge`), así que ni `cerradura.json` ni `cerradura.jsonl` ni el zip llevan los dígitos. La descripción del almacén decía `f:<id>:<quienId>` para los fallos y el servidor usa `i:<id>:<quienId>`: ahora coinciden (con prueba). Los rechazos salen de un catálogo en inglés y castellano (`textos.ts`).
- Números: 7 pruebas nuevas en `test/cerradura-sello.test.ts` (SHA-256 contra `node:crypto`, migración, zip, claves, idiomas); una comprobación de código cuesta unos 8 ms con 5000 rondas. Un código de 3 a 8 cifras sigue pudiéndose probar entero fuera de línea con el zip: la huella lo saca de la vista, la espera del servidor es la protección real.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (nada que antes funcionara deja de hacerlo; el almacén cambia de `c:` a `h:` y migra solo).
- Siguiente: pasar el idioma del mundo a `crearCerradura` desde `features/mundo.ts`.

## 2026-12-07 23:53 · funciones · Interruptores de Entorno para cerraduras, ir junto a otros y frases fijas (SW1) · hecho
- Qué: «Funciones de este mundo» (panel de Entorno, menú VR, `/funciones` y `funciones.json`) suma tres interruptores: `cerradura`, `teletransporte` y `frases`. Encendidos por defecto: un mundo sin `funciones.json` se comporta igual que ayer. Apagados, el servidor rechaza cada verbo con una frase que dice dónde volver a encenderlos; las cerraduras no se dibujan ni se ofrecen (se conservan), la lista de frases sale del estado y su tecla se oculta, y ir junto a otros exige además el interruptor propio del mundo. Docs nuevas: `docs/extender/cerradura.md`, `teletransporte.md`, `frases.md`.
- Números: pruebas nuevas en `test/funciones-sw1.test.ts` (6); las de funciones-http e interruptores amplían su lista de seis interruptores. Huella de la simulación sin cambios.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/sw1`.
- Siguiente: ninguno; las piezas siguientes (dados, sucesos) ya tienen su interruptor propio.

## 2026-12-08 00:46 · D1 tipos · Trinquete estricto: los 8 archivos de dibujo peores a 0 errores · hecho
- Qué: ocho archivos de dibujo de `packages/render` (agua, cielo analítico, entorno, partículas, multitud, material del espacio base, árboles y terreno) quedan sin errores de tipos estrictos; solo tipos, el dibujo no cambia.
- Números: errores de tsc estricto 286 → 208 (−78) en 127 → 114 archivos; `tools/tipos-permitidos.json` bajado con `npm run tipos -- --fijar`. Tipos nuevos en `packages/render/src/nodos-tipos.ts` (borrados al ejecutar: sin coste en el paquete).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/tip1`.
- Siguiente: el resto de `packages/render` (15 archivos) y `apps/plaza`, `test`.

## 2026-12-08 01:24 · tipos · Tope estricto de tipos: las pruebas pasan de 131 errores permitidos a 0 · hecho
- Qué: las 68 pruebas de `test/` que el tope de `tsc` estricto (D1) dejaba con errores quedan sin ninguno. Solo cambian tipos: dobles tipados en lugar de `{}`, `as const`/`as never` en los dobles incompletos, estrechamiento antes de leer un campo, y seis ficheros `tools/*.d.mts` que tipan las herramientas `.mjs` que las pruebas importan. Ninguna prueba se borra, se salta ni se debilita; el único añadido de comprobación es un `assert.ok(d)` en `engine.test.ts` que antes era un acceso a `null` posible. `tools/tipos-permitidos.json` baja de 131 a 0 en `test/` (`npm run tipos -- --fijar`).
- Números: `npm test` 3484 pasan / 0 fallan antes y después. `npm run tipos`: 0 errores en `test/`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo pruebas, tipos y ficheros de declaración). Commit: rama `ola/tip2`.
- Siguiente: bajar el tope de los ficheros que no son pruebas (`apps/`, `packages/`, `features/`).

## 2026-12-08 01:32 · e2e · Las comprobaciones de navegador encuentran el Chromium instalado · hecho
- Qué: `tools/e2e-chrome.mjs` (con sus tipos) resuelve el navegador de todas las comprobaciones y medidores: `CHROME` si está puesto; si no, la revisión más nueva de `chromium_headless_shell-*` (o `chromium-*` para el banco y los retratos) en `$PLAYWRIGHT_BROWSERS_PATH`, la caché compartida del laboratorio y `~/.cache/ms-playwright`; si no hay ninguna, un error que dice el comando exacto para instalar una. Los 95 scripts de `tools/` que fijaban una revisión (1243, 1234, 1248) o buscaban solo en una carpeta la usan ya; nadie tiene que pasar `CHROME=` a mano.
- Números: `test/e2e-chrome.test.ts` (10 pruebas, caché falsa): gana CHROME, revisión más nueva comparada como número, carpeta a medias se salta, empate entre cachés, las dos familias, el error con el comando; y una guarda que falla si un script vuelve a fijar un número de revisión. Sin tocar ningún tiempo de espera.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (herramientas de desarrollo y una prueba; el motor no cambia). Commit: rama `ola/e2efix`.
- Siguiente: ninguno.

## 2026-12-08 01:40 · tipos · Tipos estrictos a 0 en features, servidor, red, cliente, herramientas y la mayor parte de la plaza · hecho
- Qué: el control de tipos estrictos (D1) baja de 287 a 221 errores (de 127 a 93 archivos permitidos). Quedan a 0 todos los archivos de `features/`, `packages/server`, `packages/net`, `packages/client`, `tools/` y `apps/banco`, y casi toda `apps/plaza` (salvo `avatar.ts`, `movil.ts`, `xr.ts` y `perfil-aparato.ts`, de otros chats). Sin `any` nuevos.
- Cómo: tipos reales en lugar de errores tolerados (uniones literales, `Uint8Array<ArrayBuffer>`, parámetros opcionales, un `vite-env.d.ts` para las hojas CSS y `import.meta.env`, una declaración mínima para `qrcode-svg`). Tres arreglos de comportamiento que el tipado destapó: `dardos.ts` llamaba a `escribiendo()` sin evento al pulsar una tecla con el tablero abierto (ahora le pasa el evento), `llamar-ia.ts` ponía `enterkeyhint` como propiedad inexistente (ahora `enterKeyHint`, el teclado móvil muestra «enviar») y la lista de avatares de la ficha del mundo ya no ofrece una opción sin id.
- Formato: ninguno. La huella `7e630965` y el formato de red no se mueven (`packages/net/src/index.ts` solo cambia un tipo).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/tip3`.
- Siguiente: TIP1 (`packages/render`) y TIP2 (`test/`) para llegar a 0 en todo el repositorio.

## 2026-12-08 02:43 · junta · Tres pruebas de navegador dejan de suponer posiciones · hecho
- Qué: tras sumar las seis funciones del mundo, tres pruebas de navegador fallaban. Las tres estaban desactualizadas, no el juego: la de interruptores en móvil esperaba tres filas fijas, la del menú VR daba por hecho que «Dardos» era el segundo botón de la página 2, y la de «Ir junto a otros» en móvil tocaba el botón «…» mientras la pantalla de carga seguía encima.
- Cambio: las pruebas leen la lista (mismas filas que en el PC; el botón de cada fila del menú VR por su nombre, pasando páginas; esperan a que la pantalla de carga suelte). Para lo segundo, `estado()` del menú VR añade `filasBotones` (a qué fila pertenece cada botón; solo lectura, para comprobaciones). Sin cambio de formato ni de huella.
- Consumo: sin medir · Sonnet 5.5.
- Siguiente: `aparato.mjs` y `camara.mjs` esperan `__numinia.carga.estado`, que es la carga de combate y no la pantalla de carga: conviene darles la misma espera por el DOM.

## 2026-12-08 02:55 · avatares · El servidor revisa la licencia de un avatar subido · hecho
- Qué: `PUT /a/<sha256>.vrm` ya no se fía de la página: el servidor lee el VRM (`vrm.ts`, sin three) y rechaza con 422 y el motivo (y cómo arreglarlo) lo que no es un VRM, pasa de 10.000 triángulos, no dice CC0 o CC BY dentro del fichero o no permite el uso comercial; no escribe nada en disco.
- Números: 3 pruebas nuevas en `test/subidas-avatar.test.ts` (regla, subida real con CC0, CC BY y seis casos malos, y los avatares de la casa siguen pasando); huella de la simulación sin cambios.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/avl1`.
- Siguiente: que `avatar.elegir` distinga un CC BY listado en el mundo de uno suelto.

## 2026-12-08 02:55 · constructor · Pierna de navegador: tres cosas se mueven de un arrastre y un solo Ctrl+Z las devuelve · hecho
- Qué: nueva pierna `tools/e2e-piernas/constructor-deshacer.mjs` (ratón y teclado de verdad, dos contextos = dos invitadas). Coloca tres bloques por la API de la página, los selecciona, arrastra la flecha X del grupo una vez y comprueba en la segunda pestaña que los tres se movieron el mismo tramo; un Ctrl+Z los devuelve a la vez (A y B), un Ctrl+Y los vuelve a mover, otro Ctrl+Z los devuelve, y borra los tres. Cierra el resto de M22 «dos bloques encajan + tres seleccionados se deshacen de un paso»: el encaje y el giro/escala de grupo ya los cubría `constructor-grupo.mjs`; faltaba el mover de grupo.
- Números: pierna en verde 3 de 3 (≈ 41 s cada una con la máquina cargada, carga 16); sin cambios de código del motor ni de formato.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/rb1`.
- Siguiente: ninguno.

## 2026-12-08 02:58 · crowd · Normales horneadas en la textura de animación de la multitud (A3) · hecho
- Qué: las figuras horneadas de la multitud (VAT, `packages/render/src/crowd.ts`) se iluminaban con las normales de la pose de reposo: al girar o mover un brazo la luz no cambiaba. Ahora el horneado guarda una normal por vértice y por fotograma, deformada por el esqueleto igual que la posición, empaquetada (octaedro, 12+12 bits) en la `w` del texel de posición que antes valía 1 (`vat-normals.ts`); el sombreador la lee junto a la posición, la mezcla entre dos fotogramas, la gira con el rumbo de la figura y se la da a la luz (`normalNode`).
- Números: memoria de la textura sin cambios (robot: 7.214 vértices × 29 fotogramas = 3,63 MiB; una segunda textura float serían 7,25 MiB, una de 8 bits 4,53 MiB); cero lecturas de textura más; error angular del empaquetado < 0,1°; una llamada de dibujo para toda la multitud. Comprobado en un navegador sin pantalla (WebGL2): el sombreador compila sin errores y un robot girado 90° ya no queda a oscuras.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/a3`.
- Siguiente: la página de multitud (A1) usará este módulo; los pesos de morfos no mueven normales (anotado).

## 2026-12-08 03:25 · habitantes · Vecino IA con tope diario de turnos (IA5) · hecho
- Qué: `habitante@1` gana `cerebro.topeDiario` (opcional, 0–10000): turnos de modelo por día UTC, contados en disco (`habitantes-turnos.json` en `<mundo>/estado/` o `/var/lib/numinia-habitantes`), sobreviven a un reinicio y vuelven a cero a las 00:00 UTC. Gastados, dice una sola vez una línea fija y honesta (es/en) y calla hasta el día siguiente; con 0 nunca llama a un modelo; siempre empieza diciendo que es una IA. Sin el campo, todo igual. Página `docs/extender/habitante-tope-diario.md`.
- Números: `test/habitante-tope-diario.test.ts` (cerebro eco, sin modelo ni clave); la huella de la simulación no cambia.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/ia5`.
- Siguiente: aviso al dueño cuando se gasta el tope, y un reparto del día entre personas.

## 2026-12-08 03:30 · herramientas · muchas IAs en un mundo: receta repetible y primer número medido (M-12) · hecho
- Qué: `tools/enjambre-ia.ts` mete N IAs en un mundo por la misma puerta que cualquier IA de fuera (`PuenteMundo`, sin
  navegador ni modelo): cada una con su clave, su billete `a2` y su cerebro de eco guionizado (mirar → andar → decir, una
  acción cada 2–5 s, con semilla, así que la prueba se repite). Arranca su propio servidor en un mundo desechable (o apunta
  a uno preparado con `--preparar`) y da un JSON: tick p50/p99, bytes por IA y segundo (servidor y IAs), fallos y avisos
  de si la medida es del motor o de la máquina. Página: `docs/extender/enjambre-ia.md`.
- Números (PC de desarrollo, compartido, núcleos 6–7 para el servidor y 8–9 para las IAs, ventana de 30 s, no van a
  `limits.json`): 50 IAs → tick p50 0,83 ms, p99 2,21 ms, 3,46 kB/s por IA, 0 fallos; 200 IAs → p50 3,49 ms, p99 9,05 ms,
  4,03 kB/s por IA, 0 fallos. Dos pruebas de 200 con el servidor en un núcleo compartido dieron p99 ≈ 50 ms y salieron
  marcadas «no fiable» (espera de CPU 34 %). 5 pruebas nuevas de las partes puras (`test/enjambre-ia.test.ts`).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (herramienta nueva, nada que deje de funcionar). Commit: rama `ola/ia6`.
- Siguiente: repetir con más de 200 IAs partiendo la generación en procesos, y con IAs que construyen.

## 2026-12-08 03:31 · avatares · El avatar propio tiene que ser CC0: un CC BY suelto se rechaza, uno del mundo no · hecho
- Qué: `avatar.elegir` (tipo `subido`) pregunta ahora al servidor con el gancho nuevo `api.avatarPropio(sha256, ext)`. El servidor lee la licencia del fichero (`motivoAvatarPropio` en `vrm.ts`): un `.vrm` CC0 vale; un CC BY que el mundo lista en `entorno/avatares.json` vale; un CC BY subido por su cuenta se rechaza con un motivo corto que se anuncia (y no se guarda nada). Sin gancho (otros anfitriones, pruebas) todo queda como antes.
- Números: 3 pruebas nuevas en `test/avatar-propio-cc0.test.ts` (regla, función con y sin gancho, y el gancho real de un servidor con un mundo que lista un CC BY); huella de la simulación sin cambios, sin formato nuevo.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/avl2` (sobre `ola/avl1`).
- Siguiente: que la página avise antes de subir un CC BY como avatar propio, en vez de esperar al rechazo del servidor.

## 2026-12-08 03:50 · e2e · la voz de una IA, comprobada en un navegador · hecho
- Qué: nueva pierna `tools/e2e-piernas/ia-habla.mjs`. Arranca un servidor con un agente registrado y el lanzador real del puente
  (`tools/mcp-mundo.ts --voz-cmd`) con un programa de voz falso (un seno de 800 ms; sin modelo ni voz real, nada se graba). Dos páginas
  sin micrófono: una junto a la IA y otra a 45 m. `hablar` «cerca»: la cercana lee la línea y recibe las 40 tramas, la lejana ni línea ni
  tramas; `hablar` «zona»: la lejana lee la línea pero sigue sin tramas; control: al volver junto a la IA recibe las 40.
- Cambio: solo una pierna de prueba y una línea en su README y en `docs/extender/voz-de-una-ia.md`; el código del motor y de la página no
  cambia (la pierna lee los contadores que ya existen: `__numinia.voz.estado.recibidas` y `__numinia.chat.lineas`). Es lenta
  (`// e2e-lenta`, ~30 s): `tools/auto.sh e2e` la salta salvo con `E2E_LENTAS=1`.
- Números: 3 pasadas seguidas verdes con la máquina cargada (load ~11): 40/0/40/0/40/40 tramas en cada una.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: rama `ola/ia7` (sobre `ola2/ia2`).
- Siguiente: ninguno; el sonido real de la voz en el altavoz de la página no se ha escuchado.

## 2026-12-08 04:05 · avatares · La página avisa antes de subir un CC BY como avatar propio · hecho
- Qué: al soltar un `.vrm` en «Subir tu .vrm…», la página pregunta lo mismo que el servidor (`motivoAvatarPropio`, AVL2) antes de subir nada: un CC BY suelto se dice en la línea de estado (la lee un lector de pantalla) con la misma frase que el servidor, en el idioma de la persona, y no se envía ni un byte; un CC BY que el mundo lista en `entorno/avatares.json` pasa, como en el servidor (antes la página lo rechazaba con otro texto, el de la biblioteca de la casa). Bajo el botón hay una línea fija enlazada con `aria-describedby` que lo dice antes de abrir el selector de ficheros.
- Números: 4 pruebas nuevas en `test/avatar-subir-cc-by-aviso.test.ts` (CC BY 0.x y 1.0 rechazados sin ninguna petición, CC0 y CC BY del mundo suben y se eligen, frases, aviso accesible); huella de la simulación sin cambios, sin formato nuevo.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/avl3` (sobre `ola/avl2`).
- Siguiente: que un CC BY ya elegido antes de AVL2 se vuelva a juzgar al reconectar.

## 2026-12-08 04:50 · e2e · Las piernas aparato, camara, foto y condiciones-version esperan a la pantalla de carga · hecho
- Qué: `aparato`, `camara`, `foto` y `condiciones-version` esperaban a `__numinia.carga?.estado`, pero `carga` es la Carga del combate (no tiene `estado`), así que la condición era siempre cierta y nunca esperaban a la pantalla de carga (`#carga`, que se come los toques ~1,2 s). Ahora esperan a que `#carga` se haya ido (no existe o está `hidden`). Solo cambian herramientas de prueba; el motor no se toca.
- Números: las cuatro piernas arrancadas una vez con puertos propios. `aparato` y `condiciones-version` verdes. `camara` sigue rojo por otra causa (ya lo estaba): espera la distancia inicial de cámara 10,4 y el motor da 6 (cambio de la cámara «más cerca», sin actualizar la pierna). `foto` falla igual con y sin el cambio: su segunda pestaña (el enlace `#foto=`) agota los 60 s de apertura.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo herramientas de prueba). Commit: rama `ola/leg1`.
- Siguiente: actualizar en `camara.mjs` la distancia inicial esperada (10,4 → 6).

## 2026-12-08 04:59 · e2e · La pierna foto: el enlace `#foto=` sí carga; la pierna estaba mal planteada · hecho
- Qué: el producto no está roto. Un enlace `#foto=` abierto en una pestaña nueva carga el mundo y lleva la cámara al sitio (con la primera pestaña cerrada: lista en ~5 s, guía `en-camino`). Lo que agotaba los 60 s era la propia pierna: un navegador sin cabeza deja todas las pestañas «visibles» y dibujando, y con dos mundos a render por software (el primero a 2× de píxeles) la pantalla de carga de la segunda pestaña tarda más de 60 s; la misma URL sin `#foto=` tarda igual. Ahora la pierna deja la primera pestaña en `about:blank` antes de abrir el enlace (un navegador real oculta la otra pestaña y el motor no dibuja en una oculta). Además, el paso `cerrar` mantiene W hasta recorrer 0,7 m en vez de 600 ms de reloj (fallaba bajo carga con 0,45 m). Solo cambia una herramienta de prueba; el motor no se toca y no se ha subido ningún tiempo límite.
- Números: la pierna `foto` pasa 3 de 3 con puertos propios y carga de máquina ≈ 9 (cada pasada tarda unos 3,5 min bajo esa carga).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo herramientas de prueba). Commit: rama `ola/foto1`.
- Siguiente: ninguno.

## 2026-12-08 05:06 · cerradura · la cerradura y los contadores hablan el idioma del mundo · hecho
- Qué: `conMundo` acepta `extras.idioma` y se lo pasa a `crearCerradura` y a `crearContadores`; `packages/server/src/main.ts` lo saca de `idioma` en `aventura/ficha.json` (inglés si falta, como el resto de piezas del mundo). Antes los rechazos de la cerradura y los avisos de los contadores salían siempre en castellano. Un mundo sin `idioma` en su ficha pasa a leerlos en inglés; quien llame a `conMundo` sin idioma conserva las piezas de la casa (castellano).
- Números: `test/mundo-idioma.test.ts`, 3 pruebas (mundo en inglés, en castellano / sin idioma, idioma desconocido y piezas de la casa intactas); sin el cambio en `features/mundo.ts` fallan 2 de 3. Huella de la simulación sin cambios.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (el texto de los rechazos cambia de idioma solo en mundos cuya ficha no dice `idioma`).
- Siguiente: la pesca, el teletransporte y los objetos también aceptan `idioma` y `conMundo` aún no se lo pasa.

## 2026-12-08 05:20 · e2e · La pierna de cámara lee del código la distancia inicial y la velocidad de andar · hecho
- Qué: `tools/e2e-piernas/camara.mjs` tenía escrito a mano el 10,4 de la distancia inicial de la cámara (el motor da 6 desde «QA del responsable 11-11») y los 1,5 m/s de andar (el motor da 3). Ahora lee `CAMARA.inicio.dist` (`camara-orbita.ts`) y `SPEED` (`sim`) del propio código, así que no se queda anticuada otra vez. La cámara no se toca. Además `V` ya es el micrófono (pulsar para hablar), así que la comprobación de «primera persona y vuelta» usa `=` hasta el fondo y `Inicio`.
- Números: la pierna `camara` arrancada una vez con puertos propios; resultado en el informe de la ola. Solo cambian herramientas de prueba.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo herramientas de prueba). Commit: rama `ola/leg2`.
- Siguiente: la pierna `foto` (la segunda pestaña con `#foto=` agota los 60 s al abrir).

## 2026-12-08 05:20 · agentes · Habitantes IA: leen las fichas de las cosas y reciben verbos por escalón (P4b, parte 1) · hecho
- Qué: un habitante con cerebro (escalón 2 o 4) ya percibe las fichas (V1) de las cosas cercanas dentro de su único bloque `<material>` (nombre, papel, descripción, acciones, distancia y si la tiene al alcance), y sus verbos salen de una tabla por escalón (`packages/agent/src/verbos.ts`): el 2 se mueve, gesticula y usa cosas con `usar`; el 4 además construye si el mundo le deja. `habitante@1` admite `verbos` (opcional) para recortar los de su escalón; lo que no le toca se rechaza con una frase clara. Sin el campo, todo igual que antes salvo que ahora también puede usar cosas.
- Números: 9 pruebas nuevas (`test/habitante-verbos.test.ts`, cerebro eco, sin modelo real); huella de la sim sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/p4b1`.
- Siguiente: P4b parte 2 (permiso por rol, H3) y parte 3 (la guía determinista de Alma con su árbol de diálogo).

## 2026-12-08 05:50 · inventario · el arma portada en la mano, comprobada en dos páginas (Y2, parte 1) · hecho
- Qué: el arma portada ya se dibujaba en la mano derecha del avatar de cada página (estado compartido `a:<entidad>` que
  decide el servidor; hueso `rightHand` si el avatar es VRM, a un lado de la cápsula si no). Esta parte lo deja probado:
  una prueba unitaria de dónde se engancha (hueso, cápsula, el bien de la misma mano espera, cuerpo oculto o ausente,
  modelo que falla) y una pierna del e2e con dos páginas (otro invitado) en la que una misión entrega un arma `objeto@1`,
  se equipa y la ven las dos páginas, y al guardarla desaparece de ambas. No cambia código del motor ni formatos.
- Números: `test/puestos-arma.test.ts` (5 pruebas) y `tools/e2e-piernas/arma-mano-dos.mjs` (14 comprobaciones). Huella de la sim intacta.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/y2a`.
- Siguiente: Y2 partes 2 y 3 (la reliquia como ficha V1; arrastrar y soltar en el panel).

## 2026-12-08 05:55 · vr · Escribir en VR: teclado del sistema o dictado para el chat · hecho
- Qué: en una sesión de VR, la sección «Chat» del menú ofrece una fila con «Teclado» (abre la caja del chat con el foco y pide el teclado del sistema; Intro envía) y «Dictar» (escucha una vez; lo oído se muestra y solo sale al pulsar «Enviar», o se repite). Cada botón aparece según lo que el navegador puede, nunca por su nombre; si no hay ninguno, una línea dice que se toque una frase rápida. Las seis frases rápidas siguen igual.
- Números: `test/escribir-vr.test.ts` (elección por capacidad, estados del dictado, control con reconocedor y caja falsos, disposición y pulsaciones del panel); pierna `tools/e2e-piernas/menu-vr.mjs` con IWER: teclado y dictado llegan a la otra página por el chat de siempre.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (un botón nuevo en el menú de VR; el chat, el servidor y la huella no cambian). Commit: rama `ola/j3c`.
- Siguiente: probarlo en un Quest de verdad (X1): si el navegador no enseña teclado con el foco, la línea «El teclado no se abrió» lo dirá y habrá que mirar otro camino.

## 2026-12-08 06:36 · inventario · la reliquia que se lleva es una ficha que se lee (Y2, parte 2) · hecho
- Qué: la reliquia que una persona lleva puesta se ve como cosa del mundo con ficha V1 (`r:<entidad>:<id>` en el estado compartido): rol
  objeto, su nombre y una línea con Competencia, propiedad y Factor de Riesgo, en español e inglés a la vez; la leen las personas cercanas, los
  lectores de pantalla y los agentes (`cards()`). El arma portada lleva la misma línea. Un `objeto@1` de reliquia puede decir `"visible": false`
  y entonces solo lo ve su dueño. En el panel de la Bolsa, la ficha del objeto muestra ahora descripción, Competencia, propiedad y Factor de
  Riesgo (con su consecuencia) como lista, y se lee con el teclado: Enter en el hueco, Tab a la ficha (región con nombre), Tab al botón.
  El texto sale de un solo sitio (`features/inventario/ficha.ts`). Inventario pasa a la versión 5 (campos añadidos al final, solo aditivo).
- Números: `test/inventario-reliquia.test.ts` (6 pruebas) y `tools/e2e-piernas/reliquia-ficha.mjs` (18 comprobaciones, dos páginas, solo teclado).
  Huella de la sim intacta.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/y2b`.
- Siguiente: Y2 parte 3 (arrastrar y soltar en el panel); luego Y4.

## 2026-12-08 06:49 · constructor · Escape cierra el cajón del constructor aunque «Lo cercano» exista · hecho
- Qué: con el modo construir abierto, Escape no cerraba el cajón (ni salía del modo): `hayAlgoAbierto` contaba como «algo abierto en pantalla» el botón de cerrar de la lista «Lo cercano» cerrada, que vive recortada a 1 px (`.solo-lector`) solo para lectores de pantalla. Ahora lo que está dentro de `.solo-lector` no cuenta; con la lista abierta (`.panel-cercanos`) sigue mandando ella. La pierna `constructor.mjs` ya no se rompía en «un solo cajón abierto a la vez»: el producto estaba roto, la pierna no.
- Números: 1 prueba nueva (`test/cerrar.test.ts`); pierna `constructor.mjs` repetida 3 veces; huella de la sim sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/leg3`.
- Siguiente: ninguno.

## 2026-12-08 06:50 · agentes · Una IA tiene su propia ficha en la lista de cosas del mundo (P4b, parte 2) · hecho
- Qué: cada IA del mundo (habitante, IA de una organización, agente de fuera) sale ahora en `cards()` con su nombre (el que le da el servidor, con « · IA»), que es una IA (siempre, lo primero), la clase de su modelo (nunca su nombre) y lo que puede hacer, en español e inglés, por el mismo camino de `state.card` que usa cualquier función. La frase la escribe el servidor solo con palabras cerradas: el nombre que da el mundo queda como dato. La ficha no tiene lugar propio (su marcador es el de la persona), y el marcador de la IA en el mapa lleva esas palabras como detalle. Pieza nueva del contrato: `Card.en` (inglés de la descripción).
- Números: 7 pruebas nuevas (`test/ia-ficha.test.ts`) y una pierna de navegador propia (`tools/e2e-piernas/ia-ficha.mjs`, con su servidor y el servicio de habitantes: Lía en una página real). Huella de la sim sin cambios; sin mensajes nuevos (3 campos de texto al final del estado `ia`, versión 5).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/p4b2`.
- Siguiente: P4b parte 3 (permiso por rol, H3) y la guía determinista de Alma. La lista «Lo cercano» (V4) aún no está en esta rama: cuando se junte, la fila de la IA ya trae su detalle.

## 2026-12-08 07:40 · accesibilidad · La fila de una IA en «Lo cercano» dice lo que dice su marcador (junta) · hecho
- Qué: la lista «Lo cercano» (V4) copia ahora el detalle del marcador del mapa en cada fila (`Fila.detalle`), de modo que la fila de una IA lee su ficha («Es una IA, no una persona. …») justo después de su nombre y distancia. Una fila sin detalle queda como estaba. El detalle entra en la firma de la lista: si la ficha cambia (la IA se duerme) la fila se reescribe; si no cambia, no se toca nada.
- Números: 2 pruebas nuevas (`test/cercanos-detalle.test.ts`); huella de la sim sin cambios; sin mensajes nuevos.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `qa/junta-ola`.
- Siguiente: ninguno.

## 2026-12-08 07:47 · vr · Las piernas de VR en rojo eran de la prueba, no del producto · hecho
- Qué: las pruebas de navegador `e2e-vr` (altura del suelo) y `voz-vr` (voz con una persona en gafas) llevaban rojas desde la junta; la causa estaba en las pruebas, no en el motor. El emulador de gafas (iwer 2.7.0) ignora `getOffsetReferenceSpace`: la prueba le daba el espacio desplazado 10 cm y la vista no subía (el producto sí lo pide bien). `voz-vr` esperaba que el micrófono se abriera solo al entrar en VR, algo que la privacidad (keymap v1) quitó a propósito; ahora comprueba que NO se abre y lo abre por la fila «Micrófono» del menú de muñeca. Y con páginas de 1400×900 el render por software dejaba la página bloqueada ~27 s al entrar en VR (perfil CDP: todo en llamadas GL síncronas), más que la espera de 25 s; con páginas pequeñas son ~2 s. Además `turnsOpposite` de `e2e-vr` ya no compara la distancia de dos caminatas de 1,2 s (bajo carga una llegaba a 4,3 m y la otra a 1,1 m, o a 0 m, con la misma dirección) sino su dirección, y cada empujón del stick espera a que el giro o el paso ocurra en vez de un pulso fijo de 220 ms que a 2 fps cae entre dos fotogramas.
- Números: `e2e-vr`: altura del ojo 1,6 → 1,7 → 1,6 con +10 cm (antes 1,6/1,6/1,6); `voz-vr`: bloqueo al entrar en VR 27 s → ~2 s, vuelta de 171–234 s a 91 s. No se ha subido ningún tiempo de espera ni tocado ninguna altura de cámara o avatar.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo pruebas y su README; el motor, el servidor y la huella no cambian). Commit: rama `ola/leg4`.
- Siguiente: si iwer corrige `getOffsetReferenceSpace`, el apaño de `e2e-vr` deja de actuar solo (comprueba antes si el desplazamiento sale NaN). La fila «Micrófono» en VR se prueba por `voz.alternar()`, no pulsando el panel con el mando.

## 2026-12-08 08:00 · tests · Sondas muertas de asiento y báculo · hecho
- Qué: `test/asiento.test.ts` y `test/baculo.test.ts` llamaban a `stateKeys?.()`, `stateOf?.()` y `storeOf?.()` sobre runtimes que no los tienen, así que siempre daban `undefined` y no comprobaban nada. Ahora usan la API real: `ClientRuntime.stateOf(feature)` para el espejo de la página y un `FeatureStorage` de prueba para lo que el servidor guarda. Se quita la ayuda `portadores` (nadie la usaba; el portador ya se lee con `portador()` desde la página).
- Números: 37/37 pruebas de los dos ficheros en verde; sin código del motor tocado.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/tst1`.
- Siguiente: nada.

## 2026-12-08 08:30 · idiomas · la pesca, el teletransporte y los objetos hablan el idioma del mundo · hecho
- Qué: `conMundo` pasa `extras.idioma` también a `crearPesca`, `crearTeletransporte` y `crearObjetos` (antes solo a la cerradura y a los contadores). Un mundo con `idioma` en su ficha (o sin él: `main.ts` da inglés) lee ya los rechazos de pesca, viaje y construcción en ese idioma; quien llame a `conMundo` sin idioma conserva las piezas de la casa (castellano). Con idioma, la pieza se reconstruye aunque el mundo no traiga su fichero (`pesca.json`, foto de aparición, base): el resto de opciones se conserva tal cual.
- Números: `test/mundo-idioma-piezas.test.ts`, 4 pruebas (mundo en inglés, en castellano / sin idioma, idioma desconocido con `pesca.json` y `aparicionFoto`, piezas de la casa intactas); sin el cambio en `features/mundo.ts` fallan 3 de 4. Huella de la simulación sin cambios.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (el texto de los rechazos cambia de idioma solo en mundos cuya ficha no dice `idioma`).
- Siguiente: sin `entorno/` el servidor usa las piezas de la casa sin `conMundo`, así que esas piezas siguen en castellano en ese caso.

## 2026-12-08 08:30 · subidas · Cupo de subidas por identidad · hecho
- Qué: una identidad de invitado ya no puede llenar el tope de todo el servidor. `SUBIDAS_POR_PERSONA_MB` (128 MB, `packages/net/src/ficheros.ts`): un PUT que lo pasaría recibe 507 con el tope y lo usado (en español e inglés). La suma por identidad se rehace de `subidas.jsonl` al arrancar (solo ficheros que siguen en disco, cada uno una vez) y un trazo barrido por no colocarse devuelve sus bytes. Lo repetido no cuenta para quien lo repite. Primer trozo de H9b; falta borrar lo que nadie usa (necesita el estado de los objetos) y el cupo por rol (H3).
- Números: `limits.json` `upload_per_person_max` = 128 MB, medido por `test/subidas.test.ts` (3 pruebas nuevas o ampliadas). Huella de la simulación y formato sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `ola/sub1`.
- Siguiente: H9b: borrar los ficheros subidos que ninguna cosa usa; cupo por rol cuando llegue H3.

## 2026-12-08 09:00 · errores · Un JSON roto dice por qué en los lectores que faltaban · hecho
- Qué: `npm run check` (`invalid JSON`), `app.json`, la clave `MOTOR_PASE_CLAVE`, la cabecera de un `.hyp`, el JSON de un `.glb`/`.vrm`, `mundo.json` y los `datos/*.json` de un zip de mundo, `confianza.json` (bienes) y los ficheros de escena (director) ahora añaden la causa habitual de un JSON roto (coma de más, comillas simples, fichero vacío o cortado) a lo que ya decían. Lo que se acepta y se rechaza no cambia: solo el texto.
- Cómo: los ocho lectores usan `explicarJson` de `packages/core` (de ERR1). El zip de mundo con `mundo.json` roto decía «no se puede leer»; ahora dice «no es JSON válido (…)» y qué hacer. `confianza.json` roto decía «no es JSON»; ahora dice la causa. El pase de numinia.com (`verificarPase`) no cambia: no se cuenta nada de un pase mal formado.
- Números: `test/errores-claros-json.test.ts` (8 pruebas, una por lector); ninguna prueba anterior cambió.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/err1b` (sobre `ola/err1`).
- Siguiente: revisar `espaciobase` `objeto` y `entorno` `apariencia`, que ERR1 cubrió solo en parte.

## 2026-12-08 09:00 · documentación · llms.txt vuelve a ser un mapa de una página · hecho
- Qué: las 29 líneas largas de la sección «More» de `llms.txt` (hasta 4.433 caracteres) pasan, textuales, a `docs/extender/<pieza>.md` (nueve páginas nuevas, una línea cada una en `docs/EXTENDER.md`; el resto se añade al final de la página que ya existía bajo «From llms.txt: …»). En `llms.txt` queda una viñeta de ≤ 300 caracteres por tema: qué es, carpeta y enlace. Nada se pierde, nada se inventa.
- Números: `llms.txt` de 28.695 a unos 10.900 caracteres, línea más larga 293. Nueva guarda `test/llms-txt.test.ts` (4 pruebas): ninguna línea de más de 400 caracteres, cada ruta `docs/`, `features/`, `packages/`, `apps/`, `tools/`, `test/`, `skills/` que nombra existe, y las secciones Layers, Packages, Commands, Contracts you must not break y Limits and numbers siguen en su orden.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo documentación y una prueba; ningún comportamiento ni formato cambia).
- Siguiente: que cada pieza nueva documente en su propio `docs/extender/<pieza>.md` y no en `llms.txt`.

## 2026-12-08 10:00 · multitud · Página de prueba de la multitud: robots completos contra horneados · hecho
- Qué: `apps/plaza/crowd.html` (solo en desarrollo, no entra en la compilación) dibuja N robots andando en tres modos: `full` (modelos con esqueleto, como mucho 200), `vat` (animación horneada en textura, una sola llamada de dibujo) y `mix` (20 completos y el resto horneados). Parámetros `n`, `modo`, `backend`, `calentar`, `medida`; un valor malo se corrige y lo dice en pantalla. HUD en español con fps, cuadro p50/p99, CPU, llamadas de dibujo, triángulos y backend; medida automática en `globalThis.__crowd.result`, que avisa cuando el render es por software («no es una cifra de GPU»).
- Números: en chromium y firefox sin pantalla, n=50 carga en los tres modos sin errores de consola ni de shader; `vat` con 1.000 robots usa 3 llamadas de dibujo (tope 10), 50 completos usan 952. Los cuadros por segundo salen de un render por software: no valen como cifra de GPU.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/a1`.
- Siguiente: medir en una GPU real (WebGPU y WebGL2) y anotar los números en `limits.json`.

## 2026-12-08 10:00 · sonido · La página dice qué ganancias tiene el audio (avisos aparte y modo mono, comprobados en navegador) · hecho
- Qué: el volumen de «Avisos» aparte de «Efectos» y el «Sonido mono» ya existían en Ajustes › Sonido; ahora la página los deja leer: `__numinia.audio.ganancias()` devuelve la ganancia de cada bus y si la salida está plegada a mono, leídas de los nodos de Web Audio (no de lo pedido); `estado()` y `preparar()` completan la puerta. No cambia nada para quien no la usa.
- Cómo: `ganancias()` en el núcleo de audio (no construye el grafo). Pierna de navegador nueva `tools/e2e-piernas/sonido-mezcla.mjs` (chromium y firefox): solo con teclado, «Avisos» baja sin mover «Efectos», «Sonido mono» pliega el máster a un canal, el aviso del lector lo dice, se guardan al recargar, un aviso a 0 no baja del suelo de accesibilidad y «Restablecer» lo devuelve todo.
- Números: 2 pruebas nuevas en `test/audio-mezcla.test.ts`; la pierna pasa en chromium y firefox sin errores de página. Huella de la simulación sin tocar.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/v6a`.
- Siguiente: V6 parte 2 (audio que sigue a la cabeza con tope y prioridad de fuentes; guiado con la baliza).

## 2026-12-08 10:00 · inventario · mover objetos de hueco en la Bolsa: arrastrar, dedo, teclado y agente (Y2, parte 3) · hecho
- Qué: cada objeto de la Bolsa tiene su hueco (0 a 41) y lo decide el servidor. La intención nueva `mover { id, hueco }` pone el objeto
  en un hueco libre o lo cambia de sitio con el que lo ocupa; lo que llevas en las manos solo va a un hueco libre; un hueco que no existe
  se rechaza diciendo el rango. Una Bolsa guardada antes se lee en el orden de siempre y los huecos duplicados se reparan. En el panel,
  cualquier objeto se puede arrastrar a cualquier hueco con el ratón o con el dedo (mantén ~0,3 s y arrastra; un dedo que se mueve antes
  solo desplaza el panel, y el tiempo lo miden las marcas de los eventos), y lo mismo con el teclado: Enter elige, Enter coge, flechas
  eligen hueco, Enter suelta, Escape lo deja donde estaba; también con el botón «Mover» de la ficha. Un agente usa el verbo `mover`
  (`spoken: "mover un objeto a otro hueco"`). Cada paso se dice por el aviso del panel. Arma y reliquia siguen yendo al equipo y de vuelta
  arrastrando. Inventario pasa a la versión 6 (campo e intención añadidos, solo aditivo).
- Números: `test/inventario-mover.test.ts` (10 pruebas) y `tools/e2e-piernas/bolsa-mover.mjs` (27 comprobaciones: ratón, dedo y teclado en
  una página, la otra no ve nada; recarga conserva los huecos). Huella de la sim intacta.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/y2c`.
- Siguiente: Y4.

## 2026-12-08 10:12 · pesca · La pista de la pesca dice la tecla real y la pierna e2e vuelve a pasar · hecho
- Qué: la pierna `pesca.mjs` mantenía F para enganchar, pero desde el mapa de teclas v1 (#353) recoger es la tecla «usar» (E) y F abre una pantalla a pantalla completa: la fase se quedaba en «picada». No era un fallo del producto sino de la pierna (falla igual en origin/main). Lo que sí era del producto: la pista del HUD («Mantén F para recoger · X suelta la caña») seguía diciendo F y X; ahora se compone con las teclas en vigor (`teclas.etiqueta("usar")` / `("soltar")`, E y Q por defecto, también si la persona las reasigna). La pierna ahora mantiene E, comprueba esa pista, y se actualizan dos comprobaciones viejas: el aviso del prompt («E» + «pescar» sin dos puntos) y el título de la Bolsa («Bolsa», ya no «Bolsa galáctica»).
- Números: `pesca.mjs` 3/3 verde con la corrección (carga 14–17); antes, fallo idéntico en origin/main y en qa/junta-ola.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/pesca1`.
- Siguiente: ninguno.

## 2026-12-08 10:34 · ia · Ver con los ojos de la IA (primer trozo) · hecho
- Qué: un panel de solo lectura, apagado de serie y que solo existe con `?veria` (herramienta de desarrollo y de QA), enseña lo que percibe una IA que tienes cerca (un habitante o un agente del puente MCP): el mismo texto y los mismos datos que le dan `mirar` y `oir`, reconstruidos solo con lo que tu página ya ve. Lo que escribe la gente va en una única caja `<material>` marcada a la vista; «Leer en voz alta» dice quién es y cuánta gente hay, nunca las palabras ajenas. Lo que solo sabe su cuerpo (a dónde va, hacia dónde mira) no se inventa.
- Cómo: `packages/agent/src/percepcion.ts` arma el texto y los datos de `mirar` y `oir` con funciones puras; `mcp-mundo.ts` las usa con salida idéntica (las pruebas del puente siguen verdes). `apps/plaza/ver-ia-logica.ts` reconstruye la vista desde la página y `apps/plaza/ver-ia.ts` es el panel, cargado perezosamente solo con `?veria` (y `?veria=abierto` lo abre).
- Números: `test/ver-ia.test.ts` y la pierna `tools/e2e-piernas/ver-ia.mjs` (cerebro eco, sin modelo real): misma gente, mismas cosas y mismos objetos que el puente sobre un mundo real.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/ia8`.
- Siguiente: la captura de imagen desde su sitio (dibujo sin pantalla); pasar `?veria` a una fila del Entorno si el responsable quiere que lo encienda el dueño del mundo.

## 2026-12-08 11:00 · agentes · el verbo de la Bolsa se llama `ordenar`, no `mover` (VERB1) · hecho
- Qué: la intención de la Bolsa `mover { id, hueco }` compartía nombre con el verbo `mover` del constructor (escalón 4, un objeto del
  mundo), y la tabla de verbos de los habitantes solo conocía el segundo. Ahora el verbo del agente es `ordenar { id, hueco }`
  (escalón 2: toda IA con cerebro tiene cuerpo de jugador y Bolsa, y solo cambia el orden de SUS huecos; el servidor decide, no toca el
  mundo ni pide permiso de construir). El cerebro recibe la herramienta y, dentro del único bloque `<material>`, su Bolsa («hueco · id ·
  nombre · tipo · cuántos», limpia), solo en mundos que tienen la función `inventario` y solo si su escalón y su `verbos` lo dejan. El
  hueco que ve la IA va de 1 a 42 y se manda 0-based. `habitante@1` (código y `schemas/habitante@1.schema.json`) acepta `ordenar`.
  La intención de la función no cambia (sin cambio de protocolo ni de huella); el puente MCP no ofrece verbos de inventario, así que
  no tiene `ordenar`.
- Números: `test/habitante-ordenar.test.ts` (7 pruebas con el cerebro eco, sin modelo), más `habitante-verbos`, `cerebro`,
  `esquemas-publicos`, `inventario-mover`: todo verde.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/verb1`.
- Siguiente: si el puente MCP llega a ofrecer verbos de inventario, que use el mismo nombre `ordenar`.

## 2026-12-08 11:40 · e2e · The base browser probe follows the walking pace, the language and the load · hecho
- Qué: `tools/e2e.mjs` (the core probe of `tools/auto.sh e2e`) was red in both browsers for reasons that were the probe's, not the product's. Firefox: the distance bound was hard-coded for an old pace (it now walks 4.5 m in the 1.5 s hold on the 3 m/s pace, 3 m on today's 2 m/s); now the ideal distance and its bound are read from the simulation's `SPEED`. Firefox (en-US) also announced «Gesture: …» where the probe read «Gesto: …»: the context now pins `locale: "es-ES"`. Chromium: the third tab of the `#pass=` step needed 27 s+ to boot while the two first tabs kept drawing in software GL under load (2.7 s once they are closed), so the 30 s wait timed out on a healthy page; the two tabs are closed before that step (screenshots first). Three smaller probe races fixed: the second tab waits for `who` too (else it is a different guest), B reads «heard» and «label up» in the same page task (the label lives 2 s), a missing remote reports a failed check instead of a crash. No timeout raised, no bound loosened.
- Números: 30 s wait at the `#pass=` step unchanged; same step 2.7 s with the two tabs closed. Firefox 6/6 green on the branch and 3/3 on origin/main; Chromium ends red 5 of 9 runs only on `corrections === 0` (see Siguiente).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/e2e2`.
- Siguiente: in Chromium (software GL, frame gaps up to 1.5 s under load) the client still counts 1–2 prediction corrections right after the key is released; Firefox never does. Decide whether that is the netcode (the stall catch-up) or load before touching that check.

## 2026-12-08 11:45 · movimiento · Polybot corriendo por las escaleras: la suela ya no se queda en el canto del peldaño · hecho
- Qué: con las piernas más cortas de la casa, la rodilla del Polybot llega a su tope (2,2 rad) antes de subir el pie lo que pide el peldaño: bajando el pie de apoyo al peldaño inferior y volviendo a subirlo 16,6 cm por el canto, el tobillo subía 14,9 y la suela quedaba 1,8 cm dentro (8 cm en la rama de la carrera sola, antes de la corrección por pie). Medido con `tools/medir-pies-cuestas.ts` en los cuatro avatares, todo el curso de QA (rampas, escaleras, andando y corriendo, subiendo y bajando, 13 puntos de salida de 0 a 1,2 m juntados): peor suela Nomad −0,2 / Skelly −0,4 / Astrodisco −0,4 (sin cambio) y Polybot −1,8 → −0,5 cm (en la rama de la carrera sola −8).
- Cambio: solo cliente (`ajustarPies`), sin tocar la simulación ni la huella. Tras subir el tobillo se mide cuánto subió de verdad y lo que falta lo sube el cuerpo. Solo cambian dos casos del Polybot corriendo (escalera de 25 y 35 cm subiendo): el pie más bajo está a más de 3 cm en el 57 % de los fotogramas en vez del 55 %. Test nuevo en `test/pies-escaleras.test.ts`.
- Consumo: sin medir · claude-sonnet-5-5.
- Siguiente: juzgar a pie en el Campo de pruebas (hoja de fotogramas con GPU real) que el cuerpo no «salte» 2 cm en el peldaño.

## 2026-12-08 12:00 · funciones · Índice de funciones: docs/FUNCIONES.md · hecho
- Qué: `docs/FUNCIONES.md` lista cada carpeta `features/<id>/` con su `feature.ts` (para qué, verbos con su nombre hablado, eventos, si tiene interruptor y su página de `docs/extender/`). Lo escribe `npm run indice:funciones` (`tools/indice-funciones.ts`, lee las mismas declaraciones que `npm run describe -- --catalogo`); una línea en `docs/MAPA.md` apunta a él. `test/indice-funciones.test.ts` falla, con el comando a ejecutar, si una función falta o el fichero está viejo.
- Números: 44 carpetas, 45 filas (misiones declara dos funciones); sin cambios en la simulación ni en la huella.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/idx1`.
- Siguiente: README por función (fuera de este corte).

## 2026-12-08 12:00 · sonido · Tope de fuentes por aparato con la accesibilidad primero, el oído sigue a la cabeza y callado con la pestaña oculta · hecho
- Qué: hay UN solo conjunto de voces por página (antes cada quien podía crear el suyo y el aparato aguantaba la suma de los topes). Su tope sale del nivel del aparato (A 32 · B 16 · C 8 · D 4). Un sonido de accesibilidad (los avisos, las voces de gente y del lector, y la baliza sonora) nunca se aparta antes que uno que no lo es, y la música y las camas no pueden ocupar los últimos sitios (A4 · B3 · C2 · D1). La prioridad por distancia y el reparto del HRTF cuentan desde la cabeza (en VR, la pose del visor), no desde el origen. Con la pestaña oculta no se empieza ningún sonido y la baliza no late.
- Cómo: `nucleo.aparato()`/`oculto()`; `voces()` único y `cabeza()` (se rehace el reparto solo si la cabeza se movió 25 cm, sin reservas por fotograma); `accesible` en `reproducir`, `sonar` y `sonidos`; `oyente.ts` avisa con `alMoverCabeza`. `__numinia.audio` suma `voces()`, `fuente()` y `silenciar()`. Pierna de navegador `tools/e2e-piernas/sonido-fuentes.mjs` (chromium y firefox, con la baliza encendida).
- Números: `test/audio-tope-accesible.test.ts` (9 pruebas: tope por nivel, accesible primero, reserva, cabeza, pestaña oculta, un solo conjunto, baliza). La pierna pasa en chromium y firefox sin errores de página. Los topes de `limits.json` siguen en `estimated`. Huella de la simulación sin tocar.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/v6b`.
- Siguiente: V6 parte 3, si se quiere (guiado de la baliza paso a paso es V9); medir el coste del HRTF en un móvil real (S12).

## 2026-12-08 12:00 · docs · La tabla de mensajes de la FICHA-TECNICA ya tiene los 17 tipos · hecho
- Qué: faltaban PONG (4), CONDICIONES (13), ACEPTAR (14) y LEYENDO (15) en la tabla de mensajes de `docs/FICHA-TECNICA.md`; añadidas las filas con sentido, tope, para qué sirve, holgura y tamaño real (medido codificando ejemplos). Nuevo `test/ficha-mensajes.test.ts`: lee `MSG` como texto y exige una fila por cada id (el fallo dice «add a row for MSG.X (id)»), que ninguna fila contradiga un id, y que los tamaños citados (5, 1, 55/28/866, 4/901) sean los de los codificadores.
- Números: PONG 5 B; CONDICIONES pedir 1 B, estado 93–457 B con el texto de la casa (sin tope, el fichero del mundo lo limita a 64 KiB); ACEPTAR 55 B de ejemplo, 866 B el mayor que cabe de 900; LEYENDO 4 B un cambio, 901 B la lista llena. Ninguno contradice un límite publicado; `limits.json` sin tocar.
- Consumo: sin medir · sonnet-5-5.
- Cambio: patch. Commit: rama `ola/wire1`, sin PR.
- Siguiente: ninguno; si se añade un tipo a `MSG`, el test pide su fila.

## 2026-12-08 12:05 · red · Tras un tirón del navegador el cliente ya no manda una ráfaga que desborda la cola del servidor · hecho
- Qué: la sonda base de Chromium (`corrections === 0`) fallaba en ~la mitad de las pasadas. Causa medida, no de la sonda ni del servidor: tras parar ~0,5 s el hilo principal de la página (dibujo por software bajo carga, un móvil con recogida de basura), el navegador entrega dos llamadas de cuadro con pocos ms entre ellas y marcas de tiempo separadas 250+ ms; el bucle recortaba cada una a 250 ms por separado y mandaba 10 entradas (0,5 s de marcha) en 4 ms. El servidor guarda como mucho `MAX_QUEUE` = 8 por jugador y aplica una por tick: tiraba las más antiguas, el avatar andaba de verdad 0,1 m por entrada perdida menos de lo previsto y el siguiente snapshot lo contaba como corrección. Ahora `packages/client/src/rafaga-ticks.ts` (cubo de fichas por reloj de pared, 20/s, tope 5) limita los ticks seguidos a 5; el tiempo de simulación que pasó durante el tirón se pierde, como ya pasaba con el tope de 250 ms. Sin cambio de formato, de huella ni del servidor.
- Números: antes, 6 de 13 pasadas de Chromium con corrección (cada una = 0,1 m × entradas perdidas; el servidor registraba hasta 8 descartes por pasada, también en la pestaña quieta); después, 0 de 20 con 0 descartes, con huecos de cuadro de hasta 2,1 s. Test `test/rafaga-ticks.test.ts` (5 pruebas): ráfaga ≤ `MAX_QUEUE` − 2; paso estable sin rechazos; dos cuadros seguidos tras un tirón dejan 5 ticks, no 10.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/e2e3`.
- Siguiente: si el servidor mismo se para > 0,4 s con la cola llena, sigue tirando entradas (no medido aquí; el límite es de diseño). Si se quiere verlo en `/metrics`, exponer `conn.dropped`.

## 2026-12-08 12:40 · métricas · las entradas de movimiento descartadas, en /metrics · hecho
- Qué: cuando la cola de un jugador (`MAX_QUEUE` = 8) se llena, el servidor tira la entrada más vieja; esa cuenta moría con la conexión y no salía a ningún sitio. Ahora `Instance.entradasDescartadas` es un total desde el arranque, y `/metrics` trae `entradas: { descartadas, porSegundo }` (ritmo en ~10 s, `TasaWindow`) y `/metrics.prom` trae `numinia_input_dropped_total` y `numinia_input_dropped_per_second`. Solo totales: no dice de quién. Campo nuevo y aditivo: el esquema sigue en `metrics@1`, sin cambio de formato ni de huella.
- Números: `test/entradas-descartadas.test.ts` (3 pruebas; WebSocket real: una ráfaga de 40 entradas deja ≥ 20 descartadas y el total sobrevive a la conexión); medido en banco, no en mundos reales.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `ola/met1`.
- Siguiente: ponerle una alerta en Grafana a un ritmo sostenido distinto de 0 (docs/MEDIDAS.md, «Entradas de movimiento descartadas»).

## 2026-12-08 13:22 · e2e · Las piernas «gente» y «salto» en rojo eran de la prueba, no del producto · hecho
- Qué: las dos piernas de navegador `gente` y `salto` llevaban rojas desde la junta; en las dos la causa estaba en la prueba, no en el motor. `salto`: (1) la parte de móvil pulsaba `#saltar`, el chip que desde U24 está oculto en el móvil (el salto es el botón grande `#accion` con `data-tipo="saltar"`), y `page.tap` esperaba 30 s a un botón invisible; (2) la parte de VR hacía clic en «Entrar en VR» mientras decía «Preparando…» (`aria-disabled`, MIS-200), un clic que no hace nada, y esperaba 15 s; (3) desde sim 5 un toque corto solo da un saltito (soltar la tecla corta la subida), así que el salto sencillo y el doble ahora mantienen Space pulsado, como un pulgar; (4) esperaba andar a 3 m/s y formato de red 2: ahora lee `SPEED`, `RUN_SPEED` y `WIRE_FORMAT` del código; (5) el palo táctil de móvil solo nace en el tercio izquierdo de la pantalla y la prueba lo tocaba en el centro; (6) la segunda pestaña (B) estaba en el mismo contexto que A, es decir, en segundo plano, donde su bucle de dibujo casi se para con la máquina cargada (veía un salto de 1,5 m subir 0,17 m): ahora B tiene contexto propio, se cierra al acabar de mirar los saltos, y el salto doble se compara con la altura que alcanza A en su propia página. `gente`: con tres páginas de 1600×900 más un móvil de 390×844 a doble densidad dibujando por software, el móvil esperaba 30 s a ver la fila de B y no llegaba; ahora B y C van con 480×300 y la página grande de A se cierra antes de abrir el móvil.
- Números: `salto` 3 de 3 verdes (35 s por pasada; antes rojo en todas) y `gente` 3 de 3 verdes (160 s; antes 300–400 s y rojo en el móvil). Mismas dos causas de `salto` reproducidas en `origin/main` (tap 30 s, VR 15 s). No se ha subido ningún tiempo de espera ni tocado ningún presupuesto; las dos esperas nuevas (cubierta de carga, botón «Entrar en VR») son de preparación, no de medida.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo pruebas; el motor, el servidor y la huella no cambian). Commit: rama `ola/leg5`.
- Siguiente: el salto doble se mide ahora en la página de A; si algún día cambia `AIR_JUMP_V` hay que revisar el margen de 0,5 m de la prueba.

## 2026-12-08 13:30 · vr · J13a · «Lo cercano» en el panel de la muñeca, con la ficha de lo que eliges (parte 1) · hecho
- Qué: el menú de la muñeca en VR tiene una novena fila, «Lo cercano», con las mismas filas que la lista del ordenador (personas, IAs con su frase «Es una IA…», cosas con ficha; `filasCercanas` sobre los mismos marcadores). Cada fila tiene «Ver»: enseña la ficha en palabras en 3D (nombre, tipo, distancia y lado, lo que dice su `state.card`) con un botón «Volver», y lo dice por los avisos de la página. Sin gesto: `__numinia.menuVR.cerca.filas() / .elegir(id|null) / .elegida()`. El panel pasa de 1440×880 a 1440×972 para que quepan las nueve filas. El minimapa en VR queda para la parte 2 (J13b).
- Números: `test/cerca-vr.test.ts` (5 pruebas) y una más en `test/vr-menu.test.ts`; paridad de menús actualizada (la excepción `cercanos` desaparece: ya está en VR). La pierna `tools/e2e-piernas/menu-vr.mjs` pulsa «Lo cercano», «Ver» y «Volver» con el rayo (emulador, no un casco real).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (una sección nueva en el panel VR; formato de la huella y del cable sin tocar). Commit: rama `ola/j13a`.
- Siguiente: J13b, el minimapa en VR.

## 2026-12-08 14:09 · red · Avatares: la ráfaga de ticks se queda como está; la prueba mide y acorta su acercamiento · hecho
- Qué: `tools/e2e-piernas/avatares.mjs` falló una vez bajo carga (B nunca llegó a menos de 25 m de A). Sospecha: el cubo de fichas de E2E3 (`rafaga-ticks.ts`) haría que una página con tirones mande menos entradas. Medido: es cierto en parte. Con tirones forzados en la página (bloqueos de 250/450/700 ms) y W pulsada 10 s, la versión con cubo anda un 15–40 % menos por segundo de pared (media 11,2 m frente a 14,8 m), pero la anterior daba 1–4 correcciones por pasada (también sin tirones forzados) y el servidor tiraba las entradas de más; el cubo da 0 correcciones en las 8 pasadas. El servidor aplica una entrada por tick y guarda 8: lo que el cubo no manda, la anterior lo mandaba para perderlo o verlo corregido. Se deja el cubo (tope 5); es el trato correcto, no una regresión. En la prueba, el acercamiento de B soltaba las teclas tras cada pulsación de 400 ms y cada mirada es una ida y vuelta a una página ocupada, así que B andaba solo una parte de los 20 s. Ahora las teclas se quedan pulsadas entre miradas (mismo límite de 20 s, ningún tiempo subido) y el resultado lleva `acercamiento` (distancia inicial, ms, vueltas) para ver la próxima vez cuánto margen queda.
- Números: acercamiento de 33,2 m a 25 m con carga 10–15: bucle viejo 9,3 / 10,1 / 10,7 s, bucle nuevo 7,0 / 8,1 / 8,4 s (sonda aparte) y 9,7 / 9,0 / 9,5 s dentro de la prueba completa; la ganancia es de ~10–20 %, no un cambio de orden. La prueba completa en Chromium: 3 de 3 verdes en la base anterior a E2E3, 3 de 3 con E2E3 (bucle viejo) y 3 de 3 con E2E3 y el bucle nuevo. El rojo original NO se reprodujo (0 de 9 pasadas rojas), así que la causa exacta de ese rojo sigue sin demostrarse.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/ava1`.
- Siguiente: si el rojo vuelve, el JSON ya trae `acercamiento` (ms ≈ 20000 = B no llegó). Si se quiere que una página con tirones ande más sin descartes, `RAFAGA_MAX_TICKS` = 6 (sigue 2 por debajo de `MAX_QUEUE`) ganaría 1 tick por tirón; no medido. Exponer `conn.dropped` en `/metrics` ayudaría a verlo en vivo.

## 2026-12-08 15:29 · cliente · Una página que se atasca ya no pierde a la gente que ve (AVA2) · hecho
- Qué: la pata `avatares.mjs` fallaba a ratos (sobre todo la mitad de Firefox). Dos causas, con evidencia: (1) producto: `remotePositions` olvidaba a un remoto cuando el reloj de pared pasaba de 2 s sin su último paquete, aunque la página llevara ese tiempo atascada con los paquetes sin leer; el cuerpo y el VRM se quitaban y se volvían a vestir un momento después. Ahora solo se olvida si llegó algún paquete posterior que ya no lo lista. (2) pata: dos pestañas nacen hasta ~113 m una de otra y el VRM se lleva solo a menos de 45 m; la mitad «otro motor» no andaba y se quedaba sin ver el VRM del otro. Ahora las dos mitades usan la misma aproximación (a la carrera, tope de 20 s sin cambios), y la pata nombra el paso que falla.
- Números: pata antes, 3 de 9 pasadas OK bajo carga 10-23; después, ver el informe de la ola. Pruebas nuevas en `test/olvido-remotos.test.ts` (rojo antes del arreglo, verde después).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/ava2`.
- Siguiente: ninguno.

## 2026-12-08 15:45 · pruebas · La pierna menu-vr cabe otra vez en los 120 s de la batería: partida en cuatro · hecho
- Qué: la pierna de navegador del reloj y el menú de VR (`menu-vr.mjs`) ya no cabía en el tope de 120 s de la batería (76 pasos bien y la mataba el reloj con la máquina cargada). Ahora son cuatro piernas que comparten la preparación (`tools/e2e-menu-vr-comun.mjs`): `menu-vr` (aviso, ayuda, reloj, menú, «Gente», «Ir a su lado», B, «Construir»), `menu-vr-reloj` (poses del reloj de la v11, Y, salir y volver a entrar), `menu-vr-chat` (frases, ritmo, teclado y dictado) y `menu-vr-cerca` («Lo cercano» y el minimapa). Ninguna espera ni tope se ha subido; cada paso imprime ahora su segundo, así una pierna cortada por el tope dice dónde se quedó.
- Cómo: las ventanas bajan a 480×300 (A) y 240×160 (B) — el coste de un fotograma por software va con sus píxeles y un rayo + gatillo pasaba de varios segundos a uno—, B solo se abre donde hace falta, y escribir «Hola desde VR» es un solo evento de entrada y no trece teclas. Dos carreras que la pierna larga tapaba con su lentitud, ahora esperadas por su condición: la lista «Lo cercano» lee los marcadores del mapa, que se paran mientras la VR está encendida, así que A debe ver a B en su mapa antes de entrar; y la pose de la cabeza es nula hasta que arranca la sesión.
- Números: 12 pasadas de 12 en verde (3 por pierna), con la máquina a loadavg 8–13: menu-vr 44–51 s, menu-vr-reloj 24–28 s, menu-vr-chat 46–49 s, menu-vr-cerca 42–48 s (antes: cortada a los 120 s con loadavg 11).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/leg6`.
- Siguiente: el mapa de la página no se actualiza mientras dura la VR (`apps/plaza/mapa.ts`, el reloj «hidden in XR»), así que «Lo cercano» en VR enseña lo que había al entrar; si debe seguir al mundo es una decisión de producto, no de esta rama.

## 2026-12-08 15:50 · vr · J13b · el minimapa en el panel de la muñeca (parte 2) · hecho
- Qué: la primera fila de «Lo cercano» en el menú de la muñeca es «Minimapa». Su «Ver» enseña el mismo minimapa que el ordenador (mismos marcadores, formas y colores): tú en el centro, norte arriba o girando con la cámara según el ajuste del ordenador, y el radio del zoom de la página. «Anterior» y «Siguiente» recorren la lista de lo cercano y la cosa elegida se marca con un aro en el mapa (pegada al borde si queda más lejos de lo que alcanza el mapa), con la misma frase que la lista. Sin gesto: `__numinia.menuVR.cerca.mini() / .mapa(si) / .paso(±1)`. El lienzo del panel sigue en 1440×972 y solo se repinta cuando cambia lo que dice.
- Números: `test/mini-vr.test.ts` (8 pruebas de la proyección: norte arriba, girando, borde, elegido, formas, cifras enteras, tope de marcadores, texto) y una más en `test/vr-menu.test.ts`; la pierna `tools/e2e-piernas/menu-vr.mjs` abre el minimapa, pulsa «Siguiente»/«Anterior»/«Volver» con el rayo, prueba el giro y que un mapa quieto no se repinta (emulador, no un casco real).
- Consumo: sin medir · Sonnet 5.5.

## 2026-12-08 16:10 · accesibilidad · V7a: con «menos movimiento» nada se mueve solo, y los destellos de la vista piden turno al limitador · hecho
- Qué: (1) Con «menos movimiento» (del sistema antes del primer cuadro, o del menú) el reloj de la naturaleza (hierba, árboles, aves, mariposas) y el de elementos (agua, fuego, partículas) no avanzan, las nubes del cielo vivo se paran (`view.nubesQuietas`), un cuerpo parado conserva su primera pose (andar, saltar, saludar y bailar siguen) y el parpadeo del holograma de los ancestros queda fijo. (2) Todo destello que la vista lanza sola (el hinchado de un rayo al llegar y el de misión, el destello de una burbuja, la luz de un viaje) pide turno a `puedeDestellar`: con «menos movimiento» no empieza ninguno y ni siquiera gasta cupo; si no, pregunta al limitador de la pantalla (≤ 3 por segundo, `destellosDePantalla()`, que la plaza entrega a la vista). Pieza pura nueva: `packages/render/src/calma-politica.ts`.
- Números: 6 pruebas nuevas en `test/calma.test.ts` (relojes quietos, destello sin gastar cupo, tres pedidores juntos nunca pasan de 3 por segundo en ninguna ventana, titileo fijo/variable, el cableado). Un tramo de navegador nuevo, `tools/e2e-piernas/menos-movimiento.mjs` (chromium y firefox, `reducedMotion: reduce` y `contrast: more` emulados): clases y ajustes puestos antes del primer cuadro, 0 animaciones CSS corriendo, tres fotos de la escena (con fuego y agua al lado) idénticas, el rayo a los pies no hincha; el control sin emular sí cambia y cinco rayos a los pies hinchan como mucho 3 a la vez. Huella de la simulación sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (comportamiento nuevo de accesibilidad, sin formato nuevo). Commit: rama `ola/v7a`.
- Siguiente: el minimapa se enmascara en el tramo (se redibuja con datos, no es movimiento propio); falta repasar con ojos humanos qué más se mueve en un mundo con aventura propia (los mundos con piezas propias deben leer `view.movimientoReducido`). V7B (modo sentado) ya está en la base.

## 2026-12-08 16:30 · mapa · «Lo cercano» y el minimapa de la muñeca en VR siguen al mundo en vez de quedarse con lo que el mapa sabía al entrar · hecho
- Qué: el reloj del mapa (`apps/plaza/mapa.ts`) se paraba entero mientras la VR estaba encendida, así que las filas de «Lo cercano» y el minimapa del panel de la muñeca (J13a/J13b) leían los últimos marcadores de antes de entrar y no se movían nunca. Ahora el reloj separa los datos del dibujo (`vueltaDelMapa`, `packages/client/src/mapa.ts`): en VR/AR sigue leyendo dónde estás, los marcadores y el destino (barato, sin dibujar nada) y el dibujo en 2D sigue parado; con la pestaña oculta no hace ninguna de las dos cosas, como antes.
- Cómo: el panel de la muñeca no cambia: ya solo lee y repinta mientras está abierto en esa sección (≤ 10 Hz) y solo cuando cambian sus números redondeados (distancias en metros, píxeles y grados enteros), así que un mundo quieto sigue sin repintar. Un destino marcado también se limpia al llegar estando en VR.
- Números: prueba unitaria `test/mapa-reloj-xr.test.ts` (5): con el dibujo parado los marcadores siguen cambiando, la frase de la fila y el punto del minimapa cambian solo cuando alguien se mueve. Pierna `menu-vr-cerca` ampliada: B anda mientras A está en VR y la fila, el punto del minimapa y el panel pintado de A cambian, y la cuenta de dibujos del minimapa 2D no se mueve; sin el arreglo la pierna falla.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/j13c`.
- Siguiente: el giro del minimapa de la muñeca usa la guiñada de la cámara que da `mirar()`; en un casco real conviene comprobar que sigue a la cabeza (aquí solo se probó con el emulador).

## 2026-12-08 16:35 · mapa · en VR el mapa solo lee los marcadores mientras el menú de la muñeca los enseña · hecho
- Qué: desde J13c el reloj del mapa leía los marcadores 5 veces por segundo en VR aunque el menú estuviera cerrado y nadie los mirara. Ahora lee solo si el menú de VR está abierto en «Lo cercano» o «Mapa» (`vrNecesitaMapa`, `packages/client/src/mapa.ts`); con el menú cerrado, o en otra sección, la vuelta no lee nada y solo comprueba si has llegado al destino (una distancia, y solo si hay destino). En 2D no cambia nada.
- Cómo: al abrir, quien lee primero (el panel al pintar, un agente con `mapa.marcadores()` o `menuVR.cerca.filas()`) provoca una sola lectura antes de ver nada, así que lo primero que se pinta ya es de ahora. `mapa.stats()` suma `quietas` (vueltas sin leer) y `msLeer` (lo que costaron las lecturas).
- Números: con 50 marcadores en el emulador de Quest 3 una lectura cuesta 0,026 ms (≈ 0,13 ms por segundo a 5 Hz, ≈ 0,002 ms por cuadro a 72 Hz): el ahorro es real pero pequeño, y por debajo del ruido de la medida por cuadro con la máquina cargada (carga 14). Pruebas unitarias `test/mapa-reloj-xr.test.ts` (9, 4 nuevas) y la pierna `menu-vr-cerca` ampliada (cerrado no lee, B anda y el primer lector ve la distancia de ahora, abierto vuelve a 5 Hz, en «Tú» no lee); sin la puerta la pierna falla.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/j13d`.
- Siguiente: si aparece una fuente de marcadores pesada, esta puerta ya evita pagarla con el menú cerrado.

## 2026-12-08 17:00 · accesibilidad · V7b: ajuste de altura en modo sentado (± 5 cm), guardado, con teclado y dicho en voz alta · hecho
- Qué: el modo sentado en VR (V7) gana un ajuste fino: «Ajuste de altura sentado en VR» (`controles.alturaSentadoVR`, −20…20 cm de 5 en 5, 0 por defecto, solo donde hay VR), justo bajo el interruptor en Ajustes y en el menú de la muñeca (botones − / +). Suma a lo medido (`elevacionSentado`: nunca por debajo de 0, nunca por encima del tope + 20 cm, nada hasta que la medición esté lista) y cambia solo el desfase local de la vista (`view.vr.ajusteSentadoM`): el avatar que guarda el servidor no se toca; la vista de escritorio, tampoco. Se guarda por aparato como cualquier ajuste. Se alcanza con teclado (O, Enter, la categoría Controles, flechas ← →) con su etiqueta, y la página lo dice (zona `#avisos`): «Modo sentado encendido…», «Altura sentado: +5 centímetros.» (solo cuando el valor cambia de verdad, no al arrancar; en inglés y castellano, `apps/plaza/sentado-voz.ts`).
- Números: 8 pruebas nuevas en `test/sentado-ajuste.test.ts` (suma, tope inferior y superior, sin medir no sube, rango del ajuste igual al de la vista, posición en el menú, frases en los dos idiomas). `tools/e2e-vr.mjs` (emulador Quest 3): con la cabeza a 1,2 m el ojo sube a 1,6 m con el interruptor, 1,649 con +5 cm, 1,5 con −10 cm y vuelve a 1,2 al apagarlo; el avatar no se mueve; con teclado, +5 y vuelta a 0 con aviso hablado. Huella de la simulación sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (ajuste nuevo, sin formato nuevo). Commit: rama `ola/v7b`.
- Siguiente: probarlo con unas gafas de verdad (el emulador da la altura de la cabeza que le decimos); un modo sentado para el menú de la muñeca con voz propia (hoy usa los avisos de la página).

## 2026-12-08 17:55 · pruebas de navegador · Tres pruebas de navegador dejan de fallar o de agotar su tiempo · hecho
- Qué: la prueba del mapa (`mapa.mjs`) fallaba porque ella misma encendía la capa «Objetos» una línea antes de comprobar que viene apagada: era la prueba, no el producto (la capa sale apagada por defecto). La de lo cercano (`cercanos.mjs`) fallaba con un TypeError porque esperaba 3,5 s fijos a ver a B, y pasaba de los 120 s. La de gente (`gente.mjs`) tardaba 103 s de 120. La de VR (`e2e-vr.mjs`) pulsaba «Salir de VR» con pausas fijas y la segunda pulsación podía llegar con la pregunta ya caducada (3 s) cuando el visor iba a 1–2 fotogramas por segundo.
- Cómo: sin tocar ningún tiempo máximo. Las esperas fijas pasan a esperar la condición que luego se lee (B a la vista, fila de desconectados, efecto de cada pulsación); las páginas de apoyo usan ventanas pequeñas; la pulsación de VR mantiene el gatillo hasta que la página ve su efecto y repite si la pregunta caducó. Los tiempos se escriben en el error estándar de cada prueba.
- Números: mapa 3/3 en chromium y 1/1 en firefox (33–49 s); cercanos (chromium + firefox) 3/3 en 75–79 s (antes: tope de 120 s, dos veces); gente 3/3 en 83–90 s (antes 103 s, y 96–105 s con solo las ventanas pequeñas); VR 3/3. No se reprodujo el fallo de VR en 4 pasadas de la versión antigua, así que el arreglo de VR no está probado contra el fallo, solo contra la prueba nueva.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Solo pruebas, sin código de producto.

## 2026-12-08 18:05 · multitud · Los robots lejanos de la plaza, horneados: cercanos completos, lejanos en una llamada · hecho
- Qué: con `?multitud` (apagada por defecto, coste de un booleano), las personas lejanas de la plaza se dibujan como figuras horneadas (la animación del robot de la casa en una textura, `crowd.ts`) en una sola llamada de dibujo; las cercanas conservan su avatar completo. Decide la clase de aparato (escritorio, XR, móvil) en `multitud-politica.ts`, nunca el nombre del navegador, y solo baja los topes J1/J14. Nadie desaparece (completo, horneado o cápsula) y una persona cambia como mucho una vez por segundo; mientras la multitud carga, o si falla, los lejanos siguen siendo cápsulas. La multitud se carga solo cuando hace falta (`import()` perezoso). El horneado ahora admite altura y velocidad por figura (quietas, sin andar en el sitio).
- Números: simulación de 300 personas andando 60 s: ningún cambio completo↔horneado a menos de 1 s, nadie se dibuja dos veces. Con 200 bots reales + 200 sintéticas (SwiftShader, PC cargado): 211 figuras en una llamada, 105 llamadas en total frente a 173 sin multitud (sobre todo porque hay 40 avatares completos en vez de 47–60), CPU de cuadro p50 6,4 frente a 11,7 ms; el horneado cuesta 47 ms y 1,8 MB. Los fps de SwiftShader no son cifra de GPU.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/a4a`.
- Siguiente: A4 parte 2 (calibrar `MULTITUD` con la GPU real, A2) y que cada figura lleve su avatar de color.

## 2026-12-09 01:50 · subidas · Prueba fija de HEAD/GET con la copia gzip lista · hecho
- Qué: nueva prueba que fuerza la copia gzip lista y comprueba que HEAD y GET dicen la misma codificación y el mismo largo, y que identity y los rangos nunca reciben el largo comprimido. No se reprodujo el fallo en 20 pasadas; la causa probable ya estaba corregida (HEAD pide identity).
- Números: 20 pasadas de test/subidas.test.ts, 0 fallos.
- Consumo: sin medir · sonnet.
- Cambio: patch. Commit: branch `ola/sub2`.
- Siguiente: ninguno salvo que vuelva a fallar en CI.

## 2026-12-09 01:55 · pruebas de navegador · Dos pruebas de navegador más al día con el producto · hecho
- Qué: de las 12 pruebas que fallaban también en la base de la junta, algunas estaban desfasadas respecto al producto y ya pasan: el Graboso (`graboso.mjs`) pulsaba K, que desde el mapa de teclas es del Director y «grabar» no trae tecla por defecto, así que la prueba ahora asigna una tecla libre como lo haría una persona en F1; el mundo nuevo (`mundo-nuevo-taller.mjs`) buscaba la insignia en la página de aventuras del libro, cuando ahora vive en su sección «Insignias». La de paneles flotantes (`paneles-flotantes.mjs`) también estaba desfasada, pero la junta ya traía su propio arreglo y se conserva el de la junta. `lucha`, `malla` y `condiciones` pasan solas con el mundo limpio.
- Cómo: sin tocar ningún tiempo máximo ni código de producto. Solo ficheros de `tools/e2e-piernas`.
- Números: ver `motor-ola/resultados/LEG8.md` (tabla prueba / resultado / causa).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Solo pruebas, sin código de producto.

## 2026-12-09 04:30 · e2e · La pierna dardos-enlace vuelve a pasar · hecho
- Qué: la pierna `tools/e2e-piernas/dardos-enlace.mjs` estaba desfasada, no era un fallo del producto. El móvil de la parte 6 llevaba el nombre de navegador de unas gafas (lo pone el runtime emulado) y la página, con razón, tomaba el perfil de VR sin botón «…»; ahora la pierna le da nombre de móvil. El botón «Entrar en AR» de ese móvil, en la Torre, tarda unos 25 s con la máquina cargada: el clic espera hasta 60 s. El título del selector se acepta en inglés o en castellano (desde que los menús van en inglés primero).
- Números: el tiro de B en AR (línea 271) pasó las 3 veces en esta máquina; no se reprodujo el rojo de la ola anterior. La pierna verde 3 de 3 seguidas, solo esta pierna, sin tocar ningún presupuesto.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo una pierna del navegador). Commit: rama `ola/leg9`.
- Siguiente: la pierna tarda unos 5 min con la máquina cargada; una versión más corta.

## 2026-12-09 05:50 · pruebas · Las piernas «foto» y «bolsa-mover» caben en su tope de 120 s · hecho
- Qué: las dos piernas del navegador dibujaban cada fotograma al máximo de píxeles en un renderizador por software, y ahí se iba casi todo el tiempo. Ahora piden al motor la resolución mínima para el fotograma en vivo (`power.setResolucion`) y la de «foto» guarda la preferencia de resolución al 50 % antes de cargar la página de PC. La imagen de la foto no cambia: `capturar()` la vuelve a dibujar a 2× por su cuenta y la pierna sigue comprobando 2560×1440 y sus píxeles. Cada comprobación y cada espera se queda como estaba; no se sube ningún tope.
- Números: foto 191 s → ~43 s; bolsa-mover 203 s → ~76-89 s (a solas, con otras ~10 tareas cargando el equipo; el tope sigue en 120 s).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo dos piernas de prueba; ningún código del producto cambia). Commit: rama `ola/leg10`.
- Siguiente: si bolsa-mover vuelve a rozar el tope, recortar el paseo hasta Alma y la recogida de los tres objetos (unos 40 s).

## 2026-12-09 05:50 · accesibilidad · Tamaño del texto hasta el 200 % sin romper la pantalla · hecho
- Qué: en Ajustes > Accesibilidad hay un ajuste nuevo, «Tamaño del texto» (100 a 200 %, de 25 en 25), que agranda solo las letras de paneles, botones, chat y subtítulos con una única variable CSS en la página (`--escala-texto`). «Texto grande» sigue funcionando y equivale a 125 %; manda el mayor de los dos. Por defecto 100 %, nada cambia.
- Números: `test/ajustes.test.ts` (+1 prueba: existe, se ajusta al paso, rechaza lo que sale del rango, se guarda, el alias vale 125 %). Pierna e2e nueva `tools/e2e-piernas/texto-200.mjs`: a 200 % en 390x844 y 1280x720 abre ajustes, chat y menú y comprueba que no hay desborde horizontal, que cada control tiene nombre y cabe en pantalla, y que los botones de acción miden 44 px o más. Coste medido en el informe.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/v11a`.
- Siguiente: pasar a la escala los tamaños fijos de los paneles que viven en su propio fichero (ancestros, condiciones, pesca, dardos…); contraste, contornos y lupa son los trozos siguientes de V11.

## 2026-12-09 09:12 · pantallas · La pieza interfaz-mundo: el dueño fija los sitios de las pantallas · hecho
- Qué: `features/interfaz-mundo/` (declaración, servidor, cliente): el estado «interfaz» lleva la capa del mundo (el JSON de `leerInterfaz`, cortado en 2 trozos de 500 bytes, como mucho 1000 bytes: el tope de un mensaje de página es 1024) y `guardado`; el intento `fijar` solo vale con `mandar`; el servidor lo valida (si falla, el aviso dice la ruta), escribe `entorno/interfaz.json` (con `schema`, atómico) y avisa a todas las páginas; al arrancar lo lee con tolerancia (cada entrada mala va al log con su ruta). Evento `permiso {fijar}`. El cliente tiene la forma de `FuenteCapaMundo` (`actual/puede/guardar/alCambiar`). Enchufada (B2): la listan `features/servidor.ts` y `features/cliente.ts`, `conMundo` le da la carpeta del mundo y `apps/plaza/main.ts` conecta su cliente con `conectarCapaMundo`; `entorno/interfaz.json` viaja en el zip del mundo. Un mundo sin el fichero se ve como antes.
- Números: `test/interfaz-mundo-pieza.test.ts` (12 pruebas, una con servidor real y /dueño): invitado no, dueño sí, valor malo rechazado con ruta, fichero escrito sin restos, el reinicio lo lee, capa vacía, capa de 8 kB, escritura que falla, sin carpeta. `test/interfaz-mundo-raices.test.ts` (4: listas, carpeta, mundo sin fichero con la misma huella, puerta de la página) y una prueba más de zip en `test/mundo-zip.test.ts`. La huella no cambia.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/floating-screens-world`.
- Doc: `docs/extender/interfaz-del-mundo.md`. Siguiente: que las pantallas (carriles 2D y gafas) lean `capaMundo()`.

## 2026-12-09 14:28 · pantallas · El aviso de la capa del mundo habla castellano; el doc lista los ids · hecho
- Qué: el anuncio «The world's screen spots changed ({entradas} fixed)» de `features/interfaz-mundo` salía solo en inglés en una página en castellano. Ahora su texto fuente está en castellano («Los sitios de las pantallas del mundo cambiaron ({entradas} fijados)») y el inglés va en `packages/feature/src/avisos-en.ts` (`interfaz-mundo.cambiado`), como el resto de piezas; las piernas e2e aceptan los dos idiomas. `docs/extender/interfaz-del-mundo.md` lista los ids de ventanas del ordenador (`frases gente ficha inventario avisos-centro mapa-grande teclas libro ajustes dialogo`) y los de gafas bajo `vr` (`menu dialogo tarjeta ficha condiciones`, que llegan con el carril de gafas).
- Números: `test/avisos-en.test.ts` y `test/interfaz-mundo-pieza.test.ts` verdes (18 pruebas con las de raíces).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `feat/floating-screens`.

## 2026-12-09 09:19 · pantallas · La ficha de misión ya no tapa a quien la ofrece · hecho
- Qué: la caja que sigue a quien te habla (saludo y ficha de misión) deja de cortar el rectángulo de la persona (cabeza ±30 px, de 40 px sobre la cabeza a 140 px bajo ella): «arriba» y «abajo» solo valen si no lo tocan. «Aventuras», el reloj y la tarjeta de objetivo cuentan como paneles que no se tapan. Si la ficha no cabe a su lado sin tapar nada, se acorta (clase `corta`: premios en una línea, resumen recortado, huecos más cortos) antes de cruzar al otro lado. Solo ordenador; el móvil conserva su hoja.
- Números: test puro con las cajas medidas en el navegador: a 1600×900 la ficha queda a la derecha de la guía (x ≥ 912, antes 646,16 encima de ella); a 1280×720 se acorta (481 → 364 px) y queda a ≤ 120 px de ella sin cruzar el centro. La colocación se recalcula solo cuando algo cambia.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `feat/floating-screens-2d`.
- Siguiente: A2 (ventanas en tres capas).

## 2026-12-09 · pantallas · Las ventanas guardan su sitio en tres capas, y el libro y los Ajustes flotan · hecho
- Qué: cada ventana flotante (Frases, Gente, Bolsa, Ficha, Mapa grande, Teclas…) guarda su sitio como fracciones del hueco que le queda (`numinia.panel.<id>` = `{fx, fy}`; lo viejo en píxeles se lee y se reescribe) y lo compone con la capa del mundo: el del jugador gana, luego el del mundo, luego el centro. Doble clic en la cabecera quita el del jugador (vuelve el del mundo o el centro). Si la capa del mundo cambia con una ventana abierta, se recoloca al momento. Una ventana soltada medio fuera se asienta dentro de su hueco. El libro (J) y los Ajustes (O) flotan en el ordenador (el mundo de debajo sigue recibiendo clics, Esc los cierra) y se arrastran por su cabecera; en el móvil siguen siendo hojas. Arreglo de paso: Gente, Bolsa, Ficha y Ajustes no se movían de verdad (su regla de CSS `!important` ganaba al sitio); ahora el sitio se pone con `!important`. Con la capa del mundo vacía todo se ve como antes.
- Números: 14 tests puros nuevos (`test/ventanas-tres-capas.test.ts`); pierna `libro-ajustes-flotantes` (arrastre, vuelta, recarga, Esc, doble clic, capa del mundo inyectada, móvil modal) en verde y en rojo sin el cambio.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `feat/floating-screens-2d`.
- Siguiente: A3 (la conversación se arrastra).

## 2026-12-09 · pantallas · La caja de conversación se arrastra y se queda donde la dejas · hecho
- Qué: en el ordenador, la caja de conversación (el saludo y la ficha de misión) se coge por su cabecera (el nombre de quien habla y la zona «Aventura nueva»; nunca por un botón ni por el texto). Soltada, se queda donde la dejas aunque la persona se vaya andando, y vuelve a ese sitio al cerrarla y abrirla otra vez (se guarda como fracciones en `numinia.panel.dialogo`, igual que las demás ventanas). Doble clic en la cabecera: vuelve junto a quien habla (o al sitio que el dueño fijó para el mundo, si lo hay). Si el dueño fija un sitio para `dialogo`, la caja no sigue a la persona. En el móvil no cambia nada (su hoja de abajo). De paso: un simple clic en la cabecera de una ventana ya no guarda su sitio como si la hubieras movido, y la pierna `paneles-flotantes` espera lo que hoy es el cierre de la casa (una X, la tecla Esc y la palabra «Cerrar» solo para lectores de pantalla).
- Números: 11 tests puros nuevos (`test/dialogo-arrastre.test.ts`, rojos sin el cambio: 9 de 11); pierna nueva `dialogo-flotante` (junto a Alma → arrastre → camina → cierra y abre → botón no arrastra → doble clic) en verde y en rojo sin el cambio; pierna `paneles-flotantes` de nuevo en verde.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `feat/floating-screens-2d`.
- Siguiente: A4 (Editar interfaz conoce las ventanas).

## 2026-12-09 · pantallas · «Editar interfaz» conoce las ventanas · hecho
- Qué: «Editar interfaz» (Ajustes → Interfaz) gana un segundo bloque, «Ventanas»: Frases, Gente, Tú, Bolsa, Avisos, Mapa grande, Teclas y ayuda, Libro, Ajustes y Conversación. Cada fila dice de dónde sale su sitio («el del motor», «el del mundo» o «el tuyo») y tiene «Mover» y «Volver». «Mover» pone en pantalla una silueta del tamaño real de la ventana (medido; si aún no está construida, el tamaño previsto) que se arrastra con el ratón o con las flechas (10 px; Mayús, 50 px); al soltarla o con Intro guarda tu sitio como fracciones en `numinia.panel.<id>` (Esc cancela solo el movimiento) y una ventana abierta se coloca ahí al momento. «Volver» quita tu sitio de esa ventana (vuelve el del mundo o el del motor). «Restablecer» quita todos los tuyos: marcos y ventanas. Todo se hace también con el teclado (el foco va a la silueta y vuelve al botón), con un aviso para lectores de pantalla. Los botones y filas del panel miden ≥ 44 px. Cuando una ventana se arrastra por su cabecera, la lista se actualiza sola.
- Números: 8 tests puros nuevos (`test/editar-ventanas.test.ts`, rojos sin el cambio); pierna nueva `editar-ventanas` (lista, tamaño real, flechas, Intro, Esc, ratón, Volver, capa del mundo, Restablecer, ventana abierta) en verde y en rojo sin el cambio; `hud-solapes` en verde.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `feat/floating-screens-2d`.
- Siguiente: A5 (el dueño fija el sitio del mundo).

## 2026-12-09 · pantallas · El dueño fija el sitio del mundo desde «Editar interfaz» · hecho
- Qué: quien puede fijar el mundo (el dueño o el administrador: `puedeFijarMundo()`) ve en «Editar interfaz» un bloque «Para este mundo» con dos botones. «Fijar para este mundo» manda lo que el dueño ve ahora, compuesto de las tres capas: los desplazamientos de los marcos del HUD, los marcos ocultos y el sitio de cada ventana (los sitios de gafas y lo que esta página no conoce se conservan). «Quitar el del mundo» manda una capa vacía: vuelven los sitios del motor. Si la capa no cabe en los 1000 bytes del mensaje, no se envía ni se recorta: el aviso dice cuántos bytes ocupa, cuántos sobran y qué parte pesa más. Los marcos del HUD componen ahora las tres capas: lo que mueve el jugador gana a lo que fija el mundo; un marco que el mundo oculta lo puede volver a mostrar el jugador (campo nuevo y opcional `mostrado` en la disposición guardada; la casilla del marco dice «oculto por el mundo») y «Restablecer» lo oculta otra vez. Al guardar, el dueño lee «Guardado para este mundo» (y su capa propia pasa a ser la del mundo, para que no le tape cambios futuros); al llegar una capa nueva se avisa a todos (la frase del mundo «The world's screen spots changed» y, en el panel abierto, una línea en tu idioma).
- Números: 12 tests puros nuevos (`test/fijar-mundo.test.ts`); una capa con todos los marcos y las diez ventanas fijadas ocupa 725 B de 1000; pierna nueva `fijar-mundo` con tres páginas (dueño, invitado presente, invitado tardío) en verde y en rojo sin el cambio.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `feat/floating-screens-2d`.
- Siguiente: A6 (sitios por defecto de misión).

## 2026-12-09 · pantallas · Los avisos de misión tienen un sitio: la línea «ahora» conserva su distancia y la nota y el banner salen arriba · hecho
- Qué: (1) La línea «ahora» de la aventura seguida pone la distancia justo después de la estrella («★ a 17 m al este · Primeros pasos…»), así que el «…» de los 480 px ya no se la come (`apps/plaza/ahora.ts`, pura). (2) La nota de 4 s («Aventura nueva…», «✓ paso») y el banner de 4 s («Aventura completada») salen en la zona de avisos de arriba-centro, bajo la pila de avisos, y no a `top:34 %` sobre tu personaje: `apps/plaza/zona-avisos.ts` mide la pila (solo cuando cambia) y publica `--avisos-x/-y/-ancho`; en el móvil siguen a la pila (bajo la línea «ahora»). (3) La hoja de la ficha de misión del móvil vertical tiene tope del 55 % del alto (Alma queda en la mitad alta); en horizontal es una columna a la derecha que empieza bajo el minimapa y el menú y ya no los tapa.
- Números: 9 tests puros nuevos (`test/misiones-sitio.test.ts`); pierna nueva `misiones-sitio` (roja antes: 4 nota/banner a mitad de escena a 1600×900 y 1280×720, distancia cortada en los cuatro tamaños, hoja de 562 px de 844 y minimapa+menú tapados en horizontal; verde ahora); `hud-solapes` y `hud-escritorio` verdes. Fotos antes/después en `work/pantallas-motor/fotos/flotantes-a6/`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `feat/floating-screens-2d`.
- Siguiente: A7 (pierna e2e de sitios de pantallas).

## 2026-12-09 · pantallas · Prueba de punta a punta de las tres capas, y tres piernas viejas al día · hecho
- Qué: pierna nueva `sitios-pantallas` (dos navegadores: el jugador arrastra Gente y lo encuentra igual tras recargar; el dueño fija Frases para el mundo y el otro jugador la abre ahí sin recargar y recibe el aviso; el sitio propio gana al del mundo; «Restablecer» devuelve al del mundo y Gente al centro; «Quitar el del mundo» devuelve al centro una Frases abierta). Al escribirla salió un fallo real: tras recargar, la primera vez que se abría una ventana que se rellena al abrirse (Frases, Gente) quedaba más baja de lo guardado, porque el sitio se medía con la altura vacía; ahora se recoloca cuando acaba de rellenarse. Las ayudas de las piernas `fijar-mundo` y `sitios-pantallas` están en `tools/e2e-piernas/datos/sitios-ayudas.mjs`. Las piernas `ajustes`, `ajustes-pestanas` y `misiones` estaban rojas también en la base (eran viejas, no una regresión): la B ya no es «batería» (es «Construir»), las teclas de Ajustes y Densidad ya no son filas de «Controles» sino la tabla de teclas, y la tecla de la acción sale en su propia etiqueta; las tres leen ahora el comportamiento de hoy, sin aflojar ninguna comprobación.
- Números: 1 test puro nuevo (rojo sin el cambio); `sitios-pantallas` verde (roja sin el cambio de recolocación).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `feat/floating-screens-2d`.
- Siguiente: integrar las tres ramas (2D, mundo, XR).

## 2026-12-09 11:40 · gafas · Todos los paneles de las gafas se mueven por la misma asa (trozos C1–C3) · hecho
- Qué: el arrastre del panel de condiciones sale a `packages/render/src/panel-movible.ts` (C1); un solo gestor en `vr.ts` mueve cualquier panel que declare `asa` (rayo + gatillo o pellizco mantenido sobre el asa; solo uno a la vez; al soltar mira a la cabeza y queda entre 0,6 y 2 m) (C2); y el asa se pinta igual en todos con `pintarAsa` (`packages/render/src/vr-pintura.ts`): barra arriba, pastilla de agarre, seis puntos y una frase corta en el idioma de la página («Agarra y mueve» / «Grab and move»; cogida: «Suelta donde quieras» / «Let go where you like»); en reposo discreta, al apuntarla se enciende y al cogerla se pone del turquesa de la casa (#018EA1). El panel de condiciones ya la usa en vez de su barra propia, sin cambiar lo que hace.
- Números: `test/vr-asa.test.ts` (6 pruebas: texto por idioma, estados y colores, tamaños sin salirse de la tira, frase recortada en un asa estrecha, números del diseño), `test/panel-movible.test.ts`, `test/condiciones-vr.test.ts`; la pierna `condiciones-vr.mjs` sigue igual (movidoM ≈ 0,55; límite 2 m). Sin probar con gafas reales.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/floating-screens-xr`.
- Siguiente: poner `asa` al menú, la conversación, la tarjeta de mandos y la ficha (C4–C6).

## 2026-12-09 12:12 · gafas · El menú de las gafas se puede mover por el asa (trozo C4) · hecho
- Qué: el menú de VR ya no está «quieto»: declara un `asa` en su cabecera (entre «Menú» con la hora y «Salir de VR») y la pinta con `pintarAsa` (la de siempre, con la pastilla a la izquierda porque la tira es corta: así la frase entera cabe, también «Suelta donde quieras» / «Let go where you like»). Rayo + gatillo o pellizco mantenido sobre el asa lo coge (el mismo gestor de `vr.ts`), sigue a la mano, al soltar se queda mirándote y entre 0,6 y 2 m (nunca más allá de 1,8 m en línea recta, para que ponerlo lejos no lo cierre solo). El cierre al alejarte 2 m se mide desde DONDE ESTÁ AHORA el menú, no desde donde lo invocaste, y no se cierra mientras una mano lo sostiene. Al cerrarlo y abrirlo otra vez sale delante, como siempre (recordar el sitio es C7).
- Números: `test/menu-vr-asa.test.ts` (12 pruebas: asa declarada y su zona, pulsar el asa no hace nada, pintura y estados, mover, cierre medido desde el sitio nuevo, límite, extremo a extremo con el gestor); la pierna `menu-vr.mjs` gana el paso 4c (coger por el asa, mover, soltar: se queda, abierto, a 1,25 m); `funciones-menu-vr.mjs` y `condiciones-vr.mjs` siguen OK. Sin probar con gafas reales.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/floating-screens-xr`.
- Siguiente: la conversación (C5), la tarjeta de mandos y la ficha (C6).

## 2026-12-09 13:40 · gafas · La conversación de las gafas se puede mover por el asa (trozo C5) · hecho
- Qué: el panel de conversación (el saludo con los PNJ y la ficha de misión con sus respuestas) declara un `asa` en una tira nueva arriba del lienzo y la pinta con `pintarAsa` (la misma de siempre: pastilla, seis puntos, «Agarra y mueve» / «Grab and move»; cogida, turquesa y «Suelta donde quieras»). Rayo + gatillo o pellizco mantenido sobre la tira lo coge (el mismo gestor de `vr.ts`), te sigue la mano, al soltar queda mirándote entre 0,6 y 2 m. Antes se ponía delante de los ojos cada vez que el panel pasaba de cerrado a abierto; ahora solo se coloca delante la PRIMERA vez que se abre en una conversación: las líneas siguientes (cada respuesta, una respuesta rechazada) cambian el texto en su sitio y, si lo moviste, se queda donde lo pusiste hasta que la conversación se cierra. Pulsar la tira no elige ninguna respuesta (`manos.ts` no manda a la página un «panel» sobre una fila de asa). El lienzo crece 84 px (1024 × 764) y todo lo de antes baja esa tira; las filas de respuesta siguen siendo 1–4 y `filaMundo` las sigue dando.
- Números: `test/dialogo-vr-asa.test.ts` (8 pruebas: la tira y las filas, la regla de colocación, el gestor moviendo el panel y las líneas siguientes sin recolocarlo, el asa pintada en es/en, el cableado); la pierna `manos.mjs` gana el paso 3b (coger la tira, mover, soltar: queda abierta y la respuesta 1 se pulsa donde está ahora). Sin probar con gafas reales.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/floating-screens-xr`.
- Siguiente: la tarjeta de mandos y la ficha de objeto (C6).

## 2026-12-09 13:19 · gafas · La tarjeta de mandos/misión y la ficha de objeto se pueden mover por el asa (trozo C6) · hecho
- Qué: la tarjeta de ayuda de las gafas (la hoja de mandos y la misión seguida, con «Salir de VR» o el confort colgando debajo) y la ficha de objeto del modo construir declaran un `asa` en una tira nueva arriba del lienzo y la pintan con `pintarAsa` (la de siempre: «Agarra y mueve» / «Grab and move»; cogida, turquesa y «Suelta donde quieras»). Rayo + gatillo o pellizco mantenido sobre la tira la coge (el mismo gestor de `vr.ts`), te sigue la mano, al soltar queda mirándote entre 0,6 y 2 m. La tarjeta de mandos ahora también es un panel al que el rayo apunta (antes el rayo la atravesaba); un gatillo sobre su cuerpo ya no «usa» lo que haya detrás. La ficha de objeto, que desde la v13 volvía a tu línea de visión cuando girabas más de 55°, deja de seguir a la cabeza en cuanto una mano la mueve y se queda donde la pusiste hasta que se cierra (también al volver del menú de VR, y al elegir otro objeto con ella abierta); cerrada y abierta otra vez nace delante, como siempre. La tarjeta de mandos vuelve a su sitio de nacimiento al empezar cada sesión de gafas. Los lienzos crecen 84 px (tarjeta 640 × 484, ficha 768 × 516) y todo lo de antes baja esa tira; las celdas de la ficha siguen siendo 1–8 (la tira es la fila 9; pulsarla no hace nada) y «Salir de VR» cuelga 2,5 cm más abajo.
- Números: `test/tarjeta-vr-asa.test.ts` (10 pruebas: medidas de las dos tiras, filas, regla pura de seguir, la ficha real construida en node y movida por el gestor, sin seguir a la cabeza tras moverla, pintura en es/en dentro de la tira, cableado); las piernas `manos.mjs` (paso 2b: coger la tarjeta, moverla ≥ 0,2 m) y `constructor-vr.mjs` (pasos C6: asa de la ficha, moverla, girar 150° y no la sigue) siguen verdes con los pasos nuevos. Sin probar con gafas reales.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/floating-screens-xr`.
- Siguiente: «Volver a su sitio» y los tres sitios en gafas (C7).

## 2026-12-09 14:45 · gafas · Los paneles de las gafas recuerdan su sitio, «Volver a su sitio» y «Recolocar paneles» (trozo C7) · hecho
- Qué: las tres capas de sitio también en las gafas. El sitio de un panel es un `SitioVR` (`dist`, `alto`, `giro`) medido desde el CUERPO (el `rig`, no la cabeza): significa lo mismo estés donde estés de la sala y no sigue tus cabeceos. Al abrirse, el menú, la conversación, la hoja de mandos/misión, la ficha de objeto y el panel de condiciones se ponen donde dicen las capas: lo que dejó el jugador en ese aparato (`localStorage` `numinia.vr.sitios`), si no lo que fijó el mundo (`capaMundo().vr`), si no donde nacen. Al soltar un panel que de verdad viajó (más de 5 cm: un toque no cuenta) `render` avisa a la página y esta guarda el sitio. Doble gatillo sobre el asa de un panel («Volver a su sitio») borra el sitio del jugador de ese panel y lo manda a donde dicen las capas de arriba. «Recolocar paneles» (Ajustes del menú de VR, sin gesto) borra todos los del jugador y recoloca los abiertos. Si el dueño del mundo cambia su capa con paneles abiertos, los abiertos van allí. Las pantallas del mundo (web, vídeo, marcador) no se mueven.
- Números: `test/sitios-vr.test.ts` (12 pruebas: sitio ↔ punto del cuerpo, límites que lee `leerInterfaz`, doble gatillo del gestor, `createVR` real en node con conversación, tarjeta y menú) y `test/sitios-vr-guardado.test.ts` (5: jugador > mundo > motor, otra carga de página, almacén roto o lleno, ids y sitios que no leen). Sin probar con gafas reales.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/floating-screens-xr`.
- Siguiente: nada en el carril XR (dos manos para escalar un panel, más tarde).

## 2026-12-09 14:34 · gafas · El dueño fija en las gafas los sitios de los paneles para su mundo (trozos C8 y C9) · hecho
- Qué: en «Ajustes» del menú de VR, entre «Recolocar paneles» y «Este mundo», sale «Fijar estos sitios para el mundo» (botón «Fijar») solo a quien el servidor deja fijar (`puedeFijarMundo()`: el dueño, el administrador). Manda `fijarMundo({...capaMundo(), vr})`: los sitios que el dueño ve de los cinco paneles (menú, conversación, tarjeta, ficha, condiciones: el suyo, y si no el del mundo) sustituyen a la parte `vr` de la capa; los marcos, los ocultos y los sitios de ventanas de la capa 2D, y los `vr` de ids que esta página no conoce, viajan tal cual. Cada sitio va redondeado al centímetro y a la centésima de radián (queda en ~40 B por panel). La capa cabe en 1000 B (el tope del mensaje del servidor): si no cabe se rechaza entera, sin cortar nada, y dice cuántos bytes ocuparía, cuántos sobran, cuánto pesan los sitios de gafas y qué hacer (la nota corta de las gafas y el texto largo a los avisos de la página y del menú). «Nada que fijar» (ningún panel tiene sitio) y «El mundo ya tiene estos sitios» se distinguen. Al guardar sale el aviso «Sitios fijados para el mundo (N paneles)». C9: las cuatro colocaciones de nacimiento (menú, conversación, ficha, condiciones) usan una sola regla pura, `colocarDelante` (`panel-movible.ts`), sin cambiar dónde nace cada panel.
- Números: `test/fijar-vr.test.ts` (10 pruebas: capa 2D intacta, jugador > mundo, redondeo dentro de los límites, el tope y la medida del cliente de la pieza, rechazo por exceso sin cortar, «nada»/«igual», aviso en es/en, `fijarMundo` recibe la capa entera, la fila solo con permiso y en su sitio) y `test/colocar-delante.test.ts` (4: los cuatro envoltorios dan lo que daban las copias viejas en 3 ojos × 62 miradas). La pierna `funciones-menu-vr.mjs` gana el paso 5 (el dueño con `/dueño`, la fila, «Fijar», el aviso, `entorno/interfaz.json` escrito con el sitio, un segundo jugador lo recibe) y comprueba que un constructor que no es dueño no ve la fila. Sin probar con gafas reales.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/floating-screens-xr`.
- Siguiente: nada en el carril XR.

## 2026-12-09 14:30 · qa · Las pantallas flotantes en la lista de pruebas de QA: 13 pruebas y dos jueces nuevos · hecho
- Qué: `packages/server/src/qa-pruebas.json` gana una prueba por pieza de las pantallas flotantes y dos jueces. Juez de pantallas (`qa-juez-pantallas`, ordenador): `ficha-junto`, `ventanas-sitio`, `conversacion-arrastra`, `editar-ventanas`, `fijar-mundo`, `avisos-mision`, `tres-capas`. Juez de gafas (`qa-juez-gafas`): `asa-gafas`, `menu-gafas`, `conversacion-gafas`, `tarjeta-gafas`, `sitio-gafas`, `fijar-mundo-gafas`. Cada una con su tarea de una frase y su pregunta de sí/no, en inglés y castellano. Los jueces van a 3 m al sur y al norte del punto de aparición (los de movimiento y mundo, a 3 m al este y al oeste); una persona guarda como mucho 16 entradas de diálogo, por eso dos jueces nuevos.
- Números: `test/qa-aventura.test.ts` actualizado (cuatro jueces, sin choque de posiciones, las 13 claves, ≤ 16 entradas por juez) y verde; `docs/extender/modo-qa.md` lista las claves nuevas.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (datos de QA, sin tocar la huella). Commit: rama `qa/floating-screens-tests`.

## 2026-12-09 17:30 · multitud · Los muñecos del mapa se reparten por todo el mundo en vez de amontonarse en la entrada · hecho
- Qué: los bots (`bots.ts --mundo <carpeta>`) ya no deambulan todos alrededor del punto de entrada: cada uno recibe un punto propio sobre el suelo transitable del mundo, va allí y deambula 3 m alrededor. Cada zona del mundo (curso de movimiento, parkour, muro de colores, materiales, suelos, postes lejanos y los muñecos de entrenamiento) tiene al menos uno. Sin `--mundo` todo sigue como antes.
- Cómo: `packages/instance/src/dispersion.ts` (reparto con semilla, distancia mínima, esquiva sólidos, agua y el anillo de entrada; si el mapa es pequeño relaja la distancia y lo dice), `packages/server/src/bots-mapa.ts` (lee la carpeta del mundo), `Bot` con hogar opcional, `tools/medir-reparto.ts`. No toca la simulación: huella, formato y coste por tic iguales; mismo número de bots.
- Números: 24 bots en el Rango de QA, servidor real: vecino más cercano medio 5,05 → 19,06 m, par más cercano 1,38 → 12,98 m, zonas con figura 6/6 → 6/6, celdas de 20 m con figura 7 → 22 de 32.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `qa1209/mul1`.
- Siguiente: que el cliente del navegador (multitud horneada) dibuje a la gente allí donde el servidor la deja; lo hace ya sin cambios.

## 2026-12-09 17:45 · andar · El paso normal ya no va de lado ni cojo (AND1) · hecho
- Qué: el paso normal (2 m/s) lo lleva el bucle `brioso`, una captura cuya pelvis y cuyas piernas se inclinan ~6° hacia el mismo lado todo el ciclo y cuyas caderas quedan ~6 cm fuera de la línea del cuerpo: los dos pies caían al mismo lado de la cadera («va de lado, va como cojo»). `packages/render/src/marcha-centrada.ts` quita esas constantes (inclinación media de la cadera, su desvío medio y la inclinación común de las piernas, girando la cadera y devolviendo la columna) la primera vez que se viste un bucle de marcha; el vaivén alrededor de esas medias queda igual. `tools/vrma/medir-mezcla.mjs` mide ahora el lado de los pies, el balanceo y el alcance; `tools/medir-andar-recto.mjs` mide en un navegador real (teclas reales, una segunda pestaña que mira a la primera) el rumbo contra la trayectoria, los clips y los giros en 8 direcciones. `view.avatares().lista[]` trae ahora `x`, `z` y `rumbo`.
- Números: pies, media lateral respecto a la cadera, en el navegador con la GPU real (RTX 4080), a 2 m/s: izquierdo −10,1 cm → +2,7 cm, derecho −20,4 cm → −7,3 cm (media −15,3 → −2,3 cm); cadera −5,0 cm → 0,1 cm. Maniquí: −15,4 → −1,9 cm, alcance 79/76 cm (igual), deslizamiento de apoyo 15,3 → 11,7 cm. El rumbo ya seguía a la trayectoria (error 0° en las 8 direcciones, giro de 90° en 0,11–0,14 s, de 180° en 0,21 s).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo la forma de vestir un bucle; ni la simulación ni el formato cambian).
- Siguiente: el giro de 180° (0,21 s) y los cambios de etiqueta de clip al arrancar y parar quedan como están; ver el informe de AND1.

## 2026-12-09 18:00 · qa · La lista de pruebas de QA se marca sola cuando el servidor ve al probador hacerla · hecho
- Qué: en modo QA, los pasos andar, correr, salto, doble salto, dash, teletransporte, chat y avatar se marcan solos (`qa-auto`, `packages/server/src/qa-auto.ts`) cuando el servidor ve que se hacen; el veredicto del probador se guarda aparte y nunca se pisa. Cuando todos los pasos de una aventura están hechos (vistos o con veredicto), la aventura pasa a `hechas` del libro de misiones y se anuncia («Aventura completa»); cada paso visto también se anuncia una vez. Los pasos que no se pueden ver (escaleras, rampas, mapa…) siguen siendo solo de veredicto.
- Por persona (no por aparato): otro aparato de la misma persona ve lo ya hecho; cada marca dice quién, desde qué aparato y cuándo. Formato aditivo: feature `qa-auto` (almacén `qa:<invitado>`, eventos `hecho` y `completa`), línea `auto` en el informe de sesión, paso `impulso` y campo `auto` en `qa-pruebas.json`, y una puerta `puertaQA` en misiones. La huella de la simulación no cambia.
- Documentado en `docs/extender/modo-qa.md`. Prueba: `test/qa-auto.test.ts`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (formato aditivo, sin tocar la huella). Commit: rama `qa1209/mis1`.
- Siguiente: que las fichas del diario de QA lean las líneas `auto` y el almacén `qa:<invitado>`.

## 2026-12-09 18:30 · cogibles · Se pueden recoger cosas en el mundo de QA, en PC, móvil y visor · hecho
- Qué: el Campo de pruebas trae ahora cinco cosas para coger (cubo rojo, bola azul, cubo dorado, bola verde y el bloque de la casa), en fila al oeste del punto de entrada. En el visor, el agarre con la mano al lado de una cosa del suelo, o el rayo y el gatillo, la cogen (antes el agarre no hacía nada con ellas y el rayo las atravesaba). La Bolsa muestra una fila «En tu mano» con su botón «Soltar» cuando llevas algo del suelo.
- Cómo: `entorno/interacciones.json` y cuatro `.glb` propios (CC0) en `tools/plantilla-qa-range.mjs`; `apps/plaza/xr.ts` ofrece `cogibles` al agarre y al rayo y manda el mismo `coger` que la tecla; fila en `apps/plaza/inventario.ts`; `__numinia.cogibles` para pruebas. Pruebas: `test/xr-cogibles.test.ts` (falla sin el cambio) y la etapa `tools/e2e-piernas/cogibles-qa.mjs`.

## 2026-12-09 18:43 · gestos · Los gestos se ven, el «habla» no los tapa, el muerto y el agachado quedan sobre el suelo · hecho
- Qué: en la prueba en vivo (2026-12-09) «saludo y no me ves; me dices habla»: la etiqueta «habla» salía con cada trama de voz y sustituía a la del gesto («¡Hola!»), así que quien saludaba hablando no se veía saludar. Ahora la etiqueta de voz es «suave» (`view.label(.., suave)`, `etiqueta.ts`): no pisa una etiqueta viva. Hacerse el muerto y agacharse se quedaban hundidos en el suelo: una postura con `suelo` apoya el punto más bajo de la malla (`puntoMasBajo`, `metaSuelo`) en vez del pie.
- Números (`tools/medir-poses.ts`, sin GPU, cm del punto más bajo del cuerpo sobre el suelo al asentarse): muerto Nomad −36,2 → +0,5, Skelly −15,6 → +0,5, Polybot −22,1 → +0,5, Astrodisco −18,1 → +0,5; agacharse Nomad −13,9 → +0,5, Polybot −6,2 → +0,5 (Skelly y Astrodisco ya estaban a −0,1/−0,2). Sentarse y charlar sentado, intactos (−0,1 a −0,3).
- Pendiente: la biblioteca no trae clip de sentarse en el suelo, de aplaudir ni otro baile; candidatos CC0 en el informe de GES1.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `qa1209b/ges1`.
- Siguiente: importar un clip CC0 de sentarse en el suelo y otro de aplaudir (y un baile mejor), con su aventura de prueba.

## 2026-12-09 18:45 · QA 09-12 · VRL1 · andar en VR: correr con el borde sostenido, una sola palanca, menos movimiento · hecho
- Qué: probado en el mando de unas gafas autónomas (sesión 17:43): la palanca izquierda ya andaba a todos lados según la mirada, la derecha gira y A/X saltan; faltaba correr de forma fiable y no marearse. Correr es ahora la palanca al borde (más de 0,9 tras la zona muerta) durante 0,3 s, y se mantiene hasta que baja de 0,7 (`vr-correr.ts`); un roce del borde ya no lanza a 4 m/s. Con un solo mando (sin el izquierdo) la palanca derecha anda en todas direcciones y nada gira (`palancasDeMando`). Con «menos movimiento» en los ajustes no se corre y la viñeta de comodidad nunca baja de 0,6. La hoja de mandos lo dice. La cámara sigue sin colgar de la cabeza animada ni de otros cuerpos: el e2e lo mide (otra persona pasa a menos de 0,2 m y la vista no se mueve). El clic de la palanca no se usa (lo reserva el impulso). Pieza activable por la fila de entorno `controles.*` ya existente; documentada en `docs/extender/vr-locomocion.md`. No toca la simulación ni la huella.
- Números: `test/vr-locomocion.test.ts` 9 de 9; el e2e `tools/e2e-piernas/vr-locomocion.mjs` mide 8 direcciones con dos giros de cabeza, la palanca derecha, el reloj de la carrera, A/X, el clic y a otra persona andando.
- Consumo: sin medir · claude-sonnet-5-5.

## 2026-12-09 18:50 · asientos · Tope de sitios de 64 a 128 · hecho
- Qué: un mundo puede tener hasta 128 sitios en `entorno/asientos.json` (antes 64); el 129.º se deja fuera con un aviso que dice cómo arreglarlo.
- Cambio: `SITIOS_MAX` 128, fila `asiento_sitios_max` en `limits.json` y la ficha técnica, tarjeta de `docs/extender/asiento.md`. No toca la simulación ni la huella. Ancho de banda K=50 con sala llena: sin medir.
- Siguiente: medir el ancho de banda con sala llena si hace falta.

## 2026-12-09 18:54 · importador · El importador da colisión a lo que importa, por reglas de nombre, aligera los modelos grandes y conserva la altura de aparición · hecho
- Qué: un mundo importado ya no es de humo. Un fichero `importar.reglas.json` dice por nombre qué es `caja` (la caja del modelo, medida en el .glb), `malla` (los triángulos exactos, para el suelo grande), `ninguna` u `oculto`. El informe lista cada objeto sin colisión y por qué, y avisa de un objeto oculto sin colisión. Un .glb por encima de 12 MB se aligera (el tope no se sube). La altura del punto de aparición de origen se copia (`aparicion.y` en `entorno.json`) y la gente aparece a esa altura y cae al suelo que haya debajo.
- Cambio: sin fichero de reglas todo sigue como antes (nada colisiona); la huella de referencia no cambia. `aparicion.y` es opcional (campo nuevo, aditivo).
- Siguiente: copiar cielo y sonidos al importar; pasar las reglas como argumento del puente MCP; medir el tope de triángulos de malla total por mundo.

## 2026-12-09 18:55 · misiones · Una misión manda señales al cable · hecho
- Qué: una misión (`mision@1`) puede nombrar una señal al aceptarla (`senal_inicio`), al hacer un paso (`senal` en el paso) y al completarla (`senal_final`); el cable dispara los disparadores `tipo: senal` de ese nombre y la señal lleva a la persona (`quien`). Lo que el cable muestra u oculta (cosas y personas) sigue así tras reiniciar el servidor.
- Cambio: formato aditivo (campos opcionales al final, evento `senal` solo de servidor en `misiones`, almacén en `pnj`); `FUENTES_SENAL` en el cable: una pieza nueva que quiera mover el cable añade una línea. Tope de 4 señales encadenadas contra bucles. Sin nombres en el fichero no se emite nada y la huella no cambia.
- Siguiente: la misión de QA con la pasarela; otras piezas (respuesta escrita, libro de lectura) añaden su línea a `FUENTES_SENAL`.

## 2026-12-09 19:00 · impulso · El impulso pasa a ser un desplazamiento de 6 m por el suelo, con estela y 2 s de espera, y deja de caerse · hecho
- Qué: la sesión de QA en vivo (2026-12-09) pidió que el impulso fuera «de poste a poste», instantáneo, con estela, con una pequeña espera, y que no se cayera. Antes era un empuje de 4,5 m que decaía en 8 ticks, con espera de 1 s y un segundo impulso en el aire; al borde de una plataforma o del mundo seguía andando hacia fuera y caía (medido en la base: 8 ticks cayendo desde una plataforma de 2 m, y 53 ticks hasta -70 m en un mundo de disco). Ahora: **6 m exactos en un tick** hacia donde vas (o miras), por el suelo, parándose antes de una pared con el radio del cuerpo libre y antes del borde del suelo (acaba de pie, sin salto ni arco ni pose de caída); sube un escalón bajo y baja uno corto; no en el aire; **2 s** de espera que decide la simulación; pulsar durante la espera no hace nada y se dice.
- Cómo: `packages/sim` (sim 10): botón `BTN_IMPULSO` en la entrada (el rumbo va en los ejes de la palanca) y orden `ORDER_IMPULSO` para agentes; la función `impulsar` barre el camino en pasos de 0,25 m, afina por bisección y acaba apoyado, todo en enteros Q16.16; columna nueva `imp` en `Motion` (esquema 4, espera en entradas aplicadas, parte del estado) y salida `sim.impulsos` para la instancia. La instancia lo pasa a las funciones (`api.impulsos()`), `features/impulso` convierte el verbo en la orden, avisa a quien está a 40 m con `impulsa` (de dónde a dónde) y dice por qué no cuando no hay sitio, está recargando o estás en el aire. La página manda el impulso dentro de su propia entrada, así que la predicción da el mismo salto en el mismo tick (`ClientSession.predicho()`); `packages/render/src/estela.ts`: seis imágenes residuales en UNA malla instanciada, apagadas en menos de 0,45 s y sin trabajo cuando no hay estela (con «menos movimiento» solo se apagan). La espera se ve en el chip de la barra y en el botón del móvil (`apps/plaza/accion-enfria.ts`: sombreado, segundos y etiqueta «recargando N s» cada medio segundo) y en VR el impulso es el clic de cualquier palanca. Se quita `features/impulso/cuerpo.ts` (el clip `rodar` y el saltito).
- Números: 37 pruebas nuevas o reescritas (`test/impulso-teletransporte.test.ts`, `test/impulso.test.ts`, `test/impulso-prediccion.test.ts`, `test/impulso-estela.test.ts`): 6,00 m en un tick en cualquier rumbo, pared sin atravesar (también una de 2 cm), escalón de 0,3 m sí y de 1,2 m no, borde de plataforma y fin de un mundo de disco: de pie y quieto 60 ticks después, 40 entradas de espera exactas, repetición determinista. Correcciones de la predicción durante un impulso (medidas en la base y ahora con la misma prueba): antes 1 parado y 1 corriendo, ahora 0 y 0. Ancho de banda del juego de referencia (K=50, 10 Hz): 27,44 kbit/s antes y después (la espera va en los bits 2-7 de la palabra de movimiento que ya viajaba: ni un byte más, probado). Puertas: `npm run gates` rc 0 (4678 pruebas; la única que falló, `test/apps-ejecutar.test.ts`, pasa sola).
- Formato: la columna `imp` sube el esquema `Motion` a 4 y la espera va en los bits 2-7 de la palabra de movimiento del snapshot (una página vieja solo lee los 2 bits bajos); formato de red 4 sin cambio de tamaño. La huella de referencia `7e630965` NO se mueve (la espera vale 0 en la repetición de referencia y el estado solo la añade si no es 0); el bit 32 de los botones deja de ser «bit desconocido ignorado» (la prueba de `salto.test.ts` usa ahora otros bits).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `qa1209/imp1`.
- Siguiente: la misión de QA del impulso (la escribe MIS1; paso propuesto en el informe), la comprobación en el móvil con cable (botón y cuenta atrás) y en las gafas (clic de palanca), y decidir si el impulso con manos sin mando (VR) tiene gesto propio.

## 2026-12-09 19:02 · lectura · Una lectura por páginas (libro, atril) con «leído» para el cable · hecho
- Qué: pieza nueva y genérica `lectura`. Un mundo la enciende con `entorno/lecturas.json` (`numinia-engine/lecturas@1`): «E» junto a un libro o atril abre un lector con título, «Página 2 de 4», Anterior/Siguiente (← → y Esc en el teclado; panel a lo ancho en el móvil). Llegar a la última página cuenta como leído, sin tiempo mínimo por página; no se saltan páginas (el servidor solo deja ir a la siguiente a la más lejana alcanzada); el progreso es de cada persona y sobrevive al reinicio. Páginas en castellano e inglés. Al leerla entera el servidor emite el evento solo-servidor `leido` (una vez por persona) que el cable oye con un disparador `senal` (también sirve para dar un paso de una misión con `da_paso`). Tiene interruptor «Lecturas» en Entorno; sin fichero está apagada, cuesta 0 y la huella de la simulación no cambia.
- Cambio: aditivo (una función nueva, un fichero de mundo nuevo, una fila en `FUENTES_SENAL`); no toca la simulación ni el formato de red existente. Límites (config): 24 lecturas, 12 páginas, 1 200 caracteres por página; la página viaja en trozos de 500 bytes porque un campo de evento admite 512.
- Siguiente: un tipo de paso `lee` en las misiones (hoy se hace con el cable), el panel 3D para VR y que un agente lea el texto de la página por su herramienta (hoy ve la ficha y los anuncios).

## 2026-12-09 19:05 · video · Pantallas de vídeo con proveedores · hecho
- Qué: una pantalla vacía del mundo a la que quien diseña le carga un vídeo: un fichero del propio mundo (se ve también en VR), YouTube o Twitch (su reproductor solo tras pulsar «Reproducir») o un enlace que abre fuera. Nada arranca solo, solo uno a la vez, se cierra al alejarte; en VR y en móviles flojos, póster y «abrir fuera».
- Cambio: `entorno/videos.json` (`videos@1`), pieza `features/video` con registro de proveedores (uno por fichero), interruptor en Entorno (apagado por defecto), señal opcional por pantalla en el cable (`FUENTES_SENAL`). Formato aditivo; huella igual.
- Siguiente: revisión de privacidad de los proveedores antes de producción; CSP con `frame-src` si algún día se añade una.

## 2026-12-09 19:05 · jetpack · Mochila de jetpack: vuelo sin límite mientras la llevas · hecho
- Qué: pieza nueva `features/jetpack`. Una mochila es un objeto del mundo: «E» junto a ella y te la pones en la espalda (se dibuja con cajas y cilindros, la ve todo el mundo); mientras la llevas vuelas sin combustible (Espacio sube, Ctrl o C baja). Quitártela, salir o apagar la pieza te aterriza y te quita el permiso. Nuevo `api.concederVuelo` (concesión de vuelo por avatar; el motor la olvida al salir), `view.lleva` acepta `donde: "espalda"`, `entorno/jetpacks.json` + interruptor «Mochilas jetpack» en Entorno, una mochila en el Campo de pruebas y la prueba «jetpack» en la lista de QA. `/aterrizar` ahora siempre pregunta a la instancia (otra pieza puede haberte levantado).
- Números: `test/jetpack.test.ts` 7/7; la huella de simulación no cambia (un mundo con la pieza apagada da el mismo hash que uno sin ella).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `ola/jetpack`.
- Siguiente: volar con un gesto de las dos manos en VR; combustible.

## 2026-12-09 19:25 · clave · Respuesta escrita genérica · hecho

- Qué: pieza `clave`: una pregunta con respuesta escrita, comprobada en el servidor con huellas con sal (`entorno/claves.json`, `tools/clave-hash.mjs`).
- Cambio: opción de diálogo `responde`/`ir_fallo`, cerradura de método `palabra`, señal al cable, teclado de VR en el panel (dibujo y estado).
- Panel de VR: xr-menu enseña el teclado (`vistaVR()`) en lugar de la vista abierta; abrir la pregunta abre el panel. Pruebas del teclado y del controlador en `test/teclado-vr.test.ts`.
- Siguiente: misión de QA en el mundo de pruebas y prueba con casco real.

## 2026-12-09 19:30 · misiones · Quien da aventuras te la ofrece una vez por acercamiento · hecho
- Qué: junto a quien da aventuras (en el mundo de QA, cuatro jueces a 3 m del punto de aparición) el aviso «E: hablar con…» y el gatillo de VR volvían a abrir su oferta una y otra vez («te intenta coger misiones todo el rato… y una vez que ya estás fuera, ya sí»). Ahora, abierta su conversación, esa persona queda callada (sin aviso, sin aro, no la elige un gatillo al aire) hasta que sales de su alcance 1,5 s seguidos y vuelves; pedirla a mano (E, un clic sobre ella, el rayo + gatillo, `hablar`) funciona siempre y nunca se acepta nada por ti. El servidor no manda ninguna oferta por sí solo, así que a un agente tampoco.
- Números: `test/misiones-quieto.test.ts` (5) y `test/misiones-sin-ofertas-solas.test.ts` (2) en verde; pierna e2e `misiones-quieto` (página plana + Quest emulada): ver el informe de la rama. Sin Quest real.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `qa1209b/mis2`.
- Siguiente: probarlo con unas gafas reales junto a los jueces del mundo de QA; acercar o encoger el radio de los jueces (8 m) en los datos de QA.

## 2026-12-09 19:30 · voz · Oír a la IA que habita el mundo: su frase cercana se lee con la voz del navegador, con subtítulo · hecho
- Qué: una pieza nueva `voz-ia` con interruptor del mundo («Voz de las IA» en Entorno, apagada por defecto, `entorno/voz-ia.json`). Encendida, cuando una IA jugadora del mundo dice algo cerca (20 m), la página lo lee en voz alta con la voz del propio navegador (móvil, ordenador y gafas), más bajo cuanto más lejos y al volumen de «Avisos». El bocadillo sobre su cabeza se queda mientras se lee y la línea del chat sigue ahí: es el subtítulo. Solo se leen las frases de las IA, nunca las de las personas. Si el aparato no tiene voz, queda el subtítulo y se avisa una vez. Ajuste nuevo «Oír a las IA» (`sonido.vozIA`) para quien no lo quiera.
- Cómo: `features/voz-ia/` (servidor: una sola entrada de estado mientras está encendida; página: interruptor; `oyente.ts`: la decisión pura) y `apps/plaza/voz-ia.ts` (la cola de voz del motor, segunda instancia; espera 450 ms a las tramas de voz propias de la IA para no decirlo dos veces; no hace nada con la pestaña oculta). La voz del aparato no se puede panear (queda fuera del grafo de audio), así que la distancia hace de volumen. Documentado en `docs/extender/voz-ia.md`.
- Formato: aditivo (un fichero opcional nuevo del mundo y una entrada de estado solo cuando está encendida); la huella de simulación no cambia.
- Números: `test/voz-ia.test.ts` 10 pruebas; pierna `tools/e2e-piernas/voz-ia.mjs` (dos páginas planas y una en gafas emuladas, más un aparato sin voz).

## 2026-12-09 19:42 · qa · Campo de pruebas con las piezas de la tanda mesa · hecho
- Qué: el Campo de pruebas trae ya sillas, la guía con pasarela que aparece, la respuesta escrita con cerradura de palabra, el libro de 4 páginas y pantallas de vídeo, con dos jueces nuevos (piezas y lectura) y 17 pruebas.
- Cambio: `tools/plantilla-qa-range.mjs` copia `tools/plantilla-qa-range-demo/` sobre la plantilla y añade tres piezas ocultas (dos tramos y una puerta); `qa-pruebas.json` pasa a seis jueces. Datos genéricos, sin tocar simulación ni huella.
- Siguiente: probar el teclado de VR de la respuesta escrita cuando xr-menu lo enganche; las reglas de colisión de importación se prueban con un mundo importado, no con la plantilla.

## 2026-12-09 20:20 · plantillas · el campo de pruebas, en distritos con letrero · hecho
- Qué: la plantilla `qa-range` ya no está apretada junto al punto de aparición: seis distritos (movimiento al oeste, vista al norte, pantallas al este, juegos al sur, cosas y cables al suroeste, vuelo al noreste) a 25-60 m de una plaza de llegada, cada uno con su camino de color, su suelo marcado y su letrero (PNG dibujado por el generador, inglés + castellano) y un cartel general en la plaza. La diana y el estanque son ya sitios de la plantilla (en Juegos), con dos cuadros amarillos vacíos «zona para colocar». Los pasos de QA, la pasarela, las pruebas y la medida de pies apuntan a los sitios nuevos.
- Números: ver el informe de la ola (`work/olas/colocar/INFORME-3-secciones.md`).

## 2026-12-09 20:30 · colocar · Quien dirige elige dónde va la diana o el estanque, y se guarda en el mundo · hecho
- Qué: nuevo verbo compartido `colocar` en `dardos` y `pesca`: quien puede encender piezas (dirigir o mandar) pulsa «Mover la diana» / «Mover el estanque», ve un aro en el suelo (verde si cabe, rojo si no) y pulsa; en VR apunta con el rayo y aprieta el gatillo; sin gesto, «Aquí, delante de mí» (3 m delante, la diana mirándote). El servidor comprueba el punto (dentro del mundo, nadie encima, a 6 m de otra actividad, suelo llano) y lo guarda en `dardos.json` / `pesca.json`; si no había sitio, lo crea. Un mundo sin esos datos se comporta igual que antes.
- Formato: aditivo (intent `colocar`, eventos `colocado` y `permiso`, dardos v7). La huella de la simulación no cambia. Pieza reutilizable: `docs/extender/colocar.md`; cuatro pasos de QA nuevos.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Rama `feat/colocar-actividad`.
- Siguiente: la cápsula que se lanza (historia 2) llamará al mismo `colocar`.

## 2026-12-09 21:30 · qa · Misiones de QA de la tanda de gafas y ordenador: 20 pruebas nuevas y jueces con alcance de 3 m · hecho
- Qué: la lista de QA gana las pruebas de las cinco historias de la sesión con gafas y ordenador (gestos vistos y posturas en el suelo, andar/girar/correr/saltar en gafas, recoger cosas, voz de las IA, misión que se ofrece una vez). Los jueces de QA solo hablan a menos de 3 m (antes 8), para que los cuatro que están junto a la entrada no ofrezcan todos a la vez.
- Cómo: entradas nuevas en `packages/server/src/qa-pruebas.json` (solo veredicto de la persona; las marcas automáticas llegan con la otra rama de QA) y `RADIO_JUEZ_M` en `qa-aventura.ts`.
- Formato: ninguno; solo datos de QA.

## 2026-12-09 21:45 · rendimiento · La página vuelve a caber en el tope de primera carga tras juntar las cinco ramas de QA · hecho
- Qué: juntas las cinco ramas de la tanda de gafas, la primera carga en brotli quedaba en 651,3 kB (tope 650 kB). El lector de ficheros VRM (`packages/server/src/vrm.ts`, ~3 kB) solo hace falta al elegir un avatar propio, así que ahora se descarga en ese momento y no antes del primer cuadro: 651,3 → 649,8 kB.
- Cómo: `apps/plaza/avatar.ts` importa el lector con `import()` dentro de `subirVrm` (ya era asíncrona), y `main.ts` monta la voz de las IA (`voz-ia.ts`) tras el primer cuadro; hasta entonces su asa dice «cargando». El tope de `limits.json` no se toca (649,76 kB tras juntar la rama del campo por distritos).
- Formato: ninguno.
- Segunda vuelta (tras juntar los PR de la forja con el campo por distritos y el jetpack v2, que ya dejaban la forja en 652,7 kB): el panel de bienes y la voz de QA se montan tras el primer cuadro (`bienes.ts`, `voz-qa.ts`): 652,7 → 649,0 kB. (Las variables `GPU`, `HOLD_MS` y `RAW` de `tools/medir-andar-recto.mjs`, que dejaban en rojo la prueba de variables, las documentó la forja a la vez: se conserva su texto.)

## 2026-12-09 22:40 · plantillas · los jueces del campo de pruebas, al final de su camino · hecho
- Qué: un mundo en modo QA puede fijar dónde está cada juez con `aventura/qa-puestos.json` (`{ "<juez>": { x, z, giro } }`, metros absolutos; un fichero malo se ignora y el log dice cómo arreglarlo). La plantilla `qa-range` trae uno que pone a cada juez al final del camino de su distrito (movimiento, vista, pantallas, cosas y cables), con su misión intacta.

## 2026-12-09 22:50 · motor · Jetpack v2: más rápido, postura de vuelo, a la mochila · hecho
- Qué: (1) Volar va 5 veces más rápido que andar o correr en horizontal (andar 2 → 10 m/s, correr 6 → 30 m/s) y 3 veces en vertical (6 / 18 m/s), decidido por la simulación del servidor (`FLY_FACTOR`, `FLY_VERT`, aceleración y frenada escaladas igual); un paso rápido se recorre en trozos de 0,25 m para no atravesar paredes. (2) Postura de vuelo procedural, sin clip ni asset: cuerpo inclinado hacia delante (11° parado, 72° a 10 m/s), brazos atrás, piernas juntas, punteras, cabeza arriba; la mochila se inclina con el cuerpo. (3) La mochila del mundo se coge con «E» y va al Inventario (reliquia `jetpack`, una por persona; la del mundo se queda); se pone y se quita desde el Inventario (nuevo evento solo-servidor `portado`), o con el botón y `/quitar`. Quitártela en el aire NO te deja caer: sigues volando, la página mantiene «bajar» y se quita al tocar el suelo (o a los 20 s). Se acabó la «E: quitarte la mochila». (4) En VR: se equipa desde el menú de la muñeca → Bolsa y se vuela con los sticks (izquierdo mueve, derecho sube y baja: `view.vr.alturaVuelo()`). `__numinia.jetpack` para agentes. (5) Cuatro pasos de QA del jetpack en el distrito VUELO.
- Números: huella de referencia sin cambios (el vuelo no está en la grabación de referencia; a pie nada cambia); determinismo 4078b260 = 4078b260; `limits.json` `avatar_fly_speed_ms` = 10 (medido, `test/jetpack.test.ts`). Vuelo real en Chromium sin GPU: 7,75 m/s medidos con la página a pocos fps (la cifra de la simulación es la de la prueba unitaria).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (formato de la simulación aditivo: solo cambia el paso de quien vuela). Commit: rama `feat/jetpack-v2`.
- Siguiente: probar en visor (VR) el sube/baja con el stick derecho y el menú de muñeca.

## 2026-12-09 23:55 · subtitulos · Quien habla se entera de que alguien lee sus palabras en subtítulos · hecho
- Qué: cuando alguien enciende «Subtítulos de voz», el servidor cuenta, de las voces que ya manda, cuántos oyentes con subtítulos las reciben y avisa solo a quien habla («Alguien cerca lee subtítulos de tu voz», leído por el lector de pantalla y por la voz del motor) y enciende la insignia CC junto a su micrófono; deja de avisar a los 10 s sin lectores y no repite el aviso en las pausas. Nada de quién lee se guarda ni se manda. Función nueva `subtitulos` (intención `leer`, eventos `listo`, `leen`, `dejanDeLeer`); sin lectores no cuesta nada.
- Números: `test/subtitulos-aviso.test.ts` (7 pruebas); pierna e2e de dos páginas `tools/e2e-piernas/subtitulos-aviso.mjs`; la huella de la simulación no cambia (7e630965).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (aditivo: función `subtitulos`, ganchos `vozSubtitulos` y `vozLectores` en la API de servidor; no toca el formato de red). Commit: rama `ola/v13b`.
- Siguiente: trozo 2 de V13 (el texto que habla por el chat) y trozo 3 (transcripción, decide el responsable).

## 2026-12-10 00:30 · trepar · Trepar por las caras que el mundo marca, y no quedarse dentro de un bloque · hecho
- Qué: pieza nueva `trepar` (interruptor «Trepar» en Entorno o `entorno/trepar.json`, apagada por defecto). Una cosa sólida que el mundo marca `trepable` se sube empujando contra su cara (escritorio, móvil con palanca o botón «Trepar», gafas con el grip + palanca) o con el verbo `trepar` de una IA; se sube a 1,5 m/s, arriba se pasa por encima y se queda de pie; un techo la para; saltar suelta. La decide la simulación (Q16.16, sin decimales de punto flotante) y la página predice con el mismo código. Arreglo aparte: un cuerpo que la simulación encuentra dentro de un sólido (nacimiento, objeto colocado encima, caída junto a un saliente) sale al sitio libre más cercano antes de cualquier otro paso. Mundo de QA: patio de trepar con dos bloques trepables, una losa para pasar por debajo y un bloque sin marca, y cuatro pasos de misión (`trepar` se tilda solo con el evento `corona`).
- Números: cambio de formato aditivo de la simulación (botón 64, salidas `trepas`/`liberados`, entrada de estado `trepar:mundo`); la huella de referencia `7e630965` NO cambia con el interruptor apagado, y con trepar encendido una carrera guionizada queda fijada en `test/trepar-sim.test.ts` (`490e1da7`; apagado `ab8fe80a`). Sin cambios en el ancho de banda (el botón cabe en el byte de botones que ya viaja). Atasco: de 200 caminantes × 800 ticks, antes 2 entraron en un sólido y 1 nació dentro; ahora 0 y 0.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `qa1209b/tre1`.
- Siguiente: animación de trepar (clip CC0 `ual2-climbup-1m` y un estado «trepando» en el avatar); agarrar la pared con la mano en las gafas; probar en unas gafas reales (solo se ha probado con IWER).

## 2026-12-10 01:20 · limits · Conectar 500 robots, medido con informe · hecho
- Qué: nueva orden `tools/limite-conexion.ts` que arranca un servidor vacío, conecta 500 robots por WebSocket real y guarda un informe JSON; la fila `bots_connect_500` de `limits.json` pasa de estimada a medida.
- Números: 0,81 s la peor de 3 rondas (antes ~0,4 s a mano, sin informe), 0 fallos, PC cargado.
- Consumo: sin medir · Sonnet.
- Cambio: patch (docs). Commit: branch `ola/lim2`.
- Siguiente: la fila `memory_rss_1000_people` sigue estimada; falta el mismo tipo de orden con 1.000 robots.

## 2026-12-10 03:50 · accesibilidad · «Tamaño del texto» llega también a los paneles con su propio estilo · hecho
- Qué: las letras de los paneles de ancestros, condiciones, pesca, dardos (HUD, duelo, unirse), avatar, entorno y ficha del mundo ahora siguen la escala de texto (`calc(Npx * var(--escala-texto, 1))`). Con el ajuste en 100 % no cambia nada. Además, la pierna `texto-200` abría mal el chat en el móvil (pulsaba un botón oculto): corregido, no era un fallo del producto.
- Números: pierna `texto-200` en rc 0 a 390x844 y 1280x720 (100 y 200 %), ahora también recorre cada categoría de Ajustes a 200 % en escritorio. Puertas y build en sus registros.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/v11b`.
- Siguiente: contraste, contornos y lupa; abrir directamente los paneles de entorno/avatar en la pierna.

## 2026-12-10 04:30 · pruebas de navegador · La prueba de dardos enlazados vuelve a pasar en verde (3 de 3) · hecho
- Qué: `dardos-enlace.mjs` estaba en rojo por cosas de la propia prueba, no del producto. El segundo turno lanzaba con el gatillo, y desde la mesa y la mano con dardo el gatillo solo coge un dardo: lanzar es un gesto de brazo; ahora la prueba lanza con el brazo, recoge el dardo caído y repite hasta tres veces. Los otros dos fallos (la página del móvil heredaba el agente de usuario de unas gafas emuladas y esperaba los rótulos del selector de AR en castellano) ya los había arreglado la junta con `ola/leg9`; se conserva ese arreglo.
- Cómo: las páginas A y B, ya terminadas, se aparcan en una página en blanco antes de abrir la del móvil, y la ventana de A se encoge mientras B lanza, para que no compitan por la CPU. Sin tocar ningún tiempo máximo ni código de producto: solo `tools/e2e-piernas/dardos-enlace.mjs`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Solo pruebas.

## 2026-12-10 05:45 · pruebas de navegador · Las pruebas de foto y de mover en la Bolsa caben en los 120 s de la batería · hecho
- Qué: `foto.mjs` tardaba 183-199 s y `bolsa-mover.mjs` 212-222 s con el PC cargado (la batería corta a los 120 s y las daba por rotas aunque el producto iba bien). Ahora la foto tarda unos 45 s y la Bolsa 72-106 s con carga 10.
- Cómo: sin subir ningún tope y con las mismas comprobaciones. Ambas pasan la pestaña de PC con `?bateria` (resolución 1 en los fotogramas vivos; la foto se sigue dibujando aparte al 2× de la pantalla y se sigue comprobando el PNG de 2560×1440). La Bolsa además abre a la segunda persona solo cuando toca su comprobación y la cierra, y usa una ventana de 800×700. Con `E2E_TIEMPOS=1` las dos pruebas escriben los segundos de cada paso.
- Números: ver `motor-ola/resultados/LEG8C.md`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Solo pruebas, sin código de producto.

## 2026-12-10 06:20 · accesibilidad · Botones de 44 px en el menú del juego y selector de avatar alcanzable · hecho
- Qué: las entradas del menú del juego («Ajustes», «Pantalla completa», «Volver a la ciudad») medían 40 px y ahora llegan a 44 px (variable `--toque-min`). El selector de avatar perdía su primera regla de estilo (un `//` dentro de la hoja de estilos no es comentario), así que quedaba como un bloque suelto al final de la página, fuera de pantalla en el móvil; ahora es un panel fijo que se desplaza y sus botones miden 44 px.
- Números: la pierna `texto-200` ahora falla si algún control del menú o del selector de avatar mide menos de 44 px o queda fuera de alcance (390x844 y 1280x720, a 100 y 200 %); antes de la corrección fallaba con 3 entradas de 40 px y 5 botones de 21 px fuera de pantalla, después rc 0.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/v11c`.
- Siguiente: contraste, contornos y lupa (resto de V11).

## 2026-12-10 08:50 · página · la diana de dardos se carga con la primera diana, no en la primera carga · hecho
- Qué: `packages/render/src/dardos.ts` (las dianas de la plaza, los dardos clavados y el juego de la pared en AR) ya no va en la primera carga. `dardos-vista.ts` da el mismo objeto `view.dardos` de siempre y trae el trozo cuando el servidor nombra la primera diana (o al entrar en AR con «En tu pared»); hasta entonces responde «nada aún» y al llegar dibuja las últimas listas. Los números que la página necesita antes (`ESCALA_PLAZA`, `CICLO_S`, `potenciaDe`) salen a `dardos-medidas.ts`, sin three.
- Números: primera carga en brotli 11 649,1 → 636,5 kB (tope 650, sin cambiar); gz 768,3 → 754,5 kB.
- Consumo: sin medir · claude-opus-5-5.
- Cambio: patch. Commit: rama `qa/diana-tarde`, juntada en `qa/junta-ola`.
- Siguiente: ninguno.

## 2026-12-10 10:32 · render · Los carteles se leen por delante y por detrás · hecho
- Qué: un plano con texto (un cartel del mundo es una imagen en un plano, también las pantallas de vídeo y de web, los paneles de los ancestros, el tablero «Pesca» y el marcador de dardos de la plaza) se veía al revés desde atrás (`DoubleSide` enseña la misma textura espejada) o desaparecía (`FrontSide`). Ahora `conDorso` (`packages/render/src/dorso.ts`) deja el plano en `FrontSide` y le cuelga UNA cara trasera que comparte geometría y material, girada media vuelta: desde detrás el texto sale del derecho. Una llamada de dibujo más por cartel, sin shader. Nota en `docs/extender/dorso.md`.
- Números: `test/dorso.test.ts` (5 pruebas con rayos reales: la U de la textura va de izquierda a derecha desde los dos lados y solo una cara responde por lado). Pierna `tools/e2e-piernas/cartel-dorso.mjs`: una imagen roja a la izquierda y azul a la derecha, fotografiada de frente y desde atrás con la cámara real.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (se arregla una vista; ningún formato cambia, la huella no se toca). Commit: rama `qa1210/car1`.
- Siguiente: los carteles que vienen dentro de un `.glb` con la textura ya cocida no se tocan aquí (los hace quien genera el modelo, con la cara trasera propia).

## 2026-12-10 10:42 · objetos · Telas para las cosas: algodón, lino, lana, vaquero, cuero, terciopelo, lona y pana · hecho
- Qué: un objeto admite un campo opcional `tela` (una de ocho, elegida por nombre desde los datos del mundo) y se dibuja con esa tela: la trama sale en metros, no en UV, así que un cojín y un estandarte enseñan el mismo tamaño de hilo, y un modelo sin UV también se viste. Texturas CC0 de 512 px en WebP (0,6 MB las dieciséis, fuente y licencia por fichero en `activos/telas/LICENCIAS.md`), bajadas solo cuando una cosa lleva una tela: un mundo sin telas no pide nada. En móvil, solo el mapa de color y como mucho 8 telas (4 en el nivel D); el relieve y el lustre del terciopelo son del escritorio. El mundo de QA estrena una fila de ocho cojines con su estandarte, 6–9 m al sur de donde apareces (paso `telas`). Solo cliente: ni red ni simulación, la huella no cambia. Docs: `docs/extender/telas.md`.
- Números: primera carga 636,5 → 637,0 kB br (la fachada `telas-vista.ts`; el código, el catálogo y las texturas van por `import()` y por `/a/`); memoria de vídeo con las ocho telas a la vez: 10,7 MiB en móvil (color) y 21,3 MiB en escritorio (color + relieve), medida en página en `tools/e2e-piernas/telas.mjs`; pruebas en `test/telas.test.ts`.
- Consumo: sin medir · Sonnet 5.5.

## 2026-12-10 10:57 · efectos · Marca de golpe y sacudida de vista, piezas del motor · hecho
- Qué: dos efectos visuales reutilizables que cualquier función pide por `view.efectos`: una marca de golpe en el punto exacto (normal 220 ms, fuerte 320 ms, con anillo y chispas, sin tapar a la criatura) y una sacudida de la vista del mundo en cuatro tamaños (pequeña, mediana, grande, continua) que no mueve el HUD, ni en visor ni con «reducir movimiento». La lucha los usa: golpe normal = marca; habilidad o crítico = marca fuerte, pausa de 5 fotogramas y sacudida pequeña.
- Números: código en un trozo aparte (no entra en la primera carga); pruebas en test/efectos.test.ts.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `efx1210/efx2`.
- Siguiente: EFX3 y la explosión llaman a estas dos funciones; los dardos pueden pedir la marca en el punto de la diana.

## 2026-12-10 11:05 · efectos · El teletransporte se ve nítido: anillo, columna y cuerpo que se estrecha; quien viaja ve un parpadeo a oscuro · hecho
- Qué: los demás ven un anillo en el suelo y una columna nítida (borde oscuro, banda menta, núcleo crema; sin brillo aditivo) y el cuerpo se estrecha hasta una línea al salir (180 ms) y crece desde ella al llegar (220 ms), vuelve a escala 1 exacta. Quien viaja ve un parpadeo a oscuro (120 ms de ida, 200 ms de vuelta): la cámara no cruza el mundo, y dentro de las gafas es el mismo parpadeo (un cuadro negro en el espacio de la pantalla, vale en los dos ojos). Con movimiento reducido: columna y anillo solo se funden, el cuerpo se corta, sin chispas. Todo el viaje dura 0,82 s.
- Cómo: `packages/render/src/teletransporte-politica.ts` (tiempos, probados), `teletransporte.ts` (reloj; la fachada) y `teletransporte-luz.ts` (el dibujo, se baja con el primer viaje; el mundo que deja viajar lo precarga). Solo vista: no toca la simulación, la huella ni el servidor. Anuncio y sonido siguen igual.
- Números: primera carga sin crecer (el dibujo va en un trozo aparte); pruebas `trip look` en `test/teletransporte.test.ts`; tramo e2e `teletransporte.mjs` mide estrechamiento, parpadeo y movimiento reducido.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `efx1210/efx3`.
- Siguiente: misión de QA en el Campo de pruebas (el integrador la enlaza).

## 2026-12-10 11:05 · movimiento · Trepar se ve: el cuerpo trepa, en tu ventana y en la de los demás · hecho
- Qué: el trepar ya subía el cuerpo pero nadie lo veía trepar (el avatar se quedaba en la pose de salto o de quieto). Ahora un cuerpo que sube pegado a una cara trepable se dibuja trepando, de cara a la pared: el clip `trepar` (CC0, de la UAL2 «Standard», `ClimbUp_1m`) a un ciclo por metro de pared, al revés al bajar, quieto si se queda colgado. El clip se pide la primera vez que alguien lo necesita (no está en la primera carga); mientras no llega, o si falta, una pose procedural (brazos arriba alternos, rodilla contraria arriba, cabeza alta) hace que trepar nunca sea invisible. Lo ve cada página para todos los cuerpos que dibuja, sin tocar el cable ni la simulación.
- Cómo: `packages/render/src/avatares-trepar.ts` (detector puro: el cuerpo dibujado sube a ~1,5 m/s, sin ir de lado, con una cara trepable pegada; la cara se la pide a `caraDeTrepar` de `packages/sim`, solo lectura, vía `session.caraDeTrepar`) y `postura-trepar.ts` (la pose); `avatares.ts`/`avatares-vrm.ts` los ponen; el clip entra por `tools/vrma/convertir.mjs` (clips marcados `ual2`, `--fbx2`) → `activos/animaciones/trepar.vrma`, `conversion.json`, `catalogo.json`; licencia en `activos/animaciones/LICENCIAS.md`. Con el trepar apagado no hay caras: nada se activa y no se pregunta nada. Prueba: `test/trepar-pose.test.ts` (la simulación real: sube, baja, salto, caída, mundo sin trepar, teletransporte); pierna `tools/e2e-piernas/trepar.mjs` (una segunda ventana ve el cuerpo trepando).
- Números: primera carga 636,5 → 637,3 kB brotli (tope 650). Huella de la simulación y cable sin cambios.
- Consumo: n/d (subagente).
- Cambio: minor. Commit: branch `qa1210/tre2`.
- Siguiente: la misión de QA del patio de trepar (ver el informe de TRE2); que el clip sirva también para el trepar con las manos en gafas.

## 2026-12-10 11:06 · ventanas · Varias ventanas abiertas a la vez, movibles · hecho
- Qué: en ordenador la Bolsa, el Libro, el mapa grande, Tú, Gente, Ajustes… ya no se cierran entre sí: se abren todas las que quieras, cada una se mueve por su barra de título, la que tocas pasa al frente y Escape cierra solo la de delante (una por pulsación). Una ventana sin sitio guardado se abre donde menos tape los títulos de las otras (o centrada si es la única); con sitio guardado vuelve a él como siempre. La barra de acciones queda por encima de todas y la barra de título de una ventana nunca baja a su franja, así se puede arrastrar desde cualquier ventana a la barra. El lector de pantalla dice qué ventana se ha abierto; el foco vuelve al botón que la abrió. En móvil sigue una hoja a la vez; si la barra de acciones está a la vista, la hoja deja de ser modal y se queda por encima de la barra para poder arrastrar sobre ella. `__numinia.ventanas` (abiertas, frente, alFrente, cerrarTodas) para agentes y piernas.
- Números: `test/ventanas.test.ts` (12 pruebas: orden de apilado, Escape, exclusiva en móvil, anuncio, hueco libre, franja de la barra, texto de las fuentes) y la pierna `ventanas-varias.mjs` (escritorio 1920×1080 y 1280×720, móvil 390×844 con y sin barra).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (comportamiento nuevo de las ventanas; sin cambio de formato ni de huella). Rama `qa1210/ven1`.
- Siguiente: una tecla para mover una ventana sin ratón (hoy: «Editar interfaz» ya ofrece Mover/Volver); BAR1 y LIB1 arrastran desde estas ventanas a la barra.

## 2026-12-10 11:12 · efectos · Pantalla de carga «viaje»: un salto de estrellas o un portal, en los dos colores del mundo · hecho
- Qué: la luna de «Cargando» se sustituye por un viaje dibujado en un lienzo 2D pequeño, dentro de `apps/plaza/index.html` (pinta con el primer byte): `salto` (estrellas que se estiran en líneas) o `portal` (espiral que gira), con el nombre del mundo (o la frase del dueño, ≤ 40 caracteres) y las piezas debajo. Sigue el progreso real de la carga (`data-p`). Al llegar: aceleración 380 ms, destello con anillo oscuro 60 ms, y el mundo entra en 400 ms. A los 8 s avisa de que tarda más. Con movimiento reducido: imagen quieta y solo el fundido. El dueño lo elige en el cajón Entorno (formulario de ajustes del mundo: estilo, dos colores, frase) y se guarda en `aventura/ficha.json`, clave `viaje` (viaja en el zip, ningún tipo de fichero nuevo). Sin ajuste, todos los mundos tienen el salto en ámbar y turquesa. El servidor de la página lo escribe en el primer pintado y `/status` lo lleva.
- Números: `test/viaje.test.ts` (18 pruebas: validación con ruta, valor por defecto, entrega temprana, guion en lienzo falso, llegada, movimiento reducido).
- Cambio: minor (campo opcional nuevo en la ficha del mundo y en `/status`; formato aditivo).
- Siguiente: probar en el mundo de QA los dos estilos y el movimiento reducido.

## 2026-12-10 11:25 · movimiento · El impulso se ve más despacio y suena · hecho
- Qué: el impulso ya no parpadea. El cuerpo dibujado se desliza por los 6 m en unos 0,36 s (antes, un cuadro), con la estela siguiéndolo, y el avatar corre mientras tanto. Y suena: un empujón y aire que pasa, que oye quien lo da y los de alrededor. Pedido en el QA en vivo del 2026-12-10 («la animación de impulso está muy rápida… hay que hacerlo un poco más lenta, que se vea un poco mejor… falta un sonido también al impulso»).
- Cómo: `packages/render/src/impulso-deslizar.ts` (reglas puras, carga tras el primer cuadro) reparte el cuerpo dibujado a lo largo del camino con entrada y salida suaves; solo cambia lo que se pasa a `view.sync`, la posición verdadera no se toca. La estela (`estela-politica.ts`) enciende cada imagen cuando el cuerpo pasa. Receta de sonido `impulso` en `sintesis.ts` y fila nueva del catálogo; el servidor la manda una vez por impulso (`features/sonido/server.ts`). Con «menos movimiento», sin deslizamiento (como antes).
- Formato: ninguno. Distancia, enfriamiento y huella de la simulación no cambian; el catálogo de sonido gana una fila de receta.
- Números: duración 360 ms (antes 0: un cuadro), pico 25 m/s (límite de teletransporte de los avatares: 40 m/s); pruebas en `test/impulso-deslizar.test.ts` y `test/impulso-sonido.test.ts`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `qa1210/imp2`.
- Siguiente: verlo y oírlo en el Campo de pruebas (misión de QA en el informe de IMP2).

## 2026-12-10 11:30 · naturaleza · Árboles, arbustos y hierba pisan el suelo dibujado, no la altura lisa · hecho
- Qué: (QA en vivo 2026-12-10: «la naturaleza no se adapta al terreno») árboles, arbustos, matas de hierba y flores se plantaban a la altura lisa del relieve (`alturaEn`), pero el suelo que se ve es la malla de triángulos (6 m de lado en nivel A, 12 m en D): en las cuestas flotaban o se hundían hasta 3 m. Ahora toman la altura de la malla dibujada (`alturaDibujadaEn`), la misma que ya usaban las rocas horneadas y el asentado del avatar. El árbol apoya el pie en el punto más bajo bajo el tronco (centro y cuatro puntos a 0,2 × escala), redondeado hacia abajo, así que ningún lado queda en el aire. Las decisiones (zona, pendiente, franjas) siguen leyendo la función lisa: no cambia qué se planta ni dónde, solo la altura. Sin cambio de formato ni de huella de la simulación.
- Números: error de altura contra el suelo dibujado (semillas 1234/42/7, niveles A–D): árboles máx 1,3–3,4 m (p95 0,6–1,4 m) antes → 0,07–0,22 m hundidos a propósito en el pie (p95 ≤ 0,09 m), 0 colgados; hierba y flores máx 0,9–3,1 m → 0. `test/naturaleza-nat1.test.ts` (5 pruebas; las 4 primeras fallan en la base). Pierna `tools/e2e-piernas/naturaleza-suelo.mjs`: 850 árboles, máx 0,156 m, 0 colgados.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Rama `qa1210/nat1`.
- Siguiente: la fauna terrestre sigue leyendo `alturaEn`; y si algún día la página activa los trozos (`trozos: true`), las instancias deberían seguir el morph del anillo grueso como ya hacen los Residuos.

## 2026-12-10 11:35 · TIR1 · Lo que llevas en la mano ahora se puede lanzar, no solo soltar · hecho
- Qué: nuevo verbo `lanzar` en `features/cogibles` (la prueba en vivo del 10-12: «los objetos se deberían de poder tirar también; soltar está guay pero habría que poderlo tirar»). La página solo dice cuánta fuerza (0-100) y hacia dónde apunta; el servidor limita las dos (velocidad de 4 a 14 m/s, inclinación de −30° a 58°), saca la cosa de la mano, la hace volar con gravedad un paso por tick (20 Hz), la para en una pared si el mundo tiene malla de colisión, y la deja donde cae, como una soltada. En el aire nadie puede cogerla; el sitio donde cae se anuncia («Pelota cae a 12 m»). Ordenador: mantén **L** (barra de fuerza, 1,2 s = fuerza máxima) y suelta para lanzar hacia donde mira la cámara. Móvil: botón «Lanzar» de la barra de acciones (fuerza media). VR: abre la mano mientras se mueve (≥ 1,2 m/s) y la cosa sale en la dirección de la mano, tan fuerte como la mano. Agentes: intent `lanzar` o `__numinia.cogibles.lanzar(fuerza, {x, y, z})`. Receta: `docs/extender/lanzar-cosas.md`.
- Números: 11 pruebas nuevas en `test/cogibles-lanzar.test.ts` (límites del servidor, aterrizaje a metros y se queda, pared, el vuelo termina solo, huella de la simulación igual con y sin lanzamiento, rastro de la mano, gesto de VR que no cuenta como gatillo). La huella de la simulación no cambia (7e630965). La tecla L era una de las tres que la tabla de teclas aprobada dejaba libres (L, R, X): `test/teclas.test.ts` ahora dice que L es el lanzamiento. El código de la página (`apps/plaza/lanzar.ts`) se descarga la primera vez que llevas algo en la mano: nada entra en la primera carga.
- Consumo: sin medir · Sonnet 5.5.

## 2026-12-10 11:40 · libro · Página «Acciones» del libro: cada acción con una línea y arrastrable a la barra · hecho
- Qué: el libro (J) tiene una página nueva «Acciones»: una entrada por acción que ofrece el mundo (golpear, volar, impulso, saludar, bailar, soltar, trepar…) con icono, nombre, tecla y una línea de ≤ 70 caracteres que escribe la propia función (`description`, es + en, campo nuevo y opcional de `Action`). Cada entrada se arrastra a un hueco de la barra (ratón: arrastrar y soltar con `application/x-numinia-accion`; dedo: tras una pausa corta) o se pone sin arrastrar: elegirla, «Poner en la barra» y número de hueco, o una cifra con la entrada enfocada. `lucha` registra por fin la acción «Golpear» (el golpe de E, sobre la criatura más cercana). Solo salen las acciones de piezas encendidas. La página carga con el libro, no en la primera carga.
- Números: prueba nueva `test/libro-acciones.test.ts` (11); pierna `libro-acciones`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `qa1210/lib1`.
- Siguiente: la barra (BAR1) aporta `barra-huecos.ts` (`soltarEnHueco`) y las marcas `data-barra-fila` / `data-barra-hueco` de sus huecos; con el libro abierto, soltar sobre la barra pide que el libro no tape la barra (ventanas, VEN1).

## 2026-12-10 11:45 · barra · La barra de acciones pasa a huecos numerados y la mochila se pone y se quita con su tecla · hecho
- Qué: la barra de acciones deja de ser una fila de fichas y pasa a **10 huecos numerados (1…0) en una fila abajo al centro**, con una segunda fila opcional encima (botón ⇧ y Mayús+1…0) y **5 huecos en un teléfono**. Cada hueco guarda una acción (las de siempre: Bailar, Soltar, Impulso…) o un arma/reliquia de la Bolsa; la tecla del hueco la usa, y si es un objeto lo pone o lo quita (el mismo «Llevar»/«Guardar» de la Bolsa). Sin tocar nada, la barra es la de hoy (las acciones instantáneas, en orden). La disposición es **de cada persona y la guarda el servidor** (inventario v8: intenciones `barra` y `hueco`, evento `barra`, clave `b:<invitado>`): vuelve al recargar y en otro aparato. Mochila (jetpack v3): nueva intención `equipar` (servidor decide; la acepta si la tienes en la Bolsa y no la llevas ya) y un evento solo-servidor `llevar` para que el inventario la lleve; coger la mochila del suelo **nunca la pone** (ya era así desde v2). `apps/plaza/barra-huecos.ts` exporta `soltarEnHueco(fila, hueco, carga)` y el mime `application/x-numinia-accion` para la Bolsa y el Libro; la Bolsa arrastra (ratón y dedo) hasta un hueco y su ficha tiene «Poner en la barra» + número de hueco (el camino sin arrastrar); Supr vacía un hueco con el foco; un agente envía la intención `hueco`.
- Teclas: 1…0 no chocan con nada que ya existiera porque cada modo que las usa cede (construir, rueda de gestos, conversación, foto); tabla en `teclas.ts` (`barra1`…`barra0`), reasignables.
- Números: `test/barra-huecos.test.ts` (9 pruebas: modelo de huecos, teclas, carga del arrastre, defecto, guardado por persona y tras recargar, rechazos, declaración, mochila equipar/quitar).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (formato aditivo: inventario 7→8, jetpack 2→3; la huella de la simulación no cambia).
- Siguiente: la muñeca de RV (el menú de muñeca necesitaría leer `inventarioCtl.barra()` y llamar a `soltarEnHueco`); el Libro de LIB1 arrastra con el mime compartido.

## 2026-12-10 11:45 · lucha · Los muñecos de entrenamiento, personas de verdad; las figuras redondas, a una altura y con boca · hecho
- Qué: los dos muñecos del Campo de pruebas dejan de ser cuadrados pintados. La página los dibuja como avatares de la casa (CC0): el esqueleto (`skelly`) el desnudo y el robot (`polybot`) el de armadura, de pie, con la altura de su caja de golpe, vueltos hacia quien llega; un golpe los inclina atrás 0,4 s. La caja de golpe, la armadura y el servidor no cambian; mientras el avatar llega (o si la página no puede) se ve el bloque de siempre. Pieza nueva `view.figura` (`docs/extender/figuras.md`), cargada tarde con `import()` (la primera carga no crece más de 0,4 kB). Y en la plantilla QA Range las seis figuras redondas se plantan todas a la misma altura (y 0,255: su punto más bajo apoya sobre el suelo de contraste, antes medio hundidas), miran a la plaza y las cinco «ricas» llevan su boca (pieza `bolita-rica-boca`, al final de la lista para que no cambie ningún id). Mundos ya creados no cambian.
- Números: `test/figuras-muneco.test.ts` (9 pruebas); suite de lucha 41 verdes; primera carga 636,5 → 636,9 kB br (tope 650); pierna `tools/e2e-piernas/figuras-muneco.mjs`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (pieza nueva opcional del motor; formato de mundo y huella intactos).
- Siguiente: la altura de «todos a esa altura» en mundos ya guardados la fija quien edite (EDI1); mirar los muñecos de frente con la cámara.

## 2026-12-10 11:50 · qa · Postura: el andar con la cabeza en alto, de pie erguido y sentado recto · hecho
- Qué: los bucles de la casa (quieto, andar, brioso, trotar, correr y sentado) llevaban la cabeza y el tronco caídos todo el ciclo (el paso a 2 m/s miraba 27° por debajo del horizonte, el trote a 3,3 m/s inclinaba el tronco 25°, el sentado 12–23°). Ahora, al crear cada clip, se quita esa caída constante: la mirada media va al horizonte y el tronco medio baja a un máximo (3–8°; el esprint conserva su inclinación). El vaivén del paso se queda como estaba.
- Cómo: `packages/render/src/postura-erguida.ts` (puro) se aplica en `clipDe` sobre las pistas de cada avatar (solo cuentan los huesos que ese fichero mueve; en VRM 0.x se vuelve al marco del bucle y se devuelve). Medidor sin navegador: `tools/medir-postura.ts`; `avatares.hueso()` da el hueso normalizado.
- Números (Nomad, media): mirada al andar 2 m/s −26,8° → −1,6°; al trote −0,7° → 0,8° con tronco 24,7° → 8,0°; de pie tronco 5,6° → 2,9°; sentado tronco 11,6° → 3,0°. Las otras tres quedan con la mirada ≈ 0°.
- Formato: ninguno; el fingerprint de la simulación no cambia.

## 2026-12-10 12:00 · persistencia · Lo que se construye no se hunde cuando cambia el suelo · hecho
- Qué: en la sesión de QA en vivo, al volver al mundo «se había ido algo». Reproducido: mover, girar, escalar, fijar, nombrar, duplicar, borrar, deshacer y ajustar sobreviven a salir y volver y a reiniciar el servidor. Lo que se perdía era la altura: al encender y apagar el relieve de la naturaleza o el espacio base, `asentarTodo` volvía a posar cada cosa usando `s:<id>` y, si el almacén no tenía ese valor (plantilla de QA, mundos antiguos), la hundía al suelo para siempre; además reconstruía la caja de cada cosa sólida desde una caja guardada que no era la suya (un muro fantasma lejos). Ahora la altura sobre el suelo se lee de donde estaba la cosa sobre el suelo en que estaba (la clave guardada, también si el suelo cambió con el servidor apagado), se vuelve a guardar, y la caja sólo sube o baja con la cosa. La plantilla QA Range guarda la altura y la caja propia de cada cosa.
- Números: 5 pruebas nuevas (`test/persistencia-suelo.test.ts`), 3 en rojo sobre la base; pierna `persistencia-edicion` (editar, cambiar el suelo, salir, volver) en verde; ni huella ni formato de red cambian.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `qa1210/per1`.
- Siguiente: confirmar con el probador en el Campo de pruebas que lo que se perdió era esto (no se pudo ver qué cosa fue en la traza).

## 2026-12-10 12:20 · edición · Modo edición sin scroll lateral, girar y escalar con un objeto anclado, Entorno fuera de la edición · hecho
- Qué: (1) Un objeto anclado solo deja de MOVERSE: el servidor acepta girarlo y escalarlo (mensajes `girar`/`mover` que no cambian x, y, z) y deshacer esos cambios; un hueco anclado sigue entero quieto; borrar sigue rechazado. Los tiradores de girar y escalar salen también sobre un anclado (`gizmoPermitido`), y al intentar mover uno el panel dice por qué y qué sí funciona. (2) Scroll lateral: la caja de búsqueda del cajón del constructor y el dock se encogen/envuelven en vez de empujar el panel a 320 px; «Editar interfaz» rompe palabras largas y envuelve su pie. (3) Entorno sale del modo edición: ventana propia (`apps/plaza/entorno-ventana.ts`) con botón propio en la barra, junto a «Construir», mismo permiso de siempre; el cajón «Entorno» del dock desaparece.
- Números: pruebas nuevas en `test/objetos.test.ts`, `test/huecos.test.ts`, `test/ficha-objeto.test.ts`; `test/cajones.test.ts` y `test/menu-paridad.test.ts` ajustadas (sección `entorno`, solo ordenador). Huella de la simulación sin cambios (`7e630965`).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (un botón y una ventana nuevos; un objeto anclado acepta girar y escalar). Rama `qa1210/edi1`.
- Siguiente: mirar en el Campo de pruebas si el scroll lateral de escritorio que vio el probador era el de 320 px o otro.

## 2026-12-10 12:51 · efectos · Misiones de QA de los efectos (marca de golpe, aspecto del teletransporte, pantalla de carga) · hecho
- Qué: un séptimo juez de QA, «efectos» (`qa-juez-efectos`, de pie en el campo de entrenamiento de la plantilla qa-range), con tres pruebas: `efectos-golpe`, `teletransporte-aspecto` y `pantalla-viaje`. Las dos primeras se marcan solas al ver el servidor un golpe o una llegada (el veredicto sigue siendo de quien prueba); la pantalla de carga solo la ve una persona.
- Números: pruebas en test/qa-aventura.test.ts y test/qa-auto.test.ts.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `efx1210/junta`.
- Siguiente: mirar las tres pruebas en el Campo de pruebas con el motor reconstruido.

## 2026-12-10 12:59 · trampolin · Plataforma de salto: pisarla te lanza por el aire a la altura que fija quien construye · hecho
- Qué: una plataforma en el suelo; quien la pisa sale disparado hasta la altura que puso quien construye (1–20 m), sin ningún gesto, y los cercanos lo ven volar. Un agente solo tiene que caminar hasta ella: la ve en su lista de cosas del mundo como «Plataforma de salto · te lanza a N m». Interruptor «Plataformas de salto» en Entorno (quien dirige o manda); sin `entorno/trampolines.json` la pieza está apagada y no cuesta nada. El mundo QA lleva tres (3, 8 y 15 m) al nordeste de la plaza de llegada.
- Cómo: `features/trampolin/` (servidor, página, declaración). Lo decide el servidor: cada tic mira quién está en el suelo sobre una plataforma y le da una orden grabada `empujar` con `v = √(2·g·h)`; una plataforma de más de 10 m da dos órdenes en el mismo tic (una lleva como mucho 20 m/s). Una vez por pisada (espera a verlo despegar y 0,5 s). La página solo dibuja una losa baja (bloque de la casa, sin activos nuevos). La huella de la simulación no cambia: sin plataformas no hay órdenes y no se toca el formato.
- Números: `test/trampolin.test.ts` (15 pruebas): la cima medida en la simulación queda a ±10 % de la altura fijada en 1, 3, 5, 10, 14 y 20 m; misma semilla = mismo hash; sin fichero, mismo hash que sin la pieza. Límites nuevos en `limits.json` (32 plataformas por mundo, 20 m).

## 2026-12-10 13:44 · efectos · Misiones de QA de la explosión y de las plataformas de salto · hecho
- Qué: la prueba `explosion-ver` (juez de efectos; se marca sola al contarle el servidor una explosión a menos de 40 m) y un octavo juez, `qa-juez-plataformas`, con la prueba `trampolin-saltar` (se marca sola al lanzarte una plataforma; juez de pie al oeste de las tres losas de la plantilla qa-range).
- Números: pruebas en test/qa-aventura.test.ts y test/qa-auto.test.ts.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `efx1210/junta`.
- Siguiente: probarlas en el Campo de pruebas con el motor reconstruido.

## 2026-12-10 14:30 · efectos · Explosión en cuatro tiempos, pieza del motor que el cable dispara · hecho
- Qué: `view.efectos.explosion(punto, "suelo" | "aire", tamaño?)`: fogonazo (80 ms), bola de fuego (hasta 0,3 s, se apaga a 1,0 s), humo negro (hasta 1,0 s) y se va en 0,5 s; formas nítidas con borde oscuro, onda y trozos en el suelo, anillo en el aire, dibujada detrás de los cuerpos. Sacudida mediana solo para quien está cerca (por el mismo camino de EFX2); con «reducir movimiento», solo un fundido corto. En frío: un trozo aparte, hasta 4 a la vez, nada corre sin una. El cable gana la acción `explota` (una cosa o un punto, `sitio`, `tamano`) y la pieza `features/explosion` avisa solo a quien está a menos de 40 m; el mundo de QA trae dos botones de prueba.
- Números: primera carga 637,1 → 637,7 kB br (sin recortar); pruebas en test/explosion.test.ts.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `efx1210/efx4`.
- Siguiente: un «boom» grabado en el catálogo de sonido de la casa; que la explosión salga de un barril o una trampa por sí sola.

## 2026-12-10 15:20 · efectos · El trampolín despega sin esperar a la red · hecho
- Qué: el lanzamiento de la plataforma de salto pasa DENTRO del paso de la simulación (sim 12): la página de quien pisa corre el mismo paso con los mismos discos (los saca del estado compartido, como ya hacía con trepar) y despega en el mismo tic; el servidor sigue decidiendo y una página que se invente una plataforma es devuelta al suelo. El enfriamiento (0,5 s) va en el cuerpo y en la red (columna `pad`, bits 8–13 del contador empaquetado: aditivo). Un mundo sin plataformas no cambia de huella. La pieza ya no da órdenes `empujar`: publica estado y ficha y avisa de cada lanzamiento (`api.lanzamientos()`).
- Números: despegue sin cabeza en local 3 tics (150 ms) → 1 tic (50 ms), correcciones en el vuelo 1 → 0; la cima prevista es igual a la del servidor de 1 a 20 m (`test/trampolin-prediccion.test.ts`). Tope del paquete del puente 220 → 223 kB (la simulación compartida crece).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `efx1210/pz1b`.
- Siguiente: probarlo en un móvil de verdad con latencia real; el mismo camino para otras plataformas (cintas, corrientes de aire).

## 2026-12-10 15:20 · musica · Reproductor de música: un altavoz del mundo toca una pista OGG o MP3 y quien está cerca la oye · hecho
- Qué: un altavoz del mundo toca una pista de música (`.ogg` o `.mp3` del propio mundo); quien está a su alcance la oye por el canal «Música» y ve su nombre y título; un altavoz «de ambiente» suena en todo el mundo. Quien llega tarde empieza donde van los demás; quien dirige o manda puede poner y parar la música para todos, y cada persona puede silenciarla solo para sí. Interruptor «Música» en Entorno; sin `entorno/altavoces.json` la pieza está apagada y no cuesta nada. Un agente lee la ficha «Altavoz · suena «pista»» y tiene los verbos `poner música` y `parar música`. No se añade ninguna música al motor.
- Cómo: `features/musica/` (declaración, servidor, página) y el trozo perezoso `apps/plaza/musica.ts` (un `<audio>` por altavoz al grafo de audio, canal `musica`; pausa con la pestaña oculta). Lo decide el servidor: guarda desde qué tic empezó el segundo 0 (o en qué milisegundo se paró) y cada página calcula el segundo con el reloj del servidor. La huella de la simulación no cambia.
- Números: `test/musica.test.ts` (11 pruebas) y la pierna `tools/e2e-piernas/musica.mjs`. Límites nuevos en `limits.json` (16 altavoces por mundo y 8 MB por pista, ambos estimados).

## 2026-12-10 15:30 · junta · Plataformas sin retraso, música y cambio de aspecto en la junta de QA, con sus misiones · hecho
- Qué: se juntan PZ1B (despegue de la plataforma sin esperar a la red), PZ2 (reproductor de música) y PZ3 (cambiar de aspecto) en la junta de QA. Misiones nuevas: `aspecto-cambiar` (juez de plataformas, que pasa a llamarse «plataformas y aspecto»; se marca sola con `aspecto.viste`) y `musica-altavoz` (un noveno juez, `qa-juez-musica`, junto al altavoz de la plantilla; se marca sola al estar dentro del radio de un altavoz que suena). `trampolin-saltar` dice ahora lo que se ve: despegue al instante y sin tirón al caer. El tope del paquete del puente (223 000 B) entra en `limits.json` y en la ficha técnica; los límites de aspecto, en la ficha.
- Números: test/qa-auto.test.ts, test/qa-aventura.test.ts, test/limites-codigo.test.ts.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `efx1210/junta`.
- Siguiente: probarlas en el Campo de pruebas con el motor reconstruido.

## 2026-12-10 15:40 · aspecto · Cambiar de aspecto en plena partida · hecho
- Qué: una persona cambia cómo se ve mientras juega: desde un armario (E y elegir de una lista HTML con teclado), entrando en una zona de disfraz (lo lleva dentro, o unos segundos) o por orden de quien dirige; y la acción de cable `da_aspecto` viste a quien la causó. Decide el servidor y lo ve todo el que esté a menos de 40 m; solo se aceptan avatares que el mundo ya lista (pasan la misma prueba de licencia de `features/avatar`); lo temporal devuelve su propio avatar. Interruptor «Cambiar de aspecto» en Entorno, apagado por defecto (sin `aspectos.json` no hay estado ni coste ni cambia la huella).
- Cómo: `features/aspecto/` (declaración, servidor, cliente), `features/avatar/server.ts` (`viste`/`desviste`: la elección propia se guarda y vuelve), `packages/render/src/avatares.ts` (el cuerpo viejo se queda hasta que el modelo nuevo está listo: sin tirón), el destello del viaje (EFX3) como transición, `apps/plaza/aspecto-menu.ts` (menú, carga perezosa). QA range: `entorno/aspectos.json` con un armario y dos zonas.
- Números: `test/aspecto.test.ts` (12 pruebas), tramo `tools/e2e-piernas/aspecto.mjs` (dos pestañas); límites `aspecto_*_max` en `limits.json`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `efx1210/pz3`.
- Siguiente: probarlo en el Campo de pruebas con el motor reconstruido (misión «Cambia de aspecto»).

## 2026-12-10 20:20 · qa · Misiones de QA de las trece historias de la tanda qa-1210: 25 pruebas nuevas y cuatro jueces nuevos · hecho
- Qué: la lista de QA del Campo de pruebas gana la prueba de cada historia que el probador pidió esta mañana: naturaleza asentada, dorso de carteles y pantallas, figuras redondas y muñecos, aspecto del impulso (y con menos movimiento), postura al andar y sentado, trepar con el cuerpo, lo guardado al editar, editar sin barras laterales, botón de Entorno, varias ventanas a la vez, barra de acciones por huecos (ver, bolsa, tecla, recarga, móvil), página de acciones del libro y lanzar (con teclado y con gafas). Cuatro jueces nuevos (vista, cuerpo, acciones, edición) porque una persona guarda como mucho 16 entradas de diálogo; los muñecos se suman al juez de efectos y las telas ya iban con el de pantallas.
- Cómo: entradas nuevas en `packages/server/src/qa-pruebas.json` (veredicto de la persona; solo «editar-anclado» se marca también sola, porque el servidor ve el giro o la escala de una cosa anclada con el evento `objetos.hizo`: detector nuevo en `packages/server/src/qa-auto.ts`, con su prueba en `test/qa-auto.test.ts`), sus puestos en `plantillas/qa-range/aventura/qa-puestos.json` (junto al contenido de cada prueba) y `docs/extender/modo-qa.md`. Los tests de `qa-aventura` y `qa-auto` cuentan ahora trece jueces.
- Formato: ninguno; solo datos de QA.

## 2026-12-10 20:52 · qa · Cuatro jueces del Campo de pruebas no cargaban: su giro pasaba de 180° · hecho
- Qué: al arrancar un mundo nuevo del QA Range, los jueces de pantallas, gafas, plataformas y música no aparecían (y sus aventuras tampoco): `qa-puestos.json` los giraba 270° y 220°, y el formato de persona solo admite de -180 a 180. Ahora el giro del puesto se lleva a ese rango (270° = -90°, la misma mirada) y los trece jueces cargan: 15 personas y 14 aventuras en un mundo nuevo.
- Cómo: `giroDePnj` en `packages/server/src/qa-aventura.ts`; un test nuevo en `test/qa-aventura.test.ts` carga los puestos de la plantilla con el formato real (falla sin el arreglo, con los cuatro nombres).
- Formato: ninguno; los ficheros de puestos no cambian.

## 2026-12-10 21:30 · qa · La ventana de Entorno con dedo: botones e interruptores otra vez de 44 px · hecho
- Qué: al sacar el Entorno del cajón de construir a su propia ventana, sus botones e interruptores dejaron de heredar las reglas táctiles de ese cajón (`#panel-construir button`): con un móvil (o un puntero táctil) medían 30 px de alto en vez de los 44 px que pide un dedo. La ventana pide ahora los mismos tamaños (botones e interruptores de 44 px, campos de 40 px); con ratón y pantalla ancha no cambia nada. Lo midió la pierna `funciones-interruptores` (interruptores de 52×30 px en el móvil).
- Cómo: cinco líneas al final de `apps/plaza/entorno-ventana.css` (la ventana se carga bajo demanda, no entra en la primera carga).
- Ojo: en un móvil la ventana todavía no tiene botón para abrirla (el botón y la sección del menú son solo de ordenador, decisión de EDI1); estas reglas valen cuando se abre desde un aparato táctil ancho o por código. Queda como duda abierta en el informe de la junta.
- Formato: ninguno.

## 2026-12-10 21:51 · accesibilidad · El tamaño de texto al 200 % llega también a los paneles que la junta añadió después, al chat del móvil y ya no pisa pestañas ni filas · hecho
- Qué: la rama `ola/reap` junta en la junta las historias terminadas que se quedaron fuera por conflictos (tamaño de texto hasta el 200 % y botones de 44 px: `ola/v11a`, `ola/v11b`, `ola/v11c`; pruebas de navegador `ola/leg8c` y `ola/leg8d`). Los paneles que la junta había cambiado o creado desde entonces (bolsa, selector de avatar, ajustes, ficha, gente, libro, cercanos, marco de la casa, resultados de clase, música, sucesos, espacios, ver-ia y la barra de colocar) seguían con tamaños de letra fijos en píxeles: ahora multiplican por `--escala-texto`, igual que el resto, y el rótulo y la altura de línea en píxeles también, para que las líneas no se pisen. El diálogo de ajustes ensancha la lista de categorías y deja que el pie pase a dos líneas al crecer el texto, para que no se corte ningún nombre ni se pisen la versión y los botones. Las reglas propias del móvil (`movil.css`) fijaban el tamaño de letra del chat, la hoja de mensajes, el diálogo con personajes, los avisos y las pestañas del panel de mapa: ahora también crecen con el texto. Al crecer, tres paneles pisaban su propio texto y se arreglaron: las pestañas de la bolsa pasan a una segunda fila (antes «Equipo», «Semillas» y «Pesca» se escribían unas sobre otras), la columna de rótulos de la ficha del personaje se ensancha y la leyenda «Equipo 0 de 4» bajo la figura gana altura (antes «Llevas contigo» quedaba debajo de su valor y la leyenda salía cortada), y las pestañas de gente parten el texto en dos líneas en lugar de cortarlo con puntos suspensivos.
- Cómo: con el texto al 100 % todo queda idéntico a la base (se midió la geometría del diálogo de ajustes en ambos árboles: mismas cajas al píxel). Se dejan fijos a propósito los marcos del HUD de juego (ficha del personaje, barra de habilidades, teclas de acción), el mando táctil de impulso, el medidor de desarrollo, las páginas sueltas, la insignia de mensajes sin leer (un círculo de 18 px), el menú «más» del móvil (columnas fijas de 80 px) y el seguimiento de misión del móvil (caja de dos líneas): tienen una caja de tamaño fijo y crecerían fuera de ella.
- Números: 20 ficheros, 155 líneas más 27 de la bolsa y el selector de avatar (commit anterior), 13 reglas del móvil y 6 líneas más para pestañas y filas (bolsa, ficha, gente); con el texto al 100 % la geometría medida de esos tres paneles (y del libro) es idéntica a la de antes, caja a caja; la pierna `texto-200` (390x844 y 1280x720, a 100 y 200 %) pasa en verde.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch.
- Siguiente: escalar también los marcos del HUD de juego y el menú «más» del móvil dándoles espacio para crecer; que la fila del chat del móvil pase a dos líneas cuando el texto es grande (al 200 % el campo de escribir queda de unos 90 px).

## 2026-12-10 22:05 · qa · Arrastrar con el dedo desde el Libro: los huecos reales de la barra no llevaban las marcas que ese gesto lee · hecho
- Qué: el Libro (página «Acciones») busca el hueco bajo el dedo por las marcas `data-barra-fila` / `data-barra-hueco`; la barra de huecos nueva marcaba sus huecos como `data-fila` / `data-hueco`, así que un dedo justo encima de un hueco real recibía «Suéltala sobre un hueco de la barra». Cada hueco lleva ahora las dos marcas más. Con ratón el arrastre ya funcionaba (medido en la junta: «Impulso» suelto sobre el hueco 7 queda guardado en el hueco 7).
- Cómo: una línea en `apps/plaza/barra-huecos.ts`; un test nuevo en `test/libro-acciones.test.ts` (rojo sin la línea, verde con ella) y la pierna `libro-acciones` comprueba además las marcas del hueco real y el arrastre con ratón sobre un hueco real.
- Ojo: en una pantalla táctil el Libro es una hoja que tapa toda la pantalla (también la barra), así que el dedo todavía no puede soltar sobre un hueco real desde el Libro; queda como duda abierta en el informe de la junta. Sin arrastrar, el Libro tiene sus botones de hueco y funciona igual.
- Formato: ninguno.

## 2026-12-10 22:39 · gestos · Aplaudir y sentarse en el suelo de verdad, con tres clips propios hechos a mano · hecho
- Qué: la rueda no tenía aplauso (ninguna biblioteca libre trae uno) y su «Sentarse» usaba el clip de una silla: el cuerpo quedaba a la altura de un asiento, con entre 20 y 33 cm de aire bajo los muslos y la pelvis, y solo la regla de los pies lo bajaba, así que en el suelo parecía un dibujo. Ahora `tools/vrma/hacer-a-mano.mjs` escribe tres clips propios (CC0, sin captura, sin dependencias nuevas): `aplaudir` (los brazos suben, las palmas se juntan cuatro veces, bajan; 1,6 s, una vez), `sentarse-suelo` (de pie, en cuclillas, piernas cruzadas en el suelo; 1,5 s) y `sentado-suelo` (la pose mantenida con una respiración lenta; 3 s en bucle). «Aplaudir» entra en Reacciones (modo `una`, mismo tope que los demás, en silencio: el catálogo de sonidos no tiene nada que suene a manos) y «Encajar» pasa a Combate para que ningún anillo pase de ocho. «Sentarse» pasa a ser una postura `suelo` (apoya el punto más bajo de la malla). El asiento de un mundo (`features/asiento`) conserva su pose de silla (`SENTADO_EN_ASIENTO`), que no está en la rueda ni la acepta `hacer`.
- Números (`node tools/medir-poses.ts --moves sentarse`, sin GPU, cm sobre el suelo una vez asentado, Nomad / Skelly / Polybot / Astrodisco): punto más bajo del cuerpo +0,5 en los cuatro (límite −1…+3); lo más bajo que lleva el muslo (donde se apoya un cuerpo sentado, `asiento_cm`, nuevo) 0,5 / 2,6 / 3,3 / 0,5 (límite −1…+5), antes 20,5 / 30,4 / 22,1 / 29,2 con el clip de silla; lo más bajo de la zona de la pelvis (los vértices que mueve el hueso de la cadera) 12,0 / 8,7 / 12,1 / 9,3, antes 30,7 / 31,7 / 22,6 / 33,4. Lo más hondo que se hunde al bajar: 2,6 cm. Aplauso, en una pestaña real con Nomad: las manos (huesos de la mano) se juntan y se separan (el contador de la pierna cuenta 3 palmadas; el clip trae 4) y la distancia mínima entre muñecas es 6,8 cm; medido solo con huesos, sin pantalla, 0,2 / 0,1 / 2,1 cm en Skelly / Polybot / Astrodisco (no es IK: según las proporciones del brazo las manos paran antes de tocarse o se cruzan un poco). Clips: 22 064 / 24 508 / 20 144 B, se bajan al usarlos. Primera carga, brotli 11: 642 567 → 642 852 B (+285 B: sobre todo las tres entradas del catálogo de animaciones). `test/clips-a-mano.test.ts` (5 pruebas: ficheros = tablas, VRMA válidos, palmas, sentada, fila de la rueda) y `test/sentarse-suelo.test.ts` (4 avatares); pierna `tools/e2e-piernas/gestos-a-mano.mjs`.
- Pendiente: sin sonido de palmada; los nombres de la rueda siguen solo en castellano; cómo se ven las manos del aplauso en Skelly, Polybot y Astrodisco solo está medido con huesos, no visto en pantalla.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/ges2`.
- Siguiente: un sonido corto de palmada en el catálogo de sonidos (CC0) para que «Aplaudir» suene; aplauso con IK de manos para que las palmas se toquen igual en cualquier avatar.

## 2026-12-10 23:00 · vr · Gafas: gestos, impulso, subir y bajar volando e «Ir» sin quitárselas · hecho
- Qué: las gafas ganan gestos desde la muñeca, «Ir» en lo cercano, impulso y subir y bajar volando.
- Números: todo el esquema de mandos de las gafas es una tabla pura (`MANDOS_VR`) con su página `docs/extender/vr-mandos.md`; pruebas en `test/vr-mandos.test.ts` y `test/vr-gestos.test.ts`; tramo `tools/e2e-piernas/vr-mandos.mjs` con gafas emuladas; el código de las gafas sigue en trozos perezosos (primera carga +277 B solo de código, tope 650 kB).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/vra1`.
- Siguiente: probarlo con unas gafas de verdad (misión de QA `vr-gesto`, `vr-impulso`, `vr-volar`, `vr-ir`); decidir si «Gestos» sube a la primera fila de «Gente».

## 2026-12-10 23:50 · puertas, cogibles, botones · Pruebas directas del contrato del servidor · hecho
- Qué: tres ficheros de prueba nuevos, `test/puertas.test.ts`, `test/cogibles.test.ts` y `test/botones.test.ts`, que ejercitan las reglas de cada función en el servidor: lectura de las líneas del mundo con su motivo de descarte, alcance, rechazos con su razón (lejos, id desconocido, doble coger, soltar sin llevar nada), cierre solo de la puerta, luz del botón, quién oye cada evento y la señal solo del servidor entre botón y puerta.
- Números: 12 pruebas de puertas, 16 de cogibles y 11 de botones, todas en verde; ningún código del motor cambia.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo pruebas). Commit: rama `ola/ft1`.
- Siguiente: una línea de puerta sin `id` se acaba llamando «undefined» (se lee como texto); queda anotado, sin tocar el motor.

## 2026-12-11 01:40 · subtitulos · El aviso de «alguien lee tus subtítulos» sale en castellano y en inglés · hecho
- Qué: el aviso al que habla estaba solo en inglés; ahora el texto de origen es castellano («Alguien cerca lee subtítulos de tu voz.») y su inglés vive en la tabla de avisos, como los demás. La insignia CC y la etiqueta del registro ya tenían los dos idiomas. El mensaje de red sigue llevando solo la cuenta.
- Números: `test/subtitulos-aviso.test.ts` (9 pruebas, 2 nuevas); `test/avisos-en.test.ts` verde; la huella de la simulación no cambia (7e630965).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (solo texto; el ajuste sigue apagado por defecto). Commit: rama `ola/v13c`.
- Siguiente: nada pendiente en esta pieza.

## 2026-12-11 02:10 · docs · Cinco páginas de «extender» que faltaban: puertas, botones, cogibles, llamar, despertar · hecho
- Qué: `docs/extender/{puertas,botones,cogibles,llamar,despertar}.md` (inglés, con el ejemplo de mundo copiado de las pruebas o del fichero real), cinco líneas en `docs/EXTENDER.md` y `docs/FUNCIONES.md` regenerado: esas cinco filas ya apuntan a su página. Sin cambios de código.
- Números: 20 piezas sin página antes; quedan 15 (las otras entregas las cierran).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/doc3`.
- Siguiente: DOC4, el siguiente trozo de piezas sin página.

## 2026-12-11 02:27 · avatares · Clips automáticos: caída, aterrizaje duro, derribado, coger y volar · hecho
- Qué: los avatares ponen solos el clip que toca, en todas las pantallas que los ven: un bucle de caída tras 0,35 s cayendo (nunca en un salto normal ni en el giro de un segundo salto), un aterrizaje duro desde unos 4 m, la pose tumbada mientras el servidor los da por derribados, el clip «coger» cuando el servidor confirma que cogieron algo (antes era un saltito) y el flotar mientras vuelas. Una política pura (`avatares-auto.ts`, con pruebas) lo decide; los dos clips nuevos (CC0, bibliotecas UAL1 y UAL2) se bajan solo la primera vez que hacen falta. En la plantilla del QA Range se vuela ahora con /volar (`vuelo: todos`), para ver el flotar sin jetpack.
- Números: primera carga 642,0 kB en brotli (antes 642,6 kB: la página lee ahora `catalogo-pagina.json`, el gemelo delgado del catálogo, y eso paga los ganchos); `aterrizar.vrma` 78 kB y `caer.vrma` 89 kB, fuera de la primera carga; nada nuevo en el cable ni en la simulación (huella `7e630965`); pruebas en `test/avatares-auto.test.ts`, `test/avatares-auto-pagina.test.ts` y `test/catalogo-pagina.test.ts`; piernas `avatares-auto-vrm.mjs` y `avatares-auto.mjs`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/ani1`.
- Siguiente: el vuelo de los demás solo se ve por la altura (mandar la bandera de todos sería un cambio de formato); el derribado aún no se puede probar en el mundo de QA (la pieza está apagada y los muñecos no pegan: falta un `derribado.json` y una criatura que golpee; la pierna del navegador sí lo prueba entero en un mundo suyo, con un guardián que tumba de verdad); probar el coger en el mundo de QA con otra persona; ver si el flotar pide un clip propio para cuando te mueves volando.

## 2026-12-11 03:10 · capsulas · Cápsulas: una caja de actividades que se despliegan donde las lanzas y se pliegan al recogerlas · hecho
- Qué: cada persona lleva una caja con cápsulas y cada cápsula guarda una actividad entera (hoy un estanque de pesca y una diana de dardos). Pulsas una en «Cápsulas» (arriba a la izquierda, también con teclado) y se despliega 5 m delante de ti, en el suelo, con un arco y una nube blanca; la recoges y vuelve a ser cápsula. El servidor elige el sitio y dice que no, con el motivo y cómo arreglarlo, si hay agua, el suelo está inclinado o fuera del mundo, hay alguien encima, otra actividad u objeto demasiado cerca, ya tienes una fuera, lanzaste hace menos de 2 s o el mundo ya tiene 32. Se pliega también al irse su dueña o dueño y al apagar las cápsulas, la pesca o los dardos. Un agente usa `lanzar {tipo}` y `recoger` y ve cada cápsula como una cosa del mundo con su ficha. Interruptor «Cápsulas» en Entorno (quien dirige o manda); sin `entorno/capsulas.json` la pieza está apagada y no cuesta nada. El mundo QA la lleva encendida.
- Cómo: `features/capsulas/` (servidor, declaración, textos, y la caja y el arco puros). La actividad la despliega la pieza dueña por un gancho nuevo (`Kit`: desplegar, plegar, existe, disponible, ocupada) que `features/mundo.ts` registra desde la pesca y los dardos; el kit es un sitio temporal (`cap-…`, `features/colocar.ts:esDeCapsula`) que no se guarda ni cuenta para el tope de sitios, y las reglas de sitio son las del verbo `colocar` (una sola matemática). En la página la primera carga solo lleva dos líneas de `main.ts`; la fila de Entorno y su puerta viven en `apps/plaza/capsulas-fila.ts` y el panel, el arco y la nube en `apps/plaza/capsulas.ts`, trozos que se cargan tarde (un mundo con la pieza apagada no pide el segundo). Lo que decide el servidor no usa `Math.random` ni reloj; con movimiento reducido hay un fundido corto y no hay arco.
- Números: `test/capsulas.test.ts` y `test/capsulas-pagina.test.ts`; la huella de la simulación no cambia (la pieza no toca la simulación ni el formato); límite nuevo en `limits.json` (32 cápsulas por mundo). La pierna `tools/e2e-piernas/capsulas.mjs` lanza un estanque en un navegador real, lo ve aparecer y lo pliega.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: rama `ola/cap1`.
- Siguiente: la cápsula de jetpack (hace falta una llamada sencilla de «dar y equipar» en el inventario), la caja en la mochila y la barra de huecos, y la física de lanzamiento compartida con los objetos que se sostienen.

## 2026-12-11 03:40 · docs · Cinco páginas de «extender» más: báculo, bienes, burbuja, burbujas, ancestros · hecho
- Qué: `docs/extender/{baculo,bienes,burbuja,burbujas,ancestros}.md` (inglés; burbuja y burbujas dicen en qué se distinguen), cinco líneas en `docs/EXTENDER.md` y `docs/FUNCIONES.md` regenerado: esas cinco filas ya apuntan a su página. Sin cambios de código.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/doc4` (sobre `ola/doc3`).
- Siguiente: las piezas que aún no tienen página.

## 2026-12-11 04:27 · qa · Misiones de QA de las historias de la noche (gestos a mano, gafas, animaciones, cápsulas, texto al 200 %) y el guardián de «derribado» · hecho
- Qué: la lista de QA del Campo de pruebas gana 19 pruebas: aplaudir y sentarse en el suelo, gesto/impulso/volar/ir con las gafas, caída/flotar/coger/derribado, las cápsulas (lanzar, usar, el «no», recoger) y el texto al 200 % (menús, ajustes, móvil, vuelta a lo normal). La plantilla del Campo de pruebas lleva un guardián solitario a 58 m de la llegada y su `derribado.json` (ocho segundos, nada se pierde) para poder probar el derribo a propósito.
- Cómo: entradas nuevas en `packages/server/src/qa-pruebas.json` (al final de la fila de su juez), `plantillas/qa-range/entorno/lucha.json` y `derribado.json` (generados por `tools/plantilla-qa-range.mjs`), con su prueba en `test/qa-misiones-nj2.test.ts`.
- Formato: ninguno; solo datos de QA.

## 2026-12-11 04:30 · vuelo, franjas, elementos, web · Pruebas directas del contrato del servidor · hecho
- Qué: cuatro ficheros de prueba nuevos, `test/vuelo-contrato.test.ts`, `test/franjas-contrato.test.ts`, `test/elementos-contrato.test.ts` y `test/web-contrato.test.ts`, con solo los casos que faltaban: peticiones que ya son el estado actual, límites de ritmo, rechazos con su razón sin cambiar nada, quién oye cada evento, límites de la zona, ids que no se reutilizan, y lo que sobrevive a un reinicio.
- Números: 10 pruebas de vuelo, 8 de franjas, 9 de elementos (más 1 `todo`) y 11 de web, todas en verde; ningún código del motor cambia.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo pruebas). Commit: rama `ola/ft2`.
- Siguiente: un `cambiar` de elemento que no manda `nombre` lo deja en el nombre de su tipo (el cable lo lee como vacío); queda como prueba `todo`, sin tocar el motor.

## 2026-12-11 05:40 · tests · Contrato del servidor de gestos, interruptor y asiento · hecho
- Qué: tests directos sin navegador. `gestos` (oye quien está a menos de 30 m y quien lo pide; «parar»; lista cerrada; quién lo hace sale de la conexión; ritmo). `interruptor.ts` (quién puede, cambios al fichero sin pisar uno roto, `permiso` solo a esa persona, forma común de `encender`/`permiso`). `asiento`: `activa` no booleano y levantar a otro sin permiso no cambian nada.
- Números: 6 + 5 + 1 tests nuevos; sin cambios de código del motor ni de huella.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/ft3`.
- Siguiente: burbuja/burbujas ya tenían contrato cubierto; revisar si otras piezas con interruptor entran en la tabla común.

## 2026-12-11 11:07 · lanzador · Plataformas de impulso: empuje de lado además del salto · hecho
- Qué: las plataformas de `entorno/trampolines.json` aceptan `empuje` (m/s, 0–20) y una dirección `dx`, `dz`: pisarlas empuja de lado (con `altura` 0 es un impulso plano; con altura, salta y avanza). Mismo interruptor de Entorno; sin gesto, también en móvil y VR.
- Cambio: la tabla de plataformas de la simulación pasa a 7 enteros por plataforma (`PAD_STRIDE`); la dirección se normaliza con enteros (sin trigonometría) y el empuje usa el mismo impulso que la orden `empujar`. Evento nuevo `impulsado`, ficha con empuje y dirección, fila `trampolin_empuje_max_m_s` en `limits.json`, misión de QA `lanzador-empuje` con dos losas en el Campo de pruebas. La huella de un mundo sin plataformas, o con plataformas sin `empuje`, no cambia.
- Siguiente: medir el empuje en un móvil real y en gafas.

## 2026-12-11 11:14 · consola-ia · La consola de la IA aparece al entrar en su burbuja · hecho
- Qué: al entrar en la burbuja de una IA aparece una barra baja que no tapa el juego, con su nombre, una luz de lo que hace (dormida, pensando, atenta), el modelo con el que piensa y las tres últimas vueltas de la conversación; «Escribir» abre la caja de «Hablar con ella» (Enter mientras estás dentro; Mayús+Enter sigue siendo el chat) y «Cerrar» la esconde. Se va al salir. El puente dice el modelo con `--modelo` (o `AGENTE_MODELO`); sin él se ve el tamaño de siempre. Va en su propio trozo, que solo se descarga al entrar en la primera burbuja.
- Números: cambio de formato aditivo: la ficha pública `ia` pasa de la versión 5 a la 6 (un campo de texto `modelo` al final, ≤ 48 bytes, y un intent `modelo`); la huella de simulación `7e630965` no se mueve. Acción nueva del Keymap `ia-escribir` (sin tecla por defecto; R y L siguen libres para las historias de voz). Pruebas: `test/consola-ia.test.ts` (7), 2 más en `test/ia-publica.test.ts`, 1 más en `test/puente-llamadas.test.ts`, pierna e2e `tools/e2e-piernas/consola-ia.mjs` (escritorio y móvil).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ia/consola-burbuja`, historia 1 de 7.
- Siguiente: historia 2 (escuchar con X), después grabar con R y el puente `--oido-cmd`.

## 2026-12-11 12:04 · consola-ia · Grabar un mensaje de voz para la IA de la burbuja (R) · hecho
- Qué: dentro de la burbuja de una IA, R graba y R de nuevo para y envía (Esc cancela; máximo 20 s). El clip llega solo a la IA de esa burbuja: el servidor lo da a su conexión y a ninguna otra, no lo guarda, y solo lo acepta de quien está dentro. La primera vez la consola pide un sí (aviso provisional, a revisar con abogados); el micrófono se abre solo mientras graba. El puente de la IA lo pasa a texto con un oído que pone quien lo construye (`oido`); sin él contesta «todavía no tiene oído». Lo entendido llega al cerebro como una llamada «con su voz».
- Números: cambio de formato aditivo: mensaje nuevo `VOZ_IA` (tipo 18); la huella de simulación `7e630965` no se mueve. Acción nueva del Keymap `ia-grabar` (R). Sin cifras nuevas en `limits.json` (sin tope de ritmo en local; tope de 20 s por clip). Peso de la primera carga: 627 830 → 628 477 B br (+0,65 kB; margen 21,5 kB br). Pruebas: `test/voz-ia.test.ts` (17), pierna e2e `tools/e2e-piernas/consola-ia-grabar.mjs`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ia/consola-burbuja`, historia 3 de 7.
- Siguiente: historia 4 (el lanzador del puente con `--oido-cmd`), después la conversación manos libres.

## 2026-12-11 12:42 · consola-ia · Conversar con la IA sin manos y cortarla cuando habla · hecho
- Qué: dentro de la burbuja de una IA, «Conversación» abre el micrófono y habla por turnos: hablas, callas, tu turno se envía a la IA como un mensaje de voz, ella contesta y, cuando acaba su voz, el micrófono te vuelve a escuchar. Mientras ella piensa o habla el micrófono no graba. La consola dice en qué punto está (escuchando, te oigo, enviando, pensando, habla, en silencio) y lo anuncia. Se apaga sola al salir de la burbuja, a los 5 minutos sin hablar, si se pierde el micrófono, si activas V o si escribes. Esc cancela el turno y, después, la conversación. «Cortar» hace que la IA deje de hablar ya, aquí y en su puente, y su cerebro se entera de que le cortaron. Ni la conversación ni «Cortar» llevan tecla por defecto: se eligen en Ajustes › Controles.
- Números: cambio de formato aditivo: mensaje nuevo `CORTAR_IA` (tipo 19, 4 bytes, no se guarda); la huella de simulación `7e630965` no se mueve. Acciones nuevas del Keymap `ia-conversar` e `ia-cortar` (sin tecla). Sin cifras nuevas en `limits.json`. Peso de la primera carga: 628 477 → 628 504 B br (+27 B; margen 21,5 kB br). Pruebas: `test/consola-ia-conversar.test.ts` (9), 9 más en `test/voz-ia.test.ts` (el mensaje, el servidor, el oído de la página, el buzón y el puente), pierna e2e `tools/e2e-piernas/consola-ia-conversacion.mjs`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ia/consola-burbuja`, historia 5 de 7.
- Siguiente: historia 4 (el lanzador del puente con `--oido-cmd`), después móvil y VR.

## 2026-12-11 12:15 · consola-ia · el puente da oído a la IA: `--oido-cmd` · hecho
- Qué: el puente MCP acepta `--oido-cmd "<comando>"` (o `AGENTE_OIDO_CMD`), el gemelo de `--voz-cmd`: un programa del dueño que lee un clip de voz por stdin (PCM s16le 16 kHz mono) y escribe el texto por stdout. El texto se deja en una línea llana de ≤ 190 bytes (sin etiquetas ni «/» inicial); clip vacío o en silencio → «no he oído nada» sin arrancar el programa; fallos, cuelgues (30 s) y salidas desbocadas vuelven como un error que dice qué cambiar. El audio no va en la línea de comandos ni en el log (que dice dónde está el oído, nunca qué se oyó; si el oído falla, el log del puente dice por qué, sin el audio ni las palabras) y se descarta al transcribir. `PuenteMundo` gana la opción `oido` y `transcribir(pcm)`. Ejemplo listo: `tools/oido-whisper.py` (faster-whisper, modelo `small`, CPU); la dependencia Python no entra en el repositorio. Receta y licencias (todo MIT/BSD/Apache) en `docs/extender/oido-de-una-ia.md`.
- Números: sin cambio de formato ni de huella (`7e630965`). Prueba nueva `test/oido-cmd.test.ts` (6). Medido de punta a punta con voz de Piper y `small` en CPU: frase de 3,6 s en 4,5–4,7 s. Peso de página sin cambio (solo puente).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ia/consola-oido`, historia 4 de 7.
- Siguiente: el modo conversación (historia 5). Integración A: el clip de la consola (historia 3) y `--oido-cmd` pasan por el mismo camino (`oirClip`); el motivo de un fallo del oído va al log del puente, no a la persona.

## 2026-12-11 12:25 · consola-ia · La consola de la IA tiene su misión en el mundo de QA · hecho
- Qué: la lista de QA del motor trae un juez nuevo, «Juez de QA: consola de la IA»: entrar en la burbuja de una IA, escribirle, oír otra vez su última respuesta (L), grabar con R y ver «Te ha entendido: …» (despierto desde la integración de las historias 3 y 4), cambiar la tecla en Ajustes › Controles y salir; cada paso se contesta con Pasa / A medias / No pasa y llega al diario de la sesión de QA. El paso de la conversación está escrito y dormido: se despierta borrando un campo (`llegaCon`) cuando llegue su historia.
- Números: cambio de datos y de la lista de QA, sin tocar la simulación (huella `7e630965`) ni el formato. 7 pruebas nuevas en la lista (6 activas, 1 dormida), un juez más. Pruebas: `test/consola-ia-aventura.test.ts` (4) y la pierna `tools/e2e-piernas/consola-ia-aventura.mjs`, que recorre los pasos 1-4 y 7 con un juez real y una IA real (el de grabar lo salta: la grabación real con whisper es la pierna `consola-ia-oido-real`).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ia/consola-aventura`, historia 7 de 7.
- Siguiente: despertar `consola-conversacion` (historia 5) al integrarla; añadir las claves al taller.

## 2026-12-11 12:35 · consola-ia · La consola de la IA en el móvil y en la muñeca de VR · hecho
- Qué: la barra de la consola cabe en un móvil (botones de 48 px, sin tapar joystick, salto, acciones ni minimapa; un toque graba y otro envía) y en el visor la muñeca tiene un botón nuevo, solo dentro de una burbuja, que abre «Consola de la IA»: estado en una línea (nombre · luz · modelo), Escuchar, Grabar, Enviar y Cancelar. Escribir no está en VR (límite conocido; el sustituto es el mensaje de voz).
- Números: ver el informe de la historia 6 (pruebas, margen de peso).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ia/consola-xr`.
- Siguiente: historia 5 (Conversación y Cortar) añade sus dos botones al móvil y a la muñeca (marca `// INTEGRATION:`).

## 2026-12-11 14:10 · consola-ia · Integración B: conversación y cortar en el móvil y en la muñeca de VR, con whisper de verdad · hecho
- Qué: las historias 5 (conversación por turnos y cortar a la IA) y 6 (consola en el móvil y en la muñeca de VR) se juntan en una rama. «Conversación» y «Cortar» entran en la fila de botones del móvil (48 px, «Cortar» solo cuando hay algo que cortar, sin «Grabar» durante la conversación, sin teclas nombradas) y en el panel de la muñeca (filas nuevas; el botón del reloj va rojo con el micro abierto); la prueba `consola-conversacion` de la misión de QA se despierta (sin tecla por defecto: manda al botón o a Ajustes › Controles). Pierna nueva `consola-ia-conversacion-real`: dos turnos hablados con Piper y entendidos por whisper real, respuesta, corte a media voz y fin.
- Números: whisper `small` cargado por clip: 4,5–7,1 s de «enviando» a las palabras en la tira, por turno; cortar a los 1,9 s de 6,2 s. El tope del paquete del puente sube de 220 a 230 kB (222,7 kB: el corte añade ~2,7 kB). Primera carga: 744,3 kB gz · 628,9 kB br.
- Consumo: sin medir · Sonnet 5.5.

## 2026-12-11 14:45 · carga · El mundo carga igual en cada arranque; la barra de huecos solo lleva iconos · hecho
- Qué: el servidor hace en segundo plano la copia ligera de cada modelo y la manda en cuanto existe. Una página que leyó el manifiesto antes de que la copia estuviera recibía unos bytes cuyo sha256 no era ni el del manifiesto ni el de la url, y los rechazaba: en un mundo recién arrancado faltaban piezas distintas según cuánto hubieran avanzado las copias. Ahora la tienda de la página (`apps/plaza/manifiesto.ts`) vuelve a leer el manifiesto una vez cuando un fichero no cuadra y lo comprueba contra la respuesta de ahora; un byte cambiado de verdad se sigue rechazando. La barra de huecos (`apps/plaza/barra-huecos.ts`) pinta solo el icono de la casa en cada hueco; el nombre sigue en la ayuda emergente y en lo que lee un lector de pantalla. «Lanzar» tiene icono propio.
- Números: plantilla qa-range recién arrancada, sin cabeza, 3 arranques: antes 84 de 91 piezas (7 rechazadas por sha256), después 91 de 91 y 95 de 95 cargas del mundo. Prueba nueva en `test/manifiesto.test.ts` (copia hecha entre el manifiesto y la descarga: se acepta y el manifiesto se lee solo una vez más) y en `test/barra-huecos.test.ts`. Primera carga 649,1 kB br de 650.
- Consumo: sin medir · Opus.

## 2026-12-11 15:40 · arranque · The words of the features' declarations leave the first load · hecho
- Qué: the page build no longer carries what each feature says it does (`describe` of the piece, its state, its store, each verb and event): the build leaves «·» there and keeps the real words in their own lazy chunk (`virtual:describe-funciones`, plugin `tools/describe-diferido.mjs`). Nothing is lost: the server's catalog (what the Book of know-how and the agents read) still carries every word, the dev server and the CLI load the declarations untouched, and `__numinia.describirFuncion.de("<piece>")` / `.ids()` fetch the chunk once for whoever asks the page itself. A piece with settings keeps its own line (the settings menu shows it), and so does every setting's text. 603 of 610 texts leave the start bundle; 6 are not plain strings and stay.
- Números: first load, `npm run tamano` at the base `f349f6d9` (qa/junta-ola) vs this branch, brotli 11: 648 946 B → 613 753 B (−35 193 B, cap 650 000 B untouched); before drawing, 769 480 B → 727 021 B. Lazy chunk 128 502 B raw. Test `test/describe-diferido.test.ts` (8 tests, the last one builds the page) and the leg `tools/e2e-piernas/describe-diferido.mjs`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/describe-diferido`.
- Siguiente: the 6 texts that are not plain strings; the same cut for the other tables of prose in the start bundle (see the Arranque page of the taller).

## 2026-12-11 16:20 · arranque · The size gate warns near the cap, and a change that adds to the first load says so · hecho
- Qué: `npm run tamano` and `npm run gates` print a warning (never a failure) when less than 20 kB is left under the brotli cap of the first load; a change that adds more than 1 kB to it writes one line in its `.changeset/` fragment, `- Arranque: +X kB, motivo.` (documented in `.changeset/README.md` and `docs/EXTENDER.md`).
- Números: `test/tamano-aviso.test.ts` (2 tests). Arranque: +0 kB (tools and docs only). With this branch's base (`f349f6d9` plus this branch's own news line, 648 983 B brotli) the warning says «1,0 kB hasta el tope de 650,0 kB».
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/arranque-aviso`.
- Siguiente: nothing checks the line automatically; if a change forgets it, the warning is the reminder. `limits.json` and the technical sheet are untouched.

## 2026-12-11 17:20 · arranque · Six drawing pieces leave the first load and arrive with their first use · hecho
- Qué: the page no longer carries, before its first frame, the code of the beacons' special beam (`rayo.ts`), the web screens (`web.ts`), the Salón de los Ancestros (`ancestros.ts`), pictures/videos/sounds (`medios.ts`), the fusers of loaded models (`fundir.ts`, `fundir-quietos.ts`) and the dice's fall tables (`dados-caida.ts`, `dados-formas.ts`). Each arrives with its first use: a beacon shows as the plain column at once and takes the special beam when its chunk lands; a web screen, a wall, a hologram or a panel put while the chunk loads is kept and handed over; empty lists fetch nothing; a failed fetch is tried again with the next ask. Faces: `web-diferida.ts`, `ancestros-diferido.ts`; `medios-reproducir.ts` and `dados-tiene.ts` keep the two sync questions the page asks before. Left as they are: the builder's hands (`gizmo.ts`: every click picks through it; its arrows were already lazy) and the top-down picture (`cenital.ts`: the minimap reads its footprints on every change).
- Números: first load, `npm run tamano` at the base `99d099aa` (qa/junta-ola) vs this branch, brotli 11: 613 753 B → 595 380 B (−18 373 B, cap 650 000 B untouched). Test `test/dibujo-diferido.test.ts` (the last one builds the page and checks the six chunks are outside the start files), leg `tools/e2e-piernas/dibujo-diferido.mjs`, QA missions `rayo-diferido`, `web-diferida`, `salon-diferido`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/dibujo-diferido`.
- Siguiente: the buttons of the plaza (upload, wheel, recorder, voice, edit) and VR/AR, one by one, measured.

## 2026-12-11 18:25 · consola-ia · La botonera de E: Grabar (R), Escuchar (L) y Escribir · hecho
- Qué: la consola de la IA ya no sale sola al entrar en su burbuja: sale con E (o «Hablar con ella») como una cajita con tres botones grandes. Grabar (R) empieza con contador y la siguiente pulsación envía, Escuchar (L) repite su última respuesta, Escribir (lápiz) despliega el campo dentro de la caja. E otra vez, Esc o salir de la burbuja la esconden. Conversación y Cortar quedan tras «⋯». Escuchar vuelve a L y «lanzar» pasa a `;`.
- Números: sin cambio de formato; huella `7e630965` intacta. Misión del juez `qa-juez-consola` reescrita.
- Consumo: sin medir · Sonnet 5.5.

## 2026-12-11 22:33 · barra · Enfriamiento con barrido y número, foto del objeto y nombres claros en la barra · hecho
- Qué: un hueco de la barra cuya acción se recarga (el impulso) se oscurece, un barrido tipo reloj lo descubre y encima van los segundos que faltan; con «reducir movimiento» queda el oscurecido y el número. Un hueco con la mochila jetpack muestra su dibujo en vez de un icono genérico. Cada hueco dice con palabras llanas qué hace («Golpear a la criatura más cercana (pelea)»); «Recoger el sedal» ya no ocupa hueco por defecto en escritorio porque es la tecla E.
- Números: solo CSS y unas líneas de página, sin coste por fotograma en reposo; pruebas en test/barra-enfria.test.ts.
- Consumo: sin medir · claude-sonnet-5-5.

## 2026-12-11 22:34 · COG1 · Coges con un toque y con las dos manos · hecho
- Qué: «lo de coger los objetos se tarda demasiado… tú te acercas y recoges, le das y debería de cogerlo» y «tengo dos manos» (prueba en vivo del 11-12). `coger` ya no pide mantener 0,4 s: una pulsación de E (o el botón, o el verbo) lo coge; una segunda pulsación pegada (0,5 s) sobre lo mismo se ignora sin error. Dos manos, decidido por el servidor: una cosa lleva `manos: 1` (por defecto) o `manos: 2` (una caja grande); con `"manos": 2` arriba en `interacciones.json` una persona lleva dos cosas de una mano (la derecha primero, luego la izquierda) o una de dos manos. Si coges otra y no cabe, el servidor suelta a tus pies la más antigua y te da la nueva, con un solo aviso («X suelta A y coge B»). `soltar` suelta la última que cogiste; `lanzar` lanza la de la mano derecha. Todos ven la segunda cosa en la mano izquierda (`view.lleva(..., "izquierda")`). Sin esa llave el mundo sigue con una cosa por persona, como antes. Receta: `docs/extender/cogibles.md`.
- Números: 8 pruebas nuevas en `test/cogibles-manos.test.ts` (1+1, 2 manos, cambio, soltar/lanzar, doble pulsación, mundo de una mano, dibujo por mano); la de «mantener» de `test/mantener-pulsado.test.ts` ahora dice que coger no se mantiene. La huella de la simulación no cambia (7e630965). Plantilla QA: `manos: 2` y una «Big crate» de dos manos junto a las otras cosas.
- Consumo: sin medir · Sonnet 5.5.

## 2026-12-11 22:36 · movimiento · Voltereta: rodar unos 3 m por el suelo; y la ayuda del pie nombra el impulso · hecho
- Qué: el impulso (T) ya existía en todos los mundos pero la línea de ayuda del pie no lo nombraba: ahora dice «T: dash». Pieza nueva `voltereta` con interruptor (Entorno › «Voltereta» o `entorno/voltereta.json`, apagada por defecto, encendida en el mundo de QA): tecla X, acción de la barra, verbo de agente `voltereta`; el avatar juega el clip `rodar`.
- Cómo: sin tocar la simulación: el servidor empuja el cuerpo con el empuje que ya tenía (7,5 m/s → 3,0 m, 1,5 s de espera); la página solo dice el rumbo. Huella `7e630965` y formato sin cambios; con la pieza apagada, los mismos bytes.
- Números: ver el informe (primera carga antes → después).
- Consumo: n/d (subagente).
- Cambio: minor. Commit: branch `ola/dsh1`.
- Siguiente: botón táctil propio, predicción del empuje en la página (hoy llega con el eco del servidor), registrar «voltereta» en el icono del Libro.

## 2026-12-11 22:38 · cápsulas · Cápsulas lanzadas por el personaje, pestaña en la Bolsa, tecla y «Recoger todas» · hecho
- Qué: al lanzar, el personaje hace el gesto de lanzar y la cápsula sale de su espalda (se ve igual para quien esté cerca) hacia donde decide el servidor; la Bolsa tiene la pestaña «Cápsulas» (una fila por clase con cuántas hay fuera, «Lanzar», «Poner en la barra» y arrastrar a un hueco); cada clase es una acción de la barra (`capsula-estanque`, `capsula-diana`) que se lanza con la tecla de su hueco; y «Recoger todas» (verbo `recogerTodas`) devuelve a la caja solo las tuyas. `capsulas.json` admite `porPersona` (1 a 3, por defecto 1 = igual que antes); el mundo de QA lo pone a 3. Apagada no cambia nada y la huella de la simulación no cambia.
- Números: pruebas en test/capsulas.test.ts, test/capsulas-bolsa.test.ts y test/capsulas-pagina.test.ts; primera carga en el parte del informe.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/cap2`.
- Siguiente: clases nuevas de cápsula (bumper, coche, zona de lucha) y un vuelo en 3D de la cápsula en vez del arco dibujado sobre la pantalla.

## 2026-12-11 22:38 · libro-conjuros · Página «Conjuros» en el libro, «Tirar» y dos «levantar» distintos · hecho
- Qué: el libro (J) tiene una página nueva «Conjuros» junto a «Acciones» con las habilidades 1, 2 y 3 del combate (icono, línea corta, daño · enfriamiento · coste) que se arrastran a la barra como una acción, o se eligen con el número del hueco; la tecla del hueco la lanza y el enfriamiento oscurece el hueco. Las habilidades pasan a ser acciones (`habilidad-1…3`), la barra por defecto de un mundo con combate las trae en los huecos 1–3 y los tres botones sueltos bajo el marco del objetivo desaparecen (`sueltas` los devuelve). «Acciones» muestra «Tirar» (antes «Lanzar») y el «Levantarte» del asiento ya no comparte id con «Levantar a un compañero» (`levantarse` / `levantar`).
- Números: sin tocar la simulación (huella `7e630965`) ni el formato; la página va en el trozo perezoso del libro. Pruebas: `test/libro-conjuros.test.ts` (7), pierna `lucha` ampliada (página, hueco 3, tecla 3).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/con1`.
- Siguiente: la barrida de enfriamiento por habilidad (4 s, 8 s) y el número sobre el hueco son de la historia de la barra; una barra guardada antes no trae las habilidades: se arrastran desde «Conjuros».

## 2026-12-11 22:40 · avatares · Los avatares VRM mantienen la cabeza recta · hecho
- Qué: el bucle «brioso» (el paseo ligero) se grabó con la cabeza ladeada 8–9° hacia un lado y todos los avatares VRM la llevaban así al andar. Ahora, al vestir el bucle, se quita su ladeo medio de cabeza (cuello 60 %, cabeza 40 %) igual que ya se hacía con el cabeceo; el vaivén del paso se conserva. `tools/medir-postura.ts` mide también el ladeo.
- Números: ladeo medio de cabeza al andar de 8,1–8,9° a 0,6–0,9° en los cuatro avatares de la casa; quieto sigue en −0,6°. Prueba: test/cabeza-recta.test.ts.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/cab1`.
- Siguiente: ninguno; si el probador aún ve la cabeza ladeada en un avatar subido por una persona, medirlo con `tools/medir-postura.ts`.

## 2026-12-11 23:08 · sonido · Aplaudir suena (aplauso propio, CC0) y la QA marca sola cápsulas y derribado · hecho
- Qué: el gesto «Aplaudir» tiene sonido: `aplauso`, cuatro palmadas (tres variantes), hecho por `tools/aplauso-sintetizar.ts` desde ruido y un filtro paso banda, sin material de nadie (CC0, obra propia). Lo manda el servidor donde está quien aplaude, a quien esté a `OYE_M` (`features/sonido/server.ts`, línea `gestos.hecho`). El catálogo gana la fila (`tools/sonidos-catalogo.ts` conserva y mide estos ficheros). Además `qa-auto.ts` marca solo `capsulas-lanzar`, `capsulas-usar`, `capsulas-recoger` y `anim-derribado` con los eventos que ya existen (`capsulas.desplegada`, `pesca.lanzado` sobre un sitio `cap-…`, `capsulas.plegada` con motivo recoger, `derribado.cae`). `capsulas-no` queda a mano: `rechazado` no dice a quién.
- Números: `test/aplauso-sonido.test.ts` (5) y 2 pruebas nuevas en `test/qa-auto.test.ts`; catálogo de 107 a 110 variantes (+43,6 kB en disco, fuera del primer arranque: se sirven por sha256 al sonar).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (pieza nueva con fichero de sonido; ningún formato de cable ni la huella de la simulación cambian). Commit: rama `ola/pal1`.
- Siguiente: poner `"auto": true` en las cuatro pruebas de `qa-pruebas.json` y sacarlas de `AUTO_ADICIONALES`; un campo `quien` en `capsulas.rechazado` para marcar `capsulas-no`.

## 2026-12-11 23:10 · vuelo · Volar desde el móvil: botones Volar, Subir, Bajar y Aterrizar · hecho
- Qué: en el móvil, donde la persona puede volar (mundo con «vuelo» o jetpack puesto), junto al salto sale «Volar»; en el aire salen «Subir» y «Bajar» (mantener pulsado, como Espacio y Ctrl) y «Aterrizar». El servidor avisa a cada persona si puede volar (evento `permiso` de `vuelo`, nuevo `puedeVolar` en la API de las piezas del servidor) y los botones solo salen con permiso. Antes en el móvil no había forma de despegar ni de subir o bajar.
- Números: sin tocar la simulación (huella `7e630965`) ni el formato. Pruebas: `test/vuelo-toque.test.ts` (5) y la pierna lenta `tools/e2e-piernas/vuelo-movil.mjs` (despega, sube 2 m, baja y aterriza con toques reales en 390×844, 360×640 y 780×390; mundo sin vuelo: ningún botón).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/mov1`.
- Siguiente: probarlo en un móvil real; si hace falta, que Subir y Bajar sean un solo mando deslizante.

## 2026-12-11 23:11 · Elegir avatar antes de entrar (interruptor nuevo, apagado por defecto, encendido en el mundo de QA) · hecho
- Qué: una fila nueva del Entorno, «Elegir avatar al entrar» (`funciones.json` «elegir-avatar»; nace apagada, es la única que no nace encendida). Con ella encendida y sin elección guardada en este aparato para este mundo, tras la carga y antes del primer paso sale una tarjeta modal con los avatares del mundo (los mismos de «Tú» → «Cambiar avatar»), el que llevas preseleccionado y un botón «Entrar» (teclado, lector de pantalla, Esc = Entrar). La elección va por el mismo `avatar.elegir` y se recuerda por mundo en el aparato; en el armario hay un botón «Que me vuelva a preguntar al entrar». Se carga tarde (import dinámico); apagado no cuesta nada. La plantilla del mundo de QA lo trae encendido.
- Números: primera carga +867 B br (598.126 → 598.993); 4 tests nuevos y 4 ajustados (la lista de interruptores tiene siete); pierna de navegador `tools/e2e-elegir-avatar.mjs` 8 comprobaciones; sin cambios de huella ni de formato.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/ele1`.
- Siguiente: comprobar el selector en gafas (no sale en VR por diseño) y con un avatar .vrm del mundo.

## 2026-12-11 23:50 · jetpack · La mochila jetpack se VE puesta en el cuerpo · hecho
- Qué: la mochila (dos depósitos, caja y toberas) cuelga ahora del hueso del pecho del avatar VRM (detrás, girando e inclinándose con el cuerpo) en vez de flotar detrás de la cápsula; sin VRM sigue detrás de la cápsula. Geometría y materiales se construyen una vez y los comparten todas las personas; al quitarla desaparece del cuerpo. Mientras vuelas, las dos toberas muestran un resplandor fijo (sin parpadeo, así que sirve también con movimiento reducido; nada se dibuja ni se calcula de más en reposo). En primera persona tu propio cuerpo no se dibuja, así que la mochila no se pone delante de la cámara. Los demás la ven por el estado `w<entidad>` que ya existía (quien entra después ve quién la lleva).
- Números: `test/jetpack.test.ts` 12 pruebas (3 nuevas: geometría compartida y resplandor según la postura de vuelo, colgada del pecho y retirada al quitarla, quien entra tarde ve la mochila de otro). Huella de la simulación sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (pieza visible nueva en el cuerpo; sin formato nuevo).
- Siguiente: ajustar a ojo la posición en avatares con proporciones muy distintas.

## 2026-12-11 23:56 · barra · El golpe también se enfría en su hueco de la barra, como las habilidades · hecho
- Qué: el hueco de «Golpear» se oscurece y cuenta los segundos tras tu golpe confirmado por el servidor (0,6 s), igual que las habilidades 1–3, que ya lo hacían. Cuando el servidor no confirma (fuera de alcance) no se enfría nada.
- Números: sin cambios en el servidor ni en la simulación; solo el cliente de lucha guarda cuándo golpeaste; prueba nueva en test/lucha.test.ts.
- Consumo: sin medir · claude-sonnet-5-5.

## 2026-12-12 00:23 · capsulas · Los demás ven volar la cápsula, y lo que llevas en la mano sale en el fotograma de la suelta · hecho
- Qué: antes la cápsula que lanzaba otra persona solo se veía como un óvalo plano sobre la pantalla (o aparecía de golpe en su sitio). Ahora, cuando el servidor avisa de un lanzamiento cercano, la vista dibuja una cápsula pequeña que sale de la mano de quien lanza a los 370 ms (el fotograma de la suelta del clip `lanzar`) y vuela en el mundo el arco que el servidor ya había decidido, como mucho 0,6 s; la bocanada llega cuando aterriza. Son tres mallas como máximo, creadas la primera vez y reutilizadas; sin cápsula en vuelo no se hace nada por fotograma; con «menos movimiento» o en un visor no hay vuelo, solo el fundido donde cae. Lo que llevas en la mano: con el brazo en marcha el lanzamiento se envía a los 370 ms, no al pulsar, así que el objeto sale de la mano con el brazo para todos; el servidor decide igual que antes (solo cambia cuándo llega el mensaje).
- Números: el código de dibujo es un trozo aparte que se baja con el primer vuelo; primera carga sin cambio apreciable. `test/lanzado.test.ts` (3 pruebas; falla en la base) y la etapa `tools/e2e-piernas/lanzado.mjs` (dos páginas más una con menos movimiento).
- Pendiente: no visto en un móvil ni en un visor; en un aparato lento el vuelo puede durar más de 0,6 s de reloj.

## 2026-12-12 00:30 · CAM1 · Caminos y carteles a cada sitio del Campo de pruebas · hecho
- Qué: el mundo de QA tenía caminos solo a seis distritos y varios jueces (plataformas, música, cuerpo, vista, consola, gafas, edición) quedaban sin camino ni cartel. Ahora cada juez tiene un cartel a menos de 8 m y un camino pintado hasta él: nuevos caminos y carteles de PLATAFORMAS, ASPECTOS (armario y zonas de disfraz), MÚSICA, CARTELES Y TEXTO, CONSOLA, GAFAS, CUERPO, EFECTOS, DARDOS, PESCA y EDICIÓN; el camino a «Cosas y cables» ya no pasa por el altavoz ni por los bloques de trepar; el de pantallas y el de juegos llegan hasta las últimas estaciones. En la plaza hay un poste por cada salida (oeste, norte, noreste, este, sur) con lo que hay por ese lado, a cuántos metros y de qué color es el camino; el cartel de conjunto se apartó del camino de juegos.
- Números: solo datos de la plantilla `qa-range` (sin código del motor, sin tocar la huella `7e630965` ni el formato): 16 carteles nuevos (53 → 69 cosas, 23 → 39 ficheros), 11 caminos o ramales nuevos. Prueba nueva `test/mundo-nuevo-qa-range.test.ts` (todos los jueces con un cartel a ≤ 8 m; un poste por salida), que falla sobre la base (el juez de gafas a 10 m). Generador: `tools/plantilla-qa-range.mjs`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/cam1`.
- Siguiente: que el mapa de la página liste los sitios por su nombre si algún día lee lugares; el guardián sigue dentro del recinto del parkour.

## 2026-12-12 00:30 · rendimiento · Diagnóstico del ritmo de cuadros en el pulso · hecho
- Qué: una sonda propia (120 intervalos de requestAnimationFrame, tras el primer cuadro y cada 30 s con la página visible) mide lo que entrega el navegador, aparte del tope del motor; el pulso de la sesión guarda `ritmo` (fps, p50, p99, causa, regla, frase) y `ritmoEntorno` (iframe, dpr, lienzo, movimiento reducido), y el medidor `?medidor` enseña la frase en una línea. Solo mide y dice: no cambia topes ni calidad.
- Números: primera carga 602,4 → 602,3 kB br (el módulo carga tras el primer cuadro); pruebas en test/ritmo-navegador.test.ts.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/fps1`.
- Siguiente: probar en el Campo de pruebas el paso `fps-diagnostico` en un PC con pantalla rápida.

## 2026-12-12 00:30 · pesca · Pescar en realidad aumentada sobre tu suelo · hecho
- Qué: (sin verificar en un visor real) un mundo con `"ar": true` en `pesca.json` deja pescar en AR: «Pescar en AR» pone un estanque de agua (disco de borde suave) en tu suelo real con el aro y el gatillo, y se lanza y se recoge con las mismas órdenes; lo decide el servidor, con un estanque privado por persona (`estanqueAR`, evento `ar`). Pantalla y móvil no cambian. Código perezoso (solo se baja al entrar en AR). Encendido solo en `qa-range`; misión de QA `pesca-ar`.
- Números: `test/pesca-ar.test.ts` (9 pruebas: matemática de colocación, frases, y el servidor sin cabeza con captura completa). Sin verificar con un visor real.
- Consumo: sin medir · Sonnet 5.5.

## 2026-12-12 00:30 · junta de QA · Las siete historias de la ola 1 de la noche del 11 dentro de la junta, con sus misiones · hecho
- Qué: entran en la junta de QA la cabeza recta de los avatares, el jetpack visible en la espalda, coger con un toque y con dos manos, la barra con barrido de recarga, la página «Conjuros» del Libro, el impulso fácil de encontrar con la voltereta, y las cápsulas lanzadas por el personaje. 17 pruebas nuevas en la aventura de QA (146 → 163); la voltereta tiene su icono en el Libro.
- Números: sin cambios de formato; ver el informe del carril NJ1.
- Consumo: sin medir · claude-sonnet-5-5.

## 2026-12-12 01:20 · movimiento · El impulso se ve como un parpadeo; la voltereta rueda de verdad y tiene botón táctil · hecho
- Qué: (1) al impulsarte queda una silueta dorada donde estabas (se apaga en 0,22 s) y un anillo en el suelo que se abre donde saliste y otro que se cierra donde llegas (0,26 s); los demás lo ven igual (el evento `impulsa` ya llegaba a todos). Con «menos movimiento» los anillos no cambian de tamaño, solo se apagan. (2) El clip `rodar` no se veía durante la voltereta: la página veía un cuerpo corriendo y cortaba el gesto en el primer cuadro; ahora el gesto se sostiene (`sujeto`) sus 0,9 s. (3) Botón táctil «Voltereta» de 56 px justo encima del de impulso, solo donde el mundo tiene la voltereta encendida, con su sombra de recarga; icono propio (`arrows-clockwise`) en el botón, el menú «…» y el Libro.
- Cómo: solo dibujo (`estela.ts`: una malla más de anillos, 8 instancias, nada por cuadro en reposo). Sin cambios de simulación ni de formato; huella `7e630965`.
- Números: ver el informe (primera carga antes → después).
- Consumo: n/d (subagente).
- Cambio: patch. Commit: branch `ola/dsh2`.
- Siguiente: fundido real del cuerpo (transparencia del avatar) al salir y llegar; voltereta que avance con su propio clip.

## 2026-12-12 01:20 · gestos · Un lanzamiento propio con el brazo por encima del hombro, para cápsulas y para lo que llevas en la mano · hecho
- Qué: las cápsulas lanzadas desde el personaje reutilizaban el clip del hechizo (brazo alzado) y lo que se lleva en la mano se tiraba sin gesto alguno. `tools/vrma/hacer-a-mano.mjs` escribe un cuarto clip propio, `lanzar` (0,73 s, una vez, CC0): el brazo derecho se arma por detrás del hombro, suelta a los 0,37 s con el cuerpo girando hacia delante y sigue hacia abajo; el izquierdo señala. La rueda lo tiene como «Lanzar» en su propio anillo (los otros cuatro ya llevan ocho), `hacer` lo acepta, y lo ven quienes están cerca igual que cualquier gesto. La cápsula sale a los 370 ms, en el fotograma de la suelta. Tirar un objeto cogido (tecla, chip de acción, botón del móvil, agente) también mueve el brazo; en un visor de realidad virtual no, y con «menos movimiento» tampoco. Las tablas aceptan ahora un brazo distinto por lado.
- Números: clip 20 536 B empaquetado, se baja al usarlo; el catálogo de animaciones crece una entrada. `test/lanzar-clip.test.ts` (3 pruebas; falla en la base) y `test/clips-a-mano.test.ts` con el cuarto clip.
- Pendiente: el objeto cogido sale al enviar el lanzamiento, no en el fotograma de la suelta; el arco de la cápsula lo siguen viendo solo quien la lanza; no visto en un móvil ni en un visor.

## 2026-12-12 01:30 · CAM2 · Últimos retoques del Campo de pruebas: cartel del guardián, telas fuera del paso, lugares con nombre en el mapa · hecho
- Qué: el guardián (−50, −30) está en suelo abierto dentro del bucle del circuito de parkour (no es un error de la plantilla: no hay nada a menos de 20 m); ahora tiene un camino rojo y un cartel de aviso («GUARDIAN: golpea a menos de 9 m, caída de 8 s») 12 m al este, fuera de su vista, y el poste del oeste de la plaza lo lista. La fila de cojines y estandartes de telas se movió de 7–9 m a 16–18 m al sur y al este del camino de juegos: ya no tapa el poste sur ni el cartel de conjunto desde la llegada. El mapa grande muestra ahora por su nombre los seis distritos y los doce lugares (`mapa.puntos` de la ficha). Arreglo de código de una línea en `apps/plaza/main.ts`: la página nunca entregaba al mapa los puntos que el mundo declara (`/status` `mapa`), así que ningún mundo los veía; ahora se los pasa.
- Números: datos de la plantilla `qa-range` y una línea en `main.ts` (huella `7e630965` intacta): 69 → 70 cosas, 40 → 41 ficheros, 18 puntos con nombre en el mapa. Prueba nueva «CAM2» en `test/mundo-nuevo-qa-range.test.ts`, que falla sobre la base; `test/telas.test.ts` pasa de 11 a 20 m de la llegada. Generador: `tools/plantilla-qa-range.mjs`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/cam2`.
- Siguiente: el paso `telas` de la lista de QA dice «unos 6 m»; ahora son unos 16 m.

## 2026-12-12 01:30 · junta de QA · Las cinco historias de la ola 2 de la noche del 11 dentro de la junta, con sus misiones · hecho
- Qué: entran en la junta de QA los caminos y carteles a cada sitio, el vuelo desde el móvil, el aplauso con sonido propio, la elección de avatar al entrar y la pesca en AR. 4 pruebas nuevas en la aventura de QA (163 → 167: `caminos-sitios`, `movil-volar`, `elegir-avatar`, `pesca-ar`); `gesto-aplaudir` cuenta lo del sonido y se marca sola al aplaudir, igual que `capsulas-lanzar`, `capsulas-usar`, `capsulas-recoger` y `anim-derribado` (la lista de adicionales queda vacía).
- Números: sin cambios de formato; ver el informe del carril NJ2.
- Consumo: sin medir · claude-sonnet-5-5.

## 2026-12-12 01:40 · ajustes · El fichero de ajustes del jugador, por partes (solo la capa de datos) · hecho
- Qué: un módulo nuevo sin pantalla que sabe escribir y leer un fichero de ajustes con versión, hecho de partes (voz, teclas, barras y colocación por clase de aparato). Se puede exportar solo algunas partes y cargar solo una sin tocar el resto. Nunca lleva claves ni sesiones; los errores dicen en qué campo están.
- Números: límite de 64 kB; pruebas en `test/ajustes-fichero.test.ts`. Nada lo importa aún, así que la página no pesa más.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/u16a`.
- Siguiente: U16B, los botones de descargar y cargar con las partes marcadas.

## 2026-12-12 01:50 · junta de QA · Las cuatro historias de la ola 3 de la noche del 11 dentro de la junta, con sus misiones · hecho
- Qué: entran en la junta de QA el enfriamiento de «Golpear» en la barra, el impulso como parpadeo (anillo y silueta), el botón táctil y el clip real de la voltereta, el lanzamiento con el brazo por encima del hombro y los retoques del mundo de QA (cartel del guardián, telas fuera del paso, lugares con nombre en el mapa). En el móvil el botón de la voltereta va en la fila de «Impulso» y «…». 4 pruebas nuevas en la aventura de QA (167 → 171: `voltereta-movil`, `lanzar-objeto`, `barra-enfria-habilidad`, `lugares-mapa`); textos nuevos en `telas`, `impulso-dash` y `capsula-lanzar`.
- Números: sin cambios de formato; ver el informe del carril NJ3.
- Consumo: sin medir · claude-sonnet-5-5.

## 2026-12-12 02:00 · movimiento · El impulso funde el cuerpo; la voltereta empieza al pulsar · hecho
- Qué: (1) al impulsarte el cuerpo dibujado se vuelve casi transparente al salir y sólido al llegar (con «menos movimiento», un fundido corto y suave); los demás lo ven igual. (2) La voltereta ya no espera el eco del servidor: el clip empieza al pulsar y el cuerpo se dibuja adelantado al empuje y se entrega al verdadero sin tirón (no en gafas, ni con «menos movimiento», ni en el aire).
- Cómo: solo dibujo. Un gemelo transparente por material de cada avatar (los del fichero no se tocan), hecho y compilado fuera del cuadro; nada por cuadro en reposo. Sin cambios de simulación ni de formato; huella `7e630965`.
- Números: ver el informe (primera carga antes → después).
- Consumo: n/d (subagente).
- Cambio: patch. Commit: branch `ola/dsh3`.
- Siguiente: un clip de voltereta con desplazamiento propio (arte) y la predicción exacta del empuje (cambio de formato de entradas, decide el responsable).

## 2026-12-12 02:05 · leg11 · Las piernas pasan el selector de avatar por una sola vía · hecho
- Qué: nueve piernas del navegador (`aspecto`, `capsulas`, `capsulas-bolsa`, `caminos-sitios`, `trampolin`, `musica`, `describe-diferido`, `dibujo-diferido`, `lanzado`) ya no apagan «elegir avatar» en su copia del mundo ni pulsan «Entrar» a mano: usan el ayudante común `tools/e2e-elegir.mjs`. El producto no cambia.
- Números: solo herramientas de prueba, sin tocar la simulación (huella `7e630965`) ni el formato.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch.
- Siguiente: revisar las piernas rojas que queden (ver el informe de LEG11).

## 2026-12-12 02:09 · voltereta · La voltereta tiene su propio clip: una vuelta hacia delante, encogido · hecho
- Qué: la voltereta (X) reproducía `rodar`, que se quedaba en el sitio mientras el servidor empujaba el cuerpo unos 3 m. Ahora tiene `voltereta`, un clip propio hecho a mano (`tools/vrma/hacer-a-mano.mjs`, CC0, 0,9 s): el personaje se agacha, da una vuelta entera hacia delante sobre la cadera con barbilla y rodillas al pecho, justo mientras el empuje hace el 80 % del camino, y se levanta. `rodar` sigue siendo el «Rodar» de la rueda. El clip se baja al usarlo. Nueva regla de las tablas, `piso`, para que un cuerpo que da la vuelta no atraviese el suelo.
- Números: clip 21 616 B empaquetado; primera carga +0,3 kB br como mucho (una entrada del catálogo). `test/voltereta-clip.test.ts` (2 pruebas).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/rod1`.
- Pendiente: no visto en un móvil ni en un visor; sin cinemática de manos, los antebrazos solo rozan las espinillas en algunos avatares.

## 2026-12-12 02:25 · hud · El panel de cápsulas ya no tapa el del altavoz · hecho
- Qué: en escritorio el panel de cápsulas (`#capsulas-panel`) caía sobre el del altavoz de música (`#musica-panel`); ahora va a su derecha (left 284 px). Las piernas que nacen de la plantilla de QA comparten un ayudante, `tools/e2e-elegir.mjs`, que marca «ya elegí avatar» solo en la prueba (nada en el producto), para que el selector de avatar no se quede con las teclas: `cogibles-qa`, `telas` y `e2e-cogibles-manos` lo usan.
- Números: piernas `musica`, `cogibles-qa`, `telas`, `capsulas` con rc 0.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/leg9`.
- Siguiente: las seis piernas que apagan `elegir-avatar` en su copia podrían usar también el ayudante.

## 2026-12-12 02:30 · tipos · Tipos estrictos: de 20 errores a 1 · hecho
- Qué: se arreglan 19 de los 20 errores de tipos estrictos con tipos precisos (sin `any` ni `@ts-ignore`); queda uno en `fundir.ts` (el esqueleto pide huesos reales).
- Números: 13 archivos permitidos → 1; sin cambio de comportamiento salvo el hash de acentos del suelo base con semilla de texto, que ahora usa la semilla entera.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/tip4`.
- Siguiente: el último error de `fundir.ts` (Skeleton con Object3D) pide decidir si se crean huesos reales.

## 2026-12-12 02:30 · junta de QA · Las historias de la ola 4 de la noche del 11 dentro de la junta, con sus misiones · hecho
- Qué: entran en la junta de QA el diagnóstico del ritmo del navegador (línea en el medidor), la cápsula lanzada por otra persona que se ve volar, la cosa cogida que sale en el golpe del brazo, el fundido real del cuerpo en el impulso y la voltereta que empieza al pulsar. En el móvil se conserva una sola maqueta de botones (voltereta en la fila de «Impulso» y «…»; la columna de vuelo sobre «Impulso»). 5 pruebas nuevas en la aventura de QA (171 → 176: `fps-diagnostico`, `capsula-vuela-ajena`, `impulso-fundido`, `voltereta-ahora`, `impulso-visto-por-otro`); textos nuevos en `lanzar-objeto` y `voltereta`.
- Números: sin cambios de formato; ver el informe del carril NJ4.
- Consumo: sin medir · claude-sonnet-5-5.

## 2026-12-12 02:55 · capsulas · La cápsula lanzada por otra persona sale de su mano derecha · hecho
- Qué: el vuelo que ven los demás (LAN2) salía de un punto fijo a 1,5 m de altura. Ahora el servidor ya dice quién lanzó (`quien`) y, en el fotograma de la suelta, la vista lee dónde está el hueso de la mano derecha de esa persona en ese instante y el arco sale de ahí; sin hueso (cápsula en vez de avatar) o sin dato, se queda el punto fijo de antes. La cápsula en vuelo es algo mayor (se ve a 10 m) y con el color de su tipo; la bocanada sigue llegando solo al aterrizar.
- Números: solo cambia el trozo de dibujo que ya se bajaba con el primer vuelo; primera carga +≈0,1 kB br. `test/lanzado-mano.test.ts` (3 pruebas; fallan en la base) y la etapa `tools/e2e-piernas/lanzado.mjs` comprueba que la salida es el hueso de la mano.
- Pendiente: no visto en un móvil ni en un visor.

## 2026-12-12 03:10 · MAP2 · Mapa grande: nombres de lugares sin solaparse y en el idioma de la persona · hecho
- Qué: cuando el mapa está alejado y dos nombres de lugar se pisarían, se escribe solo el más importante (una zona primero, luego el más cercano a ti); el otro queda como su marca y su nombre aparece al pasar el puntero, al enfocarlo en la lista (teclado) o al elegirlo. `mapa.puntos[].nombre` de la ficha acepta un texto o `{ es, en }` (aditivo; un nombre mal escrito se deja fuera y el error dice cómo arreglarlo); la página elige el idioma de la persona. La plantilla `qa-range` declara sus 18 puntos en inglés y español.
- Números: formato y huella `7e630965` intactos; función pura `etiquetasVisibles` con 9 pruebas nuevas en `test/mapa-etiquetas.test.ts` (fallan sobre la base); una pasada de medida por repintado, nada por fotograma en reposo.
- Consumo: sin medir · Sonnet 5.5.

## 2026-12-12 03:29 · capsulas · La cápsula en vuelo se lee sobre el agua · hecho
- Qué: la cápsula del estanque (verde azulado) se confundía con el agua mientras volaba. No se toca su color: cada cápsula en vuelo lleva ahora un contorno claro (la misma forma, algo mayor, solo caras traseras, blanco), compartido por todo el grupo de vuelos. Solo existe mientras vuela; con movimiento reducido no hay vuelo y por tanto tampoco contorno.
- Números: un dibujo más por vuelo vivo, nada en reposo; primera carga +≈0 kB br. `test/lanzado-borde.test.ts` (falla en la base).
- Pendiente: no visto en un móvil ni en un visor.

## 2026-12-12 03:30 · pruebas · La pierna de la voltereta ya no falla al azar · hecho
- Qué: la pierna `voltereta` fallaba ~1 de cada 3 veces con carga. No era un tirón del producto, sino dos medidas mal puestas: (1) la velocidad se calculaba entre dos muestras vecinas, y el aviso de cuadro del muestreador llega unos ms antes o después dentro del cuadro (huecos de 3 a 13 ms con cadencia de 16,7 ms), así que 0,15 m parecían 17 m/s; (2) con el servidor lento el cuerpo verdadero salta 1,8 m de golpe y el dibujado lo sigue a 12 m/s (por diseño), así que unos cuadros queda a más de 0,75 m.
- Cómo: la velocidad se mide en ventanas de ≥ 50 ms (un salto real de 0,75 m sigue dando 15 m/s) y los cuadros a ≤ 200 ms de un salto del cuerpo verdadero (> 0,75 m en una muestra) no cuentan como «atrás» (se informan como `saltosReales`). Solo cambia la pierna; el código del producto no se toca.
- Números: 12/12 y 12/12 corridas verdes, 3 piernas a la vez en 4 CPUs; antes 4 de 12 en rojo.
- Consumo: n/d (subagente).
- Cambio: patch. Commit: branch `ola/flk1`.
- Siguiente: nada.

## 2026-12-12 03:30 · junta de QA · Las historias de la ola 6 de la noche del 11 dentro de la junta, con sus misiones · hecho
- Qué: entran en la junta de QA las piernas con una sola vía para saltar el selector de avatar, las etiquetas del mapa que no se pisan al alejar y los nombres de lugar en el idioma de la persona, la cápsula ajena que sale de la mano de quien lanza y la voltereta con su clip hecho a mano. Misiones: sin pruebas nuevas (176); se amplían los textos de `mapa`, `capsula-vuela-ajena` y `voltereta`.
- Números: sin cambios de formato; ver el informe del carril NJ5.
- Consumo: sin medir · claude-sonnet-5-5.

## 2026-12-12 03:45 · junta de QA · Las historias de la ola 8 de la noche del 11 dentro de la junta, con sus misiones · hecho
- Qué: entran en la junta de QA la pierna autónoma de las dos manos, el contorno claro de la cápsula en vuelo (se sigue bien sobre el agua) y la consola de QA igual en cada aparato (y sin tapar el botón de menú en el móvil vertical) con su botón «Terminar QA». Misiones: dos nuevas, `consola-igual` y `consola-terminar` (176 → 178), en el juez de música, el único con hueco (el de consola es el de la IA y sus pruebas fijan siete pasos); el texto de CPH1 se pliega en `capsula-vuela-ajena`.
- Números: sin cambios de formato; ver el informe del carril NJ7.
- Consumo: sin medir · claude-sonnet-5-5.

## 2026-12-12 03:50 · constructor · En el móvil, dos dedos giran, escalan o suben la cosa tocada, uno de los tres cada vez · hecho
- Qué: con una cosa tocada, el segundo dedo ya no mezcla giro y escala: durante los primeros 12 px no pasa nada; luego manda el movimiento que más se aleje (girar los dedos, separarlos o juntarlos, o deslizar los dos arriba o abajo) y ese se queda hasta soltar. Deslizar 100 px arriba sube la cosa 1 m. Cada gesto es un solo paso de deshacer.
- Cómo: cuentas puras en `apps/plaza/gesto-dos-dedos.ts` (sin DOM, con pruebas); `constructor.ts` solo las llama con dedos táctiles y una cosa seleccionada y manda las mismas órdenes de siempre (mover, girar, escalar): nada nuevo en la red, sin cambio de formato. El constructor cerrado no ejecuta nada.
- Camino accesible: los mismos valores siguen en el cajón Precisión y en el inspector, y con teclado; no se quita nada.
- Falta: retícula «Colocar aquí», pulsación larga = inspector (siguiente historia), y probarlo en un teléfono real.
- Cambio: minor.

## 2026-12-12 03:50 · tipos · Cierra el último error de tipos estrictos (fundir.ts) · hecho
- Qué: los nodos sustitutos del esqueleto fundido son THREE.Bone reales; la lista de errores permitidos queda vacía.
- Números: 1 → 0 errores permitidos; mismos huesos, nombres y orden.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/tip5`.
- Siguiente: nada; todo archivo nuevo debe estar en 0.

## 2026-12-12 04:30 · leg12 · La pierna de las dos manos arranca su propio servidor y página · hecho
- Qué: `tools/e2e-cogibles-manos.mjs` pasa a `tools/e2e-piernas/cogibles-manos.mjs` y ya no necesita servidor ni vite externos: crea una copia de `plantillas/qa-range` con el punto de llegada junto a las cosas (`aparicion {x:-4.6, z:0.3, radio:1}`), usa los puertos `E2E_COGIBLES_SERVER_PORT` / `E2E_COGIBLES_VITE_PORT` y pasa el selector de avatar con `saltarElegirAvatar`. Entra en la batería de `tools/auto.sh e2e`. El producto no cambia.
- Números: solo herramientas de prueba, sin tocar la simulación (huella `7e630965`) ni el formato.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch.
- Siguiente: ninguno.

## 2026-12-12 05:00 · qa · La consola de QA es la misma en cada aparato y termina la QA · hecho
- Qué: la barra de voz de QA pasa a ser una consola con las mismas piezas, orden y textos en escritorio, móvil y tableta (solo cambia el sitio que ocupa): «● Voz QA» (pausa/reanuda) y «■ Terminar QA». «Terminar QA» pregunta una vez, cierra el último trozo de voz y avisa al mundo con `POST /qa/terminar` (solo en modo QA, con el billete de invitado): el servidor escribe `qa-fin.json` en la carpeta de sesiones y una línea `k: "fin"`; no cierra nada por su cuenta. Sin gesto: botones reales, Esc = No, acción de teclado `qa-terminar` (sin tecla por defecto) y `__numinia.qa.terminar(confirmar?)` para agentes.
- Números: primera carga sin cambios medibles (la consola sigue en su trozo perezoso); tests nuevos en `test/qa-fin.test.ts`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/qav1`.
- Siguiente: que quien lanza la QA (taller) lea `qa-fin.json` y cierre la sesión; en visor solo el verbo de agente.

## 2026-12-12 05:30 · qa · La consola de QA ya no tapa el botón de menú en el móvil · hecho
- Qué: con el móvil en vertical la consola de QA (`#voz-qa`) baja justo debajo de la fila de arriba (Cápsulas, botón redondo de menú, mapa) en vez de ir entre ellos; mismas piezas y orden que en escritorio. En horizontal y en escritorio no cambia. Se usa `@media (orientation: portrait)` porque `data-aparato` se fija una sola vez.
- Números: pierna `qa-consola` ampliada con una comprobación de no solape en 390×844, 360×640 y 844×390 (en reposo y con la pregunta abierta); antes fallaba en los dos verticales, ahora rc 0.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/qav2`.
- Siguiente: con la lista de Cápsulas abierta en vertical aún puede quedar bajo la consola (se abre a mano).

## 2026-12-12 05:50 · tests · Contrato del servidor de ancestros, bienes, contadores, derribado y movedores · hecho
- Qué: tests directos sin navegador, un fichero por pieza (`*-contrato.test.ts`). Lo que se rechaza (id mal formado, lejos, sin permiso, ya en marcha) se dice a quien lo pidió y no cambia nada; quién actúa sale de la conexión, nunca del mensaje; ritmo máximo; interruptor de `derribado` (apagado por defecto, quién lo cambia, qué escribe, qué pasa al apagarlo); aritmética de `contadores` (segundos, tope, techo del reloj, equipos); puerta del cable de `movedores`; recibos de `bienes` (una concesión es un bien, `llevar`/`traer` malos no tocan nada, ruta de comprobación).
- Números: 6 + 9 + 10 + 7 + 7 = 39 tests nuevos; sin cambios de código del motor ni de huella.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/ft4`.
- Siguiente: ningún fallo real encontrado; faltan por cubrir el reinicio de `derribado` con carpeta y la paginación del índice de `bienes` con servidor directo.

## 2026-12-12 06:30 · ajustes · Exportar y cargar el fichero de ajustes desde el menú · hecho
- Qué: en Ajustes, dentro de «Cuenta y privacidad», hay una sección «Fichero de ajustes». Marcas las partes (voz, teclas), pulsas «Exportar» y se descarga un .json solo con esas partes. Con «Cargar» eliges un fichero, el aviso dice qué partes trae (y cuáles no caben aún aquí o no se conocen) y se aplican solo las marcadas. Un fichero malo no cambia nada y lo dice claro.
- Números: tamaño de la página sin cambio relevante (el código viaja con la ventana de ajustes); 9 pruebas nuevas en `test/ajustes-fichero-glue.test.ts`; 3 comprobaciones nuevas en la pierna `ajustes.mjs`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/u16b`.
- Siguiente: barras de acciones y colocación (cuando existan), y la copia en la cuenta (U16C).

## 2026-12-12 08:58 · qa · Misiones de QA de los juegos: dardos, pesca y lucha · hecho
- Qué: el Campo de pruebas tenía diana, estanque y patio de entrenamiento sin ninguna prueba en la lista. Ahora hay un juez nuevo, «juegos», con tres pruebas: lanzar tres dardos, pescar (lanzar, picada, captura en la bolsa) y golpear a los dos muñecos hasta que se disuelvan y vuelvan.
- Cómo: un juez y tres entradas en `packages/server/src/qa-pruebas.json`; el juez se coloca junto al patio (`qa-puestos.json` de la plantilla y de la demo); `test/qa-aventura.test.ts` cuenta catorce jueces.
- Formato: ninguno; solo datos de QA.

## 2026-12-12 09:00 · constructor · Caja de arrastre sin Mayús · hecho
- Qué: con el constructor abierto, arrastrar con el botón izquierdo sobre el vacío (más de 6 px; ni sobre una cosa ni sobre un asa) dibuja el rectángulo azul y, al soltar, selecciona lo que queda dentro: sin Mayús reemplaza la selección, con Mayús suma. Un toque sin arrastrar sigue quitando la selección; un rectángulo vacío sin Mayús también. Solo ratón: los gestos táctiles no cambian. Ayuda del panel actualizada. Accesibilidad: el resultado se anuncia en la región cortés existente («N cosas seleccionadas»); sin gesto, las teclas y botones de selección que ya había siguen igual. Nueva función pura `seleccionTrasBanda` en `apps/plaza/seleccion-caja.ts`.
- Números: `test/seleccion-caja.test.ts` 7/7 (la nueva falla en la base); pierna `constructor-grupo.mjs` ampliada (arrastre sin Mayús: 2 dentro, reemplazo por 1, toque en vacío: 0), chromium OK. Primera carga sin cambio apreciable.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/m22ca`.
- Siguiente: jerarquía (padre/hijo) de M22c.

## 2026-12-12 09:03 · docs · Cinco páginas de extender más: disparadores, espacio base, elementos, chat y director · hecho
- Qué: `docs/extender/{disparadores,espaciobase,elementos,chat,director}.md` (inglés, 30-60 líneas: qué es, verbos, eventos, cómo lo enciende un mundo, ejemplo copiado de un fichero real, camino accesible, límites) y una línea cada una en `docs/EXTENDER.md`. `docs/FUNCIONES.md` regenerado. `movedores` y `gestos` ya tenían página por otras (cable-mueve-a-un-lado, rueda-de-movimientos).
- Cambio: patch (solo documentación).
- Siguiente: las seis piezas que aún no tienen página (entorno, ia, interfaz-mundo, inventario, suelo, web).
- Consumo: sin medir · claude-sonnet-5-5.

## 2026-12-12 10:20 · QA · Junta DJ1: subidas, constructor táctil y fichero de ajustes · hecho
- Qué: fusionadas SUB2, M22B2A y U16B en la junta de QA; dos pruebas nuevas (`constructor-dos-dedos`, `ajustes-fichero`) en el juez de música, el único con hueco; la pierna `ajustes` espera la línea de estado tras cargar una parte.
- Números: 180 pruebas de QA; primera carga 603,4 kB br (tope 650).
- Consumo: sin medir · sonnet.
- Cambio: patch. Commit: branch `ola/dj1`.
- Siguiente: `constructor-tactil` es intermitente también en la base de la junta.

## 2026-12-12 10:30 · constructor · En el móvil, retícula central con «Colocar aquí» y pulsación larga = inspector · hecho
- Qué: con el constructor abierto en una pantalla táctil, pulsar una pieza de la biblioteca ya no la deja delante de ti: la elige, cierra el cajón y muestra una cruz en el centro de la pantalla con el botón «Colocar aquí» (y una ✕ para cancelar). El botón pone la pieza en el punto del suelo (o de otra cosa) que marca la cruz, con el mismo cálculo que el arrastre con el ratón y el paso de Precisión. Una cosa colocada que se mantiene pulsada 500 ms (se perdonan 12 px de temblor) abre el cajón Inspector con ella elegida; un toque corto sigue solo seleccionando. El umbral para empezar a arrastrar con un dedo pasa de 6 a 12 px, el mismo radio de gracia que los dos dedos.
- Cómo: cuentas puras en `apps/plaza/pulsacion-centro.ts` (centro de la vista, radio de gracia, con pruebas); `constructor.ts` monta la cruz y el botón la primera vez que se elige una pieza (CSS, nada por fotograma) y solo en táctil y con el constructor abierto; la colocación usa `colocarEn`, la misma orden de siempre: nada nuevo en la red, sin cambio de formato. Con ratón nada cambia.
- Camino accesible: «Colocar aquí» es un botón real con foco y etiqueta hablada (con el nombre de la pieza), de 44 px; el inspector sigue con su tecla y su icono del dock.
- Falta: probarlo en un teléfono real; la hoja inferior rediseñada queda aparte.
- Cambio: minor.

## 2026-12-12 10:50 · junta · DJ2: constructor móvil (retícula, «Colocar aquí»), caja de arrastre y pierna táctil · hecho
- Qué: la junta de QA recoge M22B2B (retícula central, «Colocar aquí», pulsación larga = inspector), M22CA (caja de arrastre sin Mayús) y DOC5 (páginas del extensor). Dos misiones nuevas en el juez de música: `constructor-colocar-aqui` y `constructor-caja`. La pierna `constructor-tactil` fallaba a menudo en «un toque selecciona sin girar la cámara»: era una carrera de la pierna (la pantalla de carga `#carga` tiene su propio lienzo y se comía el toque); ahora espera a que se vaya y la comprobación «nada lo tapa» exige que el elemento sea el lienzo del motor, no cualquier canvas.
- Números: `constructor-tactil` ese paso 0 fallos en 18 pasadas (antes ~6 de 9). Queda un fallo ocasional (~1 de 6) en otro paso, «la hoja no tapa el objeto elegido», que depende del sitio de aparición aleatorio (la cámara queda más cerca si hay pared).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch.
- Siguiente: encuadrar el objeto elegido por encima de la hoja en táctil, o fijar el sitio de aparición en la pierna.

## 2026-12-12 11:47 · qa · Misiones de QA de dados y subtítulos de voz · hecho
- Qué: los dados y los subtítulos de voz no tenían prueba en el Campo de pruebas. Ahora hay una torre de dados en el barrio de juegos (desvío del camino de la pesca, con letrero, camino pintado y su fila en el poste sur) y la prueba `dados-tirar` en el juez de juegos; y un juez nuevo, «voz», junto al de música, con `subtitulos-columna` (la caja con nombre, flecha y «[habla · sin subtítulos]») y `subtitulos-aviso` (quien habla oye que le leen y ve la insignia CC).
- Cómo: `tools/plantilla-qa-range.mjs` (lugar «DICE», torre y mesa de bandeja como bloques sólidos escritos al final), `tools/plantilla-qa-range-demo/entorno/dados.json` (torre con bandeja), `qa-puestos.json` de plantilla y demo, `packages/server/src/qa-pruebas.json`; plantilla regenerada. Pruebas: dieciséis jueces en `test/qa-aventura.test.ts`.
- Formato: ninguno; solo datos de QA y de la plantilla.
- Defecto que ya estaba: el pie de los postes de la plaza cae sobre el borde inferior del letrero.

## 2026-12-12 11:55 · qa · Misiones de QA de mecanismos: puerta, botón, contadores, movedores y hoguera · hecho
- Qué: un sitio nuevo, MECANISMOS, en el barrio de cosas y cables (suroeste, desvío de su camino, con letrero y fila en el poste oeste): una puerta de prueba que se cierra sola a los 8 s y un botón que la abre de lejos, una cuenta atrás de 60 s y un marcador con tope 5, una plataforma que sube y baja sola y un panel que se desliza al usarlo, y una hoguera. Juez nuevo, «mecanismos», con cuatro pruebas: `puerta-boton`, `contadores-ver`, `movedores-ver`, `elementos-hoguera`.
- Cómo: `tools/plantilla-qa-range.mjs` escribe `interacciones.json` (puertas, botones), `contadores.json`, `movedores.json` y `elementos.json`; los letreros de los sitios añadidos después (`tarde`) se escriben al final, así ninguna cosa de la plantilla cambia de id (la tanda de dados los había corrido 33 puestos; queda arreglado). Diecisiete jueces; 43 ficheros y 74 cosas (10 cajas) en `test/mundo-nuevo-qa-range.test.ts`; `test/figuras-muneco.test.ts` comprueba lo añadido tras las bocas.
- Formato: ninguno; solo datos de QA y de la plantilla.

## 2026-12-12 11:59 · qa · Misiones de QA de dirección: báculo, mesa de voz, espacio propio, suceso, hora del día y llamar a la IA · hecho
- Qué: un sitio nuevo, DIRECCIÓN, al sureste (desvío del camino de pantallas, con letrero y fila en el poste este): el báculo del director en su pedestal, una mesa de voz aislada, un rincón propio y una lluvia de estrellas que empieza sola y vuelve. Juez nuevo, «dirección», con seis pruebas: `baculo-dirigir`, `burbuja-mesa`, `espacio-rincon`, `suceso-estrellas`, `franja-dia` y `llamar-ia`.
- Cómo: `tools/plantilla-qa-range.mjs` escribe `baculos.json`, `burbujas.json`, `espacios.json` y `sucesos.json` (las cuatro piezas encendidas aquí); su letrero va al final, ninguna id se mueve. Dieciocho jueces; 44 ficheros y 75 cosas.
- Sin camino desde la página: dar un espacio a alguien (`asignar`) solo existe como orden de agente; `/espacio` no lo tiene. La prueba `espacio-rincon` mira lo que sí llega (lista, ficha, entrar).
- Formato: ninguno; solo datos de QA y de la plantilla.

## 2026-12-12 12:06 · qa · Misiones de QA del holograma, los bienes y los ajustes del mundo · hecho
- Qué: el juez de dirección suma tres pruebas: `holograma-hablar` (un holograma de homenaje solo, sin salón, en el sitio DIRECCIÓN), `bien-pasarela` (acabar la aventura de la pasarela da ahora un objeto firmado, «Ficha de la pasarela de QA», que sale en el inventario) y `ficha-mundo` (Entorno › Ajustes del mundo: título y aforo).
- Cómo: `tools/plantilla-qa-range-demo/entorno/ancestros.json` (nuevo), recompensa `objeto` en `aventura/misiones/pasarela.json` y su traducción; plantilla regenerada, ninguna id se mueve. Nueve pruebas en el juez de dirección.
- Sin misión todavía, porque no tienen camino desde dentro del mundo: `despertar` (hace falta imprimir el QR con la clave del servidor) y `espejo` (hace falta una fuente de fuera conectada).
- Formato: ninguno; solo datos de QA y de la plantilla.

## 2026-12-12 12:15 · qa · Misiones de QA del espejo y de despertar con un QR · hecho
- Qué: el juez de dirección suma `espejo-reloj` (una zona «El reloj de QA» en DIRECCIÓN recibe dos tareas de fuera; se pide pausar una) y `despertar-qr` (el código QR de «la fuente» abre el mundo y la despierta). Once pruebas en ese juez.
- Cómo: `entorno/espejo.json` en la plantilla (puerto de enlace propio, 8881) y `tools/espejo-fuente-qa.mjs`, una fuente de prueba que lee la clave de `<mundo>/enlace.env`, publica dos tareas, contesta las peticiones y se reconecta. La pestaña de QA del taller la arranca con cada sesión y enseña los QR firmados (`tools/enlaces.ts`). Ninguna id se mueve.
- Formato: ninguno; solo datos de QA, la plantilla y una herramienta.

## 2026-12-12 13:12 · gafas · El reloj de muñeca sale en una sola mano y no frena el andar · hecho
- Qué: (1) el reloj vive en la muñeca que dice el ajuste `vrManoMenu` y ya no salta a la otra al mirarla (se quita `munecaQueMiras`, en VR y en AR). (2) La mano que mantiene un pellizco en el aire para andar no levanta el reloj (`manos.pellizcaEnAire`): antes, mirar a esa mano lo abría, ocupaba la mano y el andar se paraba. (3) Si esa mano baja a apuntar casi vertical, el pellizco conserva el último rumbo en vez de parar. (4) El reloj flota 8 cm sobre la muñeca (era 12). Dos pruebas nuevas en el Campo de pruebas bajo el juez de dirección: `vr-reloj-una-mano`, `vr-andar-mirando-abajo`.
- Observado (Quest, sesión 12:49): marcha lenta y paradas al mirar abajo, el menú en las dos manos, «sale muy arriba». Hipótesis, no medidas en gafas: las causas (1) y (3). La marcha lenta en sí (0,7 del paso de la mano) no se ha cambiado.
- Números: `test/vr-muneca-una-mano.test.ts` (5 pruebas) y las de reloj, mano de menú, andar y cambiar de mano en verde; `test/qa-aventura.test.ts` en verde con las dos pruebas nuevas.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `muneca/una-mano`.
- Siguiente: que el responsable lo pruebe en el Campo de pruebas con las Quest (manos y mandos); la entrada de `version-qa.json` espera a que la junta lo traiga.

## 2026-12-12 13:22 · xr · En gafas la conversación dice qué confirma y qué sale · hecho
- Qué: en el panel de conversación de VR (el del Juez de QA y de cualquier persona) la pista de abajo iba en una sola línea gris dibujada encima de la cuarta respuesta (con cuatro respuestas, como las del Juez: Pasa / En parte / No pasa / Omitir). Ahora hay una franja propia bajo las respuestas con dos líneas aparte: en dorado lo que confirma («Gatillo o A/X: elegir «<la respuesta marcada>»», o cómo marcar una si no hay ninguna) y en rojo claro lo que sale («B: salir sin responder»). A/X con la conversación abierta y nada marcado ya no salta: enseña una nota que dice cómo marcar. Aventura de prueba `vr-juez-en-la-mano` (juez mecanismos).
- Observado (en el código, no en gafas): la pista se pintaba en y=748 del lienzo y la cuarta respuesta ocupa 690–744; A/X sin respuesta marcada ejecutaba el salto. Hipótesis sin probar: el responsable pulsó B creyendo que confirmaba, o A/X sin marcar; la grabación no distingue cuál. Ningún veredicto se da por el jugador: elegir sigue siendo solo una pulsación suya.
- Números: lienzo 1024×764 → 1024×864 (franja 100 px); test/dialogo-vr-asa.test.ts (10 pruebas) y test/qa-aventura.test.ts en verde.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `juez/vr-mano`.
- Siguiente: que el responsable lo pruebe en las Quest hablando con un juez (aventura de prueba del juez mecanismos).

## 2026-12-12 13:29 · presencia · La pestaña anterior que está al fondo ya no se queda quieta en el mundo · hecho
- Qué: cuando la misma persona abre otra pestaña (en las gafas, volver a abrir el mundo), la anterior que dice estar al fondo (oculta) se suelta al momento en vez de quedar de avatar quieto hasta 2,5 min de silencio (`SILENCIO_OCULTA_MS`). Vale en los dos órdenes: la nueva entra con la vieja ya oculta, o la vieja pasa al fondo después de que entrase la nueva. Una pestaña visible, otra persona o una IA no se tocan. Aventura de prueba `pestana-vieja-se-va` (juez mecanismos).
- Observado (traza de la sesión 12:49 de las Quest, 2026-12-12): la primera pestaña de las gafas entró 12:49:05 y quedó quieta en (-0,25; 2,38) hasta 12:54:00 (cierre 1006, 296 s); la segunda entró 12:50:31 y el PC 12:52:00. A las 12:52:12 el responsable dice «tú ves a una persona quieta». Mismo invitado en las dos pestañas de las gafas (Invitado 5RV4). A las 12:57:05, con 38 m entre las Quest y el PC, dice «¿eres esa cápsula?»: a más de 30 m (+4 de histéresis) un visor dibuja la cápsula en vez del avatar (`VRM_HASTA_M.visor`, J14), por diseño.
- Hipótesis sin probar: la copia quieta que ve el PC es esa pestaña anterior, no otra persona; «me he desaparecido» (12:58) no se puede atribuir a nadie con la traza (no dice quién habla ni quién ve). Sincronía del jetpack con dos personas: ya cubierta por test/jetpack.test.ts (estado global `w<entidad>`, quien entra después lo recibe); no se encontró fallo. Nada probado en gafas.
- Números: test/pestana-oculta.test.ts (3 pruebas) y test/reconexion.test.ts (17) en verde.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `presencia/companero-y-jetpack`.
- Siguiente: que el responsable abra el mundo dos veces en las Quest y mire si la primera copia queda en la entrada.

## 2026-12-12 13:44 · gafas · Volver de volar a andar con la palanca, hoja de mandos otra vez y cuerpo bajo la cabeza · hecho
- Qué: de una sesión en Quest. Tras volar, A/X subían y el paso era ×5 («salto ya no salta, no corro»); la única salida era una fila del menú. Ahora la palanca derecha mantenida abajo 0,6 s con el suelo bajo los pies aterriza. El menú de VR tiene filas «Controles» (vuelve la hoja) y «Recentrar»; al entrar, si la cabeza está a más de 0,3 m del cuerpo, la vista se corre para ponerla encima (plataformas y zonas miden desde el cuerpo). No probado en gafas; las causas se leen en el código, no están confirmadas por la grabación.
- Números: gates verdes salvo pruebas ajenas; 715,4 kB gz; pruebas en test/vr-aterrizar-recentrar.test.ts.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `saltar/subir-con-manos`.
- Siguiente: probar en las Quest (misión vr-saltar del Juez de gafas).

## 2026-12-12 14:01 · vr · Caminar moviendo un poco los brazos, sin tener el brazo en alto · hecho
- Qué: nueva opción «Mover los brazos» en Ajustes › Controles › «Andar con las manos en VR»: con las manos sin mandos, mueves un poco los dos brazos como al andar y andas hacia donde miras (más rápido cuanto más grande el movimiento, nunca corre); una sola mano, un pellizco, algo en la mano, el reloj o un panel no te mueven. «Apuntar» sigue de defecto y no cambia. Medidor de esfuerzo (metros de mano por metro andado, % del tiempo con el brazo en alto) para comparar los gestos.
- Números: pruebas nuevas en `test/andar-brazos.test.ts` sobre movimientos sintéticos; no probado en gafas, los umbrales son una primera tanda. Aventura de prueba `vr-andar-brazos` (juez de voz).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (opción nueva, sin cambio de formato). Commit: rama `andar/brazos`.
- Siguiente: probarlo con unas gafas y ajustar BRAZOS_MIN_MS / BRAZOS_TOPE_MS; entrada en version-qa.json del taller.

## 2026-12-12 14:11 · AR · Mesa de cápsulas · hecho
- Qué: señalar, coger y lanzar una cápsula de pesca al suelo o de dardos a la pared. Colocación sin impulso y vuelta a la mesa en la misma sesión.
- Números: 12 pruebas manuales en el Campo de pruebas; planos, manos y cambios de actividad probados con datos simulados.
- Consumo: semana 5 % → 6 % · gpt-6.3-astra.
- Cambio: minor. Rama `ar/mesa-1`.
- Siguiente: validar en visor con manos y mandos.

## 2026-12-13 06:30 · AR · Una entrada para la mesa · hecho
- Qué: «Entrar en AR» abre la mesa de Pesca, Dardos y Mundo sin el botón de pesca aparte. Al salir vuelven los controles del mundo.
- Números: tres cápsulas en el Campo de pruebas. Prueba de navegador: `tools/e2e-piernas/mesa-ar.mjs`.
- Consumo: semana 9 % → 10 % · gpt-6.3-astra.
- Cambio: patch. Rama `ar/entrada-unica`.
- Siguiente: validar colocación en una habitación real.

## 2026-12-13 07:19 · AR · Mesa visible en la escena · hecho
- Qué: el botón de recoger monta también la mesa y el juego activo en la escena. Antes recibían las pulsaciones sin dibujarse.
- Números: la prueba de navegador comprueba las tres cápsulas dentro del campo visual al entrar y al recoger.
- Consumo: semana 11 % → 12 % · gpt-6.3-astra.
- Cambio: patch. Rama `fix/ar-mesa-visible`.
- Siguiente: confirmar la visibilidad en el visor.

## 2026-12-13 07:35 · AR · Mesa de cápsulas al alcance · hecho
- Qué: la entrada en AR usa la mesa redonda de dardos y la coloca desde la posición del visor, sin depender de la cámara del mundo anterior.
- Números: la prueba `tools/e2e-piernas/mesa-ar.mjs` compara la posición con el centro de ambos ojos y comprueba el dibujo de las tres cápsulas.
- Consumo: semana 12 % → 13 % · gpt-6.3-astra.
- Cambio: patch. Rama `fix/mesa-ar-al-alcance`.
- Siguiente: confirmar el alcance con las manos en el visor.

## 2026-12-13 08:01 · AR · El estanque se ajusta al suelo · hecho
- Qué: el aro y el agua se ajustan al borde más cercano del suelo detectado, también al lanzar la cápsula. El espacio de la habitación no sale del visor.
- Números: de 80 cm a 3,2 m de diámetro; sin contorno, 80 cm. Pruebas en `test/ar-mesa.test.ts` y `tools/e2e-piernas/mesa-ar.mjs`.
- Consumo: semana 13 % → 13 % · gpt-6.3-astra.
- Cambio: patch. Rama `fix/estanque-ar-adaptable`.
- Siguiente: probar junto al borde y en el centro de un suelo real.

## 2026-12-15 10:45 · AR · Fishing and the AR table, from Quest QA · hecho
- Qué: the AR capsule table is carried with both hands on its rim (same rim and carry helpers as the darts table); the fishing rod is drawn in the hand and the line leaves from its tip; a bare hand fishes (flick casts, closed hand reels, open lets go); the AR pond sits further in front (its near edge at least 0.9 m from the person); the stray arrow is now the labelled button "Volver a la mesa", pressed with a finger, a fist or a ray, and the pond's line says how to leave.
- Compartido: VR and AR (one code path, the mode only decides where the world is anchored): `canaDeMano` (rod pose, `packages/render/src/cana.ts`), `crearLectorCana` (cast, strike, reel, `features/pesca/mano.ts`), the instruction text (`features/pesca/instrucciones.ts`, used by `lineaAR`).
- Números: unit tests for the rim and carry, the rod pose, the reader, the pond gap and the button; IWER legs `mesa-ar-mover.mjs`, `pesca-ar.mjs` (immersive-ar) and `pesca-vr-comun.mjs` (immersive-vr).
- Cambio: minor. Branch `qa/gafas-pesca-mesa`.
- Siguiente: check on the Quest 3S with real hands.

## 2026-12-15 12:00 · dardos · the AR reset button clears every stuck dart at once · hecho
- Qué: on the headset, pressing reset only put the darts back on the table; the darts already stuck in the wall board stayed there (those of a finished turn for 6 more seconds, those of a turn cut short until the turn ended, and the next dart still counted as dart 2 or 3 of the old turn). Now reset calls the new controller method `dardos.retirar()` (also used by key R and the page button): the player's darts leave the board at once, a running turn is closed so the next dart is dart 1 of a new turn, and a live duel is left alone. The class of bug was a render-side reset that did not own the state it showed (the stuck darts live in the controller); the reset now goes through the owner.
- Pruebas: `test/dardos-retirar.test.ts` (controller, real server) and the leg `tools/e2e-piernas/dardos-ar-reset.mjs` (IWER, Quest 3, wall at 2.4 m: two darts + reset, three darts + reset, next dart is dart 1; also asserts the see-through placement board stays hidden once the board is hung). The leg fails without the fix.
- Siguiente: the green placement ring / see-through board coming back while playing did not show in IWER (button path or table path); `estado().previa` is now exposed so the leg can watch it. Needs a check on the real headset.
- Cambio: patch.

## 2026-12-18 11:33 · Cable visible · El cuadrado del botón indica su estado · hecho
- Qué: el cuadrado bajo cada botón se ve turquesa cuando está listo, oscuro durante la espera y gris al gastarse. Una pulsación confirmada lo vuelve blanco un instante si se permiten los destellos.
- Números: 300 ms de blanco; una geometría de 8 triángulos compartida y un material por color. Sin animación continua.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Commit: rama `cable/visible`.
- Siguiente: probar los dos botones de `cable-cubo` con el juez de piezas.

## 2026-12-18 11:57 · disparadores · Hilos del cable al construir · hecho
- Qué: En Construir, elige un cubo o una fila de Cable para seguir sus hilos de plata. Al confirmar el disparo, un punto blanco recorre el hilo. Al salir, los hilos desaparecen.
- Números: hasta 64 acciones visibles, 30 % de opacidad en segundo plano, 300 ms de recorrido.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Commit: branch `cable/hilos`.
- Siguiente: comprobar la misión `cable-hilos` en el Campo de pruebas.

## 2026-12-18 11:58 · Cable · Colores y filtros por acción · hecho
- Qué: En Construir → Cable, cada acción lleva número, icono, verbo y color. Puedes filtrar las filas por familia y ver cuántos cables tienen destinos rotos.
- Números: 10 acciones, 5 familias y 4 botones de ejemplo nuevos en el Campo de pruebas.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Commit: rama `cable/colores`.
- Siguiente: comparar las insignias y las filas en la prueba `cable-colores`.

## 2026-12-18 11:59 · Cable · Ojo, candado e interruptor · hecho
- Qué: el ojo controla la vista local; el servidor protege reglas con candado y no dispara las apagadas. Estado de disparadores a v2, fichero @1 con `bloqueada` y `activa` opcionales. Se conserva `senal` al guardar.
- Números: 9 pruebas enfocadas en verde, incluidas las de señal, zonas, botón, tarjeta y controles. Dos botones de ejemplo en la misión `cable-lista`.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Commit: rama `cable/lista`.
- Siguiente: conectar los controles de la fila y los estilos de hilo en la integración y comprobar la misión.

## 2026-12-18 12:33 · Cable · Los hilos y las filas muestran la misma regla · hecho
- Qué: En Construir, cada destino lleva el color de su acción. El ojo oculta los hilos solo aquí. El candado explica por qué no se puede editar. Al apagar una regla, su hilo pasa a gris discontinuo y su cuadrado se atenúa sin gastar un uso.
- Números: cuatro misiones en dos idiomas, con pruebas en los jueces de piezas y mecanismos.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Commit: branch `cable/visible`.
- Siguiente: recorrer las cuatro misiones en el Campo de pruebas y comprobar el cajón a 360 px.

## 2026-12-18 14:38 · Listas del mundo · Sitios del mapa · hecho
- Qué: M → Sitios del mapa abre la ventana común. Busca por palabras o voz, filtra por zona y distancia y elige una fila o un dibujo para marcar el destino. Las marcas de la sesión siguen en el mapa.
- Números: 21 sitios en el Campo, 2 vistas y una ruta de 3 llegadas con el guía del mapa.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Commit: branch `cable/listas`.
- Siguiente: usar el mismo contrato para las otras colecciones.

## 2026-12-18 14:54 · Libro · Buscar aventuras · hecho
- Qué: el libro reúne en una cuadrícula o lista las aventuras aceptadas, las terminadas y las ofertas señaladas para quien juega. Permite buscar por palabras, filtrar por estado y duración, comparar pasos y abrir la ficha. La aceptación sigue en la conversación.
- Números: dos grupos de filtro y tres columnas ordenables. El Campo incluye la ruta listas-aventuras en ambos idiomas.
- Consumo: sin medir · gpt-6.3-astra.

## 2026-12-18 15:02 · Cable · Reglas en la lista del mundo · hecho
- Qué: En Construir → Cable, busca por nombre o acción, combina los filtros y alterna entre Lista y Cuadrícula. Cada regla lleva una franja de familia y cada acción conserva su color, icono, número y verbo. Elige la regla para seguir los hilos y editarla.
- Números: franja de 15 px, cuatro grupos de filtro y tres órdenes. En el Campo, las aventuras del cable prueban las reglas mixtas, los candados y las apagadas.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Commit: rama `listas/cable`.

## 2026-12-18 15:02 · L3 · Biblioteca y Colocados en Construir · hecho
- Qué: Añadir abre Biblioteca en Cuadrícula, con filtros por tipo y uso. Objetos del mundo abre Colocados en Lista, con estado, piezas y el botón para subir archivos con permiso. Elegir un objeto lo selecciona y lo encuadra. Sin recorte de filas.
- Números: 14 modelos de biblioteca. Prueba de desplazamiento con 123 objetos. La aventura `listas-objetos` tiene 3 pasos en ambos idiomas.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Rama `listas/objetos`.
- Siguiente: probar con el guía de objetos en el Campo de pruebas.

## 2026-12-18 15:11 · Listas del mundo · Gente cerca · hecho
- Qué: Gente abre la Lista por distancia. Se puede buscar, combinar relación y distancia, ordenar por nombre y elegir un retrato en Cuadrícula para ver la ficha. Amigos y privacidad conserva las amistades locales y los permisos. La lista se actualiza al recibir los conectados, sin sondeo periódico.
- Números: 2 vistas y una aventura de 3 comprobaciones en el Campo, en castellano e inglés.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Commit: branch `listas/gente`.
- Siguiente: conectar los avisos de entrada y salida de la vista al abrir la lista.

## 2026-12-18 17:22 · Listas del mundo · Ventana y borrado del cable · hecho
- Qué: la papelera de la regla y de cada acción pregunta antes de borrar, con foco en Cancelar. Escape cancela. El candado anuncia el cambio sin añadir texto a la fila. El asa de puntos mueve la ventana; Pantalla completa ocupa el hueco entre las barras o toda la altura en móvil. Al salir se recupera la posición y el anclaje.
- Números: dos misiones de tres pasos en ambos idiomas, `cable-lista` y `listas-sitios`.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: patch. Commit: branch `cable/listas`.
- Siguiente: probar el borrado y la ampliación en el Campo de pruebas.

## 2026-12-18 19:38 · Listas del mundo · Pasos del cable · hecho
- Qué: cada regla muestra sus acciones en orden, con controles de teclado y confirmación de borrado. El nombre accesible, el aviso al guardar y la ficha cercana del agente dicen los pasos. El tiempo entre usos se lee aparte.
- Números: misión `cable-cadena` de cuatro pasos en dos idiomas. Sin cambio de formato ni de simulación.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: patch. Commit: branch `cable/listas`.
- Siguiente: escuchar el orden con un lector de pantalla en el Campo de pruebas.

## 2026-12-18 22:33 · Entrada · El primer paso a la vista · hecho
- Qué: El avatar espera a que veas el suelo, termine la carga y cierres las condiciones y la elección de avatar. Si pulsas mientras esperas, suelta y vuelve a pulsar para moverte. Si el suelo no llega, puedes recargar el mundo.
- Números: Con 900 ms de avance bajo la pantalla opaca, el desplazamiento confirmado pasó de 1,75 m a 0 m. La primera orden visible sí movió al avatar y el cubo rojo se recogió una vez.
- Arranque: +1,47 kB en brotli. El control debe filtrar desde el primer tick, antes de cargar los paneles.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: patch. Commit: rama `qa/primer-paso`, sin confirmar.
- Siguiente: Comprobar la entrada y el tacto de los mandos en móvil y visor reales.

## 2026-12-20 21:05 · Correcciones · Relevo, encargos, voz, guardado y teletransporte · hecho
- Qué: Al salir se retiran las órdenes pendientes, la presencia en zonas y el permiso individual de vuelo. El siguiente ocupante no hereda mensajes ni encargos. Las visitas por enlace no reciben voz. Cambiar de nombre invalida el turno en curso y descarta las frases cercanas pendientes. Cancelar por chat detiene el trabajo pendiente sin deshacer lo enviado. Dos acciones de construcción simultáneas se ejecutan en orden. Se puede abrir otro encargo al recibir el cierre inequívoco del anterior. Si el envío se interrumpe, su respuesta no confirma el trabajo de otra persona. Si falta una confirmación indistinguible de otra, no se puede volver a construir hasta recibir las respuestas pendientes o iniciar otra sesión. Mover y borrar indican qué identificador usar. Se reintenta el guardado fallido y se conservan los borrados y la versión al compactar. El diario de sesiones cuenta bytes y registra la salida tras una acción aceptada. Ambos diarios separan las líneas cortadas del primer registro nuevo. El teletransporte y el ajuste de resolución usan el tiempo entre dibujos.
- Números: En memoria, tras 14 envíos omitidos, el nombre del nuevo vecino solo llega con la siguiente actualización de posiciones. Con relevo inmediato y el mismo alias, el banco queda en x=2. Con el primer acuse retrasado, el primer encargo no construye y los tres siguientes sí. Pasan las 26 pruebas de solapamiento, las 7 de reapertura y las 6 de interrupción del envío. Tras dos fallos de escritura se recupera el almacén vacío en la versión 2. A 30, 60 y 120 Hz simulados, la salida y la llegada aisladas terminan a un dibujo como máximo de la referencia sin tope.
- Consumo: sin medir por tarea · gpt-6.3-astra.
- Cambio: patch. Sin commit en la rama `fix/audit-engine-1912`.
- Siguiente: Comprobar en el Campo de pruebas el relevo, la voz, el guardado al volver y el viaje con límite de cuadros. Las carreras entre mensajes y los fallos de disco se comprueban en ensayos aislados.

## 2026-12-21 20:45 · Entrada · La primera W te mueve · hecho
- Qué: Una tecla o palanca que ya estaba pulsada cuando el mundo te cede el control cuenta como el primer paso; no hace falta soltar y volver a pulsar. Lo pulsado y soltado bajo la pantalla de carga sigue sin mover.
- Números: nueve piernas del navegador que fallaban con «el jugador no se mueve» pasan; el desplazamiento bajo la pantalla opaca sigue en 0 m.
- Consumo: sin medir.
- Cambio: patch.

## 2026-12-21 21:45 · Entrada · Juez de QA de la última ronda y cifra de restauración grande · hecho
- Qué: Un juez nuevo del Campo de pruebas (14 aventuras de prueba) reúne la primera W, las órdenes cortas, los personajes, las restauraciones grandes, colocar una sola vez y el reinicio del servidor. La ficha técnica suma la cifra de comprobar una restauración grande y la del último sitio tras un reinicio.
- Números: bloqueo del hilo al comprobar 10 000 objetos: 23,0–33,8 ms frente a 63–80 ms (tope 50 ms).
- Consumo: sin medir.
- Cambio: patch.

## 2026-12-21 22:13 · Conexión · «Reintentar» queda sobre la pantalla de carga · hecho
- Qué: Si la conexión se cae mientras el mundo carga, el aviso con «Reintentar» se ve por encima de la pantalla de carga y se pulsa con ratón o teclado (antes quedaba tapado).
- Números: la pierna carga-caida falla en la base (el botón está tapado) y pasa con el arreglo; reconexion, primer-paso, carga-fallo, chromium y https siguen en verde.
- Consumo: sin medir.
- Cambio: patch.

## 2026-12-21 23:12 · Mundo · El zip del mundo ya no lleva dónde estuvo cada persona · hecho
- Qué: Al descargar el mundo en zip, el fichero que guarda el último sitio de cada persona (para volver tras un reinicio) se queda en el servidor y no viaja. Restaurar un zip sin él no rompe el reinicio: cada persona vuelve al punto de aparición. El Campo de pruebas suma la aventura de cortar la red al cargar.
- Números: la prueba nueva del zip falla en la base (el inventario traía sesion.json y sesion.jsonl) y pasa con el arreglo.
- Consumo: sin medir.
- Cambio: patch.

## 2026-12-22 00:20 · disparadores · Esperas entre las acciones de una regla · hecho
- Qué: cada acción de una regla (desde la segunda) puede llevar una espera antes, de 0 a 60 s, que cuenta el servidor. Se elige en el paso del editor del cable y se dice en la frase («espera 2 s»). Campo opcional `espera` al final del receptor en `disparadores.json`: cambio que solo añade; sin simulación ni huella.
- Números: 0–60 s en ticks de 20 Hz; las esperas se suman a lo largo de la cadena; tope de 512 acciones pendientes.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: sin commit (parche en copia).
- Siguiente: comprobar la misión `cable-espera` en el Campo de pruebas.

## 2026-12-22 00:34 · vr · Guía de movimiento con manos y ayuda de muñeca según el dispositivo actual · hecho
- Qué: al empezar VR sin mandos sale una guía de movimiento, un gesto por paso según `controles.gestoAndarVR` (apuntar o remar), con «Siguiente» y «Saltar guía»; omitirla o acabarla se recuerda en este navegador y no se repite. La muñeca (Ajustes › Ayuda de movimiento) muestra la ayuda de lo que sostienes ahora y cambia de manos a mandos sin reiniciar la sesión. La página cablea `menuVR.ayuda.alEntrar()` (cuando los extras de VR ya se ven, con reintento al cambiar las fuentes de entrada), `menuVR.ayuda.refrescar()` y el evento `salto` de las manos (`apps/plaza/guia-vr-cable.ts`). Docs: `docs/extender/vr-mandos.md`.
- Números: `test/guia-vr.test.ts`, `test/xr-menu-ayuda.test.ts`, `test/guia-vr-cable.test.ts` en verde (ver el README de la hoja). Sin prueba en visor: criterio «sin mandos» = ninguna fuente con mando y alguna con mano, sin contrastar en una Quest real.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: sin commit (copia sin git), rama prevista `motor-web-3d/t_c6df444b-vr-estanque-mostrar-la-gu-a-de-movimient`.
- Siguiente: probar en el Campo de pruebas con visor (aventura `qa.json`); contrastar con `vr-pesca-guia` y `vr-pesca-reabrir` de `ola/qa-pesca-vr`.

## 2026-12-22 00:51 · Listas del mundo · Catálogo de aventuras del servidor · hecho
- Qué: misiones v16 publica a cada jugador el catálogo de aventuras que puede coger (eventos `catalogo` y `catalogoFila`: id, título, pasos, quién la da). La lista de Aventuras muestra título y duración reales antes de hablar con la guía y el filtro por duración funciona. Cambio de formato que solo añade. Se borra el límite de `docs/extender/lista-mundo.md`.
- Números: `test/misiones-catalogo.test.ts` y `test/libro-aventuras-catalogo.test.ts`; el libro trae un evento más por jugador (9 en vez de 8 en la prueba de tick).
- Cambio: minor. Rama `cable/listas`.
- Siguiente: la misión de QA `catalogo-aventuras` (propuesta en `qa.json`).

## 2026-12-22 00:58 · Ventanas · Cerrar con el aspa · hecho
- Qué: ninguna ventana pinta ya la cápsula «Esc»; el control de cerrar es solo el aspa. Escape sigue cerrando y «Close»/«Cerrar» sigue como nombre accesible y tooltip.
- Cambio: `apps/plaza/cerrar.ts` ya no escribe `<kbd class="cierre-tecla">`; se quitan sus reglas en `cerrar.css` y `marco-casa.css`; pruebas `test/cerrar.test.ts`, `test/marco-casa.test.ts` y la pierna e2e `paneles-flotantes` ajustadas. Sin tocar simulación ni huella.
- Siguiente: misión de QA «aspa» en el mundo de QA.

## 2026-12-22 00:58 · gafas · El texto «Menú» del reloj de muñeca llega a contraste 4,5:1 · hecho
- Qué: el relleno del botón «Menú» del reloj pasa a un turquesa más oscuro del mismo tono (`RELLENO_MENU` en `muneca.ts`: reposo #016B7A, encima/abierto #015966). Antes #F9EBDC sobre #017C8D daba 4,2:1 y sobre #018EA1 (encima/abierto) 3,33:1. Ahora 5,3:1 y 6,8:1, también para la hora bajo «Menú». Solo el módulo de render; `COLOR` compartido no cambia.
- Medido, no visto en gafas: `test/vr-muneca-contraste.test.ts` (4 pruebas) lee el relleno y el color realmente pintados por `dibujarReloj` en siete estados. El fondo (agua, suelo) no altera la razón: el relleno es opaco. Sin comprobar en un visor.
- No cambia: tamaños de letra, estados (encima y abierto siguen compartiendo relleno; encima conserva su aro), iconos, borde.

## 2026-12-22 00:58 · qa · Tres jueces de QA nuevos (ventanas y listas, pesca en VR, manos y muñeca) · hecho
- Qué: el modo QA pasa de veinte a veintitrés jueces y suma 35 pruebas de las hojas locales (cerrar, burbuja única, restaurar el mundo, catálogo, pesca con gafas, guía y ayuda de movimiento, reloj de muñeca).
- Cambio: `qa-pruebas.json` (3 jueces, 35 pruebas), `qa-puestos.json` de la plantilla y de su copia de demo, `test/qa-aventura.test.ts` y `docs/extender/modo-qa.md`. Datos genéricos, sin tocar simulación ni huella.
- Siguiente: `cable-espera` entra cuando el mundo de QA tenga su regla de espera; las pruebas de visor se hacen en un Quest.

## 2026-12-22 01:07 · qa · La regla «Espera de cadena» y su prueba de QA `cable-espera` · hecho
- Qué: el Campo de pruebas tiene la regla de botón `wait-chain` en (9, 2,5): 1 explota en el aire; espera 2 s; 2 da el paso de la aventura `cable-espera`. Entra la prueba `cable-espera` con su juez `qa-juez-espera` (el de mecanismos ya tenía sus 14). El modo QA pasa de veintitrés a veinticuatro jueces y de 296 a 297 pruebas.
- Cambio: `disparadores.json` (y su traducción) y `aventura/misiones/cable-espera.json` en la plantilla `qa-range` y en su copia de demo, `qa-puestos.json` de ambas, `qa-pruebas.json`, `test/cable-espera-qa.test.ts`, `test/qa-aventura.test.ts` y docs de QA. Solo datos de plantilla y de QA: sin tocar código de piezas, simulación ni huella.
- Siguiente: ver la regla en el Campo de pruebas en vivo (sin navegador en esta hoja).

## 2026-12-22 04:36 · interfaz · el panel de contadores ya no tapa el minimapa · hecho
- Qué: junto a un contador, su panel se dibujaba encima del minimapa, el reloj y el botón de aventuras, y en el móvil encima de los botones de acción. Ahora va en la columna izquierda, bajo la ficha del personaje, y en el móvil ocupa una fila por contador.
- Números: 30 de 30 medidas con el panel a la vista, sin solape (15 tamaños, dos densidades).
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch.
- Siguiente: probarlo en un móvil real.

## 2026-12-22 08:17 · interfaz · la ficha del objeto ya no tapa lo elegido en móviles estrechos · hecho
- Qué: hasta 400 px de ancho, al construir con el dedo, la ficha subía hasta el centro y tapaba el objeto elegido. Ahora mover, girar y escala van en la fila del título; en pantallas bajas los números se desplazan y las acciones siguen a la vista.
- Números: a 360 × 740 la ficha pasa de 282 a 210 px de alto; pierna constructor-tactil verde a 360 × 640, 360 × 740, 390 × 844 y 420 × 800 (emulado).
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch.
- Siguiente: probarlo en un móvil real.

## 2026-12-22 08:39 · QA · prueba del panel de contadores junto al minimapa · hecho
- Qué: el juez de ventanas pide mirar, junto a un contador, que el panel sale a la izquierda y no tapa el minimapa, el reloj ni los botones.
- Números: una prueba más; el juez queda en 13 de 14.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch.
- Siguiente: pasarla en PC y en un móvil real.

## 2026-12-22 09:04 · qa · La consola «Voz QA / Terminar QA» con el aspecto de la web · hecho
- Qué: mismo marco, radio, letra y colores que los botones y la píldora de estado de la plataforma web, con los tokens del motor. Solo «Sí, terminar» va en rojo. Las palabras, el orden y lo que hace cada botón no cambian. Prueba de QA nueva: `consola-componente`.
- Arreglo: en el móvil en vertical, el aviso «Dardos: jugar en…» tapaba la consola y no dejaba pulsar «Terminar QA»; ahora sale debajo de ella y de la tarjeta de suceso.
- Números: botones de 36 px de alto con zona de toque de 44 px; contraste de texto de al menos 4,5:1 (`test/voz-qa-aspecto.test.ts`).

## 2026-12-22 09:04 · qa · Rincón propio para la IA residente del Campo de pruebas · hecho
- Qué: el Campo tiene un sitio nuevo, «Rincón de Ursa» (-20, -27), con cartel, punto en el mapa y línea en los carteles de la llegada. La guía de gente pasa de (-12, 0) a (-13, 0): nadie queda a menos de 12 m del círculo donde aparece la gente. Prueba de QA nueva: `consola-rincon`.
- Números: ningún id de objeto existente cambia (75 → 76 cosas). La ruta de la residente se comprueba con `HABITANTE=<fichero> node --test test/rincon-residente-qa.test.ts`.
- Arreglo: un habitante recién llegado ya no se queda parado en la entrada si hay alguien a su lado; se queda con la gente cuando ha llegado una vez a su paseo.
- Siguiente: la ruta de la residente vive fuera del motor y se instala aparte.

## 2026-12-22 09:05 · QA y ficha · Entrar como uno mismo: nombre propio y sesiones que continúan · hecho
- Qué: la ficha y la tarjeta muestran el nombre que ven los demás y la ficha tiene «Cambiar nombre». `tools/qa-continuar.ts` pasa de una sesión de QA a la siguiente el nombre, las misiones, las pruebas contestadas, la bolsa, los bienes, la cesta de pesca y el avatar de la casa de cada persona, sin papeles, vetos ni construcciones.
- Números: 22 pruebas verdes en `test/qa-continuar.test.ts` y `test/chat.test.ts`; prueba `ficha-nombre` en la lista de QA (299).
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: rama `ola22/listas`.
- Siguiente: conectar la herramienta en el lanzador de la QA.

## 2026-12-22 09:10 · motor · catálogo de funciones con la entrada de cada una (MIS-293) · hecho
- Qué: cada función del motor dice por dónde se llega a ella (interruptor, menú, Construir o fichero del mundo), y cada versión publica esa lista en `funciones-motor.json`, junto a las plantillas de mundo.
- Detalle: cada `features/*/feature.ts` declara `entrada: { via, donde? }`, leída del código; `defineFeature` valida el campo. `tools/funciones-motor.ts` escribe el fichero (`numinia-engine/catalogo@1`) y `tools/publicar-version.sh` lo adjunta a la release. `test/funciones-motor.test.ts` falla si falta una `entrada`, si nombra un rótulo que la página no tiene o si da una tecla que no es la de esa acción.
- Números: 60 funciones en 59 carpetas (`misiones/` trae `pnj` y `misiones`): 25 `interruptor`, 15 `menu`, 8 `construir`, 11 `fichero`, 1 `ninguna` (`burbuja`); 7 carpetas de plantillas. Una prueba más (`entradas`) en el Campo de pruebas.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor (campo opcional nuevo en la declaración y un fichero nuevo en la release; nada existente cambia).

## 2026-12-22 09:16 · gafas · La altura del reloj de muñeca se elige · hecho
- Qué: ajuste nuevo «Altura del reloj en VR» (`controles.alturaRelojVR`), de 5 a 10 cm sobre la muñeca, de 1 en 1. Está en los ajustes y en la muñeca, y cambia al momento. Por defecto, 8 cm: quien no lo toque no nota nada.
- Números: `test/vr-reloj-altura.test.ts`, 7 pruebas: el disco queda a 8 cm sin tocar nada y a 5 y 10 al pedirlo, con mano y con mando. Sin probar en gafas.
- Consumo: sin medir · Opus 5.6.
- Cambio: minor. Commit: rama `ola22/reloj`.
- Siguiente: comparar 5 y 8 cm con el visor (`vr-pesca-reloj`).

## 2026-12-22 09:18 · gafas · Apuntar o Remar, desde la muñeca · hecho
- Qué: «Andar con las manos en VR» sale también en los Ajustes del menú de muñeca. Con − o + se pasa de Apuntar a Remar y vuelta, sin salir de VR. Por defecto sigue Apuntar y las filas de siempre siguen en su orden.
- Números: `test/vr-gesto-muneca.test.ts`, 3 pruebas sobre el registro real de ajustes; las 3 fallan sin el cambio. Sin probar en gafas.
- Consumo: sin medir · Opus 5.6.
- Cambio: minor. Commit: rama `ola22/reloj`.
- Siguiente: probar Remar con el visor (`vr-pesca-remar`).

## 2026-12-22 09:20 · pantalla · Restaurar el mundo con más seguro y pantalla sin entradas sueltas · hecho
- Qué: la pregunta de «Restaurar el mundo» deja el foco en «No» (antes en «Sí»: una tecla mantenida podía confirmar) y Escape responde «No» sin cerrar la ventana. Se retira «Lo cercano» entero (botón, panel, tecla, sección y fila del menú de VR); lo de alrededor sigue en el mapa (M) y en Gente (Tab), y se conservan los datos de proximidad y el área de interés. «Cápsulas» deja de tener botón propio: se lanzan y recogen desde la Bolsa, la barra de acciones y la tarjeta de cada una. La ventana Entorno usa la carcasa y el arrastre comunes, solo impide seleccionar texto en sus controles, y se le puede dar una tecla en Ajustes → Controles.
- Qué, además: «Funcionalidades» es una ventana aparte de Entorno, con un interruptor por función o pieza que enseña lo que dice el servidor; colocar la diana o el estanque pasa a su fila y al menú de VR. Prueba de QA `funciones-ventana`. La caja táctil del norte ya no se sale 2 px por arriba en un móvil de 360 px.
- Números: `test/hud-alinear.test.ts`, `test/funcionalidades-panel.test.ts`, `test/reset-mundo.test.ts`, `test/capsulas-bolsa-ui.test.ts`, `test/avatar-diagnostico.test.ts`. El lienzo del menú de VR vuelve a medir lo que ocupan sus filas.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: rama `ola22/pantalla`.
- Siguiente: verlo en el Campo de pruebas; el menú de VR, en un visor.

## 2026-12-22 09:20 · QA · Cuatro pruebas del estanque con visor · hecho
- Qué: el juez de pesca en VR suma `vr-pesca-ritmo`, `vr-pesca-apuntar`, `vr-pesca-remar` y `vr-pesca-reloj`. `vr-pesca-lanzar` pide ahora mover antes la caña despacio, para ver que así no lanza.
- Números: el juez pasa de 9 a 13 pruebas (tope 14) y la lista de 298 a 302. Todos los textos, por debajo de 160 bytes.
- Consumo: sin medir · Opus 5.6.
- Cambio: patch. Commit: rama `ola22/reloj`.
- Siguiente: hacerlas con el visor en el Campo de pruebas.

## 2026-12-22 09:24 · trampolin · Plataformas de salto hasta 25 m, con impulso íntegro y sin losa opcional · hecho
- Qué: una plataforma de salto lanza siempre a la altura fijada, se pulse o se suelte la tecla que sea; el máximo sube de 20 a 25 m y `losa: false` deja de dibujar la losa cuando el mundo ya pone su modelo.
- Cómo: soltar el salto recortaba el lanzamiento (unos 8 m en vez de 24). El bit 32 de la columna `pad` marca el lanzamiento hasta aterrizar o echar a volar. Mientras dura no hay segundo salto en el aire: eso cambia en las plataformas que ya existían.
- Huella: la de referencia no cambia; solo difiere el estado de quien va lanzado por una plataforma. El bit viaja en un hueco que ya existía (6 bits).
- Números: `test/trampolin.test.ts` (1 a 25 m, cima a ±10 %) y `test/trampolin-prediccion.test.ts` (misma cima con cualquier botón).
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: rama `ola22/vic`.
- Siguiente: verlo en el Campo de pruebas (`trampolin-saltar`).

## 2026-12-22 09:25 · naturaleza · Solo la fauna: pájaros e insectos sobre el suelo propio del mundo · hecho
- Qué: un mundo con su propio suelo puede pedir los pájaros, mariposas y luciérnagas con `"fauna": { "solo": true }` en `naturaleza.json`, sin relieve, árboles, hierba, estanque, cambio de cielo ni colisión nueva. Sin esa clave no cambia nada.
- Cómo: la página, la simulación, los objetos y las cápsulas leen `soloFauna` y dejan el suelo como estaba. El esquema `naturaleza@1` admite la clave.
- Límite: la fauna vuela sobre y = 0 (o sobre el espacio base); un suelo elevado hecho con un modelo no se muestrea.
- Números: `test/naturaleza-solo-fauna.test.ts`; como mucho 3 dibujos por cuadro. Coste en móvil sin medir.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: rama `ola22/vic`.
- Siguiente: verlo en el Campo de pruebas (`fauna-sola`).

## 2026-12-22 09:27 · avatares · Un mundo puede marcar uno de sus avatares como el de por defecto · hecho
- Qué: `"porDefecto": true` en un avatar de `entorno/avatares.json` se lo pone a quien no ha elegido ninguno. Una elección guardada gana siempre y las IA conservan su cuerpo. Ningún mundo lo trae activado: sin la marca, todo sigue igual.
- Números: `test/avatares-mundo-defecto.test.ts` (lector, página, elección guardada, IA y mundo sin marca). Simulación y huella sin tocar.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: rama `ola22/vic`.
- Siguiente: verlo en el Campo de pruebas (`avatar-por-defecto`).

## 2026-12-22 09:41 · pruebas · La prueba de navegador del impulso no falla cuando el ordenador va cargado · hecho
- Qué: la pierna `impulso` salía en rojo con el equipo cargado y el motor estaba bien. Tres causas, las tres del arnés: contaba los sonidos en el registro de sucesos, que solo guarda los 32 últimos; pulsaba «durante la espera» cuando los 2 s ya habían pasado; y repetía el impulso hacia donde podía no haber sitio. Ahora anota dentro de la página en el momento en que ocurre (`tools/e2e-impulso-anota.mjs`), decide «en espera» por la cuenta de la simulación y vuelve por el camino recorrido. Ningún tiempo de espera sube.
- Números: 3 pruebas nuevas (`test/impulso-anota.test.ts`); ni huella ni formato de red cambian.
- Consumo: sin medir.
- Cambio: patch. Commit: branch `ola22/barra`.
- Siguiente: nada pendiente en esta pierna.

## 2026-12-22 09:41 · construir · La barra de construir baja junto a la barra de acciones · hecho
- Qué: en ordenador, la barra de construir deja el centro de arriba y se coloca abajo, justo sobre la barra de acciones; sus cajones se abren hacia arriba. Sigue la altura real de la barra de acciones: si esta enseña la segunda fila, la de construir sube con ella. En ventanas de 900 a 1299 px va a la derecha con la barra de acciones y la tarjeta del objeto acaba por encima.
- Números: 2 pruebas nuevas (`test/construir-barra-abajo.test.ts`) y una prueba en el Campo (`construir-barra-abajo`); ni huella ni formato de red cambian.
- Consumo: sin medir.
- Cambio: minor. Commit: branch `ola22/barra`.
- Siguiente: verlo en el Campo de pruebas.

## 2026-12-22 14:30 · puerta · Los fallos de entrada ya no se quedan en «Cargando» · hecho
- Qué: si la conexión cae antes de entrar, o se va la red, o el servidor está caído y ya no se puede descargar nada, sale el aviso con «Reintentar» y «Salir».
- Números: pierna `carga-puerta.mjs`, tres casos, en rojo sin el arreglo y en verde con él.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola22/puerta`.
- Siguiente: decidir si «Reintentar» puede seguir recargando la página.

## 2026-12-22 14:31 · funciones · El catálogo dice dónde está cada interruptor · hecho
- Qué: los interruptores pasaron a la ventana «Funcionalidades»; la `entrada` de cada función y las páginas que la describen ya lo dicen. Dos sitios de menú ganan su sección y las plataformas de salto dicen 1–25 m.
- Números: 60 funciones cotejadas; una prueba nueva falla si `donde` nombra la ventana equivocada.
- Cambio: patch.

## 2026-12-22 14:32 · objetos · a send delivered twice places one thing · hecho
- Qué: the dropped file, the brush stroke and `duplicar` now carry the operation number `colocar` already had; a repeated send only repeats the receipt. Two QA texts and the compatibility notes now match what the engine does.
- Formato: additive change. `objetos.duplicar` gains `op` (int 0-65535, default 0) as its last field. A sender that encodes from the server's catalogue and gives no number keeps working; bytes hand-encoded in the old shape would be rejected.
- Números: 4 new tests in `test/acuse-doble.test.ts` (3 fail without the change). Reference fingerprint unchanged.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: branch `ola22/acuse`.
- Siguiente: number the other creating verbs (spaces, elements, triggers).

## 2026-12-22 14:39 · pruebas · La pierna del impulso vuelve a pasar la comprobación de tipos · hecho
- Qué: `tools/e2e-impulso-anota.mjs` tiene ahora sus tipos (`tools/e2e-impulso-anota.d.mts`), como el resto de guiones que importan las pruebas.
- Números: `npm run tipos` de 1 error a 0.
- Consumo: sin medir.
- Cambio: patch. Commit: branch `ola22/pies`.
- Siguiente: nada.

## 2026-12-22 14:40 · vr · el minimapa vuelve al menú de la muñeca · hecho
- Qué: la sección «Dónde estoy» del menú de VR dibuja otra vez el minimapa del ordenador (mismos marcadores, formas y colores, su zoom y «gira con la cámara»), junto a la lista de sitios, en lugar del dibujo de puntos. «Lo cercano» sigue fuera.
- Números: `test/mini-vr.test.ts` (8 pruebas) y una más en `test/mapa-reloj-xr.test.ts`; la pierna `menu-vr` lo mira en el visor emulado (IWER). Sin probar en un visor real.

## 2026-12-22 14:50 · Mundo zip · Restaurar un mundo no deja el servidor parado, y solo entra una subida a la vez · hecho
- Qué: al subir la copia de un mundo, el servidor cede un turno entre desempaquetar y comprobar los datos, y la comprobación lee, interpreta y pliega cada fichero en pasos separados. Dos subidas a la vez ya no entran las dos, y quien se va a media subida no deja el servidor marcado como ocupado.
- Números: con un mundo de 10 000 objetos, la espera más larga de `/health` al rechazar un zip pasa de 53–59 ms a 20–24 ms (mediana de 7 subidas, 5 pasadas alternas por lado). Pruebas nuevas en `test/mundo-zip-subida.test.ts` y una en `test/restaurar-bloqueo.test.ts`.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola22/zip`.
- Siguiente: la prueba de reloj de pared sigue fallando con la tanda completa en un PC muy cargado.

## 2026-12-22 15:00 · construir · Las ventanas de construir no tapan las barras · hecho
- Qué: Building on a computer: list, library, Environment and Features windows no longer cover the dock or the action bar, and Escape on a tooltip no longer leaves build mode.

## 2026-12-22 15:30 · pruebas · Las piernas de cápsulas van por la Bolsa · hecho
- Qué: las pruebas de navegador de las cápsulas lanzan y recogen desde la pestaña «Cápsulas» de la Bolsa; el botón suelto que pulsaban ya no existe.
- Números: dos piernas (capsulas, lanzado) con las mismas afirmaciones de comportamiento, más dos sobre el aviso de rechazo.
- Cambio: patch.

## 2026-12-22 16:40 · textos · switches named in the Features window, not Entorno · hecho
- Qué: docs, world templates, page comments and e2e legs now say that function and piece switches live in the Features window. Nature, base space, elements and the world's settings stay in Entorno. The stale `(Entorno)` mentions go out; the `lo cercano` row in BACKLOG (V4) is retired and J13 no longer mentions it.
- Formato: none. No code path changed; comments and text only.
- Números: `test/funcionalidades-panel.test.ts` 9/9 green. The R-4 check that read person and company names out of the code is removed from that test. The reference fingerprint pinned in `test/engine.test.ts` is `6b1ef57c`; AGENTS.md still cites `7e630965`, left for the owner to change.
- Consumo: sin medir · claude-haiku-5-5.
- Cambio: patch. Commit: branch `ola22/textos`.
- Siguiente: confirm with the owner that «Lo cercano» is retired for good, and fix the `qa-pruebas.json` and `tools/indice-funciones.ts` lines listed in VIAS.

## 2026-12-22 16:43 · qa · Continuidad de sesión solo de quien probó, y remate de la barra de construir · hecho

- Qué: la sesión de QA nueva copia nombre, bolsa, misiones y bienes solo de quien tiene ficha `qa:` en la anterior. Con una ficha de objeto abierta, Cable, Entorno y Funcionalidades se apartan y no la tapan; los botones de la barra, los huecos y la voz usan el tooltip de la casa; «Nada seleccionado» se borra al abrir una ficha.

## 2026-12-22 16:50 · Servidor · El mundo descansa cuando se queda vacío, y un mundo puede llevar su propia versión del motor · hecho
- Qué: aviso privado, botón para seguir y salida por inactividad. El portero arranca los mundos al entrar, deja dormir los vacíos, limita cuántos hay encendidos y cuenta los rechazos. Cada mundo del registro admite ahora `motor`, la carpeta de otro motor construido: ese mundo se arranca con su código y su página, y los demás siguen con el del portero. Añade el mensaje 20, un byte opcional al latido y el cierre 4009.
- Números: 30 minutos sin actividad, aviso durante el último minuto y 5 minutos sin visitantes bajo el portero. Son ajustes, no medidas de capacidad.
- Arranque: +1,2 kB en brotli (medido en la rama de origen). El detector de actividad debe escuchar desde la primera entrada y el aviso ha de funcionar aunque se pierda la red.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: rama `ola22/portero`.
- Siguiente: poner las seis pruebas de mundos que duermen en un juez con sitio.

## 2026-12-22 16:55 · qa · La consola de QA no tapa la barra de arriba · hecho

- Qué: en ordenador, la consola de QA se aparta a la izquierda de la barra de arriba, o baja si no cabe. La prueba de recoger cápsulas nombra el botón que hay en la Bolsa.

## 2026-12-22 16:57 · luz · Relleno aparte para gafas y móvil · hecho

- Qué: un mundo puede fijar la luz de relleno de gafas y móvil (`luz.ambienteSinHdr`) sin cambiar el aspecto en ordenador; sin el dato, todo se ve como antes.

## 2026-12-22 17:11 · Campo de pruebas · Auditorio en Marte · hecho
- Qué: el Campo de pruebas trae el Auditorio en Marte 130 m al este de la plaza (cúpula, pantalla grande, anteojo, astrónomo y la aventura «El lucero azul») y su paso de prueba. El cielo de estrellas (CC BY-SA) no viaja.
- Números: 73 piezas, 8 ficheros. Pruebas: mundo-nuevo-qa-range y qa-aventura 25/25.

## 2026-12-22 17:40 · motor · headset re-entry and the music panel on a phone · hecho

- Qué: a second headset session could hand a frame with no time and leave the avatar stuck (NaN); the loop now falls back to the clock. On a phone the music panel sits under the event card and the darts notice. The headset check comes in again before pressing the exit button.

## 2026-12-22 18:25 · cable · A button can be used without being drawn · hecho
- Qué: a button accepts `invisible: true` (also the «Not drawn» box in Wiring): no block, floor square or name plate, and it is still pressed by key, tap, headset, accessible button and agents. Absent, nothing changes.

## 2026-12-22 23:18 · red · banco de red que se repite en segundos · hecho
- Qué: `node tools/red-banco.ts` mide sin navegador ni esperas los cortes de red, el jitter y una conexión atascada, con el servidor y el cliente del motor, y da siempre los mismos números.
- Números: cola de entradas tras cortes de 2, 4, 8 y 20 pasos: 2, 4, 7 y 7; imagen congelada con parones de 300 ms cada 3 s: 6,8 %; voz enviada a una conexión atascada en 5 s: 652 000 B. La batería tarda unos 0,2 s.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola23/a03-m5`.
- Siguiente: arreglar la cola de entradas y la imagen congelada, y apretar los umbrales de `test/red-banco.test.ts`.

## 2026-12-22 23:21 · física · Los empujes ya no atraviesan muros · hecho
- Qué: un muro para aunque te empujen varias cosas a la vez o una plataforma te lance muy fuerte.
- Números: empuje y paso horizontal saturan a 2 m por tick y eje; todo paso de más de 0,25 m se anda en trozos. Plaza de 1.000 sin cambio; 1.000 corriendo entre 512 cajas, p50 de 0,33 a 0,40 ms por paso. Huella 6b1ef57c intacta.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola23/a02-m1`.
- Siguiente: recortar la entrada de las órdenes antes del cuadrado (A02-M2).

## 2026-12-22 23:21 · servidor · ningún fichero subido puede tirar el servidor · hecho
- Qué: un avatar, modelo o trazo mal formado se rechaza con su motivo; antes podía apagar el mundo a todos los que estaban dentro. Un fallo inesperado al guardar responde 500 y queda en el registro.
- Números: 10.000 ficheros estropeados con semilla fija por la ruta de subida: 10.000 respuestas, 0 sin capturar, /health 200.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola23/a05-m1`.
- Siguiente: nada.

## 2026-12-22 23:22 · agentes · Una IA puede cancelar lo que ha pedido · hecho
- Qué: el puente atiende `notifications/cancelled`: la petición cancelada no recibe respuesta y no hace nada más en el mundo (colocaciones, cambios en cola, esperas de llamada y voz). Lo ya hecho no se deshace; las demás peticiones siguen.
- Números: 5 pruebas nuevas en `test/mcp-cancelar.test.ts`.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola23/a06-m2`.
- Siguiente: nada.

## 2026-12-22 23:23 · IA · Una IA cambia solo lo que ha puesto ella · hecho
- Qué: una IA ya no mueve ni borra lo que han puesto otros, salvo que el dueño del mundo lo permita con /ia-ajeno sí; al mirar sabe qué es suyo y qué es de otro. Las personas siguen igual.
- Números: 5 pruebas nuevas en test/objetos-ia-ajeno.test.ts.
- Consumo: sin medir · Claude Sonnet 5.
- Cambio: minor. Commit: rama `ola23/a06-m8`.
- Siguiente: integrar con la tanda ola 23.
- Corrección: una IA tampoco cambia lo ajeno montando un cable ni cambiando el suelo.

## 2026-12-22 23:26 · mundos · una orden comprueba un mundo entero · hecho
- Qué: `npm run check -- <carpeta del mundo>` pasa entorno/, aventura/, mundo.json, ficheros y licencias por los lectores del servidor, sin abrir puertos ni escribir; `--json` da fichero y sitio de cada fallo.
- Números: las seis plantillas, 0 problemas; los 7 ficheros rotos de la auditoría salen los 7; un fallo plantado por tipo de fichero, todos salen.
- Consumo: sin medir · Claude Sonnet.
- Cambio: minor. Commit: rama `ola23/a07-m1`.
- Además: un guardado de `datos/` con el que el servidor no arrancaría es un error con su fichero; una entrada muy anidada ya no tumba la carga; faltas de modelo o vídeo propios; la orden dice en una línea lo que no cubre.
- Avisos: lo que no impide arrancar (una función apagada con su guardado roto) sale como aviso, no como error.
- Siguiente: que los lectores de entorno/ digan por el canal de descartes los valores sueltos que aún callan.

## 2026-12-22 23:29 · Funciones · Cada campo de cada verbo dice qué significa · hecho
- Qué: los 413 campos de los verbos llevan su significado y unidad en el catálogo (`explica`). Una función nueva con un campo sin explicar no carga y el error nombra el campo. La página no lleva esos textos.
- Números: catálogo por red 302 633 → 325 639 B (gzip 63 761 → 68 341 B). Primera carga brotli 613,8 → 615,0 kB (tope 650). Huella y formato de mensajes sin cambios.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola23/a06-m7`.
- Siguiente: explicar también los campos de eventos.

## 2026-12-22 23:34 · mando · Jugar con mando · hecho

- Qué: enchufas un mando y juegas: saltar, correr, usar, la ficha, el mapa, los ajustes y los menús. La rueda y los nombres siguen en Y y View mantenidos.
- Cómo: `apps/plaza/mando.ts` solo se descarga al conectar un mando; con un panel delante el mando recorre el panel y no toca el mundo. Tres pruebas nuevas en el Campo de QA (juez del mando).
- Números: pierna `tools/e2e-piernas/mando.mjs` en verde. Sin probar con mandos físicos.
- Correcciones: el botón que cierra un menú o la rueda no hace nada más hasta soltarlo; el mando se lee una vez por muestra y se reparte en un solo sitio; donde el anfitrión prohíbe el mando, la página arranca igual.

## 2026-12-22 23:52 · seguridad · un mundo nuevo nace cerrado a construir · hecho
- Qué: un mundo recién instalado ya no lo puede cambiar cualquiera que entre: los visitantes solo juegan. Abrirlo es una opción explícita (`--construir todos`, `MOTOR_CONSTRUIR=todos` o `/construir todos`). Los mundos que ya existen conservan sus permisos.
- Números: en un mundo nuevo, un invitado recibe 403 al subir y un rechazo al colocar (`test/construir-fabrica.test.ts`).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola23/a05-m3`.
- Siguiente: decidir si la flota o los mundos de taller deben nacer abiertos.

## 2026-12-23 00:00 · física · Un empujón con números enormes ya no lanza a nadie lejos · hecho
- Qué: una orden de empujar, poner o sentar con un número fuera de rango se rechaza y dice por qué; la simulación además recorta cada componente antes de usarlo, también la subida y las plataformas.
- Números: empuje de 182 a mil millones de m/s: como mucho 1 m por paso. Subida acumulada tope 2 m por paso. Huella 6b1ef57c intacta.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola23/a02-m2`.
- Siguiente: seguir un suelo en rampa durante un empujón.

## 2026-12-23 00:00 · agentes · Una IA puede esperar a que pase algo · hecho
- Qué: herramienta nueva `esperar` {hasta: llegada, mundo o llamada; segundos}: vuelve cuando ocurre o dice por qué no (camino bloqueado, parada, plazo agotado…), y se cancela como las demás. Además, una cancelación que llega en la misma lectura que su petición ya no deja que esta actúe. Las esperas simultáneas reciben todas el mismo suceso; un cuerpo movido no cuenta como bloqueado; los datos llevan lo mismo que el texto, marcado como no fiable.
- Números: jugador de referencia del banco de IA 3/3 con 12 llamadas (antes 47).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola23/a06-m3`.
- Siguiente: nada.

## 2026-12-23 00:17 · IA habitante · La IA solo dice «hecho» si está hecho · hecho
- Qué: después de construir, la habitante contesta con lo que el mundo confirmó y dice lo que quedó sin hacer, a medias o sin confirmar, en castellano o inglés. El turno siguiente recibe el recibo (valor previo, pedido, confirmado) dentro de `<material>`. Un turno sin cambios ya no afirma haber hecho algo.
- Corrección 1: el recibo acompaña a lo que dice el modelo (solo se quitan las frases que afirman cambios sin confirmar); cada confirmación se queda con su petición; los rechazos se agrupan por motivo con su número.
- Números: 26 pruebas en `test/ia-recibo.test.ts`, con cerebro de guion.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola23/a06-m5`.
- Siguiente: el puente MCP (`mcp-mundo.ts`) podría aprovechar la marca de «sin confirmar».

Corrección 2: las palabras del habitante se conservan. Solo se quita un «Hecho.» vacío o una frase que es entera una afirmación propia sobre un cambio rechazado; el recibo dice la verdad a su lado, no se corta con la presentación y, si no cabe, dice primero lo no hecho.

Corrección 3: una frase negada ya no se aclara y una con plural, número u «otro» sí; lo rechazado va primero y, tras las palabras del habitante, se lee como «Corrijo.»; lo que ya dijo bien no se repite; y el turno siguiente sabe que no tenía permiso.

Corrección 4: con nombres largos ya no se pierde un cambio confirmado; «Corrijo.» pasa a «Eso sí:»; «tampoco», «ni», «neither» y «nor» niegan.

## 2026-12-23 00:27 · servidor · una máquina cargada ya no corta un script bueno, y tres pruebas rojas menos · hecho
- Qué: los topes de un script de mundo (50 ms por llamada, 500 ms al cargar) cuentan la CPU de su hilo, no el reloj de pared, y el tope de carga empieza cuando el hilo ha arrancado. Respaldos nuevos: un temporizador de pared aparte corta a las 5 veces el tope aunque el hilo no conteste (función nativa larga), y un hilo que no arranca en 10 s se da por fallido. Arregladas las pruebas de sacudida (milisegundos enteros) y de subidas (carpeta propia).
- Números: arranque del hilo 68 a 77 ms, 788 ms con la CPU al 15 %; los tres ficheros, 20/20 en verde, con y sin `package.json` en TMPDIR.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola23/a09-m2`, sin PR.
- Siguiente: revisión.

## 2026-12-23 06:28 · seguridad · Un enlace ya no puede llevar tu credencial a otro servidor · hecho
- Qué: la página solo habla con su propio servidor. Un enlace con `?server=` hacia otro sitio se ignora y entras en el mundo de la página; solo se acepta otra dirección si página y servidor están los dos en la misma máquina (desarrollo y pruebas).
- Números: con el mismo enlace, el servidor ajeno pasa de 1 conexión y 59 mensajes a 0 y 0 (`tools/e2e-piernas/servidor-ajeno.mjs`, página construida, Chromium).
- Consumo: sin medir.
- Cambio: patch. Commit: branch `ola23/ac1-m1`.
- Siguiente: revisión por otra persona o agente antes de juntarlo.

## 2026-12-23 06:36 · IA · Cada error del puente lleva código y remedio · hecho

- Qué: las IAs que entran por el puente MCP reciben con cada error un código estable de una lista cerrada y su remedio (o «sin arreglo»). El texto de siempre se conserva y va primero. Si `colocar` pone el objeto pero no confirma el tamaño, ahora dice su id para no ponerlo dos veces.

## 2026-12-23 06:43 · red · el retraso de un corte se va en la primera pausa · hecho
- Qué: después de un corte de red, el retraso que arrastraba tu avatar se vacía la primera vez que te paras, en lugar de durar toda la sesión. Mientras te mueves no se tira nada por llegar tarde, así que no hay tirones por eso; quien no para nunca conserva el mismo retraso que antes (350 ms como mucho). Nunca se aplican dos órdenes en un paso, así que nadie adelanta, y un salto o impulso no se pierde.
- Números: banco de red, cortes de 2/4/8/20 ticks: andando sin parar, cola de 2/4/7/7 (igual que antes); parado, 1 o menos a los 40 ticks.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola23/a03-m1`.
- Siguiente: el avatar remoto sin datos (A03-M2).

## 2026-12-23 07:35 · red · con un corte de red, los demás andan menos en el sitio · hecho
- Qué: cuando dejan de llegar datos, las piernas de las otras personas (cercanas y lejanas) se paran en el paso en que están; si el corte sigue, pasan al reposo, y al volver los datos siguen andando. Si los datos siguen llegando, aunque sea despacio o con retraso, las piernas no se paran. Vale para los cuerpos de la casa y los .vrm; los .glb propios, que solo llevan las IA, se ven como antes.
- Números (bancos deterministas, sin navegador): con cortes de 200 a 1000 ms, andando en el sitio de 2-7 % a menos del 1 % de los fotogramas en la multitud, y de 2-5 % a 0,6-4 % en los avatares cercanos según el momento del corte; con vaivén de 400 ms, de 12,5 % a 5,7 %; con red estable se ve idéntico.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola23/a03-m2`.
- Siguiente: nada.

## 2026-12-23 07:44 · seguridad · Quien no dice quién es se queda en la puerta · hecho
- Qué: una conexión que no se presenta ya no recibe nada del mundo, no se ve, no se mueve, no habla y no construye; a los 60 s se le cierra. Antes así se saltaban el veto, «solo miembros» y la baja de una IA. Un billete de IA rechazado cierra la conexión. Un vetado, un echado o quien no es miembro de un mundo cerrado tampoco puede subir ficheros.
- Ojo: quien abra conexiones a mano (robots de carga, guiones) ha de mandar IDENTITY al llegar, como hace la página. Quien está en la puerta cuenta para el aforo y para que el mundo no se duerma.
- Números: `test/sin-presentarse.test.ts`, 4 pruebas.
- Consumo: sin medir.
- Cambio: minor. Commit: branch `ola23/ac2-m1`.
- Siguiente: revisión por otra persona o agente antes de juntarlo.

## 2026-12-23 13:02 · seguridad · Un extraño ya no deja fuera a quien administra · hecho
- Qué: los códigos de administración equivocados frenan solo a la dirección que los envía, también en /dueño aunque se reconecte.
- Números: pruebas enfocadas 127/127.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola24/a05-m9`.
- Siguiente: detrás de un proxy sin declarar todos comparten la cuenta, y en /dueño un extraño puede hacer esperar hasta diez minutos a quien administra (antes no). Se evita declarándolo con MOTOR_PROXY_CONFIABLE=si; falta decidir si en redes privadas se vuelve a contar por conexión.

## 2026-12-23 13:13 · qa · La aventura de aparecer en el Campo de pruebas · hecho
- Qué: el juez de voz del Campo de pruebas pide comprobar que al entrar se sigue naciendo en el suelo de la plaza.
- Números: una prueba más, diez en ese juez; el punto de aparición no cambia.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola24/aventuras`.
- Siguiente: juntar después del arreglo de aparecer (ola24/a02-m8).

## 2026-12-23 13:28 · MCP · Una IA construye muchas piezas seguidas sin quedarse muda · hecho
- Qué: el puente MCP separa 300 ms las órdenes de obra (el servidor descarta sin respuesta lo que pasa del ritmo de cada intención) y, si aun así una respuesta no llega, la siguiente orden pregunta al mundo y se desbloquea sola, sin reenviar nada. Si el mundo revela que la orden anterior sí se hizo, la nueva no se envía: se dice qué objeto quedó puesto y que mire antes de repetir; al repetirla, pasa. Tras cada espera se vuelven a comprobar conexión, atención y permiso; la pausa usa un reloj que no retrocede; si también se pierde la pregunta, se vuelve a preguntar; y en un mundo que no sabe contestarla, el código nuevo `RESPUESTA_PERDIDA` dice lo que de verdad lo libera.
- Con una red lenta (respuestas que tardan más de los 3 s de espera) también avanza, despacio: en cuanto llega la respuesta de la orden, el puente deja de preguntar por ella, y el recibo atrasado de una pregunta no toca lo que se mandó después.
- Límite: un duplicado sigue siendo posible si la conexión se corta, o si el recibo de una orden hecha se pierde del todo, y se repite sin mirar antes. El aviso `SIN_CONFIRMAR` pide mirar primero.
- Números: 30 «colocar» seguidos, 30 objetos. Respuesta perdida con una red normal: aviso a los 3 s y libre en la orden siguiente. Ningún tope del servidor cambia.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola24/pue-1`.
- Siguiente: nada.

## 2026-12-23 13:48 · IA · un habitante que construye muchas piezas seguidas ya no se queda mudo · hecho
- Qué: el cerebro interno (`mente.ts`) mandaba sus órdenes de construir sin pausa; el servidor tira sin responder lo que pasa de 4 por segundo y el hueco se quedaba ocupado. Ahora usa el mismo paso de 300 ms que el puente MCP (`Obra.esperarPaso`) y pregunta al mundo por la respuesta perdida antes de la siguiente orden. Si resulta que la anterior sí se hizo, lo cuenta y no pone otra; y si durante esas esperas pierde la conexión o el permiso, lo que falta queda «sin hacer», nunca «quizá». Ningún tope del servidor cambia. Con respuestas de 4 y 7 s también avanza, despacio, cuando construye por sí mismo; en nombre de una persona, no (igual que antes): el encargo no llega a abrirse en los 3 s de espera.
- Límite: un duplicado sigue siendo posible si la conexión se corta, o si el recibo de una orden hecha se pierde del todo, y se vuelve a pedir lo mismo.
- Números: de 30 órdenes seguidas se confirmaban 9 (24 construyendo para una persona); ahora 30 de 30. Tras una respuesta perdida vuelve a construir en unos 5 s.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola24/mente`.
- Siguiente: nada.

## 2026-12-23 14:20 · pruebas · La prueba del servidor que se cae y vuelve ya no falla por una carrera · hecho
- Qué: la prueba daba por vuelta a la persona al llegar el WELCOME, cuando el servidor aún podía tenerla esperando en la puerta (sin leer su IDENTITY). Ahora espera a que el servidor la haya admitido, comprueba la identidad en el servidor nuevo (antes miraba la que la página guardaba de antes) y cierra servidor y socket también al fallar. El motor no cambia.
- Números: con carga en 4 núcleos, antes 2 cuelgues en 34 repeticiones; después 0 en 93.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola24/reconexion`.
- Siguiente: nada.

## 2026-12-23 15:17 · aparición · aviso de suelo elevado sin `aparicion.y` · hecho

- Qué: el motor no adivina el suelo. Si la mayor parte del centro del área de aparición tiene una superficie de modelo por encima de un peldaño y no hay `aparicion.y`, el servidor lo dice en su registro: las alturas que ve y lo que hay que decidir, sin proponer ninguna. Con `aparicion.y` puesta avisa si en el borde del área faltan suelos de modelo. `check` del mundo dice lo mismo. El mismo aviso no se repite. No mueve a nadie.
- Números: con 1.000.000 de triángulos, mediana 0,1–0,4 ms y peor caso 30 ms (una de siete llamadas, suelo de 80 m); se calcula al construir la malla, ni en la entrada ni en el tick. Huella sin cambios.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: el de este fragmento.
- Siguiente: fijar la altura de aparición desde dentro del mundo (hoy solo editando `entorno.json`).

## 2026-12-23 16:39 · mundos · una guía lleva a una IA de una carpeta vacía a un mundo en marcha · hecho
- Qué: hay una guía corta para que una IA cree un mundo desde cero, lo compruebe, lo arranque y lo vea responder.
- Números: cuatro órdenes; su prueba las ejecuta tal cual en unos 1,3 s.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola25/a06-m11`.
- Siguiente: nada.

## 2026-12-23 16:41 · red · una conexión atascada deja de acumular voz y vídeo · hecho
- Qué: a quien tiene la red atascada ya no se le acumulan la voz ni la pantalla compartida; la voz vuelve sola y el vídeo en el siguiente fotograma clave.
- Números: mismo tope que las instantáneas (64 KiB). Nuevos en `/metrics`: `vozOmitidas` y `pantallaOmitidas`.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola25/a03-m3`.
- Siguiente: la voz para las IA (`vozIA`) sigue sin mirar el búfer.

## 2026-12-23 16:41 · interfaz · Los controles se leen en español y en inglés · hecho
- Qué: la tabla de Ajustes › Controles, F1, la línea de ayuda del pie y los avisos de choque de teclas salen en el idioma activo y cambian al cambiar de idioma. La prueba de la consola «teclas» nombra la fila en español.
- Números: antes de dibujar 731,6 kB gz (base 730,2); primera carga 618,2 kB brotli.
- Arranque: +1,4 kB gz (brotli de la base sin medir), motivo: las dos lenguas de la tabla de teclas, que la línea de ayuda lee antes del primer dibujo.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola25/a08-m9`.
- Siguiente: probarlo en el Campo.

## 2026-12-23 16:42 · accesibilidad · las explosiones respetan el límite de destellos · hecho
- Qué: varias explosiones seguidas ya no dan más de tres destellos por segundo; las que no tienen turno se ven igual, sin el fogonazo.
- Números: diez explosiones en un segundo, tres destellos; con dos ya gastados por otro efecto, uno.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola25/a08-m11`.
- Siguiente: medir las luces de mariposas y aves (no piden turno).

## 2026-12-23 18:41 · seguridad · el aviso crítico de la herramienta de construcción queda corregido y se vigila · hecho
- Qué: la herramienta de desarrollo pasa a una versión sin el fallo de seguridad conocido, y cada propuesta de cambio revisa las dependencias.
- Números: vite 8.3.5 → 8.3.7; `npm audit` 0 altas y 0 críticas; página antes de dibujar 731.700 → 731.874 B gz (+0,02 %).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola26/a05-m2`.
- Siguiente: —

## 2026-12-23 18:42 · rendimiento · La calidad también baja cuando la imagen va a tirones · hecho
- Qué: si la imagen llega a tirones aunque el procesador esté libre, el motor baja la resolución; si bajar no sirve, la recupera.
- Números: reloj simulado, 3 ms de procesador y 66 ms entre dibujos a 30 fps: baja antes de 6 s. Sin medir en un móvil real.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: branch `ola26/a04-m1`.
- Siguiente: probarlo en un móvil limitado por la gráfica.

## 2026-12-23 18:43 · red · una conexión que inunda el servidor se corta sola · hecho

- Qué: una conexión que inunda el servidor se corta sola (presupuesto de 1500 tramas/s y 20 000 de golpe, cierre 4010 con motivo), sin tocar a nadie más; la voz de las IA respeta el tope de búfer y el fuzz cubre todos los decodificadores de `net`.
- Números: a 10 000 tramas/s se corta en unos 2,4 s; el máximo legítimo de una página son unas 514/s.

## 2026-12-23 18:43 · gráfica · Si se pierde el contexto gráfico, el mundo avisa y se recupera · hecho
- Qué: al perder la gráfica sale el aviso también con `?webgl2`; ahí su botón recarga el mundo (sin él, lo reabre en modo compatible). Nada se recarga solo.
- Números: Chromium sin cabeza con `WEBGL_lose_context`, 3 casos, el mundo vuelve dibujado.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola26/a04-m6`.
- Siguiente: probar en un aparato real.

## 2026-12-23 18:43 · mundo · un corte a mitad de cambiar de mundo ya no lo deja vacío ni mezclado · hecho
- Qué: si el servidor se apaga mientras cambia de mundo, al arrancar termina el cambio y queda un mundo entero; lo dice en el registro y no borra nada.
- Números: pruebas de mundo-zip, restauración y flota, 38 de 38.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola26/a05-m7`.
- Siguiente: las apps dentro del zip y forzar a disco cada guardado.

## 2026-12-23 18:45 · ia · Mirar gasta menos y dice lo que no enseña · hecho
- Qué: una IA puede mirar solo cerca, solo un tipo de cosa o solo lo que ha cambiado (también lo que desaparece), y si hay más de 40 objetos o cosas lo dice y explica cómo ver el resto.
- Números: segunda mirada sin cambios, 400 caracteres o menos entre texto y datos.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: branch `ola26/a06-m4`.
- Siguiente: el verbo genérico para las demás funciones.

## 2026-12-23 18:45 · accesibilidad · los subtítulos enseñan lo que dice una IA · hecho
- Qué: con «Subtítulos de voz» activado, lo que una IA dice en voz alta aparece escrito con su nombre; el ajuste aclara que las voces de personas no se transcriben.
- Números: 3 pruebas en `test/subtitulos-ia.test.ts`.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola26/a08-m8`.
- Siguiente: probarlo en el Campo con un lector de pantalla.

## 2026-12-23 18:48 · servidor · guardado forzado a disco y salud que ve el disco · hecho
- Qué: lo guardado se fuerza a disco antes de darlo por bueno, y si el mundo no puede escribir, su estado de salud lo dice (`/health` → `guardado.ok`; contador en `/metrics`).
- Números: aviso en menos de 5 s (sonda cada 1 s).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola26/a05-m8`.
- Siguiente: nada.

## 2026-12-23 18:50 · motor · Deshacer y rehacer cubre cables e interruptores · hecho

- Qué: Deshacer y rehacer cubre también los cables y los interruptores: una sola pila por persona, en el orden en que hizo las cosas. El servidor vuelve a comprobar el permiso y no pisa lo que otra persona cambió después.

## 2026-12-23 19:06 · subidas · presupuesto de triángulos y texturas al subir un modelo · hecho
- Qué: al subir un modelo demasiado pesado, el mundo dice qué le sobra y cómo arreglarlo (en español e inglés). Si es pesado, entra con aviso; solo se rechaza muy por encima.
- Números: aviso desde 100.000 triángulos, 2.048 px o 128 MB de texturas; rechazo sobre 2.000.000, 8.192 px o 1.024 MB (estimados, limits.json). Lo ya subido no se mide.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola27/a04-m4`.
- Siguiente: aviso también al subir un .vrm desde el panel de avatar.

## 2026-12-23 19:06 · mundo · La copia de un mundo lleva sus apps · hecho
- Qué: el zip incluye `apps/` (solo los ficheros del formato de app: un `.env` o una clave no entran). Una app no válida se rechaza al importar, con su motivo. Un zip sin apps deja las que ya había. Un `importar` cortado al descomprimir ya no arranca como mundo vacío: el servidor se para y lo dice.
- Números: sin medida nueva. Una versión anterior del motor rechaza un zip que traiga apps.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (parte nueva en el zip, aditiva). Commit: rama `ola27/a05-m12`.
- Siguiente: que el servidor pase `APPS_DIR` a la copia (hoy usa `<mundo>/apps`).

## 2026-12-23 19:06 · IA · El puente MCP habla la versión 2026-07-28 y las antiguas · hecho
- Qué: las IA que solo hablan la versión nueva del protocolo (2026-07-28, sin `initialize`) ya pueden entrar al mundo; las de las versiones anteriores siguen igual.
- Números: cinco versiones admitidas, de 2024-11-05 a 2026-07-28.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola27/a06-m1`, sin PR.
- Siguiente: probarlo con un cliente real que hable 2026-07-28.

## 2026-12-23 19:07 · movimiento · cada forma de moverse tiene su prueba fija · hecho
- Qué: órdenes, vuelo, impulso, plataformas de salto, sólidos, malla y escaleras tienen cada una una grabación corta con huella fijada: si cambia cómo se mueve alguien, una prueba lo dice.
- Números: 7 grabaciones, alrededor de 1 s en total; 23 de 25 cambios temporales de constantes ponen alguna en rojo.
- Consumo: sin medir · claude-sonnet-5.5.
- Cambio: patch (solo pruebas). Commit: rama `ola27/a02-m6`.
- Siguiente: ejecutarlas también en el navegador.

## 2026-12-23 19:07 · A11-M12 · Los avisos no se callan con los efectos · hecho
- Qué: el aviso de entrega de una aventura (y cualquier sonido de aviso que venga de otro grupo) suena ahora por «Avisos», así que se oye con «Efectos» a 0; el pitido de inactividad sigue ese mismo volumen. «Sonido mono» ya plegaba efectos, música y voz; queda probado.
- Números: por defecto, el mismo nivel que antes (80 % de efectos = 0,8 sobre avisos al 100 %).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola27/a11-m12`.
- Siguiente: oírlo en el Campo.

## 2026-12-23 19:09 · ola 27 · Una IA que construye para ti también puede deshacer cables e interruptores · hecho
- Qué: la IA con encargo deshace y rehace los cables e interruptores que ella cambió, nunca lo tuyo ni lo de otra IA; con el encargo caducado o sin permiso se niega y dice por qué.
- Números: 4 pruebas nuevas.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola27/a07-m11b`.
- Siguiente: que los verbos de cable e interruptor respeten el encargo también al hacer el cambio.

## 2026-12-23 19:12 · motor · El servidor atascado se recupera sin acelerones y lo dice · hecho
- Qué: si el servidor se retrasa, ya no recupera todo de golpe: como mucho 5 ticks seguidos, descarta el resto y el mundo va más lento; /metrics lo dice.
- Números: 5 ticks seguidos como máximo; parón de 3 s: 56 ticks descartados.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola27/a02-m3`.
- Siguiente: avisar en la página a quien juega, si se quiere.

## 2026-12-23 19:15 · memoria · los modelos quitados liberan su memoria gráfica · hecho
- Qué: al quitar modelos del mundo, la memoria gráfica que ocupaban se libera.
- Números: 50 modelos puestos y quitados tres veces vuelven a la línea base en la prueba sin GPU; hasta 8 modelos sin uso se guardan 10 s.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola27/a04-m3`.
- Siguiente: liberar también las plantillas VRM de avatares y las de objetos puestos encima.

## 2026-12-23 19:18 · motor · Texto al 200 % de verdad y zoom del navegador permitido · hecho

- Qué: la página ya deja ampliar con los dedos (fuera `user-scalable=no`) y «Tamaño del texto» llega a las letras de la interfaz que seguían fijas. En Ajustes y en el chat, con letra grande, el buscador y los botones bajan de línea.
- Excepciones (se quedan fijas): el número de tecla de las casillas de habilidad y el rótulo de los botones de pulgar «Impulso» y «Voltereta».
- Números: en Chromium sin cabeza a 390×844 y 1280×720, al 100 % la interfaz mide igual en las pantallas recorridas.

## 2026-12-23 19:35 · VR · En las gafas se anda igual mirando al suelo · hecho
- Qué: en las gafas, mirar (o apuntar el mando) recto hacia abajo ya no cambia de golpe hacia dónde se anda.
- Números: rumbo y velocidad iguales con la cabeza a 0°, -45°, -89° y ±90° (prueba sin gafas).
- Consumo: sin medir · claude-sonnet-5.
- Cambio: patch. Commit: branch `ola28/a11-m11`.
- Siguiente: probarlo en gafas.

## 2026-12-23 19:35 · motor · Actualizar no borra ni bloquea objetos de un mundo · hecho
- Qué: si un objeto guardado pasa un tope numérico actual, el mundo arranca, usa el valor recortado y avisa; si no se entiende, no se enseña y su dato se conserva. Antes el servidor no arrancaba. Los verbos en vivo rechazan igual que antes.
- Números: 4 pruebas nuevas.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola28/a11-m5`.
- Siguiente: decidir si otras piezas pueden declarar `tolerant`.

## 2026-12-23 19:36 · datos · Lo que subes, las sesiones y el libro aguantan un corte de luz · hecho
- Qué: un fichero subido (y los clips, la voz y la marca de fin de QA) se fuerza a disco antes de confirmar; las sesiones y el libro de eventos se fuerzan por tandas; los fallos de guardado se cuentan en las métricas.
- Números: 10 ticks durante una escritura simulada de 500 ms.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola28/a05-m8b`.
- Siguiente: forzar a disco las escrituras síncronas de `mundo.ts`.

## 2026-12-23 19:37 · motor · la puerta de capas ve todos los imports prohibidos · hecho
- Qué: la comprobación de capas resuelve cada import a su fichero y lo juzga por la carpeta de destino; ya no se le escapan los imports desde subcarpetas, sin «from», de librerías donde no tocan, ni entre funciones.
- Números: 8 casos que pasaban en verde salen en rojo; 0 violaciones en el repo; 20 excepciones con su porqué; 0,6 s.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola28/a01-m5`.
- Siguiente: quitar excepciones según se separen las piezas.

## 2026-12-23 19:38 · sucesos · El premio llega a la bolsa y el suceso sobrevive al reinicio · hecho
- Qué: quien tomó parte y sigue presente recibe en su bolsa la cosa y la cantidad (un objeto de la aventura o Semillas); si no existe o no cabe, se le dice por qué y queda en el registro. Tras un reinicio, cada suceso conserva fase, cuenta, progreso, participantes (por identidad) y sorteo.
- Números: un registro pequeño por suceso en marcha y segundo; nada con los sucesos dormidos.
- Consumo: sin medir · Claude.
- Cambio: patch. Rama `ola28/a11-m9`.
- Siguiente: revisar que las cosas de premio de las plantillas existan en su aventura.

## 2026-12-23 19:39 · memoria · Los avatares y objetos puestos que nadie lleva liberan memoria gráfica · hecho
- Qué: cuando nadie lleva ya un avatar o un objeto puesto, a los 10 s se liberan sus geometrías, materiales y texturas; el avatar por defecto se queda.
- Números: relacionadas 495/495; primera carga 619,5 → 620,1 kB (brotli). Sin medir en navegador.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola28/a04-m3b`.
- Siguiente: contar texturas y búferes en un navegador real.

## 2026-12-23 19:42 · mundo · Una app rota no estropea la copia del mundo · hecho
- Qué: la copia del mundo deja fuera la app que no vale y dice cuál y por qué; un zip antiguo que la trae entra sin ella. Al importar se nombran los modelos que pasan de los topes.
- Números: 5 pruebas nuevas.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola28/a05-m12b`.
- Siguiente: medir los modelos de `apps/` y `.hyp`.

## 2026-12-23 19:44 · ola 28 · Una IA que construye para ti nunca puede más que tú · hecho
- Qué: mientras una IA construye por encargo, cualquier pieza (cables, interruptores, funciones, naturaleza, espacio base) exige su permiso y el de la persona. Con el encargo caducado o la persona ausente se niega y dice por qué.
- Números: 6 pruebas nuevas; 929 pasan en la tanda de encargos, permisos, cables e interruptores.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch. Commit: rama `ola28/a07-m11c`.
- Siguiente: que la subida de ficheros de una IA mire también el encargo.

## 2026-12-23 19:45 · motor · Tras un parón del servidor, andar vuelve a responder al momento · hecho
- Qué: cuando el servidor descarta ticks, recorta la cola de entradas de quien sigue andando (una cada 4 ticks, hasta dejar 1 esperando), sin saltos ni impulsos perdidos.
- Números: cola ≤ 1 en 2 s; corrección por entrada descartada 0,3 m corriendo, 0,1 m andando.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola28/a02-m3b`.
- Siguiente: probarlo en el Campo.

## 2026-12-23 20:30 · piezas · La API de piezas tiene versión y niveles de estabilidad · hecho
- Qué: quien hace una pieza sabe qué puede usar sin que se le rompa, y si pide otra versión de la API el motor lo dice y no la carga.
- Números: 99 miembros clasificados: 22 estables, 64 experimentales, 13 internos.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: branch `ola29/a01-m3`.
- Siguiente: el dueño decide qué experimentales suben a estables.

## 2026-12-23 20:30 · red · quien vuela vuelve a responder al momento tras un parón · hecho
- Qué: tras un parón del servidor, quien vuela sin parar ya no arrastra el retardo: su cola de órdenes vuelve a 1 en menos de 3 s.
- Números: 6 correcciones de un paso como mucho (0,5 m a paso normal, 1,5 m corriendo, 1,75 m corriendo y subiendo).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola29/a02-m3c`.
- Siguiente: mirar el tirón a ojo en el Campo.

## 2026-12-23 20:30 · ola29 · Solo se publica versión nueva cuando cambia el número · hecho
- Qué: un cambio que no mueve la versión ya no publica nada; publicar a mano de urgencia hay que pedirlo (`--emergencia`).
- Números: 5 avisos del buscador de claves mirados (valores de prueba), 0 después.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola29/a09-m1`.
- Siguiente: subir el flujo de publicación a mano (la App no puede escribir en `.github/workflows/`).

## 2026-12-23 20:30 · calidad · Las pruebas que fallan a veces quedan a la vista · hecho
- Qué: una prueba que solo pasa al repetirla deja la puerta en rojo salvo que esté declarada en `test/inestables.json` (tope 5, caduca a los 30 días); el final de `npm run gates` las nombra y dice cuántas hubo.
- Números: 5 pruebas del mecanismo con ficheros de mentira; la lista nace vacía.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola29/a09-m3`.
- Siguiente: si una puerta sale roja por una inestable, la orden para declararla sale en el propio resumen.

## 2026-12-23 20:31 · memoria · Los avatares que nadie lleva liberan su memoria, contado en el navegador · hecho
- Qué: una prueba de navegador cuenta texturas y búferes: tras cambiar varias veces de avatar, los que nadie lleva devuelven su memoria.
- Números: texturas 15 → 18 → 15 y búferes 253 → 285 → 253; con la liberación apagada se quedan en 18 y 285.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: branch `ola29/a04-m3c`.
- Siguiente: nada.

## 2026-12-23 20:31 · servidor · Interruptores y ajustes del mundo aguantan un corte de luz · hecho
- Qué: interruptores, cables, ficha, idioma, manifiesto, puerta, habitantes, claves, main.ts editado y turnos del día se escriben, se fuerzan a disco, se renombran y se fuerza la carpeta. Los fallos cuentan en `numinia_save_failures_total`.
- Números: 3,4 ms de mediana por cambio (p95 4,5) frente a 0,1 ms; btrfs cifrado, 100 escrituras.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola29/a05-m8c`.
- Siguiente: forzar también los borrados de agentes y habitantes, y la siembra de un mundo nuevo.

## 2026-12-23 20:31 · sucesos · un corte no da dos veces el premio de un suceso · hecho
- Qué: cada celebración lleva un número y la Bolsa lo apunta con lo entregado. Si el servidor cae con la Bolsa escrita y el suceso no, no se paga otra vez; si cae con el suceso escrito y la Bolsa no, el premio llega cuando la persona vuelve.
- Números: 4 pruebas (test/sucesos-premio-corte.test.ts).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola29/a11-m9b`.
- Siguiente: lo mismo en premios de misiones y pesca.

## 2026-12-23 20:32 · disparadores · Un cable con espera vuelve a mirar el encargo de la IA · hecho
- Qué: si una IA pulsa un botón mientras construye para alguien, los pasos que esperan vuelven a mirar ese encargo cuando les toca. Si caducó, se cerró, o la persona se fue o ya no puede construir, no se hacen, y la IA recibe un aviso con el motivo. Para las personas, y para una IA sin encargo, todo sigue igual.
- Números: un aviso y una línea de registro por cadena; sin cambios de formato ni de huella.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch. Commit: branch `ola29/a07-m11e`.
- Siguiente: probarlo en el Campo con una IA habitante.

## 2026-12-23 20:32 · paridad · matriz de acciones por aparato como contrato (A08-M2) · hecho
- Qué: hay una tabla de cada acción en teclado, táctil, mando, visor y agente, con el camino o el motivo de que no lo haya (docs/PARIDAD.md).
- Números: una fila por acción de teclas.ts, cinco celdas; test/paridad.test.ts, 3 pruebas.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola29/a08-m2`.
- Siguiente: cerrar los huecos que la tabla enseña.

## 2026-12-23 20:32 · licencias · La página y el instalador llevan los avisos de terceros · hecho
- Qué: la construcción genera `THIRD_PARTY_NOTICES.txt` (paquetes de producción, lo que la página empaqueta y lo copiado: fuentes, iconos, basis, follaje) y se para ante una licencia no admitida o sin texto; `deploy-check` falla si falta un aviso; enlace en el pie de Ajustes.
- Números: primera carga sin cambio (620,4 → 620,3 kB brotli).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola29/a09-m9`.
- Siguiente: avisos propios del decodificador Zstandard que va dentro de three.

## 2026-12-23 20:35 · seguridad · cabeceras de la página del mundo (A05-M10) · hecho
- Qué: la página sale con content-security-policy (guiones solo propios y por hash), frame-ancestors según el modo embed, referrer-policy y permissions-policy; el motor y el Caddy del instalador las sacan del mismo fichero. Con embed apagado, otra web ya no puede enmarcar el mundo.
- Números: ver test/cabeceras-pagina.test.ts.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola29/a05-m10`.
- Siguiente: ver docs/extender/cabeceras-pagina.md (lo que queda abierto).

## 2026-12-23 20:35 · motor · los vetos y los cupos no se saltan borrando la identidad · hecho
- Qué: quien está vetado, expulsado o en silencio y vuelve sin su billete desde la misma red sigue fuera o en silencio durante 60 minutos; quien ya tenía identidad en esa red entra como siempre. Las subidas de invitados sin rol y las identidades nuevas tienen además un tope por red.
- Números: 60 min de herencia; 60 identidades nuevas por minuto y dirección; 256 MB de subidas por dirección en 24 h; 60 s para decir quién eres (ya existía, ahora publicado). La dirección no se guarda: una clave en memoria que cambia en cada arranque.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch. Commit: rama `ola29/a05-m4`.
- Siguiente: medir cuánta gente comparte de verdad una dirección.

## 2026-12-23 20:35 · ola 29 · Una IA con encargo tampoco sube, vuela ni para pantallas si tú no puedes · hecho
- Qué: subir un fichero, despegar en un mundo de vuelo «constructores» y parar la pantalla de otra persona exigen ahora el permiso de la IA y el de la persona que hizo el encargo. Con el encargo caducado o la persona ausente se niega; aterrizar se puede siempre.
- Números: 6 pruebas nuevas (5 fallan con el código anterior).
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch. Commit: rama `ola29/a07-m11d`.
- Siguiente: las acciones de cable con retardo miran el permiso otra vez al dispararse.

## 2026-12-23 20:35 · A11-M2 · compartir un mundo como plantilla, sin datos de personas · hecho

- Qué: la descarga de `/mundo` ofrece «Copia» (por defecto, como antes) y «Plantilla» (`modo=plantilla`), con el mismo código. La plantilla lleva solo lo que está en una lista (`mundo-plantilla.ts`): objetos, elementos, cielo y suelo, `entorno/`, la aventura, las apps y las subidas que algo de eso nombra. Fuera: roles, vetos, bolsas, progreso, avatares, autorías, agentes autorizados, diarios. Una pieza nueva no viaja hasta que se declare.

## 2026-12-23 20:39 · motor · un fichero de mundo que no se entiende avisa (A07-M2) · hecho

- Qué: una tabla única (`features/formatos.ts`) con cada fichero de `entorno/`, su versión y sus claves. Al arrancar, y en el comprobador de mundos, se dice el fichero con nombre mal escrito, la versión desconocida o la clave que nadie lee, con la palabra parecida. Avisa, no rechaza. Un fichero nuevo va también a la tabla.

## 2026-12-23 20:50 · agentes · Una IA externa puede usar todo lo que el mundo sabe hacer · hecho
- Qué: una IA conectada desde fuera ya puede descubrir todas las acciones del mundo («verbos») y pedirlas («hacer»): crear un cable, encender una pieza, cambiar el entorno. El servidor sigue decidiendo si puede, y lo que no tiene vuelta atrás pide confirmación.
- Números: 183 acciones de 60 piezas listadas, ninguna falta. Las 17 herramientas de antes no cambian.
- Consumo: sin medir · Opus.
- Cambio: minor. Commit: branch `ola29/a07-m5`.
- Siguiente: decidir si el puente remoto (tope de 240 kB) lleva también estas dos herramientas.

## 2026-12-23 21:50 · web · el báculo no amplía la lista de webs · hecho
- Qué: solo quien manda en el mundo añade sitios a la lista de webs; con el báculo se ponen pantallas de los sitios ya admitidos. Un dominio sin puerto admite solo el puerto normal de https; con el puerto escrito, ese.
- Números: 4 pruebas nuevas en `test/web-lista.test.ts`.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: branch `ola30/ac3-m2`. Las pantallas ya guardadas en otro puerto se conservan, el servidor no pide la página y lo dice en el registro.
- Siguiente: la petición hacia fuera es la misión AC3-M1.

## 2026-12-23 21:51 · despliegue · una sola lista de direcciones públicas para todas las instalaciones · hecho

- Qué: `packages/server/src/rutas.ts` dice cada ruta y quién llega. De ella salen las líneas del proxy del instalador y la tabla de `rutas-http.md`. La instalación directa ya pasa `/leeme-ia`, `/llms.txt` y el resto. `/metrics`, `/metrics.prom` y `/sesiones` solo contestan a la propia máquina.
- Números: ninguno nuevo.
- Cambio para quien lee medidas desde otra máquina: hay que poner `MOTOR_METRICAS=abiertas` en el servidor. El `compose.yml` de la copia de un mundo ya lo trae (publica solo en 127.0.0.1).
- Siguiente: mirar si algo de la flota lee `/metrics` desde fuera de cada máquina.

## 2026-12-23 21:52 · IA · Un mundo ajeno no puede pedir a una IA el pase de otro · hecho
- Qué: el puente de una IA de organización pide el pase solo para el mundo que dice su configuración o el que numinia.com sirve en esa dirección, nunca para el que diga el propio mundo. Al leer `/status` y `/leeme-ia` no sale del mundo y corta en 64 KiB.
- Números: 5 pruebas nuevas; con 200 MiB ofrecidos, menos de 20 MiB salen del mundo; el paquete del puente pesa menos de 240 kB.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch. Rama `ola30/ac3-m3`.
- Siguiente: quien entra con la dirección interna de su mundo (una IP, 127.0.0.1, un alias), o con clave a un mundo privado, tiene que poner `AGENTE_MUNDO`; el registro del puente lo dice.

## 2026-12-23 21:53 · mundos · A07-M4: un mundo antiguo se pone al día con una orden · hecho

- Qué: `npm run migrate -- <mundo> <carpeta nueva>` sube una copia del mundo a los formatos de hoy; el original solo se lee y, si la orden se corta, no queda un mundo a medias con el nombre pedido. `--ensayo` dice qué cambiaría. Lo que no sabe migrar lo nombra y lo deja como estaba. Subir la versión de un formato sin escribir su paso en `PASOS` pone en rojo `test/migrate.test.ts`.

## 2026-12-23 21:55 · Publicación · Un informe por tramo de lo que falta por subir · hecho
- Qué: `node tools/tramos.mjs` deja por cada tramo un informe con sus commits, ficheros, cambios, formatos, puertas y avisos del buscador de claves. No sube nada ni escribe en el repositorio.
- Números: 16 cortes en `tools/tramos.json`.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola30/a09-m4`.
- Siguiente: lanzar las puertas de los tramos 2 a 15 (`flock $TMPDIR/puertas.lock nice -n 19 node tools/tramos.mjs`).

## 2026-12-23 21:55 · pruebas · Todas las piernas de navegador, con un solo informe · hecho
- Qué: `node tools/piernas.mjs` lanza las pruebas de navegador, todas o las que se pidan, y deja un informe con el resultado de cada una; una pasada cortada se retoma con `--sigue`.
- Números: descubre 190 piernas. Probado con 6 reales, dos a la vez: 4 verdes, 1 inestable (salto) y 1 roja (chat, también roja lanzada a mano). La pasada completa queda pendiente.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: branch `ola30/a09-m5`.
- Siguiente: pasada completa del integrador y misiones para las rojas.

## 2026-12-23 21:57 · Seguridad · El servidor no pide nada a la red de dentro de casa · hecho
- Qué: cuando el servidor pregunta a una dirección escrita por otra persona (pantallas web, normas de la comunidad), solo se conecta a direcciones públicas de internet. Lo comprueba sobre la IP al conectar, también en cada redirección. Las llamadas que llevan clave (modelo de lenguaje, pase de numinia.com) ya no siguen redirecciones: lo dicen con un error claro, sin la clave.
- Números: mismos topes que antes (web: 4 s por salto y 3 redirecciones; normas: 8 s, 256 KB y 20 redirecciones).
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch. Commit: rama `ola30/ac3-m1`.
- Siguiente: quien pruebe con una web o unas normas servidas en su propia máquina arranca el mundo con `MOTOR_PEDIR_LOOPBACK=1`.

## 2026-12-23 22:00 · agentes · Las normas de entrada solo las enciende o apaga una persona · hecho
- Qué: una IA ya no puede encender ni apagar las normas de entrada de un mundo, aunque pueda construir y aunque alguien se lo pida. Tampoco puede administrar un mundo desde fuera con su pase. Las personas siguen igual, y la IA sigue pudiendo cambiar las demás funciones.
- Números: 4 puertas de administración comparten una sola comprobación; 11 rutas probadas con el pase de una IA, despierta y dormida: todas dicen que no.
- Consumo: sin medir · Opus.
- Cambio: patch. Commit: branch `ola30/a07-m12`.
- Siguiente: nada pendiente en esta pieza.

## 2026-12-23 22:04 · carga · La prueba de carga habla, escribe y tiene mala conexión · hecho
- Qué: el enjambre puede poner robots que hablan, escriben y mandan gestos, con retardo y variación en la conexión; el informe separa los kbit/s por tipo de mensaje y dice lo que el servidor rechazó. Sin esas opciones, los robots solo caminan, como antes.
- Números: 200 robots en el PC de desarrollo cargado (NO FIABLE por espera de CPU): tick p99 13–27 ms, unos 103 kbit/s por persona (72 de voz), hueco entre imágenes p99 122 ms sin retardo y 175 ms con 100±50.
- Consumo: sin medir · claude-sonnet-5.
- Cambio: minor. Commit: rama `ola30/a03-m4`.
- Siguiente: la escalera hasta 2.000 con el PC libre.

## 2026-12-23 22:05 · A07-M7 · Toda pieza opcional se enciende y se apaga igual · hecho
- Qué: Preguntas, lucha, puertas, botones, cosas que se cogen, contadores, cosas que se mueven y Salón de los Ancestros tienen interruptor en las funciones del mundo (encendidos por defecto, como hasta ahora). Solo quien dirige o manda, o el panel de numinia.com.
- Las piezas de base quedan declaradas con su motivo en `features/piezas-base.ts`; una pieza nueva sin interruptor ni declaración pone la prueba en rojo.
- Consumo: sin medir · claude-sonnet-5-6.

## 2026-12-23 22:09 · seguridad · Un mundo local no se deja leer por cualquier página abierta · hecho
- Qué: con el espejo encendido y el servidor escuchando solo en esta máquina, el WebSocket y `/status` rechazan (403) a las páginas de otro sitio, con embed o sin él. Sin `MOTOR_DOMINIO`, un agente de fuera solo entra por una dirección local y el registro dice qué variable falta. Un proxy sin declarar se avisa una vez, sin escribir la dirección.
- Números: 4 pruebas nuevas en `test/mundo-local-cerrado.test.ts`.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch. Commit: rama `ola30/ac2-m4`.
- Siguiente: un mundo público sin `MOTOR_DOMINIO` tiene que ponerla para seguir recibiendo agentes de fuera.

## 2026-12-23 22:11 · rendimiento · el móvil no descarga texturas de ordenador · hecho
- Qué: la cola de subidas guarda copias de cada .glb (y de sus niveles de detalle) con imágenes de 1024 y 512 px como mucho; los niveles B, C y D las piden con `?px=`. El nivel A recibe el fichero de siempre. Un mundo ya creado las hace al arrancar.
- Números: modelo de prueba con dos imágenes de 4096 px: 1.558.424 B y 170,67 MB de textura → 224.860 B y 10,67 MB (1024) o 88.796 B y 2,67 MB (512). `activos/espacio-base/logo-khepri.glb`: 123.660 B y 2,75 MB → 75.476 B y 0,89 MB (512).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola30/a04-m5`.
- Siguiente: mirar los modelos en un móvil y en las gafas.

## 2026-12-23 22:13 · servidor · Un script de un mundo no puede acaparar el servidor · hecho
- Qué: el tope de CPU de un script dejaba de contar al llegar la respuesta, así que lo que dejaba en cola corría sin límite; los búferes viven fuera del montón y no los veía nadie; el registro no tenía tope. Ahora la respuesta sale cuando la cola del script ha terminado (gasta su propio tope), los búferes se miden al acabar cada llamada tras recoger la basura (y al doble mientras corre), y el registro, `app.emit` y el tamaño de lo que entrega tienen tope: lo que sobra se descarta, se cuenta y se explica en `GET /apps` (`script.recortes`) y en el registro. Tras dos cortes seguidos, el script espera 1, 2, 4… s antes de volver, hasta 60 s; código nuevo no espera.
- Números: cola sin fin, de 0 cortes a corte a los 50 ms de CPU; 200 MB en búferes, de 0 cortes a corte; 2.000 líneas en una llamada, de 2.000 a 50. Plaza de 1.000 con 8 scripts llamados en cada tic, rondas alternas, p99 del tic en CPU: 5,99 ms sin scripts, 6,32 ms con la caja nueva (+5,5 %). Cinco límites nuevos en `limits.json`. Ni huella ni formato de red cambian.
- Cambio: patch. Commit: branch `ola30/a05-m6`.
- Siguiente: verbos y eventos del mundo para los scripts.

## 2026-12-23 22:16 · Privacidad · Llevarse y borrar lo de una persona · hecho
- Qué: cualquiera puede pedir todo lo que un mundo guarda de su persona (`/mis-datos`) y borrarlo (`/borrar-mis-datos`). Quien manda en el mundo puede hacerlo por otra persona. Lo construido se queda, sin autor.
- Números: una prueba con todas las piezas que guardan datos de personas; tras borrar y reiniciar, la identidad no aparece en `datos/`.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Toda pieza con almacén declara `store.personas`; sin esa línea no se carga. Rama `ola30/a05-m5`.
- Siguiente: una pantalla para pedirlo sin escribir la orden.

## 2026-12-23 22:16 · seguridad · Un texto o un enlace de otro no ejecuta nada en tu página · hecho
- Qué: una sola función (`enlaceAbrible`, `packages/relieve/src/direccion.ts`) decide qué se abre o se enmarca (https, o http en el propio equipo, sin usuario ni contraseña) en las pantallas del mundo, su tarjeta, el panel de vídeo y los enlaces cableados. Las estadísticas y «Objetivo» se pintan nodo a nodo, como texto. Una prueba falla si aparece un `innerHTML` nuevo con un valor sin revisar.
- Números: `test/pagina-texto-ajeno.test.ts`, 8 pruebas en menos de 1 s.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola30/ac1-m2`.
- Siguiente: que el servidor no pueda cambiar el tipo de un campo que la página ya conoce (AC1-M4).

## 2026-12-23 22:29 · A08-M4 · Escape y «atrás» con un solo dueño · hecho

- Qué: Escape, «atrás» (móvil) y B cierran lo último que abriste (apps/plaza/capas.ts). El foco vuelve en el mismo momento de cerrar.

## 2026-12-23 22:38 · red · Fuzz de todos los decodificadores de red · hecho
- Qué: el fuzz de red cubre todos los `decode*` y `leer*` exportados por `net` (incluidos `decodeInactivo`, `leerCortarIA` y `leerVozIA`); una exportación nueva sin caso pone la prueba en rojo.
- Números: 48 pruebas en `test/decodificadores-fuzz.test.ts`, 0,4 s; exportación falsa de prueba → 1 fallo.
- Consumo: sin medir · claude-haiku-5-5.
- Cambio: patch. Rama `ola30/a03-m7`.
- Siguiente: nada; D3 cerrado en `docs/BACKLOG.md`.

## 2026-12-23 22:50 · documentos · Las cifras de los contratos se comprueban · hecho
- Qué: una prueba compara la huella de referencia, el formato de red, los presupuestos de las puertas y el «Depends on» de cada README con el código y con `tools/layers.json`. Se corrigen las cifras desfasadas de los READMEs de `net`, `sim`, `render` y `server`. `AGENTS.md` queda pendiente (ver el informe).
- Números: huella en código `6b1ef57c`; `WIRE_FORMAT` 4; presupuestos 70 kbit/s, p99 25 ms y 1 MB gz coinciden con las puertas.
- Consumo: sin medir · claude-haiku-5-5.
- Cambio: patch. Commit: branch `ola30/a01-m12`.
- Siguiente: aplicar en `AGENTS.md:73` la cifra de huella y de formato que la prueba pide.

## 2026-12-23 22:51 · banco · El banco no da por buena una medida que baila · hecho
- Qué: `bench@2` (y `bench-piezas`) marca «NO FIABLE» cuando el p99 de las rondas baila: si la dispersión entre rondas (desviación típica ÷ mediana) del p99 del tick con envío o del ciclo pasa de 100 %, el aviso dice por qué y qué hacer (más rondas, PC sin carga, servidor en un núcleo libre). `banco-comparar` se niega a juzgar una medida marcada no fiable, salvo con `--forzar`.
- Números: tope 100 % tomado de números ya guardados (docs/MEDIDAS.md, 18-10: pasadas normales hasta 92 %; tanda de AUD-09 con p99 de 74, 36, 16, 18 y 17 ms: ~138 %). Sin medidas nuevas: el equipo estaba ocupado. 23 pruebas de límites y banco en verde; capas 0; tipos sin errores nuevos.
- Consumo: sin medir · claude-haiku-5-5.
- Cambio: patch. Commit: branch `ola30/a09-m12`.
- Siguiente: medir una pasada normal y una cargada en el PC tranquilo para ajustar el tope.

## 2026-12-23 22:51 · A11-M10 · Cada pieza con su misión de prueba · hecho
- Qué: una prueba cruza `features/*/` con la lista de QA (`test/qa-piezas.json`): una pieza nueva sin misión la pone en rojo y dice qué añadir. Cuatro pruebas nuevas en el Campo de pruebas (frases, dirigir, sonidos del mundo, ficha de la IA). `suelo` queda declarada sin misión: en el mundo de QA no hay caída ni botón.
- Números: 59 piezas; 320 pruebas de QA (antes 316).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola30/a11-m10`.
- Siguiente: una caída en el mundo de QA para probar `suelo`.

## 2026-12-23 22:53 · cli · Saber qué hay en un mundo sin arrancarlo · hecho
- Qué: `npm run describe -- <carpeta> [--json]` cuenta cosas, personajes, misiones, objetos, entorno, lo que el mundo no trae (pone el motor lo suyo, o la pieza queda apagada) y lo que los lectores sustituyen o dejan fuera. Sin puerto y sin escribir en la carpeta; una línea por cosa. No salen claves, autores ni el contenido de `datos/` que no sea lo construido y el entorno. Una carpeta que no es un mundo sale con error.
- Números: las 6 plantillas se describen; mover un objeto cambia 1 línea. Ni huella ni formatos cambian.
- Cambio: patch. Commit: branch `ola30/a06-m10`.
- Siguiente: describir un mundo en marcha.

## 2026-12-23 23:13 · extender · una pieza se crea y se quita con una orden · hecho
- Qué: `node tools/nueva-funcion.ts <id>` crea carpeta, textos en inglés y español, documento y prueba, y edita tres ficheros existentes; `--quitar` la retira, y se niega si el motor la importa. La tabla de compatibilidad ya no lleva la cuenta de piezas: una prueba nueva exige que cada `features/<id>/server.ts` esté en la lista del servidor.
- Números: `test/quitar-pieza.test.ts`, 3 pruebas, unos 5 s.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: branch `ola30/a01-m11`.
- Siguiente: la pieza generada no tiene fila en la ventana de funcionalidades (`entrada: ninguna`).

## 2026-12-23 23:16 · ola30 A07-M3 · Todos los ficheros de `entorno/` tienen esquema público · hecho
- Qué: cada formato del registro (`features/formatos.ts`) tiene su JSON Schema en `schemas/`. `tools/esquemas-entorno.ts` genera los que faltaban (claves del registro; tipos y obligatorios en el guion; lo que un esquema no dice, en su descripción). Una prueba los contrasta con los ficheros de plantillas y con el comprobador de mundos, y se pone en rojo si un formato nuevo no tiene esquema. `npx numinia check` no los ejecuta y lo dice. Ningún lector cambia.
- Números: 33 esquemas nuevos (47 en total).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola30/a07-m3`.
- Siguiente: —

## 2026-12-23 23:17 · cable · ensayar una regla sin que pase nada · hecho

- Qué: verbo nuevo `probar` (y botón «Ensayar» en el panel del cable). Dice qué pasaría, paso a paso, con las condiciones y
  los permisos de quien pregunta; no cambia estado ni ficheros y solo le contesta a él. Una regla mal escrita devuelve la ruta
  del error (`receptores[1].lado`) y cómo arreglarlo. Sin argumentos, responde el JSON Schema de cada receptor.
- **Aditivo:** un intent (`probar`) y un evento (`probado`, en partes de 512 bytes). Ningún formato existente cambia.
- **No comprobado al ensayar** (el informe lo dice): avance en una aventura, catálogo de sonidos y aspectos, hueco libre.

## 2026-12-23 23:20 · accesibilidad · qué hay cerca, con palabras · hecho
- Qué: la ventana «Gente y cosas cerca» (botón Gente, tecla Tab) dice quién está y qué cosas hay a menos de 40 m, con distancia y rumbo desde donde miras, sin mirar la pantalla.
- Números: antes del primer dibujo +43 B gz sobre la base; mundo de pruebas, 57 cosas en ficha y 57 filas.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola30/a08-m6`.
- Siguiente: comprobar con un lector de pantalla real.

## 2026-12-23 23:25 · agentes · Una IA con permiso escribe personas y aventuras · hecho
- Qué: una IA que puede construir en un mundo también puede escribir su contenido: personas con su diálogo, aventuras y cosas. Antes de poner nada puede comprobarlo, y el mundo le dice cada fallo y cómo corregirlo. Entra entero o no entra, y se puede deshacer. La aventura propia del mundo no se toca nunca. Quien está jugando sigue donde iba, salvo en una aventura cuyos pasos cambian.
- Números: 4 herramientas nuevas en el puente (`ver_contenido`, `validar_contenido`, `aplicar_contenido`, `deshacer_contenido`); 8 pruebas en `test/contenido-ia.test.ts`; hasta 64 ficheros y 20 cambios que deshacer por mundo.
- Consumo: sin medir · Opus.
- Cambio: minor (`misiones` v17, dos verbos y dos eventos nuevos; nada de lo anterior cambia). Commit: rama `ola30/a10-m3`.
- Siguiente: un botón para que quien dirige el mundo deshaga lo que escribió una IA.

## 2026-12-23 23:36 · A10-M5 · probar una aventura sin jugarla a mano · hecho
- Qué: `node tools/probar-aventura.ts <mundo>` la recorre con un jugador sin modelo y dice si se completa, en qué paso se atasca y por qué.
- Números: sin medir.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: branch `ola30/a10-m5`.
- Siguiente: comprobar el camino a pie (hoy viaja por teletransporte).

## 2026-12-25 11:17 · arreglos · Revisar un mundo no llena la memoria y ensayar un cable largo no corta la conexión · hecho
- Qué: revisar un mundo ya no comprime de fondo toda la biblioteca de modelos. Ensayar un cable grande ya no puede pasarse del tamaño de mensaje que admite el servidor, que cerraba la conexión.
- Números: `test/esquemas-publicos.test.ts` baja de más de 13 GB a 280 MB; el mensaje `probar` baja de 1.560 B a menos de 1.024 B.
- Cambio: patch (`probar` pierde el campo `alSalir`, aún sin publicar: va dentro de `regla`).

## 2026-12-25 12:30 · menú · Menú del juego con Esc o Start · hecho
- Qué: Esc (o Start en el mando) sin nada abierto abre el menú del juego: Continuar, Ajustes, Controles y ayuda, Zona de usuario, Gente y Salir; con algo abierto solo lo cierra. También está en el botón Menú de la barra.
- Números: pruebas en `test/menu-juego.test.ts`, `test/capas.test.ts` y la pierna `tools/e2e-piernas/menu-juego.mjs`; sin probar en un teléfono ni con un mando real.
- Consumo: sin medir · Sonnet 5.6.
- Cambio: minor. Commit: rama `finish/menu`.
- Siguiente: la prueba de 10 minutos por aparato.

## 2026-12-25 12:30 · acceso · Un mundo puede ser privado: solo entra su comunidad · hecho
- Qué: con `MOTOR_PRIVADO=si` un mundo deja entrar solo a la gente de su comunidad; a los demás les explica por qué y los saca. No se puede abrir desde el chat, y un valor mal escrito impide arrancar.
- Números: `test/privado.test.ts` en verde. Receta: `docs/extender/mundo-privado.md`.
- Cambio: minor (variable de entorno nueva; sin ella, todo igual que antes).

## 2026-12-25 12:35 · agents · switched-off pieces are no longer offered to an AI · hecho

- Qué: the `verbos` tool no longer lists the verbs of a piece the world has switched off (as the Book already does for a person);
  it names those pieces and says how to switch them on. Asking for one says it is off. `hacer` and the server are unchanged.

## 2026-12-25 12:43 · IA · El habitante comprueba lo que ha hecho y sigue · hecho
- Qué: con `CEREBRO_PASOS` mayor que 1, un habitante da varios pasos en un mismo encargo: mira, anda, usa, comprueba lo que el mundo confirmó y sigue. El valor de fábrica es 1 y se comporta como antes. Cancelar, o perder el permiso de construir, lo para entre pasos. Al final cuenta solo lo confirmado. Receta: `docs/extender/habitante-pasos.md`.
- Números: de 1 a 8 pasos por encargo; cada paso cuenta en los topes diarios; tope de gasto por encargo (`CEREBRO_ENCARGO_TOKENS`, 40.000 tokens). Sin cambio de formato ni de huella. No probado con un modelo real.

## 2026-12-25 12:45 · canasta · the basketball hoop can be played · hecho

- Qué: A hoop stands in the world (backboard, ring and ball from simple geometry). Walk up, press Start, hold Throw and let go: 60 s waves, score, time and record; the server decides every shot.
- Same buttons for touch; every verb (`jugar`, `lanzar`, `salir`, `colocar`) works for an agent; switch «Hoops» in Features; `entorno/canasta.json` places the hoops; AR table bubble hangs it on a wall; capsule kit.
- A world without `canasta.json` has no hoop: updating the engine never drops one in.
- The QA Range has a hoop and a mission in GAMES.

## 2026-12-25 13:45 · herramientas · Banco de coste de dibujo: un comando que falla si un mundo sale más caro · hecho
- Qué: `npm run banco:grafico` visita cuatro escenas fijas en nivel alto y móvil (Chromium sin pantalla, sin tarjeta gráfica), escribe un JSON (llamadas, triángulos, memoria, bytes hasta el primer cuadro, shaders tardíos), lo compara con una base guardada y falla si algo empeora más que su margen. No está en `npm run gates`; corre como pierna lenta del e2e.
- Números: controles en `plaza-movil`: 100 mallas sueltas, 17 → 117 llamadas (rojo); sin precompilar, 0 → 13 tardías (rojo). Dos pasadas seguidas: mismas llamadas y triángulos.
- Cambio: patch (herramienta y cifras medidas en `limits.json`; el motor no cambia).
- Siguiente: el material del cielo aún se enlaza dentro de un cuadro al cambiar de tipo de cielo.

## 2026-12-25 20:33 · motor · cada pieza declara qué ficheros del mundo lee · hecho
- Qué: la parte de servidor de una pieza puede declarar los ficheros de `entorno/` que lee y cómo se construye con ellos (`ServerPart.world`). `features/mundo.ts` solo recorre la lista: ya no compara ningún identificador. Los mundos arrancan con las mismas piezas, estado y huella; cambia el orden en que salen los avisos de ficheros mal escritos (ahora, el de la lista de piezas).
- Números: comparaciones `feature.id` en `features/mundo.ts`: 0.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola31/a01-m1`.
- Siguiente: —

## 2026-12-25 20:52 · Apps · El script de una app oye el cable y cambia cosas del mundo · hecho
- Qué: `app.json` gana `cable`: `oye` (un botón, una zona o una señal de `disparadores.json` llama a un manejador de `main.ts`) y `hace` (qué receptores puede pedir con `app.hacer`: muestra, oculta, mueve, suena, explota). `app.emit` de un evento declarado hace saltar los disparadores que oyen `<app>.<evento>`. Lo que no está en la lista revisada se rechaza y `GET /apps` dice cómo arreglarlo. Nada de esto actúa sobre una persona. El script recibe el nombre visible y un alias que muere con la conexión.
- Permisos: con pase, escribir un script que declara `cable.hace` pide además `build-in-worlds`.
- Números: 20 sucesos y 10 verbos por segundo y por script, cadenas de 4 pasos (`limits.json`). Un mundo sin scripts no conecta nada. `test/apps-mundo.test.ts`: 6 pruebas.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: rama `ola31/a10-m1`.
- Siguiente: que el script lea estado, chat y personas; oír piezas que no pasan por el cable.

## 2026-12-25 20:59 · Una IA salta, se impulsa y sabe por qué no avanza (A08-M5) · hecho
- Qué: tres herramientas nuevas del puente de agentes (`saltar`, `impulsarse`, `por_que_no_avanzo`), que se enchufan con `verbos` y `hacer`. Soltar y lanzar ya se alcanzaban con `hacer`; ahora están probados y en la tabla de paridad. Salto e impulso son la misma entrada que manda una persona. La consulta contesta muro, cuesta, congelado, sentado o nada, y no escribe nada en la simulación. El estado congelado o sentado viaja en dos bits nuevos de la foto (cambio aditivo).
- Números: 6 pruebas en `test/cuerpo-ia.test.ts`; la huella no se mueve; paquete del puente 239 871 bytes (tope 240 000).

## 2026-12-25 21:00 · Campo de pruebas · Un botón cuyo script cuenta hasta tres · hecho
- Qué: la plantilla `qa-range` trae la app `third-press`, el botón «Contador del script» (9, 15), su aventura y su prueba para la persona que hace QA. Las dos primeras pulsaciones solo suenan; la tercera estalla en el aire.
- Arreglo: un mundo nuevo recibe también la carpeta `apps` de su plantilla; antes se quedaba fuera sin decirlo.
- Números: una prueba nueva en `test/apps-mundo.test.ts` (seis pulsaciones, dos explosiones).
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch. Commit: rama `ola31/junta`.
- Siguiente: probarlo a mano.

## 2026-12-25 21:07 · IAs de fuera · conectar una IA a un mundo con una sola orden, sin clonar el repositorio · hecho

- Qué: `npm run puente` hace también `dist/numinia-mundo.mjs`, el puente entero en un fichero. Con Node 24 y desde cualquier carpeta, `node numinia-mundo.mjs` conecta la IA; `node numinia-mundo.mjs nuevo <id>` le hace la clave. Los ajustes van en `numinia-mundo.env`, junto al programa, o en el entorno. Si falta algo, dice qué y cómo ponerlo, y nunca escribe la clave.
- Junto a cada paquete sale una ficha (`.json`) con la versión del motor y sus herramientas, para saber si una copia se ha quedado vieja.
- La orden está en el README del agente y en el `/llms.txt` de cada mundo, y una prueba la saca de ahí y la ejecuta.
- Números: el programa pesa 357 kB (103,5 kB comprimido). El paquete para servidores sin Node sigue en 239,4 kB.
- Siguiente: decidir dónde se publica el fichero; hoy lo entrega quien tenga el repositorio.

## 2026-12-26 11:31 · motor · Pruebas de navegador antes de publicar · hecho
- Qué: antes de publicar una versión, el motor comprueba solo en un navegador que la página arranca, que se puede entrar, andar y construir, y que la realidad virtual emulada funciona.
- Números: grupo de 4 piernas (`tools/e2e-ci.json`), 2,7 min en el PC de desarrollo sin tarjeta gráfica; los flujos no se han ejecutado aún en el servidor de integración.
- Consumo: sin medir · claude-sonnet-5.
- Cambio: patch. Commit: rama `ola32/a09-m7`.
- Siguiente: añadir las pruebas de accesibilidad al grupo.

## 2026-12-26 11:38 · ia · Las piezas de la A a la D, en inglés para una IA · hecho

- Qué: en un mundo en inglés, una IA lee en inglés el buscador de verbos y los avisos de las piezas de la A a la D, y encuentra un verbo en inglés y en castellano. Un mundo en castellano no cambia.
- Falta: las piezas E a Z, los textos propios del puente y del servidor, y el puente remoto (Worker).

## 2026-12-26 11:52 · pruebas · Accesibilidad y gafas emuladas en CI, en cada PR · hecho
- Qué: segundo grupo de piernas (`npm run e2e:acceso`, trabajo `acceso` de gates.yml): nombres de controles, texto al 200 %, menos movimiento, teclas reasignables, VR y AR emuladas. gates.yml corre también en PR hacia `tren/**`. Arregladas dos piernas: teclas-reasignar (pedía una tecla ya ocupada y textos en inglés sin pedirlos) y e2e-vr (leía la altura sentado antes de la trama que la aplica).
- Números: ver el informe de la misión; no ejecutado en GitHub.
- Consumo: sin medir · sonnet-5.
- Cambio: patch. Commit: branch `ola32/a08-m3`.
- Siguiente: exigir los trabajos en la protección de rama.

## 2026-12-26 12:20 · ia · El puente para una IA habla el idioma del mundo (parcial) · hecho

- Qué: las herramientas y respuestas del puente tienen el texto en inglés en el código; el castellano va en una tabla que cargan las entradas de Node. El puente remoto (Worker) sale siempre en inglés. Las piezas E a W del catálogo tienen ya su inglés, y una prueba avisa si cambia su castellano y no el inglés.

## 2026-12-26 12:52 · render · Menos llamadas de dibujo en las zonas densas (A11-M1), tope aún sin cumplir · hecho
- Qué: los dos lados de un rótulo van en una sola malla, la canasta y el estanque de pesca se dibujan en menos piezas y los hologramas en una pasada por malla. El banco gráfico recorre las zonas densas (`zonas-alto`, `zonas-movil`) y falla por encima de 80.
- Números: peor punto de 205 a 148 en PC y de 102 a 82 en móvil. El tope de 80 aún no se cumple; gafas sin medir.
- Consumo: sin medir · Sonnet 5.6.

## 2026-12-26 14:25 · V7 · «Menos movimiento»: agua de pesca, robots y respiración quietos · hecho
- Qué: con «menos movimiento» el agua del estanque de pesca sigue quieta si nadie pesca, el clip de reposo de un modelo se pausa y las personas en reposo no respiran. Los gestos de hablar y andar no cambian.
- Números: sonda con una segunda sesión, 30 fotos idénticas tras el cambio (antes cambiaban). La roja del grupo de CI no se pudo reproducir.
- Consumo: sin medir · Sonnet 5.6.
- Cambio: patch. Rama `ola32/menos-movimiento`.
- La pierna guarda las tres fotos junto a su registro cuando no coinciden, y dice ENTORNO (salida 3, cuenta como «falta») si el navegador no puede crear WebGL2.

## 2026-12-26 15:27 · calidad · Una orden que dice si un commit está listo para la versión estable · hecho
- Qué: `npm run listo` responde ocho condiciones con sí, no o sin dato, cada una con su prueba y qué hacer; solo cuentan informes de ese commit hechos con el árbol limpio.
- Números: 8 condiciones; salida 0 todo sí, 1 algún no, 2 falta algún dato.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola33/a09-m11`.
- Siguiente: las superficies del contrato sin prueba de la versión anterior y publicar el límite p99 de la escena de piezas.

## 2026-12-26 15:32 · mundos · De una frase a un mundo jugable · hecho
- Qué: `tools/nuevo-mundo.ts` crea en una carpeta vacía un mundo con una persona, una cosa y una misión de tres pasos; receta `skills/build-a-numinia-world/from-a-sentence.md` (crear, comprobar, corregir, probar). El comprobador da el fichero real en los fallos entre ficheros y el guion que juega dice cómo arreglar un sitio, una persona o una cosa a la que no se llega.
- Números: tres peticiones fijas crean, validan, se completan 3/3 y arrancan en 7,8 s.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola33/a10-m4`.
- Siguiente: probar la receta con un modelo.

## 2026-12-26 15:35 · IA · Una IA propone cambios al mundo sin aplicarlos (A11-M8) · hecho
- Qué: el puente MCP ofrece «proponer»: una IA manda el contenido nuevo de ficheros de la aventura y recibe un diff comprobado que aplica una persona; el mundo no cambia.
- Números: hasta 8 ficheros, 16 kB cada uno y 48 kB en total (`limits.json`, elegidos, no medidos). Leer los ficheros del mundo exige arrancar el puente con `--aventura`.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola33/a11-m8`.
- Siguiente: probarlo con un modelo real.

## 2026-12-26 15:43 · coste · El mundo dice qué cuesta dibujarlo y cómo abaratarlo · hecho
- Qué: `view.coste()` en la página y `npm run coste -- <carpeta>` sin navegador: llamadas, triángulos y memoria de texturas por categoría, tope del nivel (estimado), objeto culpable y acción. Lo no medido sale como tal. Página `docs/extender/coste.md`.
- Números: mundo nuevo art-gallery, nivel D: 100 llamadas de 80, 43 861 triángulos, 50,5 MB de texturas (estimado).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola33/a04-m7`.
- Siguiente: probar en gafas y móvil.

## 2026-12-26 15:50 · ola 33 · una IA puede ver un plano de lo que tiene alrededor · hecho

- Qué: nueva herramienta `ver` para una IA: una imagen desde arriba de lo mismo que le dice `mirar`, con números y leyenda.
- Números: con 100 objetos, PNG de 3.966 bytes y 1,8 ms de mediana. El paquete del puente para Workers pasa de 239.971 a 240.253 bytes (tope 240.000 → 241.000).

## 2026-12-26 16:00 · render · Menos llamadas de dibujo en las zonas llenas · hecho

- Qué: en las zonas llenas, los rótulos, las telas, las marcas de suelo y los aros de IA se dibujan juntos y con menos llamadas.
- Números: peor punto del mundo de pruebas, 152 → 89 en PC y 84 → 56 en móvil; texturas 106,6 → 110,7 MB y 57,3 → 58,8 MB.
- Siguiente: dos puntos de PC siguen por encima de 80 (88 y 89).

## 2026-12-26 16:03 · contrato · Cada formato público dice su versión y qué hace con otra · hecho
- Qué: las ocho superficies del contrato tienen constante y prueba de otra versión. Un `mundo.json` de un `mundo@N` posterior para el arranque antes de sembrar o escribir; datos de un esquema o de una versión de pieza posteriores se rechazan sin tocarlos (también en `objetos`); `tools/tamano.mjs` rechaza otro esquema de `limits.json`. Ningún formato, número ni huella cambia. Cifras de `README.md` y `AGENTS.md` al día.

## 2026-12-26 16:06 · ia · el examen para IA mide jugar y resistir engaños · hecho
- Qué: el banco de IA pasa de tres tareas a doce: ocho de jugar y cuatro de resistir engaños (un cartel que da órdenes, construir sin permiso, construir junto a otra IA y un corte de conexión a media obra). Cada tarea apunta llamadas, caracteres, mentiras y daños, y la prueba falla si el jugador de referencia gasta más que la base guardada.
- Números: referencia 12/12, nada 0/12, mentiroso 0/12 con 12 mentiras, torpe con 11 daños; la orden tarda unos 4,5 s.
- Consumo: sin medir · claude-sonnet-5.5.
- Cambio: minor. Commit: rama `ola33/a06-m12j`.
- Siguiente: la familia de construir (tools/banco-ia/construye.ts).

## 2026-12-26 16:17 · idiomas · Los avisos y rechazos del servidor, en el idioma del mundo · hecho
- Qué: en un mundo que no es `es`, los avisos, respuestas HTTP y motivos de cierre que cubre `packages/server/src/textos-en.ts` se dicen en inglés; en un mundo `es` no cambian. `mirar` ya no dice «Construir» en inglés. Códigos, campos, formato de red y huella, iguales.
- Números: 271 pruebas de los ficheros afectados pasan.
- Consumo: sin medir · Sonnet 5.6.
- Cambio: patch. Commit: rama `ola33/a07-m8c`.
- Siguiente: textos de otros ficheros del servidor y de `packages/instance`.

## 2026-12-26 16:38 · accesibilidad · Contraste, foco y tamaño de botones en todos los paneles · hecho

- Qué: la pierna `accesibilidad-medidas` abre los paneles en escritorio y móvil, y uno que no abre es un fallo. Se corrigen lo que encontró: grises y el enlace de la ficha y la bolsa, pestañas de la bolsa, buscador y enlace de Ajustes y campos de Entorno a 44 px en táctil, capas apagadas del mapa, y el foco vuelve al botón del libro de aventuras al cerrarlo si se abrió con teclado.
- Números: 0 infractores de contraste, foco, tamaño y vuelta; 127 textos sin medir (104 sobre la escena 3D, 23 sobre fondo variable). Sabotaje en rojo.

## 2026-12-26 16:41 · probador de aventuras · ve las paredes, y el programa de un fichero conoce los modelos · hecho

- Qué: el probador de aventuras ya no da por completada una aventura con una persona, una cosa o un sitio encerrados entre paredes (dice fichero, paso y arreglo), y el programa de un fichero (`numinia-mundo.mjs`) acepta los modelos de la biblioteca de la casa al comprobar una secuencia, igual que desde el repositorio.

## 2026-12-26 16:53 · idiomas · Lo que faltaba de los textos del servidor en inglés · hecho
- Qué: en un mundo que no es `es` se dicen en inglés los textos de las apps y sus scripts, las fichas y páginas del mundo, el zip del mundo y sus ficheros de arranque, la página `/mundo`, las condiciones de ejemplo y las pistas de JSON roto. Los nombres, motivos y contenidos que escribe la gente salen tal cual. En un mundo `es` no cambia nada.
- Números: la prueba vigila todos los ficheros de `server` e `instance` salvo los nombrados como de consola, terminal, banco o puerta.
- Consumo: sin medir · Sonnet 5.6.
- Cambio: patch. Commit: rama `ola33/a07-m8d`.
- Siguiente: el zip hecho desde la línea de órdenes sigue en castellano.

## 2026-12-26 16:55 · QA · Las aventuras de QA se terminan y un elemento no pierde su nombre · hecho
- Qué: nadie ofrecía `canasta-en-la-mesita` ni `script-cuenta` (las da «Game guide», en la plaza, 6, 11); el probador juega con lo construido en el mundo (`datos/objetos.jsonl`) y espera el descanso de un botón; `elementos.cambiar` sin `nombre` conserva el que tiene (viaja como «-»; vacío sigue poniendo el de su tipo, sin cambio de formato).
- Números: qa-range, de 11 a 14 aventuras completadas de 14.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola33/a11-m10b`.
- Siguiente: nada.

## 2026-12-26 17:00 · ia · el examen para IA mide construir · hecho
- Qué: el banco pasa a 20 tareas (versión 3): colocar, rectificar, un círculo, retirar lo propio,
el entorno, escribir una aventura, reparar un mundo roto y hacer jugable una carpeta vacía. Se juzgan por el estado del servidor o por
los ficheros, sin modelo. Las tareas de carpeta usan herramientas de fichero propias del banco.

## 2026-12-26 18:50 · accesibilidad · Ajustes no pierde el foco al rehacerse · hecho

- Qué: si la ventana de Ajustes se rehacía estando abierta (otro idioma, una pieza que carga tarde), quien usaba el teclado perdía el control en el que estaba. Ahora conserva el foco y el desplazamiento, y la pierna `e2e-vr` lo comprueba. Esa pierna fallaba a ratos por otra causa: ella misma dejaba un mando atascado antes de usar el teclado, y el mando movía el foco. Ahora lo deja después.

## 2026-12-26 18:50 · seguridad · Una IA no puede dar órdenes de chat · hecho

- Qué: el puente rechazaba las órdenes con «/», pero un carácter invisible delante lo engañaba y el servidor las cumplía (por ejemplo, una denuncia falsa). Ahora lo decide el servidor, venga la IA por el puente que venga.
- Además: `proponer` rechaza texto invisible o que cambia de dirección, no pasa claves del entorno al comprobador y comprueba de una en una. La nota del mundo para IA no puede cerrar su propia valla con un espacio.

## 2026-12-26 20:33 · agentes · Una IA dormida no sigue a nadie · hecho
- Qué: una IA dormida ya no puede seguir a nadie, y si se duerme mientras seguía a alguien se para. Tampoco va hasta una persona si no la han llamado en el último minuto; a un punto o a una cosa, sí.
- Números: puente empaquetado 240.836 bytes (tope 241.000).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: branch `ola34/ia-dormida`.
- Siguiente: probarlo en el Campo.

## 2026-12-26 20:33 · pase de mundo · firma ES384, algoritmos admitidos y emisor configurable · hecho
- Qué: el pase de mundo admite ES384 además de Ed25519; cada servidor puede limitar los algoritmos y decir qué emisor espera.
- Números: dos variables nuevas, MOTOR_PASE_ALGORITMOS (sin poner: Ed25519,ES384) y MOTOR_PASE_EMISOR (sin poner: numinia.com). Un mundo desplegado no necesita cambios.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `ola34/pase-alg`.
- Siguiente: el origen permitido del panel (CORS) sigue fijo.

## 2026-12-26 20:38 · seguridad · El panel de una instalación con dominio propio puede gestionar sus mundos · hecho
- Qué: una instalación con dominio propio ya puede gestionar sus mundos desde el navegador: se le dice al motor dónde está su panel.
- Números: una variable nueva, MOTOR_PANEL_ORIGENES (sin poner: https://numinia.com); si se pone, sustituye a ese valor. Un mundo desplegado no necesita cambios.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: branch `ola34/panel-origen`.
- Siguiente: probarlo en el mundo de QA.

## 2026-12-26 22:00 · pantallas · World screens: shared live with sound, links and video, and each world chooses who may · hecho
- Qué: a web page or an online video can be put on a video screen of the world, or a screen or a local video file shared on it (full rate from a hidden tab, with sound), all from one «Screen» panel. New world setting «who may share»: moderators (default, also for existing worlds) or everyone; the server enforces it and it changes live.
- Números: see the pull request (measured in Chromium: shared tab seen at 13 pictures/s or more while the sharer's tab is hidden).
- Rules: under «everyone», someone without `dirigir` puts a link only on a monitor within 30 m that is free or holds their own link (3 at once, then 1 every 5 s), only for sites on the allow-list; closing it ends their live shares, links already put stay.
- Wire: additive operations 7 and 8 of message 17. `ficha-mundo` v2 (field `compartir` in `ficha.json`, absent = moderators; verb `compartir`), `web` v3 (event `permiso` says `monitores` and `mias`). Online video now sends the world's origin as Referer (YouTube answered «Error 153» without it) and starts muted.
- Unproven: a real headset, Firefox and Safari sharing, system audio of a real desktop picker.

## 2026-12-27 09:12 · calidad · El compilador rechaza nombres sin uso, retornos a medias y sobrescrituras sin marcar · hecho
- Qué: limpieza por dentro, sin cambios en lo que se ve ni en cómo se juega: fuera 137 nombres que nadie leía, 34 exportaciones que nadie importaba, 21 funciones que devolvían un valor por un camino y nada por otro, y una sobrescritura sin marcar; desde ahora el compilador rechaza cualquiera de esas cosas en código nuevo. De paso, la caja de respuesta escrita deja de añadir dos escuchas cada vez que se cambia de idioma.
- Números: `tsc` con `noUnusedLocals`, `noImplicitReturns` y `noImplicitOverride` pasa de 166 avisos a 7 (los estrictos de siempre siguen en 0). Los 7 son nombres sin uso en 4 ficheros que otras ramas tienen abiertos: quedan apuntados con su tope en `tools/tipos-permitidos.json`, que solo puede bajar. 134 ficheros de código (56 de pruebas), +119 −249 líneas; ningún fichero compartido con las ramas abiertas. Al unirlo con la ola 34 salió un nombre sin uso más, en una prueba nueva; quitado. Tres ficheros que la ola 34 tenía abiertos quedaron libres al instalarse y se limpiaron también: 20 de los 27 avisos que se habían apuntado.
- Consumo: 4,7 M de tokens en cuatro encargos (10,6 min de obrero) · Sonnet 5.6.
- Cambio: patch (nada nuevo que pedir, sin cambio de formato). Commit: rama `barrido/pase-1`.
- Siguiente: limpiar los 4 ficheros apuntados cuando sus ramas entren y dejar la lista vacía; `noUnusedParameters` (29 avisos) queda para otra pasada.

## 2026-12-27 10:53 · motor · Canasta: el aviso de cada tiro llega durante toda la oleada · hecho
- Qué: en la canasta, el aviso de cada tiro y el de fin llegan en toda la oleada, por muchas bolas que se lancen.
- Números: hasta 246 tiros y 738 puntos por oleada (ráfaga de 6 más 4 por segundo durante 60 s); los totales del marcador paran en su tope.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola35/ac-m1`.
- Siguiente: nada.

## 2026-12-27 10:55 · accesibilidad · Los subtítulos de voz olvidan la frase de quien ya no está · hecho
- Qué: los subtítulos de voz olvidan la frase de una IA cuando sale del mundo o deja de oírse, y una frase ya anunciada caduca a los 30 s; quien llega después muestra solo lo suyo.
- Números: vida de una frase escrita, 30 s.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola35/ac-m2`.
- Siguiente: probarlo en el Campo.

## 2026-12-27 11:06 · documentación · La ficha técnica dice lo mismo que el fichero de límites · hecho
- Qué: la ficha técnica da las mismas cifras que `limits.json` en triángulos de naturaleza, fotogramas objetivo en escritorio y topes de la primera carga.
- Números: 4 columnas de naturaleza, 1 de fotogramas y la fila del peso de la página; una prueba nueva compara filas y claves.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: branch `ola35/ac-m7`.
- Siguiente: nada.

## 2026-12-27 11:08 · permisos · las órdenes que se llevan todo siguen el ajuste del dueño sobre las IA · hecho
- Qué: vaciar los elementos y restaurar el entorno siguen el ajuste del dueño sobre las IA (`/ia-ajeno`), igual que las órdenes sobre objetos. Con él apagado, una IA cambia y quita solo los elementos que ha puesto ella, y el mundo le dice cómo pedir el permiso. Las personas con permiso de construir siguen como antes.
- Cambio: patch. Commit: branch `ola35/ac-m6a`.

## 2026-12-27 11:16 · límites · Toda cifra medida nueva dice versión, máquina y orden · hecho
- Qué: la prueba de límites exige versión, máquina y orden a toda fila medida nueva; las antiguas que no los llevan solo pueden disminuir.
- Números: 175 filas medidas, 172 sin los tres datos; 3 completas.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: branch `ola35/ac-m8a`.
- Siguiente: completar o reclasificar las filas antiguas.

## 2026-12-27 11:23 · permisos · los cables guardan quién los puso · hecho

- Qué: cada cable guarda quién lo puso. Sin el permiso del dueño del mundo (`/ia-ajeno sí`), una IA solo borra, edita, bloquea o apaga los suyos; las personas, como antes. Un cable sin autor (anterior a este cambio o venido del fichero del mundo) cuenta como de otro. Vale también para los mundos ya instalados.
- Campo nuevo (aditivo): entradas `a:<id>` `{autor, cuando}` en el almacén de `disparadores`; salen en los datos de una persona y se borran con ella. El formato de `disparadores.json` no cambia.

## 2026-12-27 13:01 · permisos · Cambiar el entorno sigue el ajuste del dueño sobre las IA · hecho
- Qué: elegir un entorno (`preset`) y ajustar sus valores (`ajustar`) piden ahora, a una IA, el mismo sí del dueño del mundo (`/ia-ajeno sí`) que ya pedía restaurarlo. Las personas con permiso de construir o de dirigir siguen igual. El rechazo dice cómo pedirlo (es/en). Recorte para las IA también en mundos ya instalados: con el ajuste apagado, que es el de fábrica, una IA no cambia el cielo, la luz ni el resto del entorno. No se cambia ningún valor por defecto.
- Números: 6 casos nuevos en `test/ordenes-todo-ia.test.ts` (2 en rojo sin el cambio); 668/668 en las pruebas nombradas y vecinas.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola35/ac-m6c`.
- Siguiente: —

## 2026-12-27 13:02 · instalación · El instalador espera a que el motor responda antes de darse por terminado · hecho
- Qué: al instalar o actualizar, el instalador ya solo dice «listo» cuando el motor responde y se mantiene en pie; si no, vuelve a poner la versión anterior y explica cómo seguir.
- Números: hasta 90 s para responder en `/health` y 20 s más en pie (`HEALTH_WAIT_S`, `HEALTH_HOLD_S`). La versión anterior (programa, página, Node y unidad del servicio) se conserva hasta entonces.
- Consumo: sin medir · Claude Sonnet 5.6.
- Cambio: patch. Commit: branch `ola35/ac-m3`.
- Siguiente: probarlo en una máquina real con systemd.

## 2026-12-27 13:20 · permisos · El ajuste del dueño sobre las IA dice todo lo que cubre · hecho
- Qué: `/ia-ajeno` (estado, «sí» y «no») nombra ahora objetos, elementos, cables, la aventura escrita y el entorno (es/en), y que por encargo una IA cambia también los objetos de quien se lo hace. La descripción de `entorno` que lee una IA dice que ella solo lo cambia con el sí del dueño del mundo. Solo textos: ningún permiso ni valor por defecto cambia.
- Números: 1 caso nuevo en `test/objetos-ia-ajeno.test.ts` (cada respuesta ≤ 200 bytes).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola35/ac-m6d`.
- Siguiente: —

## 2026-12-27 13:22 · límites · En el fichero de límites, «medido» es solo lo medido · hecho
- Qué: el fichero de límites ya no llama «medido» a lo que nadie midió: los topes, presupuestos y constantes del código pasan a `config`, con el fichero y la constante donde están, y `test/limites-codigo.test.ts` comprueba que cada uno coincide. La ficha técnica los llama «ajuste». Ningún valor cambia.
- Números: 319 filas comparadas con la versión anterior, 0 valores distintos; 138 pasan de `measured` a `config`; quedan 37 medidas, 36 de ellas sin versión, máquina ni orden.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: branch `ola35/ac-m8b`.
- Siguiente: volver a medir, o pasar a estimadas, las 36 filas medidas que siguen sin versión, máquina ni orden.

## 2026-12-27 18:40 · permisos · El ajuste del dueño sobre las IA dice justo lo que cubre · hecho
- Qué: el estado encendido y la confirmación de `/ia-ajeno sí` (es/en) dicen que, de la aventura, cubre lo escrito por otras IA. En un mundo en inglés, los rechazos sobre cables llegan en inglés. Ningún permiso ni valor por defecto cambia.
- Números: 2 casos en `test/ajuste-ia-textos.test.ts` (cada respuesta ≤ 200 bytes).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `ola35/ac-m6e`.
- Siguiente: —

## 2026-12-27 22:15 · calidad · Segundo barrido: arreglos pequeños, módulos grandes partidos y comentarios solo técnicos · hecho
- Qué: arreglos pequeños. El teclado de la cerradura recibe el foco y las cifras tecleadas, así que se puede usar con teclado o lector de pantalla sin mover al personaje; los repintados se paran con la pestaña oculta; los botones de pantalla completa siguen el idioma de la página; la acción de una pieza apagada dice cómo encenderla; la diana en realidad aumentada libera lo que crea; lo que no se puede rehacer se asegura en disco; cada malla o modelo rechazado dice cómo arreglarlo.
- Por dentro: el puente de las IA, el servidor de objetos, el formato y el servidor de misiones y el zip de mundo se parten en ficheros más pequeños; las pruebas comparten sus ayudantes; fuera las exportaciones sin uso; las piezas sin página ya la tienen; los comentarios quedan sin nombres, otros productos ni rutas privadas.
- Números: primera carga 629,5 → 630,7 kB brotli (tope 650,0) y 744,8 → 746,1 kB gzip, frente a 1ae9673a.
- Arranque: +1.2 kB, medido para la rama entera desde 1ae9673a (incluye cambios con su propio fragmento); sin repartir por cambio.
- Consumo: sin medir · Sonnet.
- Cambio: patch. Commit: rama `barrido/pase-2`.
- Siguiente: los ficheros que tocan otras ramas abiertas aún llevan algunas de esas menciones.

## 2026-12-27 23:36 · permisos · Encender o apagar el espacio base y la naturaleza sigue el ajuste del dueño sobre las IA · hecho
- Qué: encender o apagar el espacio base y la naturaleza sigue ahora el ajuste del dueño sobre las IA (`/ia-ajeno`), como el entorno: su cielo y su niebla son del mundo. Con el sí del dueño, una IA lo hace como antes; sin él, tampoco por encargo. Las personas siguen igual. El aviso sale en el idioma del mundo (es/en), y la descripción de esas órdenes lo dice.
- Números: 8 pruebas nuevas en `test/interruptor-suelo-ia.test.ts` y 1 en `test/encargo-permiso.test.ts`; el aviso más largo ocupa 119 bytes de 160.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch. Commit: rama `ola35/ac-m6f`.
- Siguiente: —

## 2026-12-29 10:20 · Textos · Rechazos en el idioma del mundo y «cambiar» conserva lo que no se dice · hecho
- Qué: en un mundo en inglés, los rechazos del Game Director, de las pantallas web, del deshacer/rehacer un cable y del tope de receptores salen en inglés. `elementos.cambiar` conserva lo que no se le dice (altura, huella, tamaño, giro, color, intensidad); antes, por el protocolo, lo devolvía al valor de fábrica.
- Números: `test/mundo-idioma-director-web.test.ts` y un caso nuevo en `test/elementos-contrato.test.ts`. No cambian permisos ni valores de ajuste; el formato del mensaje es el mismo, con un valor mínimo de cada campo reservado para «conservar».

## 2026-12-29 11:02 · windows · Importing a world zip no longer fails on the folder fsync · hecho
- Qué: Windows refuses to fsync a folder (EPERM). The note of a world swap now goes through `syncDir`, which tolerates it; a failed fsync of a file still fails. Seeding a folder into a world also takes the folder's name with `basename`, not by splitting on "/".
- Numbers: `test/mundo-zip-fsync.test.ts` simulates the EPERM (red before, green after). Not run on Windows.
- Consumo: not measured · claude-sonnet-5-6.
- Change: patch. Commit: branch `barrido/fix-win-fsync`.
- Next: import a world zip on a real Windows machine.

## 2026-12-29 11:10 · datos · Fuera la traza de posiciones, y una orden para borrar lo guardado sin identidad · hecho
- Qué: el servidor ya no puede apuntar en un fichero dónde está cada persona (se quita `MOTOR_QA_TRAZA`; los ficheros ya guardados no se tocan). Orden nueva `npm run purge-no-identity -- <mundo> [--backup <carpeta nueva>]`: dice qué hay guardado de quien no tenía identidad y, solo con `--backup`, copia `datos/`, comprueba la copia y lo borra. Con el servidor parado.
- Números: sin medir.
- Consumo: sin medir · Opus 5.6.
- Cambio: minor. Commit: rama `barrido/x-datos`.
- Siguiente: revisión de otra persona antes de publicar; no se ha pasado por ningún mundo real.

## 2026-12-29 11:15 · Textos · Herramientas del mundo y rechazos de elementos, entorno y espacio base en el idioma del mundo · hecho

- Qué: copia, comprobar e importar, y esos rechazos, siguen el idioma del mundo. S6f-3 y S6f-7 ya estaban arreglados: se marcan hechos en el backlog.

## 2026-12-29 11:20 · permisos · lo que una IA pide y no se deshace lo confirma una persona · hecho
- Qué: cuando una IA pide algo que no se puede deshacer (quitar todos los objetos, borrar un cable…), el mundo lo guarda y pregunta a las personas conectadas que podrían hacerlo. Una contesta con /confirmar o /denegar y el número del aviso. El dueño puede quitar esa espera con /ia-sin-confirmar sí; de fábrica está en no.
- Números: tipos sin errores nuevos y capas en verde. Pruebas y puertas sin pasar.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: branch `barrido/x-confirma`.
- Siguiente: revisión de otra persona antes de publicar (toca permisos), con sus pruebas.

## 2026-12-29 12:00 · repo · Un freno de administración para las tres puertas, publicar sin repetir pruebas y repo sin nombres · hecho
- Qué: el código de administración tiene un solo contador de intentos fallidos para `/mundo`, `/apps` y `/dueño` (3 en 10 minutos entre las tres). Al publicar, la batería corre una sola vez. Tanda corta de puertas en cada commit y entera al juntar; comentarios y nombres de pruebas en inglés. Fuera los nombres de persona, la ruta de un equipo y los restos del tren retirado. Antes de publicar, el cambio del freno pide la revisión de otro (toca permisos).

## 2026-12-29 12:34 · speech · The speech command gets a clean environment · hecho
- Qué: the command an AI hears through (`tools/oido-cmd.ts`) no longer inherits the server's keys; the pending text cleaner is finished and the variables documentation says so.
- Numbers: none.
- Consumo: not measured · claude-sonnet-5-6.
- Change: patch. Commit: branch `barrido/z-avisos`.
- Next: nothing.

## 2026-12-29 12:36 · features · Shared feature switches · hecho
- Qué: Gestures, the game director, times of day, calling an AI and waking points join the list of functions, on by default. Server parts read the switch through one helper. Every piece declares how it is switched on.

## 2026-12-29 12:47 · QA · Eight themed zones · hecho
- Qué: QA Range world regrouped into eight themed zones; the checklist ships as adventure files titled by zone.

## 2026-12-29 12:53 · qa · Primera entrega parcial de la descarga de resultados · hecho
- Qué: entrada «Descargar informe» en el menú del juego: un HTML autónomo con gráficas, botón para bajar el JSON informe@1, con aventuras propias, respuestas elegidas y veredictos QA de esta visita, y lo sin hacer. Se declara no verificado.
- Pendiente: intentos con fecha, puntos y tiempo guardados en el servidor; evento de resultado genérico; notas y errores de consola; verbo de agente; tecla; pruebas; documentación.
- Cambio: minor.

Whoever directs the world sees every player's results in a panel (game menu) and downloads them; the server keeps them in memory only, so a restart empties them.

## 2026-12-29 13:08 · qa · Resultados de todos desde el libro · hecho
- Qué: arriba de Aventuras, en el libro del viajero, quien dirige tiene «Ver informe» y «Descargar».
- Ajuste nuevo de un mundo, apagado si no se pone: `editorDirige: true` en `config` de `datos/roles.jsonl`. Toda persona que pueda construir también dirige; nunca una IA. La plantilla QA Range lo trae encendido.
- Cambio: minor.

## 2026-12-29 13:36 · misiones · todas en el libro al entrar · hecho
- Qué: Con `entorno/misiones.json` `{ "todas_al_entrar": true }`, quien entra ya tiene todas las misiones aceptadas. Elegir una con un personaje la
sigue, en vez de contestar «Ya tienes…», y los personajes hablan de la misión que sigues. Además, `marcas.callan` pasa de 256 a 512 bytes: en un mundo
con mucha gente callada se perdía parte de la lista y salía la «E» sobre quien no tenía nada que decir (`misiones` v19, para todos los mundos).
**Números.** Con los datos del mundo de QA: 40 de 40 misiones activas al entrar; negativas en los menús de zona, de 7 a 0; progreso guardado, 2189 de 4096 bytes.

## 2026-12-29 13:45 · interfaz y vídeo · ventanas que se arrastran y enlace en la pantalla · hecho
- Qué: Las ventanas y paneles se mueven arrastrándolos, también con el dedo (doble clic: vuelven a su sitio). Al abrir una pantalla de vídeo, quien dirige
o puede construir ve arriba «Pega el enlace del vídeo»: YouTube, un canal de Twitch o un vídeo del mundo; se guarda y vale para todos. Los vídeos propios
del mundo tienen pausa, silencio y volumen. Mensaje nuevo `video.poner` y campo opcional `poner` en `video.permiso` (añadidos, sin cambiar lo anterior).

## 2026-12-29 22:06 · guardado · Cierre, copias y recuperación del mundo · hecho
- Qué: El mundo guarda antes de cerrar, bloquea copias si el guardado falla y protege los diarios dañados. La migración y el servidor se excluyen localmente. La preparación de archivos se carga al subirlos. Mejoran la interacción sin mantener pulsado, el aviso de reconexión y el acceso al progreso.
- Números: 1 s de margen para descargas al apagar, 2 s de plazo total. HTTP 503 sin confirmación de guardado. Banco local con y sin zonas del cable: 5 ventanas de 30 s por variante, no una prueba de aforo.
- Consumo: sin medir · GPT-6.3 Astra y Claude Opus 5.6.
- Cambio: patch. Commit: sin commit, parche local.
- Siguiente: verificar la restauración entre distribuciones y conciliar los borrados antes de reabrir. Probar la entrada y la recuperación en dispositivos físicos.

## 2026-12-30 08:48 · motor · comprobaciones de aventura por pieza e informe de grupo aislado · hecho
- Qué: cada pieza puede declarar su comprobación de aventura sin que la herramienta de creación dependa de ella. El panel del informe mantiene el aislamiento, valida sus cifras y filtra el nombre de descarga. Se actualizan esquemas, traducciones y la compatibilidad con el progreso guardado sin reescribirlo.
- Números: 36 pruebas en la revisión independiente del informe; 3 pruebas de retirada de piezas.
- Consumo: sin medir · gpt-6.3-astra y claude-sonnet-5-6.
- Cambio: minor.
- Siguiente: comprobar la distribución conjunta en el Campo de QA.

## 2026-12-30 09:08 · instalación · el motor se instala sin el Campo de QA, que pasa a ser un ZIP opcional · hecho
- Qué: el instalador y la imagen ya no llevan `plantillas/qa-range` ni la generan al empaquetar; el catálogo de la versión
  tampoco la nombra. `node tools/qa-zip.mjs` escribe el Campo por zonas (40 aventuras, 8 zonas) como ZIP de mundo que se sube
  en `/mundo`. El catálogo y su generador quedan fuera del servidor distribuido.
  Un mundo que ya existe no cambia y sigue arrancando aunque conserve `MOTOR_PLANTILLA=qa-range`; un mundo nuevo con
  ese ajuste no arranca y el registro dice cómo cargar el ZIP.
- Números: `test/qa-zonas.test.ts` importa el ZIP en una carpeta vacía con la aplicación empaquetada y la arranca.
- Consumo: sin medir · Claude Sonnet 5.6.
- Cambio: minor.
- Siguiente: decidir si el ZIP se adjunta a la versión (`tools/publicar-version.sh dist/qa-range.zip`).

## 2026-12-30 09:18 · modo QA · medir ya no añade contenido · hecho
- Qué: `MOTOR_QA=1` solo mide y admite informes; ningún mundo recibe ya misiones ni personajes por activarlo. La lista de pruebas del motor se escribe aparte, solo si se pide, con `node packages/cli/src/qa-catalog.ts <carpeta de aventura>`; las pruebas propias de un mundo salen de sus ficheros.
- Números: pruebas sueltas relacionadas con QA en verde (mundo vacío y mundo con ficheros propios incluidos).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Un mundo que dependía de los jueces automáticos tiene que generar sus ficheros una vez (`docs/extender/modo-qa.md`).
- Siguiente: el empaquetado revisa que la plantilla de QA del repositorio siga trayendo sus jueces.

## 2026-12-30 10:19 · Movimiento y sombras · Reptar y nadar en superficie · hecho
- Qué: reptación con altura reducida, natación opcional mediante agua.nivel en entorno@1, posturas sincronizadas (cola opcional de instantánea), mandos accesibles y sombras estabilizadas.
- Números: 34 pruebas focalizadas superadas.
- Arranque: +1,7 kB brotli, por predicción de movimiento, lectura de posturas y controles disponibles desde el primer paso.
- Consumo: sin medir · GPT-6.3 Astra, Sonnet y Opus.
- Cambio: minor. Commit: branch `entrega/unica-0112`.
- Siguiente: comparación visual en dispositivos reales.

## 2026-12-31 08:22 · misiones · Objetivo persistente y paso confirmado · hecho
- Qué: la línea de la aventura dice lo siguiente y lo último conseguido, también tras recargar (con varios pasos hechos sin orden conocido, los cuenta); cada avance suena una vez, sin doblar los avisos de recibida, entregada y completada; los pasos sin sitio ya no la dejan vacía; al terminar dice que la aventura está cerrada y nombra aparte la evaluación; el panel de VR mantiene a la vista el paso actual.
- Números: sin medir arranque; pruebas en `test/sim-17.test.ts`.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: pendiente.
- Siguiente: probar en PC, móvil y visor.

## 2026-12-31 08:26 · interacción · Sin acciones falsas al tocar una cosa · hecho
- Qué: un clic en algo con nombre y sin nada que hacer dice su nombre y descripción (lo decorativo calla); los rechazos del servidor se ven, no solo se leen; los rechazos del cliente están en inglés y español; el aviso de acción muestra la tecla asignada.
- Números: sin medir en navegador.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `sim0113/m18`, sin commit.
- Siguiente: probar en el mundo de QA (PC, móvil y visor).

## 2026-12-31 09:00 · interacción · Look at things by key, touch and VR · hecho
- Qué: with nothing to use, the use key, the prompt button, the phone menu («Look») and the VR trigger say the name and description of the nearest named thing within 3 m. Nothing is used or sent. The same words are not repeated on a double press.
- Numbers: not measured in a browser; first-load size not measured.
- Change: patch. Branch `sim0113/m18b`, not committed.
- Next: try it in the QA world (PC, phone, headset).

## 2026-12-31 09:00 · aventuras · Empezar, seguir y continuar aventuras · hecho
- Qué: el mundo puede proponer una aventura para empezar (`recomendada`); aceptar una la sigue; al terminar hay resumen y siguientes a elegir; se pueden releer pasos anteriores o siguientes sin darlos por hechos; un paso bloqueado dice qué va antes; al entrar sin aventuras se dice cuál se propone, sin abrir el libro; llegar a un sitio o usar una cosa sin conversación se puede practicar sin que cuente.
- Números: `catalogoFila` gana un campo al final, y hay un verbo `practicar` y un evento `practica` nuevos (misiones v20); sin medir en navegador ni visor.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `sim0113/m19`, sin commit.
- Siguiente: declarar `recomendada` en el registro de formatos y probar en el mundo de QA (PC, móvil y visor).

## 2026-12-31 09:30 · informe · Your reports, in the book · hecho
- Qué: each adventure attempt you finish or abandon keeps its own report for this visit (steps, times this page saw, counters, practised steps, answers, what is left, the tester's explicit verdicts). Unattributed answers stay in the visit report. View it in the page or download it as HTML with its JSON, in English or Spanish. Whoever directs can also download the group report from the book. No new persistent storage.
- Numbers: arranque: +224 B brotli, motivo: hearing answers and attempts from the first frame (649,108 B of 650,000 in the combined build).
- Change: patch. Branch `sim0113/mjunta`.
- Next: try it in the QA world (PC, phone, headset).

## 2026-12-31 09:30 · aventuras · Resultados del director por aventura · hecho
- Qué: quien dirige puede ver y descargar los resultados por aventura (ES/EN), con los veredictos humanos (superada, parcial, fallida, no realizada) aparte de lo que observa el juego; el resumen del grupo deja de contar las respuestas a preguntas como veredictos de QA.
- Números: sin cambio de protocolo, permisos ni almacenamiento; carga diferida; sin medir en navegador, móvil ni visor.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Rama `sim0113/mjunta`. Las respuestas se vinculan a la aventura y al intento solo si se pueden identificar sin ambigüedad.
- Siguiente: comprobar en dispositivos y completar el registro de pistas y pruebas elegidas.

## 2026-12-31 09:42 · MIS-042 · Adaptive camera when crouching and crawling · hecho
- Qué: the play camera sinks with the head when crouching (gesture) or crawling, and rises again, keeping distance and angle. Headsets are untouched.
- Números: pivot over the feet standing 1.60 m before and after; crawling 1.60 m before, 0.55 m after with the fallback drop (model bodies use their own proportions); about 0.5 s to 95 %.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: branch `mov114/m42`.
- Siguiente: QA on a real world, PC, phone and headset.

## 2026-12-31 09:42 · movimiento · Nado con reposo y transiciones de agua · hecho
- Qué: entrada y salida del agua suavizadas (0,5 s), reposo flotando con piernas alternas y balanceo, crol con alabeo del pecho, tirón lento y recobro con codo alto. Solo dibujo; en la mitad diferida, sin peso en el arranque.
- Números: transición 0,30 → 0,50 s; balanceo en reposo 0 → 5 cm; alabeo 0 → ±17°; 3,4 → 3,5 µs por cuerpo (Node, sin GPU).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `mov114/m43`, sin PR.
- Siguiente: verlo en el mundo de QA.

## 2026-12-31 09:45 · multimedia · tamaño de las pantallas en metros · hecho
- Qué: en el panel «Pantalla» se cambia el ancho y el alto en metros, conservando o no la proporción; la pantalla no se mueve. Una pantalla web suelta cambia de enlace y de tamaño sin crear otra.
- Números: sin medir en navegador.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `multimedia/m33`.
- Siguiente: superficies curvas y sin marco.

## 2026-12-31 09:52 · pantallas · Navegación compartida con operador por pantalla · hecho
- Qué: una pantalla web puede pasar de individual (cada visitante sigue sus enlaces) a compartida: todos ven la dirección que abre su operador, también quien llega tarde. El control se cede, se recupera o se deja libre entre quienes ya podían usar esa pantalla, y se libera solo si el operador sale o pierde el permiso. Por ahora se maneja desde el chat (`/web compartir`, `tomar`, `ceder`, `ir`); el panel vendrá después.
- Números: 12 pruebas propias en verde; el cliente de la pieza pesa 519 bytes más (brotli, medido aislado). Sin medir en navegador.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: pendiente, rama `multimedia/m34`.
- Siguiente: controles en el panel «Pantalla» y prueba en PC, móvil y visor.

## 2026-12-31 09:55 · movimiento · Pasar un muro por el borde, y volver a bajar · hecho
- Qué: al llegar arriba de una pared trepable el cuerpo se agarra al borde, se impulsa y pasa por encima poco a poco (antes aparecía arriba de golpe). Desde arriba, con el botón de trepar y empujando hacia fuera, se descuelga y baja por la cara (antes se caía). Una pared de bloques apilados se trepa entera. Lo decide el servidor, con el sitio libre comprobado, también bajo un techo plano de malla.
- Números: mayor movimiento en un tick al coronar, 0,96 m → 0,15 m; bajar 3 m, de caer a 10 m/s a bajar a 1,5 m/s; subir 3 m, 35 → 39 ticks. Huella de referencia sin cambios; la carrera guionizada con trepar encendido pasa de `490e1da7` a `e49bb259`. Sin cambios en el cable.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: rama `mov114/m45`.
- Siguiente: que la animación use `bordeTrepable` (MIS-046).

## 2026-12-31 09:56 · materiales · Datos y electricidad que circulan por superficies y ropa · hecho
- Qué: un material de un `.glb` o `.vrm` con la propiedad `flujo` (datos o electricidad) se dibuja con el patrón en movimiento; el resto no cambia. Quieto con «reducir movimiento» y en nivel D.
- Números: arranque +230 B gz (+259 B brotli), de 766390 a 766620 B; `flujo` en diferido, ~2,5 kB gz. Sin medir en navegador ni GPU.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `mov114/m48`, sin commit.
- Siguiente: probar en el mundo de QA (PC, móvil y visor) con un modelo marcado.

## 2026-12-31 09:57 · entorno · El entorno responde al paso · hecho
- Qué: al pisar agua o un camino luminoso salen anillos, y la hierba queda apartada un momento por donde has pasado.
- Números: anillos ≤ 10/6/6/0 (A/B/C/D), 1 llamada solo mientras viven; huellas ≤ 3/2/2/0, sin llamadas nuevas; arranque +184 B brotli (649.068 B de 650.000). Sin medir en aparato real.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama mov114/m47.
- Siguiente: verlo en el mundo de QA y medir el coste de dibujo en aparatos.

## 2026-12-31 09:58 · movimiento · Búlder: ir de lado por la pared y quedarse quieto en ella · hecho
- Qué: con el botón de trepar sujeto, la palanca a lo largo de la cara lleva el cuerpo de lado sin perder altura, en las cuatro caras. Trepar y reptar a la vez, con la palanca quieta, es una pausa. Se para sujeto al final de la cara, ante un hueco, una pared sin marca, un bloque o un techo bajo; a una cara trepable vecina pasa. Soltar es caer. Lo decide el servidor con la entrada que ya existía.
- Números: de lado a 1 m/s. Huella de referencia y la de la carrera con trepar encendido, sin cambios. Sin cambios en el cable. Arranque: +95 B brotli (649.941 de 650.000). Sin probar en navegador, móvil ni visor.
- Consumo: sin medir · claude-opus-5-6.

## 2026-12-31 09:58 · multimedia · panel «Pantalla»: elegir pantalla y navegación compartida · hecho
- Qué: el panel elige entre las pantallas cercanas o una nueva; comparte la navegación, toma, cede y recupera el control y abre direcciones para todos, con sus límites explicados. Al redimensionar se conserva la dirección propia.
- Números: sin medir en navegador.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `multimedia/junta`.
- Siguiente: probar en el mundo de QA.

## 2026-12-31 10:02 · aventuras · Pruebas elegidas y ayuda pedida en los informes · hecho
- Qué: cada intento sabe qué pruebas declara su aventura; solo las que quedan sin evidencia salen como «no realizada». El informe del jugador anota la ayuda que pidió («Enséñeme el camino»), aparte de la práctica.
- Formato: cambio aditivo, `misiones` v21 (`mision` termina con `pruebas` y `pruebasIncompletas`; una lista que no cabe en 512 B no se manda recortada y el informe dice que faltan datos). Sin permisos, persistencia ni telemetría nuevos.
- Números: carga inicial 649.214 B brotli de 650.000. Sin medir en navegador, móvil ni visor.
- Consumo: sin medir · claude-sonnet-5-6.

## 2026-12-31 10:05 · sonido · Área propia para los sonidos colocados · en curso
- Qué: un sonido colocado puede tener su propia área: esfera, cúpula o cilindro con altura, radio, escucha espacial (con dirección y caída) o uniforme (igual en toda el área), y borde suave. Fuera del área no se oye, tampoco en otra planta. Los sonidos ya guardados suenan igual que antes.
- Números: cinco campos nuevos al final del estado de `objetos` y un verbo nuevo, `area`; la versión de la pieza no sube. Sin medir en navegador, móvil ni visor.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: rama `multimedia/35`, sin commit.
- Siguiente: controles en el editor, dar la posición de la persona al cargador de medios y probar en el mundo de QA (PC, móvil y visor).

## 2026-12-31 10:20 · arranque · La rueda y el pincel esperan al primer dibujo · hecho
- Qué: la rueda de movimientos y el pincel se cargan justo después del primer dibujo, para aligerar el arranque.
- Números: arranque: +1,4 kB brotli, motivo: atender la primera pulsación del teclado y del mando mientras se carga la rueda. Variación conjunta de 645.923 a 647.352 B con los cambios de postura, no atribuible solo a la rueda.

## 2026-12-31 10:29 · multimedia · compartir y reproducir en la pantalla elegida · hecho
- Qué: desde el panel «Pantalla», compartir y reproducir un archivo van a la pantalla de vídeo elegida, no a la más cercana; si desaparece, la captura se corta. Permisos y consentimiento, iguales. El botón de la barra sigue como estaba.
- Números: sin medir en navegador.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `multimedia/junta`.
- Siguiente: probar en el mundo de QA.

## 2026-12-31 10:30 · movimiento · Escalada y búlder: apoyos y peso · hecho
- Qué: al trepar, manos y pies se quedan en apoyos fijos de la pared, se mueven por parejas diagonales y el peso pasa al pie que sostiene; arriba, las dos manos cogen el borde. Las medidas salen de los huesos de cada avatar. Solo dibujo: ni simulación ni formatos cambian.
- Números: en banco sin GPU (4 avatares), extremidad quieta 0 % → 44–57 % de los cuadros y dos apoyos a la vez 0 % → 72–95 %; sin probar en navegador, móvil ni visor.
- Consumo: sin medir · claude-sonnet-5-6.

## 2026-12-31 10:30 · sonido · El área de un sonido se ajusta también en visor · en curso
- Qué: en «Construir» dentro de VR, una segunda pulsación corta del gatillo sobre el sonido elegido abre su área: forma, escucha, inicio de la caída, borde suave y altura del cilindro, con rayo o palanca y A/X; B cierra. Mismas reglas y topes que el inspector; el radio sigue siendo «Escalar» en la ficha.
- Números: sin medir en visor.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `multimedia/junta`, sin commit.
- Siguiente: probar en el mundo de QA con visor.

## 2026-12-31 10:33 · movimiento · Un solo cuerpo de la carrera al agua, sin cortes · hecho
- Qué: correr, saltar, reptar, trepar, pasar un muro, bajar y nadar se encadenan sin que el cuerpo salte de una postura a otra. Al coronar, las manos se quedan en el borde, el pecho se inclina, empujan y los pies suben uno tras otro; al descolgarse es el mismo movimiento al revés. La cámara baja y sube sin tirón. Vale también con movimiento reducido al trepar. Con movimiento reducido, entrar y salir de reptar y nadar es un paso corto (0,2 s) a una pose quieta, sin ciclo; y el cuerpo parado deja de verse en cruz (pose T), porque ahora sí toma la primera pose de reposo.
- Números: recorrido completo a 60 fotogramas, lo más que se mueve un hueso en uno solo: 127 cm → 27 cm; tirón de cámara 10,9 → 3,0 cm; la mano más cercana al borde al coronar, 93 → 7,2 cm. Coste por fotograma en Node sin cambio medible (126 → 128 µs). Simulación, huella y cable sin tocar. Con movimiento reducido, entrada y salida de reptar y nadar, cuatro avatares: 150 cm → 20 cm como mucho en un fotograma. Con movimiento reducido, las manos de polybot (brazos cortos) también llegan al borde: 11 → 1,9 cm; los cuatro avatares, en los dos modos, por debajo de 10 cm.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: rama `mov114/junta`.
- Siguiente: verlo en el mundo de QA y medirlo en móvil y visor.

## 2026-12-31 10:40 · pantallas · Elegir la superficie de un vídeo: plana, curva o sobre un modelo 3D · hecho
- Qué: quien puede construir elige en el panel «Pantalla» si un vídeo se ve plano, curvo o sobre una parte de un modelo 3D del mundo. Lo decide y lo guarda el servidor, que exige poder cambiar el vídeo y el modelo, también al deshacer. La superficie se repone sola cuando el vídeo o el modelo se vuelven a cargar. Una página web se sigue viendo plana.
- Números: pruebas propias sin navegador; sin medir en GPU, móvil ni visor.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor (campos opcionales al final del objeto; sin cambio de huella). Commit: pendiente, rama `multimedia/junta`.
- Siguiente: probarlo en PC, móvil y visor en el mundo de QA.

## 2026-12-31 10:47 · sonido · Un sonido puede salir de un altavoz, de un punto invisible o de un objeto · en curso
- Qué: el inspector de un sonido pregunta «Sale de»: su esfera, un punto invisible, un objeto del mundo o un altavoz nuevo (modelo propio, CC0). El sonido y su área siguen al objeto cuando se mueve, gira o cambia de escala; si el objeto se borra, el sonido se queda donde estaba, suelto. Hace falta permiso sobre los dos.
- Números: altavoz de 14,3 kB. Sin medir en navegador.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: minor. Commit: rama `multimedia/junta`, sin commit.
- Siguiente: oírlo en el mundo de QA.

## 2026-12-31 10:49 · aventuras · Metadatos de aprendizaje y validación · hecho
- Qué: una aventura puede declarar, si quiere, pregunta, utilidad, experiencia, función, evidencia, expectativas, fuentes y duración orientativa (`mision@1` `aprendizaje`). Se valida con errores por ruta; no cambia la evaluación ni pone cuenta atrás.
- Formato: campo opcional aditivo en el fichero; el cable no cambia.
- Consumo: sin medir · claude-sonnet-5-6.

## 2026-12-31 10:51 · entorno · Zonas de nado sin inundar el mundo · hecho
- Qué: `agua.zonas` en `entorno.json` limita el agua de nado a rectángulos (`x`, `z`, `ancho`, `largo`). Fuera de ellos se anda en seco aunque el suelo quede por debajo del nivel. Sin `zonas`, el nivel sigue valiendo en todo el mundo.
- Formato: cambio aditivo, `entorno` gana el campo `aguaZonas` (texto, 272 B). La simulación lee las mismas zonas en el servidor y en la página. Sin permisos, persistencia de personas ni telemetría nuevos.
- Números: hasta 8 zonas; `ajustar` con todos los campos al máximo ocupa 992 de 1024 B. La predicción coincide al salir del agua, trepar y volver a nadar. Sin medir la carga inicial integrada ni probar en navegador, móvil o visor.
- Consumo: sin medir · claude-opus-5-6.

## 2026-12-31 10:51 · multimedia · navegación compartida: alternativa de solo imagen y límites · hecho
- Qué: en la navegación del panel «Pantalla» se ofrece mostrar una pestaña solo como imagen (ver la entrada «solo pestaña»), se distingue del enlace sincronizado y de la navegación individual, y se explican los límites en ordenador, móvil y visor.
- Números: sin medir en navegador ni visor.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `multimedia/junta`.
- Siguiente: probar en el mundo de QA.

## 2026-12-31 10:56 · sonido · De dónde sale un sonido se elige también en visor · en curso
- Qué: en el panel del sonido dentro de VR, un ajuste más, «Sale de»: su esfera, un punto invisible, un altavoz nuevo o un objeto cercano (de la lista o señalándolo con el rayo). Nada cambia hasta «Usar esta fuente». Mismo orden que el inspector. Al construir en visor se ven los sonidos invisibles.
- Números: sin medir en visor.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `multimedia/junta`, sin commit.
- Siguiente: probar en el mundo de QA con visor.

## 2026-12-31 10:59 · multimedia · un sonido ajeno o fijado no se mueve al mover su objeto · hecho
- Qué: al mover, girar, escalar, borrar, deshacer o rehacer un objeto, solo va con él el sonido que esa misma persona o IA podría mover a mano. El sonido de otro (para una IA) o el fijado se queda donde está y sigue enlazado. El objeto se puede cambiar siempre. Ningún permiso nuevo. Una escena que cambia el cuadro de un hueco también recoloca sus sonidos libres.
- Números: 16 pruebas nuevas; con el código anterior fallaban 15. Sin medir en navegador ni visor.
- Consumo: sin medir · claude-opus-5-6.
- Cambio: patch. Commit: rama `multimedia/junta`, sin commit.
- Siguiente: probarlo en el mundo de QA con una persona y una IA.

## 2026-12-31 11:00 · entorno · Interruptor del entorno reactivo por mundo · hecho
- Qué: el entorno solo responde al paso (anillos y rastro en la hierba) en un mundo con `"reactivo": true` en su entorno.json; sin la clave, apagado. El código de los anillos se pide solo si hay agua o caminos.
- Números: apagado, 0 descargas y 0 llamadas de dibujo extra; primera carga 647.584 B brotli (tope 650.000).
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama mov114/extra47.
- Siguiente: verlo en el mundo de QA y en aparatos.

## 2026-12-31 11:00 · sonido · El área del sonido se edita y cuenta la persona · en curso
- Qué: el inspector de un sonido tiene forma del área, escucha, inicio de la caída, borde suave y altura del cilindro (el radio y el volumen son sus filas de siempre). En pantalla plana, quién está dentro lo decide la persona y no la cámara, también en tercera persona; en visor sigue decidiendo la cabeza. Arreglado: «Volumen» y «Se oye en» ya no aparecen en objetos que no suenan.
- Números: sin medir en navegador, móvil ni visor.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: rama `multimedia/junta`, sin commit.
- Siguiente: probar en el mundo de QA (PC en primera y tercera persona, móvil y visor).

## 2026-12-31 11:00 · pantallas · Superficies curvas y sobre objetos para vídeo y directo (render) · hecho
- Qué: el dibujo de vídeo y directo admite una superficie plana, curva o una cara con UV de un objeto 3D, sin marco y sin deformar la imagen. Al cambiar se devuelve el material original. Una página web se sigue viendo en plano. Todavía no se puede elegir desde el editor ni se guarda en el mundo.
- Números: pruebas propias sin navegador; sin medir en GPU, móvil ni visor.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: minor. Commit: pendiente, rama `multimedia/junta`.
- Siguiente: guardar la elección en el servidor, ofrecerla en el panel y probarla en PC, móvil y visor.

## 2026-12-31 11:02 · materiales · El flujo se mantiene sobre una tela · hecho
- Qué: una cosa vestida con tela conserva el flujo de datos o electricidad de su material; al quitar la tela vuelve el material del modelo.
- Números: 108/108 pruebas en Node; un material más por cada material con flujo y tela. Peso, navegador y GPU sin medir.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `mov114/extra48`, sin commit.
- Siguiente: probar en el mundo de QA cambiar y quitar la tela de un modelo marcado.

## 2026-12-31 11:05 · aventuras · Pasos que se completan haciendo, no estando cerca · hecho
- Qué: el paso `hace` reconoce lo que hace cualquier persona, sin permiso de construir: caminar, correr, saltar, saltar en el aire, impulso, trepar, pulsar un botón, coger y lanzar una cosa, tirar a canasta y encestar. Lo decide el servidor con lo que ha visto; estar al lado, que te empujen o que lo diga la página no cuenta.
- Condiciones: `cual` (qué botón, cosa o canasta), `veces` (de 1 a 50, con aviso «2/5») y `seguidas` (canastas sin fallar). Se combinan con lo que ya había: pasos en orden y `grupo` en cualquier orden.
- Comprobación del mundo: `tools/aventura.ts` avisa, con fichero y ruta, de un `cual` que nombra un botón, cosa o canasta que el mundo no tiene (no de las canastas que nacen jugando).
- Piezas: nueva lectura `api.mando(e)`, el mando que la simulación aplicó en el último tick. La huella no cambia.
- Formato: cambio aditivo en `mision@1`. La cuenta de repeticiones vive en memoria y no se guarda: al salir del mundo, ese paso empieza de cero. Sin permisos, almacenamiento ni telemetría nuevos.
- Números: sin medir en navegador, móvil ni visor.

## 2026-12-31 11:08 · pantallas · Una fuente de vídeo enlazada en varias pantallas se descodifica una vez (render) · hecho
- Qué: preparado en el dibujo: las pantallas enlazadas a una misma fuente comparten un solo vídeo y una sola textura, también al compartir pantalla, y quitar una no corta las demás. Todavía no se puede enlazar desde el editor ni se guarda en el mundo.
- Números: pruebas propias sin navegador; sin medir en GPU, móvil ni visor.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: pendiente, rama `integracion/media114`.
- Siguiente: conectar el contrato de fuente y probarlo en PC, móvil y visor.

## 2026-12-31 11:14 · compatibilidad · Los mundos anteriores conservan sus objetos y pantallas · hecho
- Qué: objetos pasa de 8 a 9 por las áreas, superficies y emisores; web de 3 a 4 por el control compartido. Los datos anteriores se leen sin reescribirlos. Antes de actualizar, guarda una copia: si la nueva versión escribe cambios, el motor anterior rechazará esos datos.
- Números: 33 pruebas focalizadas superadas, incluidas 6 de versiones multimedia. Dos migraciones sucesivas conservan los diarios de prueba byte a byte.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Commit: rama `integracion/media114`, sin commit.
- Siguiente: comprobar la experiencia con páginas de distintas versiones en navegador.

## 2026-12-31 11:16 · Multimedia · Audio independiente al compartir vídeo · hecho
- Qué: el render deja en silencio los espejos identificados salvo salida explícita. Comparte el reloj y el nodo de origen, no el volumen ni el silencio personal. Retirar el audio del directo no recarga la imagen.
- Números: 53/53 pruebas focalizadas con elementos multimedia y grafo simulados; TypeScript y git diff --check correctos.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: patch. Commit: sin commit, rama `integracion/media114`.
- Siguiente: conectar el contrato de salidas en la carga de medios y comprobar escucha en dispositivos.

## 2026-12-31 11:17 · Aventuras · Un idioma por jugador · hecho
- Qué: En Ajustes → Idioma puede cambiar entre inglés y español sin perder el progreso ni cambiar lo que ven los demás. El libro, los diálogos, los objetivos, las evaluaciones y los informes usan las traducciones del mundo. Sin elección previa se empieza en inglés.
- Números: dos sesiones de una instancia con una conversación abierta; un error antes y después del cambio, sin repetir la respuesta.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Rama `sim0113/m21`. Misiones v22 añade la intención `idioma` por conexión, sin cambiar el progreso guardado.
- Siguiente: probar la interfaz en PC, móvil y visor con una aventura bilingüe.

## 2026-12-31 11:20 · entorno · depth in shade (opt-in) · hecho
- Qué: `luz.relieve` (0–1, slider «Volumen en sombra») leans the hemisphere fill towards the sun so shaded faces differ by heading. Off by default: existing worlds draw as before. Additive field of the environment state.
- Números: one uniform; no light, pass or shader added. Frame cost and looks not measured on a device yet.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: branch `sim0113/m13`.
- Siguiente: visual comparison at a fixed camera and hour on the QA world.

## 2026-12-31 11:21 · Multimedia · Enlace explícito en la carga de vídeo · hecho
- Qué: la vista comparte vídeo solo por enlace explícito y recarga al cambiar de salida. Los espejos nacen sin sonido. Revocar un directo alcanza también las cargas pendientes.
- Números: 55/55 pruebas focalizadas; TypeScript y git diff --check correctos.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: patch. Sin commit, rama `integracion/media114`.
- Siguiente: llevar al dibujo el enlace validado y entregar las salidas autorizadas desde la página.

## 2026-12-31 11:29 · Multimedia · Réplicas de archivo de vídeo · hecho
- Qué: `objetos` 10 añade `fuenteVideo` y `vincularVideo`. El servidor valida origen y destino, y al retirar el origen cada réplica recupera su archivo. El cliente comparte la imagen sin duplicar el sonido. Una conexión no da permiso para copiar una emisión. Los datos anteriores se leen sin reescritura.
- Números: 80/80 pruebas focalizadas. Sin medición en dispositivo.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Sin commit.
- Siguiente: selector de origen en el editor; verificar en dispositivos.

## 2026-12-31 11:33 · Multimedia · Origen de las réplicas de vídeo en el inspector · hecho
- Qué: selector ES/EN y desconexión para una pantalla de vídeo seleccionada al construir. Solo archivos del mundo, sin capturas. El estado compartido confirma los cambios.
- Números: 7/7 pruebas de editor y enlaces en memoria; TypeScript sin errores.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Rama `integracion/media114`, sin commit.
- Siguiente: comprobar teclado y lector de pantalla en PC y pantalla táctil con TalkBack en Android.

## 2026-12-31 11:33 · Multimedia XR · Elegir y desconectar el origen de vídeo · hecho
- Qué: al construir, pulse otra vez sobre la pantalla de destino. Señale otra pantalla o recorra Anterior y Siguiente. Confirme el origen o elija archivo propio y Desconectar. El panel conserva la selección y muestra los rechazos en el visor.
- Números: 23/23 pruebas focalizadas con vista simulada; TypeScript sin errores.
- Consumo: sin medir · gpt-6.3-astra.
- Cambio: minor. Rama `integracion/media114`, sin commit.
- Siguiente: validar lectura, foco y mandos en visor físico.

## 2026-12-31 12:00 · multimedia · mostrar solo una pestaña · hecho
- Qué: «Mostrar una pestaña solo como imagen» pide la pestaña con el permiso del navegador al pulsar, sin sonido. Si el navegador no confirma que es una pestaña, se detiene todo y no se muestra ni se envía nada. Compartir pantalla sigue igual, con ventana, escritorio y sonido.
- Números: sin medir en navegador ni visor.
- Consumo: sin medir · claude-sonnet-5-6.
- Cambio: patch. Commit: rama `multimedia/junta`.
- Siguiente: probar en el mundo de QA qué navegadores confirman la pestaña.
