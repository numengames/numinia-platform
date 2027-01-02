# Música (PZ2): el reproductor de música del mundo

`features/musica`: un **altavoz** del mundo toca una pista OGG o MP3 que el propio mundo guarda (`datos/activos/<sha256>.ogg|mp3`, la misma puerta de subida que las demás cosas; tope 8 MB por pista, `limits.json`: `musica_pista_max_mb`). Quien esté a su alcance la oye por el canal «Música» (el deslizador de música de cada persona la gobierna y baja cuando la gente habla) y ve su nombre; un altavoz de **ambiente** suena en todo el mundo. No hay ningún fichero de música en el motor: las pistas son del mundo.

- **Quién decide**: el servidor (AGENTS.md, regla 4). Guarda por altavoz si suena y *desde qué tic* empezó el segundo 0 de la pista (`desde`), o en qué milisegundo se paró (`quieto`). Una página calcula el segundo con su copia del reloj del servidor (`relojServidorMs`): quien llega tarde empieza donde van los demás, y parar y seguir conserva el sitio. Poner o parar para todo el mundo lo puede quien dirige aquí o quien manda (como cualquier interruptor); cada persona puede silenciarlo **solo para sí** (nunca se envía).
- **Mundo**: `entorno/altavoces.json` = `{ "schema": "numinia-engine/altavoces@1", "activa": true, "altavoces": [{ "id": "patio", "nombre": "Altavoz del patio", "pista": "<sha256>.mp3", "titulo": "…", "credito": "…", "x": 10, "y": 0, "z": 10, "radio": 20, "ambiente": false, "bucle": true, "volumen": 0.8, "sonando": true }] }`. `radio` 2–60 m (20), `volumen` 0–1 (0,8), hasta 16 altavoces; cada línea mala se deja fuera con su ruta y cómo arreglarla en el log. Sin fichero la pieza está apagada: no hay estado, no se dibuja nada, ningún trabajo por tic (la parte del servidor no tiene `onTick`) y la huella de la simulación no cambia. El fichero viaja en el zip del mundo como todo `entorno/`.
- **Interruptor** (Funcionalidades, «Música»; solo lo ve y cambia quien dirige o manda): apagar quita los altavoces del mundo y los deja guardados; si se enciende sin altavoces, el servidor le dice a quien lo encendió cómo añadirlos.
- **Ficha** (`state.card`): una por altavoz, «Altavoz · suena «pista» (crédito)» o «… en pausa …»; avisos `suena` y `pausa` (texto + sonido) a quien esté a su alcance. Verbos para agentes: `poner música` y `parar música` (con o sin `id`).
- **Página** (`features/musica/client.ts` + trozo perezoso `apps/plaza/musica.ts`, que solo se baja cuando existe un altavoz): dibuja el armario del altavoz (bloque de la casa CC0, sin activos nuevos) con su nombre encima; el sonido es un `<audio>` por altavoz que va por `MediaElementSource` al grafo de audio del motor (sin decodificar la pista entera); los de posición llevan un panner con la distancia de la fuente («fuentes en objetos y puntos»). Solo suena lo que el servidor dice que suena, que esta persona no silenció y que está dentro del radio (+3 m); si no, el elemento está en pausa y no pasa nada. Pestaña oculta: pausa y ningún temporizador. Panel HTML con el nombre de la pista y botones «Poner/Pausar para todos» (solo a quien puede) y «Silenciar para mí», alcanzables con teclado. Movimiento reducido: no hay nada animado.
- **Medir en el navegador**: `__numinia.musica.estado()` da por altavoz `pausado`, `segundo`, `ganancia` y `bus`; lo usa la pierna `tools/e2e-piernas/musica.mjs`.

## Misión de QA

Mundo: el campo de pruebas (la plantilla `qa-range` trae un altavoz «QA speaker» al oeste de la plaza de llegada, a unos 13 m, con un bucle ambiental de dos minutos, parado).

1. Con la cuenta que dirige (o `/dueño <código>`), acércate al altavoz: aparece un cuadro «QA speaker · Ambient loop» abajo a la izquierda con «Poner para todos». Púlsalo (o dile a un agente «poner música»): suena el bucle y el nombre del altavoz lleva «♪».
2. Aléjate: baja de volumen con la distancia y, pasado el radio (30 m), ya no hay cuadro. Vuelve: vuelve a sonar.
3. Abre otra pestaña como invitado cuando lleve 20 s sonando: debe empezar cerca del segundo 20, no en el 0, y no ver «Pausar para todos» (solo «Silenciar para mí»).
4. Pulsa «Silenciar para mí» en el invitado: calla solo esa pestaña; la otra sigue. Vuelve a pulsarlo: suena de nuevo.
5. Pausa para todos desde la cuenta que dirige: callan las dos; al reanudar sigue donde iba.
6. Funcionalidades → «Música» apagado: desaparecen altavoces y cuadro; encendido: vuelven. Con el volumen «Música» del menú a 0, no se oye nada.
7. Cambia de pestaña (oculta la que suena): la música se para sin gastar batería y al volver sigue en el segundo que toca.

Qué se da por bueno: en un navegador de verdad, el sonido sale por los altavoces del equipo; en el móvil, el cuadro no tapa los botones; con lector de pantalla se anuncia «Suena: …».
