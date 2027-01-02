# Telas para las cosas del mundo (`tela`)

Una cosa de `features/objetos` puede **vestirse con una tela**: algodón, lino, lana, vaquero, cuero, terciopelo, lona o pana. Se elige **por
nombre desde los datos del mundo**, sin tocar el modelo: la cosa conserva su forma y cambia lo que su superficie parece. Es un efecto de
página (como el giro): no viaja nada por la red, no entra en la simulación (la huella no cambia) y no se guarda más que el nombre.

## Cómo se enciende (solo datos)

En el estado del objeto (`datos/objetos.jsonl`, o lo que escribe el constructor), un campo opcional:

| Campo | Valores | Defecto | Qué dice |
|---|---|---|---|
| `tela` | `"ninguna"`, `"algodon"`, `"lino"`, `"lana"`, `"vaquero"`, `"cuero"`, `"terciopelo"`, `"lona"`, `"pana"` | `"ninguna"` | La tela con que se viste. `ninguna` = el material propio del modelo. |

```json
["o7", { "modelo": "<sha256 del bloque>", "x": 0, "y": 0.15, "z": 7, "sx": 0.9, "sy": 0.3, "sz": 0.9, "nombre": "Wool cushion", "tela": "lana" }]
```

La lista de nombres es `TELAS` en `features/objetos/feature.ts` (un campo `enum`, para que el panel de edición la pueda listar:
`objetos.state.fields.tela.values`); el catálogo con los ficheros y los números de cada tela es `features/objetos/telas.json`, y
`test/telas.test.ts` comprueba que los dos dicen lo mismo. Una tela **gana** al color de la cosa (`color`).

## Qué se ve

- **Densidad en metros, no en UV.** Cada vértice se proyecta plano según el eje al que apunta su normal (una cara de caja da una baldosa plana,
  un modelo sin UV también se viste) y se escala con la escala de la cosa: una baldosa mide `metros` (en `telas.json`) con la cosa a escala 1, así que
  un cojín pequeño y un estandarte grande enseñan la trama del **mismo tamaño**. Al cambiar la escala se rehace en pasos del 6 %
  (`claveTela`), no a cada cuadro del arrastre.
- **Material:** rugosidad por tela (el cuero 0,4, brillante; el resto 0,85–1), mapa de relieve en el equipo potente, y el terciopelo con
  lustre de felpa (`sheen`) solo en el equipo potente.
- La cosa dibujada con tela se pinta con sus propias mallas: no entra en los lotes de copias iguales ni en la fusión de cosas fijadas
  (cuesta una llamada de dibujo por malla; por eso hay un tope de telas distintas, ver abajo).

## Dónde cuesta (primera carga y móvil)

- **Nada en la primera carga** más allá de ~0,5 kB brotli (la fachada `packages/render/src/telas-vista.ts`, como `dardos-vista.ts`).
  El código (`telas.ts`, `telas-politica.ts`), el catálogo (`telas.json`, por `import()` desde `apps/plaza/main.ts`) y las texturas se piden
  **cuando la primera cosa lleva una tela**; un mundo sin telas no baja ni un byte de ellas (`tools/e2e-piernas/telas.mjs`, mundo en blanco).
- **Ficheros:** `activos/telas/<tela>-color.webp` y `-normal.webp`, WebP de 512 × 512, servidos por su sha256 en `/a/<sha256>.webp` (el servidor ya indexa
  `activos/`). Pesan 4–91 kB cada uno, 0,6 MB las dieciséis. Fuente y licencia de cada uno: `activos/telas/LICENCIAS.md` (solo CC0).
  `node tools/bajar-telas.mjs` los rehace desde el original y comprueba su md5.
- **Memoria de vídeo** (WebP se decodifica a RGBA8; 512² con sus mips = **1,33 MiB**): los ocho colores a la vez cuestan **10,7 MiB** en un móvil
  (nivel C/D: solo el mapa de color, sin relieve ni lustre) y **21,3 MiB** en un equipo de escritorio (nivel A: color + relieve): ≈ 2 % del tope `texture_memory` de `limits.json` en A (1024 MB) y ≈ 4 % en C (256 MB; D, 128 MB, solo mantiene cuatro telas: 5,3 MiB). Una página mantiene a la vez como mucho `TELAS_MAX` telas distintas (A 16, B y C 8, D 4); la
  cosa que pida una más conserva su material propio (nunca un error). Cuando la última cosa deja una tela, sus texturas se liberan.
  Siguiente paso posible si hiciera falta bajar más: KTX2 (el transcodificador ya está en la página), unas 4–8 veces menos memoria.

## Para extender

Una tela nueva = dos ficheros en `activos/telas/` con su fila en `LICENCIAS.md` (solo CC0, ≤ 512 px), una entrada en `telas.json` (la clave, el sha256 de
cada fichero, `metros`, `rugosidad`) y la clave en `TELAS` de `feature.ts`. `test/telas.test.ts` falla si algo no cuadra (hash, tamaño, licencia).

## En el mundo de QA

Una fila de ocho cojines con un estandarte detrás, una pareja por tela, **6–9 m al sur de donde apareces** (generada por
`tools/plantilla-qa-range.mjs`). Paso de la lista de QA: `telas` (juez del mundo). Ver `tools/e2e-piernas/telas.mjs` para la comprobación de navegador.
