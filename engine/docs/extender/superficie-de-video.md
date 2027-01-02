# Superficie de un vídeo (`objetos.superficie`)

Un vídeo colocado (`tipo: "video"`) puede verse en su pantalla plana de siempre, en una curva o sobre una malla de un modelo 3D del mundo.
Decide el servidor, se guarda con el objeto y no entra en la simulación (la huella no cambia). Vale igual para el fichero y para lo que se
comparte en directo. Una página web puesta encima se ve siempre plana; al quitarla vuelve la superficie elegida.

## Campos

| Campo | Valores | Defecto | Qué dice |
|---|---|---|---|
| `superficie` | `plana`, `curva`, `malla` | `plana` | Dónde se ve la imagen. |
| `superficieArco` | −180–180, paso 1 | 0 | Grados de la curva; positivo = cóncava vista de frente. Solo `curva`; 0 queda en `plana`. El ancho de la pantalla es el arco. |
| `superficieDestino` | id de un objeto | vacío | El modelo 3D que muestra el vídeo. Solo `malla`. |
| `superficieMalla` | texto, hasta 64 bytes | vacío | El nombre de una malla de ese modelo, única y con UV. Solo `malla`. |

## Permisos

Hace falta el permiso `construir` y poder cambiar **los dos** objetos, el vídeo y el modelo: una IA no pone su vídeo sobre un modelo ajeno. Se
comprueba también al deshacer y rehacer. Una malla muestra un solo vídeo. La copia de un vídeo puesto en una malla nace plana. Si se borra el
modelo, el vídeo se ve plano y vuelve a su malla si se deshace el borrado. Si al deshacer el modelo ya no existe, el vídeo vuelve plano.

El servidor no abre el modelo: que la malla exista lo comprueba cada página. Si no está, el vídeo se ve plano y el panel lo dice.

## En la página

- Panel «Pantalla» › «Superficie de la pantalla»; por código, `constructor.superficie({ forma: "malla", destino, malla }, idVideo)`.
- `view.superficieVideo.mallas(id)` da los nombres que valen; `view.superficieVideo.estado(idVideo)` dice `puesta`, `cargando`, `fallo` o `null` (plana).
- `packages/render/src/vista/superficie-video.ts` llega con el primer vídeo que no es plano. El modelo destino enseña una copia entera suya mientras
  lleva un vídeo, porque la normal se dibuja fundida y sin nombres: cuesta una lectura y la memoria de esa copia.
- El sonido, el volumen y la pausa por distancia siguen en el sitio del vídeo, no en la malla.
