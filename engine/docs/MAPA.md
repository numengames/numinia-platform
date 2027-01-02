# Mapa: dónde está cada cosa

Para quien llega nuevo (persona o IA). La versión de una página para máquinas es [`llms.txt`](../llms.txt).

| Quiero… | Voy a… |
|---|---|
| entender las reglas | `AGENTS.md` |
| saber qué se decidió, qué se midió y por qué (todo lo aprendido en el proyecto) | `docs/SABER.md` |
| saber qué documento manda si dos se contradicen (reglas, decisiones, números, orden de trabajo) | `docs/SABER.md` §9 |
| ver qué hace cada paquete | `packages/<nombre>/README.md` |
| cambiar cómo se mueve un avatar | `packages/sim/src/index.ts` (solo enteros, ver `docs/DETERMINISM.md`) |
| cambiar qué se manda a cada cliente | `packages/net/src/index.ts` (`selectVisible`, `encodeSnapshot`) |
| cambiar el bucle del servidor | `packages/instance/src/index.ts` y `packages/server/src/server.ts` |
| cambiar cómo se dibuja | `packages/render/src/` (único sitio con three.js) |
| añadir una función de juego (gestos, chat, puertas, misiones…) | `docs/EXTENDER.md`; el código va en `features/<id>/` |
| encontrar la carpeta de cada función de juego (una línea por `features/<id>/`: para qué, verbos, eventos, interruptor, doc) | `docs/FUNCIONES.md` (generado: `npm run indice:funciones`) |
| saber qué verbos tiene el mundo (personas y agentes) | `npm run describe -- --catalogo` |
| ver el mundo sin pantalla | `npm run describe` (JSON: entidades, posiciones, quién ve a quién) |
| saber un límite | `limits.json` / `docs/FICHA-TECNICA.md` |
| saber qué promete el motor entre versiones (formatos, datos, zip, vuelta atrás) y qué no | `docs/COMPATIBILIDAD.md` (vigilado por `test/contrato-compat.test.ts`) |
| ver cómo entró cada jugador (aparato, navegador, XR, cuadros, ping) | `npm run sesiones`; en vivo `GET /sesiones`; código en `packages/server/src/sesiones.ts` |
| saber qué hace cada guion de `tools/` (una línea por herramienta) | `tools/README.md` |
| añadir un paquete | primero `tools/layers.json`, luego carpeta con `README.md`, y una línea en `llms.txt` |
| qué toca hacer | `docs/BACKLOG.md`; lo ya hecho en `docs/RUNLOG.md` |
| saber qué nos falta para estar, como mínimo, al nivel del motor de referencia | `docs/HYPERFY2-PARIDAD.md` |
| poner cosas en el mundo (modelos, constructor) | `features/objetos/` (servidor decide, `biblioteca.json` = lo que se puede colocar); el panel, `apps/plaza/constructor.ts`; los ficheros, `activos/` (CC0) servidos en `/a/<sha256>.glb` |
| cambiar la cámara (ratón, rueda, dedos, mando) | `packages/render/src/camara.ts` (entrada) y `camara-orbita.ts` (cuentas); teclas en `docs/JUGADOR.md` |
| cambiar el gizmo y las manos del constructor | `packages/render/src/gizmo.ts`; el panel y las teclas, `apps/plaza/constructor.ts`; la selección, `features/objetos/client.ts` |
| subir ficheros al servidor | `packages/server/src/subidas.ts` (servidor), `packages/net/src/ficheros.ts` (tipos, topes, comprobación), `apps/plaza/soltar.ts` (página) |
| cambiar saltar o correr | `packages/sim/src/index.ts` (solo enteros); los botones, `apps/plaza/main.ts` |
| cambiar los avatares VRM | `packages/render/src/avatares.ts`, `avatares-politica.ts`, `avatares-vrm.ts`, `avatares-auto.ts` (los clips automáticos); los ficheros, `activos/avatares/` y `activos/animaciones/`; el conversor, `tools/vrma/` |
| cambiar el chat, los nombres o los bocadillos | `features/chat/`, `apps/plaza/chat.ts`, `packages/render/src/nombres.ts` |
| añadir una tecla a la página | escúchala con `escribiendo(e)` (`apps/plaza/escribiendo.ts`): escribir nunca mueve |
| añadir o cambiar un ajuste del menú | un dato en `packages/client/src/ajustes-motor.ts` (motor), `ajustes` en `defineFeature` (función) o `mundo.ajustes.json` (mundo); lo que hace, en `apps/plaza/menu-ajustes.ts`; receta en `docs/extender/anadir-un-ajuste.md` |
| poner una IA que viva en el mundo (habitante) | `aventuras/<nombre>/habitantes/<id>.json` (`habitante@1`), comprobar con `node tools/aventura.ts`; cuerpo y guion en `packages/agent/`, servicio `packages/agent/src/main.ts` |
| diseñar o equilibrar una economía (Prestigio, Semillas, Reliquias, daño) antes de programarla | `tools/economia/` (diagrama como datos + simulador determinista), modelos en `tools/economia/modelos/`, `node tools/economia.ts prestigio\|reliquias\|dano` |
| escribir misiones y personas de una aventura | ficheros en `aventuras/<nombre>/` (`mision@1`, `pnj@1`, `cosa@1`), comprobar con `node tools/aventura.ts`; el motor en `features/misiones/` |
| cambiar el mapa, el minimapa o la ficha «Tú» | `apps/plaza/mapa.ts`, `ficha.ts` (lo que decide: `tu-logica.ts`; retratos: `tools/retratos.mjs`; lo del aparato, en Ajustes: `info-aparato.ts`), `paneles.ts`; las cuentas en `packages/client/src/mapa.ts`; la imagen cenital en `packages/render/src/cenital.ts` |
| cambiar el cielo, la luz, el suelo, el agua o el fuego | `features/entorno/`, `features/elementos/`; el dibujo en `packages/render/src/entorno.ts`, `calidad.ts`, `particulas.ts`, `elementos.ts`; el panel, `apps/plaza/entorno.ts` |

