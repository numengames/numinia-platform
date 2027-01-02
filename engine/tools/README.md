# Herramientas: una línea por cada una

Todo se lanza desde la raíz del repositorio. Los argumentos y las variables de entorno de cada guion están en su
cabecera. Las que tienen orden `npm run` salen también en [`docs/MAPA.md`](../docs/MAPA.md). Un `.d.mts` son los tipos
del `.mjs` del mismo nombre. No se mueven de carpeta: se llaman por su ruta.

## Puertas y comprobaciones de cada cambio

- `gates.mjs`: las puertas que juzgan cada cambio (`npm run gates`).
- `ci-gates.mjs`: puertas, banco y tamaño comparados en proporción con la rama principal (`npm run ci:gates`).
- `test.mjs`: la batería de pruebas (`npm test`).
- `test-concurrency.mjs`: cuántos ficheros de prueba corren a la vez, según la memoria.
- `inestables.ts`: declara las pruebas inestables y es el informador de la batería.
- `layers.mjs`, `layers.json`: la regla de capas y sus datos (`npm run layers`).
- `tipos.ts`, `tipos-permitidos.json`: TypeScript estricto como trinquete (`npm run tipos`).
- `tamano.mjs`: bytes que baja la página antes del primer cuadro, con su tope (`npm run tamano`).
- `tamano-trozos.mjs`: el peso de cada trozo de la página y de qué está hecho.
- `identidad-sin-espejo.mjs`: un mundo sin las opciones de espejo se comporta igual en dos copias del motor.
- `listo-salir.mjs`: si un commit está listo para la primera versión estable (`npm run listo`).
- `auto.sh`: los carriles del turno desatendido (candado, navegador, cierre).

## Publicar, instalar y versiones

- `build-deploy.mjs`: empaqueta página y servidor en un instalador (`npm run deploy`). El instalador y la imagen **no
  llevan el Campo de QA** (`plantillas/qa-range` se queda en el repositorio para desarrollo y regresión) ni lo generan.
- `qa-zip.mjs`: el Campo de QA por zonas como ZIP de mundo opcional (`node tools/qa-zip.mjs`, sale en
  `dist/qa-range.zip`). Se sube en la página `/mundo` o se importa en una carpeta vacía con `entrada.ts importar`. Los
  carteles ya dibujados salen de `plantilla-qa-range-zonas/`; si cambia uno, falla y dice cómo redibujarlo
  (`qa-rebuild.mjs --save-signs`).
- `deploy-check.mjs`: prueba el instalador desempaquetándolo en una carpeta temporal.
- `publicar-version.sh`: publica una versión que un servidor o un mundo pueden tomar.
- `tramos.mjs`, `tramos.json`: un informe por cada tramo de historia sin publicar.
- `juntar-cambios.mjs`: junta los `.changeset/` en una versión (`npm run cambios:juntar`).
- `lib/cambios.mjs`: la lógica de esos fragmentos, compartida con las novedades.
- `novedades-generar.mjs`: las novedades que enseña la página.
- `novedades-release.mjs`: la versión y las notas de una publicación, como datos.
- `funciones-motor.ts`: el catálogo de funciones y plantillas que acompaña a cada versión.
- `avisos-terceros.mjs`: los avisos de licencias de terceros, hechos al compilar.
- `describe-diferido.mjs`: saca de la primera carga los textos de las declaraciones de las funciones.
- `vacio/`: paquete vacío que sustituye a una dependencia que no hace falta.

## Escribir funciones y mundos

- `nueva-funcion.ts`: crea una función de juego con una orden, o la quita.
- `indice-funciones.ts`: escribe `docs/FUNCIONES.md` (`npm run indice:funciones`).
- `esquemas-entorno.ts`: escribe esquemas públicos de los ficheros de `entorno/`.
- `variables-entorno.ts`: escribe la tabla de variables de entorno (`npm run variables:entorno`).
- `paridad.ts`: cada acción y por dónde se hace (teclado, dedo, mando, gafas, agente); escribe `docs/PARIDAD.md`.
- `nuevo-mundo.ts`: el andamio de un mundo pequeño que se puede jugar.
- `apps.ts`: lista y valida las apps de un mundo sin arrancarlo.
- `aventura.ts`: comprueba los ficheros de una aventura.
- `probar-aventura.ts`: un jugador sin modelo juega las aventuras y dice dónde se atasca.
- `encierro.ts`: si un punto de una misión queda encerrado entre paredes (lo usa `probar-aventura.ts`).
- `plantilla-qa-range.mjs`: escribe la plantilla `plantillas/qa-range` desde código.
- `plantilla-qa-range-demo/`, `plantilla-qa-range-auditorio/`: datos de demostración y del auditorio para la plantilla `qa-range`.
- `plantilla-qa-range-auditorio/`, `plantilla-qa-range-demo/`: ficheros de origen de dos zonas de esa plantilla.
- `qa-continuar.ts`: pasa a una sesión de pruebas nueva lo que ganó quien probó la anterior.
- `clave-hash.mjs`: convierte respuestas en claro en los resúmenes que guarda `entorno/claves.json`.
- `enlaces.ts`: las URL firmadas o los códigos QR de los puntos de un mundo (`npm run enlaces`).
- `qrcode-svg.d.ts`: los tipos del paquete de códigos QR.
- `importar-hyperfy.ts`: trae un mundo desde una base de datos y una carpeta de ficheros de origen.
- `importar-hyp.ts`: convierte un fichero `.hyp` en una app del mundo.

