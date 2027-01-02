# Editor local de automatización multimedia

En Construir, seleccione una pantalla vinculada y abra **Reglas, listas, cámaras y conjuntos**. Añada los JSON locales que quiera conservar o cree las filas. El editor no lee ni escribe la configuración del mundo.

- **Reglas de vídeo** → `entorno/mandos-video.json`. Una sola orden por tipo de señal, evento, origen y espera. Omitir la espera equivale a cero. Para una secuencia, use esperas distintas. Las órdenes automáticas no generan eventos de manejo manual.
- **Listas y horario UTC** → `entorno/listas-video.json`. Una lista por origen. Use fechas reales terminadas en Z. Una orden aceptada antes del inicio sustituye la espera; si coincide con el inicio, se aplica sobre la pista programada y se comunica el reloj resultante.

Guarde o cancele las ediciones y pulse **Comprobar configuración local**. Cada descarga vuelve a comprobar ambos borradores contra los objetos visibles de la zona. Se requiere un origen de archivo con réplica directa, sin cadenas ni ciclos. Los índices empiezan en cero y cuentan las filas ya añadidas: `listas-video.json[1].pistas[0].duracion` es la duración de la primera pista de la segunda lista. Una importación rechazada no sustituye las filas anteriores.

Descargue cada archivo no vacío por separado. Solo contiene el borrador, sin vídeos. Compruebe los recursos, señales, ID, derechos y roles en destino antes de incorporar las entradas y reiniciar. Desde visor use el panel fuera de la sesión inmersiva. La reproducción puede requerir una interacción.
