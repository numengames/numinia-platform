# Tooltip único (`apps/plaza/tip.ts`)

Un solo tooltip para todo el motor, con el patrón del de la plataforma web (aspecto, palabras, retardo, foco de teclado). No comparte código con ella.

- **Cómo se pide**: el control lleva `data-tip="su nombre"` y un `aria-label` con las mismas palabras. No lleva `title` (el nativo se sustituye). Texto vacío = sin burbuja.
- **Cuándo sale**: al pasar el ratón (`pointerType` ratón) y con el foco de teclado (`:focus-visible`). Nunca con el toque. Sin retardo (`RETARDO_MS = 0`, como la plataforma). Se cierra con Esc (sin tragarse la tecla), al salir, al pulsar, al hacer scroll o redimensionar.
- **Dónde**: colgada del vértice superior derecho del control, a 1 cm en diagonal hacia arriba y a la derecha; solo se corre lo justo si la ventana la cortaría; nunca tapa el control (`tip-logica.ts`, función pura `colocarTip`). Con ratón o teclado, el mismo sitio.
- **Capa**: es un popover (`popover="manual"`), de la capa superior, así que se ve también sobre la ventana de listas (un `<dialog>` modal). Sin popovers, cae a un elemento fijo del `body`.
- **Lector de pantalla**: `aria-describedby` solo mientras sale y solo si sus palabras difieren del nombre accesible.
- **Montaje**: `montarTip()` es idempotente por documento; lo llaman `constructor.ts`, `lista-mundo-boton.ts` y `cerrar.ts`. Bajo node no hace nada.
- **Aspecto**: `tip.css` (fondo = color de texto, texto = color de fondo, radio 6 px, sombra, dos burbujas de pensamiento) con los tokens `--n-*` del motor.
- **Fuera de alcance de esta pieza**: los botones con texto propio (cajones del constructor, tarjetas de pieza) conservan su `title` nativo, porque ahí hace de descripción accesible.
