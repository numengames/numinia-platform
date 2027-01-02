# Actividades

Abre el índice y elige **Actividades**. La chincheta del índice permite poner la ventana en la barra. También puedes abrirla desde el mando del marcador de Pesca, Dardos o Canasta. En teléfono, «Volver a la lista» cambia de juego sin salir de la partida.

La ventana no crea juegos. El servidor publica los sitios de [Pesca](pesca.md), Dardos y Canasta. Solo se ofrecen los juegos que tienen sitios visibles o una partida tuya en marcha. Si no hay ninguno, se indica con una frase. Elige un lugar para marcar el rumbo en el mapa. No te teletransporta, no te inscribe ni reserva el sitio.

- Pesca: espera la picada y pulsa «Recoger el sedal». Cada pulsación usa el impulso corto del cliente. «Dejar ir» suelta la caña y deja la ventana abierta.
- Dardos: consulta la ronda y el turno. Si te corresponde, puedes empezar, tirar o cambiar de turno. Ver una partida ajena no te da control sobre ella.
- Canasta: consulta los puntos, los tiros y el tiempo del marcador.
- Para tirar, mantén pulsado «Tirar» con el dedo, el ratón, Intro o Espacio y suelta en la marca. Se usa la puntería del juego. Para cambiarla, vuelve al juego.

Escape, la cruz y «Volver al juego» cierran la ventana sin abandonar. El tiempo sigue corriendo. «Terminar» pide salir al juego seleccionado. Si el cliente rechaza la petición, la ventana sigue abierta y muestra el motivo.

## Contrato de la página

`apps/plaza/actividades-datos.ts` lee los clientes y enlaza las funciones de los marcadores, sin otro reloj, simulación ni marcador. `apps/plaza/actividades.ts` se suscribe solo con la ventana abierta. Los cambios de puntuación no sustituyen el botón que se está pulsando. La entrada `ir-actividades` del índice y la barra comparten la puerta `actividades-abrir`. No hay nuevos mensajes, permisos ni archivos de mundo.

Prueba local: `node --test test/actividades.test.ts`.
