# Leyes por mundo y por zona

`entorno/leyes.json` es opcional. El servidor aplica el perfil y la predicción usa los mismos rectángulos y valores que la simulación.

- `gravedad`: 1–50 m/s², normal 20. `ritmo`: 0.25–2, normal 1. Ambos admiten centésimas.
- `zonas`: hasta ocho rectángulos con centro `x,z` y dimensiones `ancho,fondo` en metros. Se incluyen los bordes. Para **cada ley por separado** gana la primera zona activa en orden de archivo que cubre la posición y declara esa ley. Un valor explícito, aunque coincida con el global, tiene prioridad. Si ninguna la declara, rige el global vigente (20 y 1 si está apagado). Al salir o desactivar una zona se vuelve a resolver cada ley, sin depender del recorrido.
- `hora` (0–24), `ciclo` (0–1440 minutos por día), `exposicion` (0,05–8), `ambiente` (0–10) y `sueloEscala` (0,1–20) usan las unidades del entorno. Son opcionales en el perfil y en cada zona. La escala afecta a la textura del suelo, no a la geometría, las colisiones ni la talla corporal. El ciclo mueve el sol, no el reloj de red. La gravedad no afecta a los objetos lanzados y en agua rige la flotación normal.

## Luz, reloj solar y escala del suelo por zona

```json
{ "exposicion": 1, "zonas": [
  { "x": 0, "z": 0, "ancho": 10, "fondo": 10, "hora": 22, "ambiente": 0.2 },
  { "x": 8, "z": 0, "ancho": 10, "fondo": 10, "ciclo": 5, "exposicion": 2, "sueloEscala": 3, "iniciar": "abrir", "restaurar": "cerrar" }
] }
```

- Son cuatro leyes independientes: exposición, ambiente, reloj solar (`hora` y `ciclo` juntos) y escala del suelo. Siguen la misma regla de solapamiento que la gravedad: para cada una gana la primera zona activa que la declara.
- Cada zona con `hora` o `ciclo` lleva un solo reloj, igual para todos los que están dentro. Empieza al activarse la zona, en su `hora` o, si no la declara, en la que tenga el mundo; `ciclo` ausente o 0 la deja fija. Se descarta al apagar la zona o reiniciar el servidor. Las franjas del día siguen el reloj del mundo.
- El servidor resuelve la posición y envía `entorno.visual` solo a la persona afectada y solo cuando cambia algo. `campos` dice qué leyes vienen de una zona (1 exposición, 2 ambiente, 4 reloj solar, 8 escala del suelo); 0 devuelve al entorno del mundo. La página lo superpone al dibujar: el estado compartido, lo guardado, `fisica` y la simulación no cambian. Por eso, al salir o apagar la zona se ve lo que el mundo tenga en ese momento, incluido lo editado mientras tanto.
- Es una vista por persona, no una luz recortada en el suelo: desde fuera la zona no se ve distinta, y desde dentro cambia todo lo que se ve. El cambio es inmediato, sin fundido. Con cielo de imagen o HDR, el reloj mueve el sol pero no cambia la imagen. Dentro de una zona con reloj no se aplica el sol real del visitante, y su `ambiente` rige también sin luz HDR.
- Un cliente anterior ignora `entorno.visual` y ve el entorno del mundo. Un servidor anterior no lee estas claves en las zonas.

## Activar y restaurar

El perfil y cada zona admiten un par opcional de disparadores `iniciar` y `restaurar` con operador autorizado. Todos los identificadores deben ser distintos. Con par se arranca apagado. Sin par el perfil arranca activo y las zonas siguen al perfil. Las zonas con par propio no se apagan al restaurar el perfil global.

Al iniciar el perfil se guardan en memoria los valores vigentes de los ajustes que declara. Su señal de restauración recupera solo esos valores; repetir una señal no vuelve a capturarlos ni a aplicarlos. El verbo de restauración completa del entorno apaga todas las zonas y repone el entorno de archivo. Reiniciar el servidor no conserva la captura de la sesión.

## Anomalías deliberadas

`anomalia: true` en el perfil o en una zona marca sus leyes explícitas. No se deduce de los números. Una marca requiere al menos una ley propia. El servidor envía `entorno.anomalia` solo a la persona afectada cuando cambia el conjunto de leyes marcadas que le corresponden, también al entrar tarde y al terminar la última. El aviso incluye texto ES/EN y sonido. Una zona tapada no anuncia su ley.

El estado `fisica` conserva las filas de seis enteros. Las dos primeras posiciones de la fila global, antes cero y sin uso geométrico, admiten máscaras de omisión de gravedad y ritmo (bit 0 = primera zona activa). Cero mantiene el significado anterior; las filas zonales conservan el valor global de respaldo. Usar cliente y servidor del mismo corte para predecir solapes independientes.
