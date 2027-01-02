# De dónde sale un sonido (`objetos.emisor`)

Un sonido colocado (`tipo: "sonido"`) sale de una de cuatro cosas. Decide el servidor, se guarda con el objeto y no entra en la simulación (la
huella no cambia). El volumen, quién lo oye y su [área](area-de-sonido.md) son los de siempre y van con él.

| `emisor` | Qué hace |
|---|---|
| `esfera` | Su propia esfera, que se ve al jugar. La de siempre. |
| `invisible` | El mismo sitio, sin nada que ver al jugar (al construir sí se ve la esfera). |
| `altavoz` | Pone un altavoz de la casa donde está el sonido y el sonido sale de él. Es un objeto más: se mueve, se gira, se borra, y cuenta en el cupo. |
| `objeto` | El sonido sale de `objeto`, un objeto que ya está en el mundo y que no es otro sonido. Se coloca en su origen. |

## Campos guardados

| Campo | Valores | Defecto | Qué dice |
|---|---|---|---|
| `emisorObjeto` | id de un objeto | vacío | De qué objeto sale; vacío = de ninguno. |
| `emisorX`, `emisorY`, `emisorZ` | −1000–1000, paso 0,001 | 0 | El punto de ese objeto, en sus propios ejes y antes de su escala. |

`x`, `y`, `z` del sonido son siempre su sitio en el mundo: los calcula el servidor cada vez que el objeto se mueve, gira, cambia de escala, se
asienta en el suelo o se deshace. Mover el sonido enlazado no lo suelta: cambia el punto del objeto del que sale. El radio del área no crece con el objeto.

## Permisos

Hace falta `construir` y poder cambiar **los dos**, el sonido y el objeto, con la misma regla que `ajustar`: una IA no engancha su sonido a un objeto ajeno
ni un sonido ajeno a su objeto. Se comprueba también al deshacer y rehacer. Si quien mueve el objeto no puede mover el sonido, por ejemplo porque está fijado, el objeto se mueve pero el sonido sigue enlazado en su posición anterior.

## Borrar y copiar

- Se borra el objeto: el sonido se queda donde estaba, suelto. Los ids no se reutilizan, así que ningún objeto nuevo lo hereda.
- Se deshace ese borrado: el sonido vuelve a enlazarse sin moverse solo si se puede editar y nadie lo ha movido, enlazado o borrado entretanto.
- La copia de un sonido enlazado nace suelta. La copia de un objeto no copia sus sonidos.
- Un mundo que se abre con un enlace a un objeto que no está lo suelta.

## En la página

Inspector › «De dónde sale el sonido»; por código, `constructor.emisor("objeto", idObjeto, idSonido)`. La lista ofrece los objetos a menos de 30 m,
el más cercano primero. El modelo del altavoz es obra propia: `node tools/hacer-altavoz.mjs`.

## En visor

En «Construir», seleccione el sonido y vuelva a pulsar el gatillo. En «Sale de», elija la fuente de la lista o señale un objeto cercano con el gatillo. Confirme con «Usar esta fuente». Los emisores invisibles se ven mientras construye.