## Ficheros de la casa (modelos, avatares, sonidos, texturas)

- `hacer-baculo.mjs`: escribe el modelo del báculo.
- `hacer-bloque.mjs`: escribe el modelo del bloque.
- `hacer-farolillo.mjs`: escribe el modelo del farolillo.
- `hacer-altavoz.mjs`: escribe el modelo del altavoz de la casa.
- `hacer-graboso.mjs`: escribe la cabeza de la reliquia que graba.
- `hacer-terreno.mjs`: escribe una loma que hace de suelo con colisión.
- `aclarar-avatar.ts`: sube el color de un avatar demasiado oscuro.
- `aligerar-activos.ts`: aligera avatares y animaciones sin cambiar lo que la página lee.
- `avatares-catalogo.ts`: escribe el catálogo de avatares y animaciones.
- `retratos.mjs`: los retratos de los avatares.
- `bajar-telas.mjs`: descarga y recodifica las texturas de tela.
- `aplauso-sintetizar.ts`: sintetiza el sonido de aplauso.
- `sonidos-catalogo.ts`: copia a `activos/sonidos/` los sonidos de una biblioteca externa (`npm run sonidos`).
- `sonidos-pagina.html`, `sonidos-pagina.ts`: una página para oír los sonidos sintetizados.
- `sonidos-wav.mjs`: vuelca los sonidos sintetizados a `.wav`.

### `vrma/`: animaciones

- `convertir.mjs`, `convertir.js`, `pagina.html`: convierte las animaciones de origen a `.vrma` en un navegador.
- `bvh-a-vrma.mjs`: convierte un tramo de captura BVH en un bucle `.vrma`.
- `bvh.mjs`: lector de BVH que usa el anterior.
- `hacer-a-mano.mjs`: escribe a mano las animaciones que no trae ninguna biblioteca libre.
- `comprobar.js`: reproduce un `.vrma` sobre un avatar de verdad y lo mide.
- `medir-mezcla.mjs`: qué hace la mezcla de andar y correr a una velocidad.
- `medir-paso.mjs`: el paso de los bucles de la casa.
- `medir-ual.mjs`: mide las animaciones de una biblioteca antes de elegir.

## Agentes e IA

- `agente.ts`: el lado del agente externo: crea su clave y su billete.
- `mcp-mundo.ts`: el puente MCP con el que un agente entra en un mundo.
- `numinia-mundo.ts`: la entrada del puente en un solo fichero, para quien no tiene el repositorio.
- `recursos-puente.ts`: lo que el puente toma del repositorio, en un solo sitio.
- `empaquetar-puente.mjs`: empaqueta ese puente (`npm run puente`).
- `oido-cmd.ts`: enchufa al puente un programa local de voz a texto.
- `oido-whisper.py`: ejemplo de ese programa.
- `banco-ia.ts`, `banco-ia/`: pruebas repetibles de si una IA sabe jugar y resiste engaños.
- `enjambre-ia.ts`, `lib/enjambre-ia.ts`: muchos agentes en un mundo, medidos.

## Medir

### Servidor y red

- `swarm.sh`: prueba de carga acotada sobre WebSockets.
- `limite-conexion.ts`: cuánto tardan en conectarse cientos de robots.
- `banco-comparar.mjs`: compara dos salidas de `npm run bench`.
- `banco-solidos.mjs`: lo que cuestan las cajas sólidas por tick.
- `coste-mundo.ts`: cuánto cuesta dibujar una carpeta de mundo (`npm run coste`).
- `red-banco.ts`: la red con cortes y retardo, sobre un reloj virtual.
- `red-andar.ts`: ese banco llevado a la imagen: quién anda sin moverse.
- `medir-reparto.ts`: cómo se reparte una multitud de robots por el mapa.
- `medir-cierres.mjs`: cómo acaban las conexiones de pestañas reales.

