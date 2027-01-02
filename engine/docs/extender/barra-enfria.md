# La barra de acciones: enfriamiento, foto del objeto y nombres claros (BAR2)

Pieza de la página, sin red ni simulación. Archivos: `apps/plaza/accion-enfria.ts` (`pintarEnfriaHueco`), `apps/plaza/barra-foto.ts`, reglas `#barra-huecos .bh.enfriando` en `tema.css`.

- **Enfriamiento.** Una acción que da `Action.restante()` (ms que faltan, lo mismo que usa la negativa del servidor) oscurece su hueco; un barrido tipo reloj lo descubre en sentido horario mientras pasa el tiempo y encima va el número de segundos enteros. La longitud total se toma del mayor `restante` visto en ese enfriamiento: no hay tabla de duraciones. Con «reducir movimiento» no hay barrido: queda el oscurecido y el número. Nada se toca mientras todo está listo.
- **Foto del objeto.** Un hueco con un objeto de la Bolsa dibuja la foto de su clase (`FOTO_DE_CLASE`: hoy el jetpack, SVG propio CC0); sin foto, el icono de la casa. Para añadir otra clase, una entrada en `FOTO_DE_CLASE`.
- **Nombres.** `NOMBRE_EN_HUECO` (id → inglés/español) da el nombre llano que lee el título y el lector de pantalla; sin entrada, la etiqueta de la acción. La acción que ya responde a E (recoger el sedal) no ocupa hueco por defecto en escritorio; sigue por tecla, por agente y en el móvil.

- **Lucha.** `golpear` y las habilidades `habilidad-1…3` dan `restante` (ms) desde la confirmación del servidor de TU último uso (`golpe`/`habilidad` con `de` = tú); `lucha.enfriamiento("golpear")` da lo mismo que para una habilidad (total = `ENFRIAMIENTO_TICKS` a 20 Hz). Un uso sin confirmar (fuera de alcance, sin Carga) no enfría.
