# Grupos reversibles y dirección por señales

El mundo puede declarar en entorno/experimentos.json grupos con poses absolutas, visibilidad, volumen, animación y colisión de caja.

Lista de grupos. Cada uno lleva `id`, `iniciar`, `pausar`, `reiniciar`, `cerrar` (cuatro identificadores de disparadores distintos), `duracion` opcional en segundos enteros y `piezas`. Cada pieza nombra `id`, `base` y `activo` con las mismas claves: x,y,z,rx,ry,rz,sx,sy,sz,oculto,volumen,animar,solido. Solo incluya las propiedades que desea gobernar. No se crean modelos, identidades ni permisos.

También se admiten `giraEje` (`ninguno`, `x`, `y`, `z`) y `giraVpm` (vueltas por minuto, de −120 a 120) para el giro decorativo. Declare la velocidad en ambas poses si debe detenerse al pausar. El giro no mueve la caja física.

Use los botones normales de `disparadores.json`, con su nombre, frase y receptor, accesibles por la acción de pulsar. El servidor escucha su señal con persona y comprueba construcción y propiedad en cada mando, incluido el cierre automático. Los receptores ordinarios del botón son independientes: no les encargue modificar las mismas piezas. No comparta piezas entre grupos simultáneos: no hay bloqueo entre grupos.

- **Iniciar** comprueba la pose activa y la vuelta a la base de todas las piezas antes de cambiar ninguna. Repetir no prolonga la cuenta. Desde pausa, reanuda el tiempo restante.
- **Pausar** conserva posición y colisión. Suspende el cierre automático y desactiva solo `animar` y `giraVpm` si están declarados, incluso sin duración. No congela el reloj global, el vídeo ni el fotograma local de cada animación.
- **Reiniciar** restaura la base y cancela el cierre pendiente. **Cerrar** hace lo mismo y anuncia el cierre. Ambos permiten volver a iniciar. Repetir el mismo mando sin cambios no vuelve a escribir ni a anunciar el grupo.

En PC y móvil, abre **Construir → Cable → Dirigir experimentos**. En el visor, abre **Construir** en la muñeca. Los mandos usan los mismos botones del mundo, con su alcance, espera, uso único y receptores. La interfaz indica por qué un botón no está disponible. El servidor sigue comprobando la autorización y las piezas al ejecutar cada orden.

La transición es instantánea, salvo la de las plataformas. El operador recibe confirmación privada en ES/EN. Quien entra tarde recibe el estado actual de los objetos, no la cuenta ni el historial. Solo quienes pueden construir reciben además la última fase confirmada en esta ejecución del servidor. «Sin orden aún» no implica que las piezas estén en la base. Si el operador sale o el servidor se reinicia, la cuenta se para y conserva el tiempo que quedaba; no se cierra sola. Cualquier operador autorizado puede seguirla con **Iniciar** o restaurar la base. Si al vencer falta autorización o una pieza no está disponible, no se reintenta automáticamente.

Solo cajas existentes; excluye mallas de colisión, objetos fijados y emisores anclados. Al quitar la colisión se vacían los límites mundiales, no la caja local que permite volver a activarla.

## Mecanismos y recuperación

El grupo admite además `movedores`, una lista opcional de hasta 32 entradas con `id` de `movedores.json`, `base` y `activo` (cada lado es `"a"` o `"b"`). Cada interruptor pertenece a un solo grupo. No se admiten vaivenes ni mecanismos por pasos. Un interruptor ausente o apagado impide aplicar el grupo. El cambio es inmediato: cancela el recorrido y la orden pendiente, sin emitir llegada. Inicio y pausa lo dejan en `activo`; reinicio y cierre, en `base`. No lo gobierne también con un receptor `mueve`.

Un interruptor con `plataforma: true` no salta con el mundo en marcha: recorre su camino con la comprobación de cada paso, espera si hay alguien en medio y llega sin emitir llegada. Una orden contraria le hace dar la vuelta donde está. La fase del grupo cambia al aceptar el mando, no al llegar; pausar no detiene el recorrido. Solo al cargar el mundo, antes de la primera entrada, aparece ya en el lado guardado; la posición intermedia no se guarda.

Con almacenamiento persistente, el servidor anota el mando antes de escribir las piezas y lo confirma al terminar. Si el diario se interrumpe después de esa primera anotación, completa el mando al cargar, antes de la primera entrada. Requiere la misma declaración de grupo y sus piezas disponibles. Si cambia la declaración, no aplica la orden antigua; revise las piezas y use **Reiniciar**. Un arranque normal recupera la fase y los interruptores sin reescribir los objetos ya guardados. Las marcas antiguas de fase se siguen leyendo para grupos sin movedores. Si al cargar los movedores están apagados, la recuperación espera y se hace al encenderlos.

**Restaurar el mundo** borra la fase guardada y la cuenta de todos los grupos y devuelve en el momento cada interruptor enlazado a su `empiezaEn` de `movedores.json` (no necesariamente el `base` del grupo), sin recorrido, señales ni llegada; no mueve ni recrea piezas del experimento. Con los movedores apagados, aparecen ya en ese lado al encenderlos. Las plataformas, en ambos casos, van hasta allí con su recorrido.

La recuperación no vuelve a pulsar botones ni a emitir señales, llegadas o avisos. Del plazo guarda solo el tiempo restante (`resta`, opcional, en la marca interna del grupo): exacto al pausar, al salir el operador o al parar el servidor con orden; tras una caída puede sobrar hasta el mayor de un segundo o 1/20 de la duración. Una marca sin `resta` o con un valor no válido empieza una cuenta entera. No guarda la identidad del operador, los contadores de uso de los botones ni los efectos de receptores independientes. La coherencia se comprueba en el servidor antes de la entrada; la red sigue enviando una ficha por pieza, no un paquete indivisible.