## Órdenes (`package.json`)

Se lanzan con `npm run <nombre>` (`npm test` para las pruebas); los argumentos van detrás de `--`.

| Orden | Qué hace |
|---|---|
| `pretest`, `predev`, `prebuild`, `pree2e:ci`, `pree2e:acceso` | npm las lanza solo antes de la orden del mismo nombre: generan las novedades de la página |
| `test` | pasa toda la batería de pruebas, con la concurrencia que permite la memoria |
| `layers` | comprueba que cada import respeta las capas (`tools/layers.json`) |
| `tipos` | TypeScript estricto como trinquete: ningún error nuevo sobre los permitidos |
| `gates` | las puertas que juzgan cada cambio, antes de cualquier commit |
| `ci:gates` | puertas, banco y tamaño de `HEAD`, comparados en proporción con la rama principal |
| `listo` | dice si el commit está listo para la primera versión estable, con su prueba |
| `check` | valida una carpeta: JSON, manifiestos, ficheros que nombran y licencias |
| `describe` | enseña una instancia sin pantalla, el catálogo de verbos o lo que tiene un mundo |
| `run` | simula sin pantalla y saca la huella del estado y los números que miran las puertas |
| `replay` | reproduce una grabación de entradas y comprueba su huella |
| `coste` | cuánto cuesta dibujar una carpeta de mundo, sin navegador |
| `migrate` | pasa un mundo antiguo a los formatos de hoy, en una copia |
| `purge-no-identity` | copia los datos guardados de un mundo y borra los de quien no tenía identidad |
| `server` | arranca el servidor de la instancia (puerto 8790 por defecto) |
| `portero` | puerta local que despierta cada mundo cuando hace falta y le mantiene el puerto |
| `bots` | jugadores sin pantalla por WebSocket, que miden lo que notaría una persona |
| `dev` | sirve la página con Vite para desarrollar |
| `dev:lan` | la página por https en la red de casa, para móviles y visores |
| `build` | compila la página en `dist/plaza` |
| `deploy` | compila y empaqueta página y servidor en un solo instalador |
| `puente` | empaqueta el puente del mundo para quien no tiene el repositorio |
| `e2e` | dos pestañas de navegador contra el servidor y la página ya en marcha |
| `e2e:ci` | las piernas de navegador que deben salir en verde antes de publicar |
| `e2e:acceso` | las piernas de interfaz y accesibilidad |
| `test:e2e` | pruebas de navegador del mundo espejo y del modo incrustado (antes, `build`) |
| `tamano` | bytes comprimidos que baja la página antes del primer cuadro, con su tope |
| `tamano:trozos` | el peso de cada trozo de la página y de qué está hecho |
| `bench` | cuánto aguanta un núcleo de esta máquina el trabajo del servidor |
| `banco` | banco gráfico: el coste de cada técnica de dibujo en un Chromium |
| `banco:grafico` | cuánto cuesta dibujar unas escenas fijas, comparado con la base guardada |
| `optimizar` | copias más ligeras de los `.glb` y `.png` de un mundo, sin tocar los originales |
| `sesiones` | cómo entró cada jugador y cómo le fue, leído del registro de sesiones |
| `concesiones` | recompensas concedidas en un mundo, en CSV |
| `bienes` | bienes dados en un mundo, en CSV; verifica un recibo y saca su ficha |
| `enlaces` | las URL firmadas (o los QR) de los puntos de la pieza `despertar` |
| `sonidos` | copia el catálogo de sonidos desde la biblioteca de sonido, que está fuera del repositorio |
| `indice:funciones` | escribe `docs/FUNCIONES.md` a partir de las piezas |
| `variables:entorno` | escribe la tabla de variables de entorno en `docs/extender/` |
| `novedades` | genera a mano las novedades de la página (diario y `.changeset/`) |
| `cambios:juntar` | solo en el PR de versión: junta los `.changeset/` en una versión |

## Capas

Capas (de abajo arriba): `core → schema → ecs → sim → net → feature → {client, instance} → agent → server`, y `instance → cli`;
`render` solo habla con three.js; las funciones de juego (`features/`) solo con `feature`. `tools/layers.mjs` lo comprueba.
