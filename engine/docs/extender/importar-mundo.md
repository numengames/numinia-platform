# Importar un mundo (`db.sqlite` + `assets/` → carpeta de mundo)

> **Ficha.** Qué es: la herramienta que convierte un mundo de origen (base de datos + carpeta de modelos) en una carpeta de mundo del motor, con su **colisión** y los modelos grandes aligerados. Cómo se usa: `node tools/importar-hyperfy.ts <db.sqlite> <assets/> <destino> [--reglas=<fichero>]`; la colisión sale de un fichero `importar.reglas.json` (en la carpeta destino o junto a la db). Qué ve la gente: caminar por el mundo importado sin atravesar paredes ni caer por los suelos, y aparecer a la altura que tenía el punto de origen. Camino accesible: herramienta de línea de órdenes con informe en texto y JSON; no cambia ningún verbo del jugador. Límites: solo un `.glb` colisiona; la malla exacta tiene un tope de triángulos (`TRIANGULOS_MAX_MALLA`, 50 000 por modelo) y un máximo de 64 modelos con malla; el tope de subida de un `.glb` (`upload_max_glb`, 12 MB) no se sube nunca: se aligera.

`node tools/importar-hyperfy.ts <db.sqlite> <assets/> <carpeta-destino>` lee un mundo de origen (solo las tablas `config`,
`blueprints` y `entities`; nunca la de personas) y escribe una carpeta de mundo del motor. Sin servidor, sin red.

| De origen | Va a | Notas |
|---|---|---|
| `config.settings` (JSON): título, descripción, imagen, límite de personas | `aventura/ficha.json` | Mandan las claves del JSON; si faltan, valen las filas sueltas `config.title`, `desc`, `image`, `playerLimit`. Un límite de 0 = sin pedir aforo. |
| `config.spawn` (posición y giro) | `entorno/entorno.json` → `aparicion` `{x, z, radio: 1, giro}` | `giro` = 180° + el giro de origen (el motor mira a +z con 0). Si ya había `entorno.json`, el resto de sus claves se queda. **La altura se copia** como `aparicion.y` (si no es 0): la gente aparece a esa altura y cae hasta el suelo que haya debajo; se ajusta a mano en `entorno.json` si hace falta. |
| cada entidad con modelo | `datos/objetos.json` (con su `colision`, abajo) | El cuaternión pasa a grados `rx, ry, rz` (orden YXZ); un cabeceo de ±90° da ángulos finitos. |
| modelos y VRM | `datos/activos/<sha256>.<ext>` | Un `.glb`/`.vrm` por encima del tope de `limits.json` (`upload_max_glb`, `upload_max_vrm`) se copia pero **avisa**: el zip del mundo no lo admitirá hasta aligerarlo. Un VRM solo se copia si su propia ficha dice CC0 o CC BY, uso comercial y (VRM 1.0) `allowRedistribution`; si no, **avisa y no se copia** (y sus objetos quedan fuera). Los CC BY salen en `creditos` del informe: van al `LICENCIAS.md` del mundo. |

El informe (`informe-importacion.json` y `.txt`, en la carpeta destino) lleva los recuentos, `avisos`, `creditos` y `aparicion`.

## Colisión por reglas (`importar.reglas.json`)
El mundo de origen no dice qué choca; lo dice este fichero, por **nombre** del objeto (patrones con `*`, sin distinguir mayúsculas, nombre entero):
```json
{ "defecto": "caja", "malla": ["Ground"], "caja": ["Wall*", "Walkway*"], "ninguna": ["Flowers*", "Clouds*"], "oculto": ["Walkway*"] }
```
- `caja`: la caja del modelo (se mide en el `.glb`, con su escala, giro y sitio) — barata, vale para casi todo.
- `malla`: los triángulos exactos del `.glb` — solo para el suelo o la ciudad grande que hay que pisar con detalle. Si el servidor no puede construirla (demasiados triángulos, Draco…) el importador la **baja a `caja`** y lo avisa.
- `ninguna`: se atraviesa. `defecto`: lo que recibe un nombre sin regla (sin la clave, `ninguna`). Si varias reglas coinciden manda `ninguna`, luego `malla`, luego `caja`.
- `oculto`: el objeto se importa oculto (un cable lo mostrará más tarde, p. ej. una pasarela). Un objeto oculto **sin colisión** sale en los avisos: al mostrarlo, la gente lo atravesaría.
- Sin fichero de reglas: nada colisiona, igual que antes. Un fichero mal formado da avisos que dicen cómo arreglarlo y se importa sin reglas.
El informe (`colision` en el JSON; líneas «Colisión» y «Sin colisión» en el texto) cuenta malla/caja/ninguna, lista cada objeto **sin colisión y por qué** y los triángulos de cada malla.

## Modelos por encima del tope
Tras copiar, la herramienta intenta aligerar cada `.glb` que pasa de `upload_max_glb` (el optimizador de la casa y `tools/aligerar-activos.ts`; gana el más pequeño). Si cabe, se guarda con su nuevo sha256 y los objetos se reapuntan; si no cabe, sigue el aviso con el tamaño nuevo y se pide dividirlo por zonas. El informe lleva antes/después.

Lo que no hace aún: copiar cielo y sonidos y escribir el `LICENCIAS.md`; el servidor MCP aún no recibe las reglas como argumento (usar la CLI).
