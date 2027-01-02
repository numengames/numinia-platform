# Listas sincronizadas y horario UTC

El mundo puede programar archivos MP4 y WebM locales mediante entorno/listas-video.json. Objetos 11 añade archivo opcional a relojVideo.

Lista de entradas con `id` del origen vinculado, `inicio` opcional ISO 8601 UTC terminado en Z, `bucle` booleano y `pistas`: lista de objetos con `archivo` (sha256.ext del recurso existente) y `duracion` en milisegundos enteros. Máximo 16 listas, 32 pistas por lista, 1 segundo a 24 horas por pista. La duración declarada gobierna el cambio, no el navegador.

Sin fecha, empieza al activar el grupo. Antes de la hora se deja la primera pista en pausa; si el servidor empieza tarde calcula el punto de entrada. Una orden manual sustituye la espera programada. Al terminar sin bucle se detiene al comienzo de la última pista. Quitar el último vínculo descarta la lista hasta reiniciar. La posición se mide desde el principio de la pista actual. Si supera su duración, el servidor descuenta las pistas y vueltas completas incluso en pausa. Al entrar o reconectar se recibe el archivo y la posición de esa sesión, no un reinicio de la lista.

Si el navegador impide el inicio automático, use «Reproducir vídeo en este dispositivo» en el panel o la acción cercana (tecla E, toque o mando). El reintento es local: sigue el reloj compartido sin quitar una pausa del servidor. El navegador puede seguir rechazando la reproducción.
