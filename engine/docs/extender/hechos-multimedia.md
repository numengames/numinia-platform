# Acciones multimedia en pasos de misión

En un paso `hace`, use `accion` y, si importa el dispositivo, `cual` con el id del objeto del mundo. Sin `cual` vale cualquier objeto compatible. Para una creación cuyo id aún no se conoce, omítalo. El guion automático no simula estas acciones.

## Hechos del servidor

- `crea_sonido` y `crea_video`: el constructor colocó un objeto de ese tipo con un recurso admitido. No cuentan elegir un archivo, duplicar, importar ni volver a enviar la misma operación identificada. La colocación no demuestra reproducción.
- `area_sonido`, `superficie_video`, `tamano_video`: se cambió el área mediante el mando de área, la superficie de proyección o la escala del monitor. Moverlo sin escalarlo no cuenta como cambio de tamaño.
- `vincula_video`, `desvincula_video`, `reanuda_video`, `pausa_video`, `situa_video`: cambios efectivos de vínculo o reproducción. Para situar se compara la posición acumulada al recibir la orden.
- `inicia_directo`: el servidor aceptó todos los fragmentos de la primera trama marcada como clave de una emisión autorizada. Cuenta una vez por emisión, incluso sin espectadores. Reservar la pantalla no basta. El servidor no decodifica ni guarda los bytes.

## Señal técnica local

En **Pantalla**, el dispositivo receptor indica por separado si dibujó al menos una imagen, si programó audio para reproducirlo y si envió la declaración. Son hitos de la recepción actual, no una medida de continuidad. El audio puede estar silenciado. Estos indicadores no envían telemetría ni completan pasos por sí solos. Enviar una declaración no implica que el servidor la haya aceptado.

## Declaración voluntaria

La página ofrece confirmar en **Pantalla** después de dibujar una imagen de otro cliente. El servidor comprueba que remitió una trama clave completa a esa conexión para la emisión activa y solo acepta una declaración por recepción. `confirma_directo` corresponde al receptor; `emite_confirmado`, al emisor. Ambos admiten el id del monitor en `cual`. No prueban atención, escucha ni que las dos sesiones sean de personas distintas. No use la proximidad, la lista de espectadores ni los paquetes de audio como sustitutos. Para una misión en solitario pida `inicia_directo`, no `emite_confirmado`.

El servidor vuelve a comprobar el alcance de ambos clientes al recibir la declaración. Solo la primera declaración válida de una emisión genera `emite_confirmado`. Ni un segundo receptor ni una reconexión hacen avanzar otro paso del emisor. Para repetir ese paso hace falta otra emisión.

Al perder la conexión se cierran las capturas y los receptores. Vuelva a compartir expresamente para emitir. Un receptor tardío o reconectado necesita una nueva trama clave y una nueva declaración para su propio paso. Los hechos no incorporan archivos, URL ni nombres de personas. No se crea un historial de espectadores.

Comprobación opcional con dos navegadores aislados (imagen y tono sintéticos, loopback): tras `npm run build`, ejecute `node test/media-recepcion.browser.mjs`. Mide el tono en la señal de salida de audio de la página receptora (dentro y fuera del radio, silenciado y desconectado). No acredita que alguien oiga, hardware, red externa ni atención.
