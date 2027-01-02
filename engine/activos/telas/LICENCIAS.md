# Licencias de las telas (TEX1)

Todo lo de `activos/telas/` es **CC0 1.0** (dominio público) de **Poly Haven**. Comprobado el 2026-12-10 (10:31 UTC) en **la página
de cada activo** (columna «Activo» de la tabla), cuyos metadatos dicen «CC0 1.0 Universal - public domain dedication, no
attribution required», y los autores salen de la API pública (`https://api.polyhaven.com/info/<activo>`). CC0 no obliga a citar;
lo citamos igual.

Bajado con la API pública (`https://api.polyhaven.com/files/<activo>`), versión JPG de 1k; el md5 de cada descarga
coincide con el que publica la API (lo comprueba `tools/bajar-telas.mjs`, que también rehace estos ficheros).
**Cambio nuestro**: recodificado a WebP con ffmpeg y reducido a 512 px (color: calidad 80; relieve/normal: calidad 85),
para que pese ~15 veces menos y quepa en un móvil. Los ficheros se sirven por su sha256 (`/a/<sha256>.webp`,
`features/objetos/telas.json`; `test/telas.test.ts` comprueba cada sha256). Las claves de las telas son las de ese
fichero: algodón (cotton), lino (linen), lana (wool), vaquero (denim), cuero (leather), terciopelo (velvet), lona (canvas),
pana (corduroy). «Lona» viene de un tejido de saco de trama simple (Hessian 380) porque la fuente no tiene una lona lisa;
«algodón» es una vichy de algodón (Gingham Check).

| Fichero | Activo (página) | Autor | Original (bytes, md5) | Aquí (bytes) |
|---|---|---|---|---|
| `algodon-color.webp` | [gingham_check](https://polyhaven.com/a/gingham_check) | colormass (photography), Rico Cilliers (processing) | diff 1k jpg, 965.725, `1cc0d71b…` | 27.338 |
| `algodon-normal.webp` | ídem | ídem | nor_gl 1k jpg, 943.721, `6b26f3ec…` | 3990 |
| `lino-color.webp` | [rough_linen](https://polyhaven.com/a/rough_linen) | colormass (photography), Rico Cilliers (processing) | diff 1k jpg, 835.801, `663db789…` | 8842 |
| `lino-normal.webp` | ídem | ídem | nor_gl 1k jpg, 916.843, `3350269a…` | 21.480 |
| `lana-color.webp` | [wool_boucle](https://polyhaven.com/a/wool_boucle) | colormass (photography), Rico Cilliers (processing) | diff 1k jpg, 1.284.379, `e3d4b30b…` | 90.418 |
| `lana-normal.webp` | ídem | ídem | nor_gl 1k jpg, 1.266.355, `6a413f9a…` | 79.842 |
| `vaquero-color.webp` | [denim_fabric_03](https://polyhaven.com/a/denim_fabric_03) | colormass (photography), Rico Cilliers (processing) | diff 1k jpg, 1.082.373, `47d393fc…` | 49.772 |
| `vaquero-normal.webp` | ídem | ídem | nor_gl 1k jpg, 981.862, `5178f209…` | 25.286 |
| `cuero-color.webp` | [fabric_leather_02](https://polyhaven.com/a/fabric_leather_02) | Rob Tuytel | diff 1k jpg, 663.390, `35256026…` | 40.888 |
| `cuero-normal.webp` | ídem | ídem | nor_gl 1k jpg, 170.918, `1600b3fe…` | 15.846 |
| `terciopelo-color.webp` | [velour_velvet](https://polyhaven.com/a/velour_velvet) | colormass (photography), Rico Cilliers (processing) | diff 1k jpg, 735.556, `fa3a7ef3…` | 7780 |
| `terciopelo-normal.webp` | ídem | ídem | nor_gl 1k jpg, 695.985, `41009a39…` | 19.962 |
| `lona-color.webp` | [hessian_380](https://polyhaven.com/a/hessian_380) | colormass (photography), Rico Cilliers (processing) | diff 1k jpg, 944.914, `46f36263…` | 55.842 |
| `lona-normal.webp` | ídem | ídem | nor_gl 1k jpg, 1.076.074, `b37d7a02…` | 90.774 |
| `pana-color.webp` | [ribbed_corduroy](https://polyhaven.com/a/ribbed_corduroy) | colormass (photography), Rico Cilliers (processing) | diff 1k jpg, 777.770, `24ae6556…` | 14.196 |
| `pana-normal.webp` | ídem | ídem | nor_gl 1k jpg, 1.028.011, `beb38d52…` | 53.732 |
