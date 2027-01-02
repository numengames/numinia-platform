# Mesa de cápsulas en AR

Para ofrecer pesca, activa `ar` en `entorno/pesca.json`; para dardos, usa una diana local con `remoto: true` en `entorno/dardos.json`. «Entrar en AR» abre la mesa directamente. La cápsula Mundo coloca la miniatura del mundo en una superficie horizontal. La mesa privada no depende del inventario de la Bolsa. Las dianas enlazadas necesitan sus propias condiciones.

El aro de Pesca muestra el diámetro que cabe donde apuntas, entre 80 cm y 3,2 m. Al lanzar se calcula en el punto de caída. Si no caben 80 cm, apunta hacia el centro del suelo. Sin bordes detectados se usan 80 cm sin garantizar el espacio libre. El tamaño se calcula en el visor y no cambia la pesca del servidor.

Entrar en AR → Mesa de cápsulas. Señalar muestra el nombre; coger indica dónde lanzarla. La voz usa el ajuste de accesibilidad del motor. El estanque necesita suelo y espacio para el disco completo; la diana va en la pared. Soltar despacio devuelve la cápsula. Si no se conoce la superficie, elegir la cápsula y confirmar la marca sin lanzar. En dispositivos con superposición HTML también hay botones de elección, colocación, cancelación y recogida. La flecha a la bandeja recoge el juego sin cerrar la sesión.

`apps/plaza/mesa-ar.ts` conecta actividades. `packages/render/src/piezas/mesa/ar-mesa.ts` decide la colocación local; `ar-sesion-mesa.ts` entrega el control a un único juego. No se envían planos, imágenes ni posiciones de la habitación. La caja pública no se despliega: el servidor mantiene la pesca privada y decide capturas y puntuación. Las pruebas `test/ar-mesa*.test.ts` simulan dispositivos; no sustituyen al recorrido en visor del Campo de pruebas.