### Dibujo y página (navegador)

- `banco.mjs`: el coste de cada técnica de dibujo (`npm run banco`).
- `banco-grafico.mjs`: escenas fijas contra la base guardada (`npm run banco:grafico`).
- `banco-grafico-comparar.mjs`, `banco-grafico-base.json`: la comparación y la base de ese banco.
- `medir-base.mjs`: lo que cuesta el espacio base con y sin naturaleza.
- `medir-entrada.mjs`: cuánto tarda entrar en un mundo con un aparato y una red limitados.
- `medir-fauna.mjs`: lo que cuestan las criaturas de fondo.
- `medir-gente.mjs`: cuadros por segundo con gente a una distancia dada.
- `medir-recorrido.mjs`: lo que cuesta recorrer la escena en cada cuadro.
- `medir-andar-recto.mjs`: si al andar el cuerpo mira hacia donde va.
- `fotos-agua.mjs`, `fotos-agua-e51.mjs`: fotos fijas del agua en la tarjeta gráfica.
- `auditoria-movil.mjs`: capturas de la interfaz en un móvil emulado.
- `hud-solapes.mjs`: botones y marcos que se pisan o se salen de la pantalla.
- `hud-solapes-360.mjs`: lo mismo en un móvil de 360 px con la ficha de un objeto abierta.

### Naturaleza y avatares (sin navegador, salvo la de sonido)

- `naturaleza-medir.ts`: lo que dibuja la naturaleza en cada nivel de aparato.
- `naturaleza-alcance.ts`: hasta dónde hay hierba delante al andar.
- `naturaleza-auditar.ts`: memoria, mallas y CPU de toda la naturaleza.
- `naturaleza-colision.ts`: robots sobre las colinas sin caer ni flotar.
- `naturaleza-sonido-wav.mjs`: graba el sonido de las criaturas (navegador).
- `medir-lod-robot.mjs`: llamadas de dibujo de cada nivel de detalle del robot.
- `medir-pies-cuestas.ts`: pies del avatar en rampas y escaleras.
- `medir-poses.ts`: cuánto se hunde o flota cada postura.
- `medir-postura.ts`: cómo se sostiene el cuerpo (cabeza, cuello, pecho).

## Pruebas de navegador

No entran en `npm run gates`. Necesitan un Chromium; cada cabecera dice si arrancan su propio servidor.

- `piernas.mjs`: lanza las piernas y deja un informe; `e2e-ci.json` son los grupos de CI.
- `e2e-piernas/`: una pierna por área; ver [su README](e2e-piernas/README.md).
- `e2e.mjs`: dos pestañas contra el servidor y la página en marcha (`npm run e2e`).
- `e2e-ar.mjs`: realidad aumentada con unas gafas emuladas.
- `e2e-vr.mjs`: realidad virtual con unas gafas emuladas.
- `e2e-mezclada.mjs`: realidad mixta que se detecta por la sesión.
- `e2e-crowd.mjs`: la página de multitudes.
- `e2e-elegir-avatar.mjs`: elegir avatar antes de entrar.
- `e2e-embed.mjs`: el modo incrustado en un marco aislado.
- `e2e-espejo.mjs`: el mundo espejo.
- `e2e-ritmo.mjs`: la sonda del ritmo de cuadros.
- `capturas-espejo.mjs`: capturas del mundo espejo.
- `prueba-embed-opaco.mjs`: qué falla cuando la página corre con origen opaco.
- Auxiliares de las anteriores: `e2e-chrome.mjs` (encuentra el Chromium), `e2e-elegir.mjs` (salta la elección de avatar), `e2e-impulso-anota.mjs` (anota dentro de la página), `e2e-menu-vr-comun.mjs` (menú de gafas), `e2e-mundo-abierto.mjs` (servidor para compartir pantalla), `e2e-roto.vite.mjs` (sirve la página rota), `espejo-e2e-lib.mjs` (mundo espejo), `embed-host.html` (página anfitriona).

## Economía y uso diario

- `economia.ts`, `economia/`: simula una economía de juego antes de programarla ([su README](economia/README.md)).
- `plaza.sh`: la plaza local siempre encendida (`start|stop|restart|status`).
- `dev-lan.mjs`: la página por https en la red de casa (`npm run dev:lan`).
- `espejo-fuente-qa.mjs`: la fuente de prueba del mundo espejo en el mundo de QA.
