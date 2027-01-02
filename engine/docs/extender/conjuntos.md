# Biblioteca de conjuntos multimedia

Los conjuntos se guardan como manifiestos JSON independientes con enlaces internos y referencias locales. Pueden llevar las reglas de vídeo y las listas de sus propios orígenes.

## Exportar e instalar

`node tools/exportar-conjunto.ts /ruta/datos/objetos.json sala o1 o2` imprime una lista JSON; incluya todos los objetos conectados. Para llevar también las automatizaciones, añada `--reglas /ruta/entorno/mandos-video.json` y `--listas /ruta/entorno/listas-video.json`. Solo viajan las filas cuyo `id` está en la selección. La salida de errores dice cuántas quedan fuera y qué señales hay que comprobar en destino. Sin esas opciones se exportan solo las piezas.

Guarde la salida en un archivo nuevo de su biblioteca. El operador incorpora la entrada en `entorno/conjuntos.json` del destino. Cada entrada tiene id de instalación único, `desplazar` [x,y,z] en metros y `piezas`. Para duplicar use otro id y otro desplazamiento. El arranque instala una vez por id.

## Reglas y listas

Son dos campos opcionales de cada entrada, con el formato de [`mandos-video.json`](mandos-video.md) y [`listas-video.json`](listas-video.md), salvo que `id` es una pieza del mismo conjunto:

```json
"reglas": [{ "tipo": "cable", "evento": "empezar", "id": "p0", "accion": "play" }],
"listas": [{ "id": "p0", "bucle": true, "pistas": [{ "archivo": "<sha256>.mp4", "duracion": 60000 }] }]
```

- La pieza debe ser un vídeo local de origen con una réplica dentro del conjunto. Una fila inválida anula el conjunto entero y el registro indica su ruta.
- Al instalar, cada copia dirige sus propios objetos. Los archivos `mandos-video.json` y `listas-video.json` del destino no se modifican.
- `evento` es el nombre de una señal del mundo de destino y no se remapea. Dos copias con el mismo `evento` responden a la vez; cámbielo en cada copia si deben ir por separado.
- `inicio` es una fecha UTC absoluta y viaja tal cual. Revísela al reutilizar el conjunto.
- Los límites son los del mundo: 64 reglas y 16 listas entre los archivos y todos los conjuntos. Un conjunto que no cabe, o al que le falta una pista, no se instala.
- Si el mundo tiene una lista propia para el mismo origen, vale la del mundo.
- Las órdenes siguen exigiendo el permiso de construir de quien provoca la señal. El conjunto no concede ninguno.
- Un conjunto instalado sin automatizaciones no las adquiere al editar su entrada: use otro id. Para retirarlas, quite los campos o la entrada y reinicie; los objetos permanecen.

Los manifiestos sin estos campos se leen y se instalan igual que antes. Un motor anterior ignora los campos e instala solo las piezas.

## Qué no viaja

No se copian binarios, autores, permisos, enlaces web, nombres de usuario, capturas ni colisiones. Confirme derechos de uso y suministre los recursos, incluidas las pistas de las listas, por el flujo habitual antes de instalar. Se conservan el nombre técnico de la malla y el de las señales: no ponga secretos en ellos. Un lote sin sus recursos locales no se instala.

## Desde el inspector

En un vídeo vinculado, «Reglas, listas, cámaras y conjuntos» permite preparar el grupo de origen, réplicas, modelos de superficie y sonidos vinculados a ellos, importar manifiestos locales y copiar conjuntos con otro ID y desplazamiento. «Crear» incluye las reglas y listas de ese origen que haya en los borradores de la misma ventana. El editor no lee la configuración del mundo: añada antes sus JSON. Cada señal tiene un campo para cambiar su nombre en destino.

Para compartir una sola copia, use «Descargar set-<id>.json» en su fila; «Descargar conjuntos.json» incluye toda la biblioteca. Ambos archivos se añaden con «Añadir JSON local». Si hay un ID repetido o una conexión inválida, no se añade ninguna fila. Un modelo admite varios vídeos en mallas distintas; cada malla necesita una etiqueta técnica no vacía, con letras ASCII, cifras, espacios, punto, guion o guion bajo. Para otras selecciones use la herramienta de consola. No se instalan desde el navegador.
