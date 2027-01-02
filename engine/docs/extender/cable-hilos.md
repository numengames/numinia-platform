# El cable: seguir los hilos al construir

Con permiso de construcción, abre **Construir**. Pulsa un cubo o elige una fila en **Cable** (también con el teclado).
El hilo elegido se ensancha; los demás se ven al 30 %. La flecha apunta al receptor. Un número junto al origen
identifica la acción sin posición conocida en el orden de la lista; no se inventa una línea al centro del mundo.

El hilo es de plata. La punta y el destino, o la insignia si no hay sitio, usan el [color de la acción](cable-colores.md).
En la fila se leen el mismo número, el icono y el verbo. El ojo oculta todas las acciones de esa regla solo en esta
página. Una regla apagada muestra un hilo gris discontinuo y el cuadrado de gastado sin consumir ningún uso.

**Probar** sigue siendo una pulsación real: acércate al botón y espera a que esté listo. El punto blanco solo sale
con la confirmación `disparado` del servidor. Cerrar Construir o perder el permiso retira la vista local; no cambia
el cable del mundo. No se requiere ningún campo nuevo en `disparadores.json`.

El plano (`features/disparadores/hilos.ts`) reutiliza las curvas si no cambian sus extremos. `view.hilos` es opcional;
recibe también las insignias (curva vacía). La vista muestra hasta 64 acciones cercanas a la cámara y se actualiza
con cambios de selección o destino. La lista completa sigue en `disparadores.lista()`.
