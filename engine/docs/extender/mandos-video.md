# Automatizar archivos de vídeo vinculados

Configuración opcional del mundo: `entorno/mandos-video.json`, al arrancar. Lista de hasta 64 reglas. Si una no es válida se ignora el archivo y se indica el índice en el registro. Sin archivo, solo mando manual.

```json
[
  {"tipo":"cable","evento":"boton","id":"o1","accion":"alternar"},
  {"tipo":"mision","evento":"cierre","id":"o1","accion":"parar","espera":5}
]
```

Sustituya los identificadores por los suyos. `id` es el origen de un archivo MP4/WebM con réplicas. `evento` es el identificador de un disparador activado por una persona (botón, zona o señal) o el nombre de la señal emitida por una misión. Acciones: `play`, `pausa`, `alternar`, `parar` (pausa en cero), `posicion` (añada `ms`, entero de 0 a 2000000000). `espera` son segundos enteros de simulación, 0 a 86400, no hora civil. Solo se conserva la primera activación pendiente de cada regla. Separe órdenes sobre el mismo origen al menos un cuarto de segundo; si coinciden se intenta la primera.

Quien activa debe poder construir y editar la fuente, réplicas y superficies. Al salir se cancela la espera. Las reglas no cuentan como manejo manual, no inician capturas ni anulan restricciones del navegador. Para retirarla quite el archivo y reinicie.

En el inspector de un vídeo vinculado, abra **Reglas, listas, cámaras y conjuntos**. Cada apartado permite crear, añadir desde un JSON local (hasta 8 MiB), editar, copiar y descargar. Los borradores viven en la pestaña y no leen ni sobrescriben los archivos del servidor. Una importación inválida deja intacto el borrador. Descargue antes de salir. Compruebe los ID en destino: copiar objetos no reasigna las reglas ni las listas. El operador revisa derechos y roles, incorpora cada archivo a `entorno/` y reinicia.
