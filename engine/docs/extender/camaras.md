# Cámaras virtuales del mundo

El archivo opcional entorno/camaras.json define vistas virtuales fijas con varias pantallas 16:9. No usa la cámara personal.

Lista de hasta cuatro objetos con `nombre`, `desde` y `hacia` (vectores [x,y,z]), `fov` en grados y `pantallas` (hasta ocho con `en`: [x,y,z], `ancho` en metros y `giro` en grados sobre Y). Máximo 1024 bytes por configuración normalizada. Reinicie para aplicar.

Cada cliente dibuja solo lo que tiene cargado. Las pantallas de una vista comparten una textura y todas las pantallas de cámara se ocultan durante cada toma para evitar realimentación. Las vistas se turnan dentro de un único presupuesto de actualización, reducido por capacidad y en visor. No es vigilancia remota ni una grabación; sin sonido ni colisiones.

Una vista se actualiza si en el cuadro anterior la cámara principal dibujó al menos una de sus pantallas por delante. El dorso, el espejo del visor y las fotos no cuentan. La detección no comprueba si otra superficie tapa la pantalla. Sin demanda se conserva la última imagen sin generar otra. Si falla una toma, sus pantallas quedan oscuras hasta volver a cargar la configuración; las demás vistas siguen disponibles.
