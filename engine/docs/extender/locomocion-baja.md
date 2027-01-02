# Reptar y nadar en superficie

El servidor decide la postura y la página predice el movimiento. Las animaciones no desplazan al personaje.

## Reptar

Mantén Y (reasignable en Ajustes → Controles). Si ya usabas Y para otra acción, asígnale una tecla a Reptar. En móvil usa «…» y en el visor los ajustes de la muñeca. Vuelve a pulsar para levantarte. Un agente puede pedir `ir_a` con `reptar: true` durante ese trayecto.

El cuerpo baja a 0,8 m sin cambiar de anchura. No salta mientras repta. Al soltar, sigue bajo hasta tener espacio para incorporarse. Comprueba el paso en ambas direcciones con un techo de 1 m.

## Nadar

Añade `"agua": {"nivel": -0.5}` al nivel superior de `entorno.json` para situar la superficie a −0,5 m. Si omites `agua`, no hay natación. Sin zonas, el nivel es global: también afecta a depresiones y sótanos. No dibuja agua y no permite bucear.

Para que haya agua solo en un sitio, declara `zonas`:

```json
"agua": { "nivel": 2, "zonas": [{ "x": 10, "z": 0, "ancho": 8, "largo": 5 }] }
```

Cada zona es un rectángulo centrado en `x`, `z`, con `ancho` a lo largo de x y `largo` a lo largo de z, en metros. Admite de 1 a 8, con lados de 1 a 4000 m, y todas comparten el `nivel`. Fuera de ellas se anda en seco aunque el suelo quede por debajo del nivel. Cuenta el centro del cuerpo, y el borde es agua.

Para verla, pon un elemento `agua` con los mismos `x`, `z`, `ancho` y `largo`, `giro` 0 e `y` igual al `nivel`. Moverlo no mueve la zona. Lleva la zona hasta la pared o la orilla del vaso: quien sale nadando por un borde sin pared cae al suelo de fuera.

Las zonas son del archivo del mundo: ningún panel las cambia y se aplican al reiniciar. Un archivo con una zona mal escrita no se usa y el registro dice cuál es.

Entra por una pendiente. Con 1,2 m de profundidad empiezas a nadar; al volver a 1 m haces pie. Puedes acelerar con el control de correr y saltar para salir. Comprueba con un segundo cliente la postura en reposo y en movimiento.

Las posturas se aplican al humanoide cercano. No se inclina el cuerpo propio en realidad virtual. Las cápsulas y la multitud lejana no reproducen estas poses.
