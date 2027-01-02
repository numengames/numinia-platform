# Dónde van las pantallas: tres capas, y la del mundo (`entorno/interfaz.json`)

Cada pantalla (marcos del HUD, ventanas flotantes, paneles de gafas) tiene un sitio que sale de **tres capas**; manda la de más arriba que diga algo (`componer` en `packages/feature/src/sitios.ts`):

1. **Motor** (la casa): la tabla de marcos de `densidad.ts`, un panel centrado, la caja de conversación junto a quien habla, el sitio de nacimiento de cada panel de gafas. No se edita.
2. **Mundo** (quien manda en el mundo): fija el sitio para todos en SU mundo. Es este fichero.
3. **Jugador**: arrastra una pantalla y queda en SU aparato (localStorage); «Restablecer» quita su capa y vuelve la del mundo.

## El fichero

`entorno/interfaz.json` dentro de la carpeta del mundo (`MOTOR_MUNDO`); viaja en el zip del mundo con el resto de `entorno/*.json` (`test/mundo-zip.test.ts`). Sin fichero, el mundo se ve exactamente como antes. Todo es opcional:

```json
{
  "schema": "numinia-engine/interfaz-mundo@1",
  "marcos":  { "hud.minimapa": [-40, 12] },
  "ocultos": ["hud.reloj"],
  "paneles": { "gente": { "fx": 0.9, "fy": 0.1 } },
  "vr":      { "menu": { "dist": 1.2, "alto": 1.4, "giro": -0.3 } }
}
```

- `marcos`: id de un marco del HUD (`hud.*`, los de `densidad.ts`) → desplazamiento `[dx, dy]` en px (±4000), como `disposicion.ts`.
- `ocultos`: marcos que el mundo esconde (el jugador puede volver a mostrarlos).
- `paneles`: ventana flotante → `fx`, `fy` entre 0 y 1: fracción del espacio libre a su alrededor (0 = borde izquierdo/superior, .5 = centrada, 1 = borde derecho/inferior). Fracción, no píxeles: el mismo sitio vale en 1280 y en 2560.
- `vr`: panel de gafas → `dist` (0.4–3 m delante del cuerpo), `alto` (0.3–2.6 m sobre el suelo), `giro` (−π..π rad alrededor del cuerpo, + a la izquierda). Se mide desde el cuerpo, nunca desde la cabeza.
- Ids que valen hoy en `paneles` (ventanas del ordenador, los de `VENTANAS` en `packages/client/src/disposicion.ts`): `frases`, `gente`, `ficha` (Tú), `inventario` (Bolsa), `avisos-centro`, `mapa-grande`, `teclas`, `libro`, `ajustes`, `dialogo` (la caja de conversación).
- Ids que valen en `vr` (paneles de gafas): `menu`, `dialogo`, `tarjeta` (mandos y misión), `ficha` (ficha de objeto) y `condiciones`. **Estos llegan con el carril de gafas** (historias C1–C8, rama `feat/floating-screens-xr`): hasta que se junte, la página de ordenador los guarda y los devuelve pero ninguna pantalla los lee.
- Ids: minúsculas, dígitos, `.`, `_`, `-` (1–41); como mucho 64 por clase. Una entrada que no se lee se descarta y el servidor lo dice en su registro con su ruta (`[mundo] interfaz.json: paneles.gente: …`); el resto de la capa sigue valiendo.

## Cómo la fija el dueño

No hace falta tocar el fichero a mano (se puede: el servidor lo lee al arrancar). La pieza `features/interfaz-mundo` lo hace por ti: la página manda el intent `fijar` (la capa entera, en dos trozos `c0`, `c1` de 500 bytes: 1000 bytes como mucho, unas 35 entradas, porque una página no puede mandar más de 1024 bytes en un mensaje) y **solo quien tiene `mandar`** (administrador o dueño) lo consigue. El servidor la valida con `leerInterfaz` (si falla, vuelve un aviso con la ruta del fallo y no cambia nada), escribe `entorno/interfaz.json` de forma atómica y avisa a todas las páginas, que se recolocan al momento. `{}` quita la capa del mundo: vuelve la del motor. Un evento `permiso {fijar}` dice a cada página si puede fijar. Sin carpeta de mundo, la capa dura hasta reiniciar (`guardado: false`).

## Cómo la lee la página

`apps/plaza/capa-mundo.ts` es la puerta (`capaMundo()`, `alCambiarCapaMundo(fn)`, `puedeFijarMundo()`, `fijarMundo(capa)`); `apps/plaza/main.ts` le enchufa el cliente de la pieza (`fuente` de `features/interfaz-mundo/client.ts`). Quien dibuja una pantalla compone `componer(motor, capaMundo().paneles[id], jugador)`; en gafas, `capaMundo().vr[id]`. Un agente lo ve igual: la capa es una entrada de estado (`interfaz`) del catálogo, y `fijar` tiene `spoken` («fijar las pantallas del mundo»).

## Cableado (dónde está enchufada)

`features/servidor.ts` y `features/cliente.ts` la listan (tras `ficha-mundo`); `conMundo` (lo declara la propia pieza en su `server.ts`) la sustituye por la que tiene `leer`/`escribir` de la carpeta del mundo. No toca la simulación ni la huella. Pruebas: `test/interfaz-mundo-pieza.test.ts` (la pieza), `test/interfaz-mundo-raices.test.ts` (el cableado y la puerta de la página), `test/mundo-zip.test.ts` (el zip).
