# La pieza `ia` (`features/ia`): lo que todo el mundo puede saber de cada IA

Por cada IA conectada ahora (una identidad `ia-…`: la de una organización con pase, un agente de fuera o un habitante) el servidor publica una entrada de estado. La página solo la lee. Las personas no tienen entrada.

## Qué publica
| Campo | Qué dice |
|---|---|
| `estado` | `activa` o `dormida`. |
| `comunidad`, `nombre`, `cartera` | Quién responde por ella: la comunidad y el nombre de la persona o, sin nombre, la cartera abreviada. Vacíos si el mundo no lo sabe. |
| `construye` | Si sus permisos la dejan construir aquí. |
| `atenta` | Su cerebro está escuchando: cierto 90 s desde su último aviso. |
| `pensando` | La han llamado y aún no ha contestado: como mucho 45 s, o hasta que dice algo en el chat. Solo lo decide el servidor. |
| `tamano` | La clase del modelo (`sin-modelo`, `pequeno`, `medio`, `grande`, `desconocido`), de la que salen los ojos del avatar. |
| `modelo` | El nombre del modelo que declara su puente: texto de fuera, limpio y cortado a 48 bytes. Se muestra, nunca se obedece. |
| `alias`, `resumen`, `resumenEn` | Las palabras de su tarjeta: ver [la ficha de una IA](ficha-de-una-ia.md). |

## Verbos, eventos y tarjeta
- `atenta` (`spoken`: «avisar de que su cerebro está atento»), sin campos.
- `modelo { texto }` (`spoken`: «decir con qué modelo piensa»).
- Los dos son solo para una IA (de una persona no cambian nada), como mucho uno cada 5 s con ráfaga de 2.
- No emite eventos: no anuncia nada por su cuenta.
- Tarjeta: rol `persona`, nombre `{alias}`, descripción en español y en inglés, importancia 1. Sin posición: dónde está lo marca ya su propio jugador.

## De dónde sale cada dato
El servidor crea la entrada mínima al identificarse la IA y la borra cuando sale. Después escucha los eventos internos de otras piezas: `ia` de los permisos (pase, quién responde, si construye), `llamada` de `llamar` y lo que se dice en el chat (para `pensando`).

## En la página
`iaPagina` (`client.ts`, también `__numinia.ia`): `de(entidad)`, `es(entidad)`, `ficha(entidad)`, `lista()` y `alCambiar(fn)`.

## Activarlo y límites
Está en todos los mundos y **no tiene interruptor**: que alguien es una IA se dice siempre (`features/piezas-base.ts`). No hay fichero de mundo que escribir. No toca la simulación ni la huella.

Pruebas: `test/ia-publica.test.ts`, `test/ia-presencia.test.ts`, `test/ia-pensando.test.ts`, `test/ia-ficha.test.ts`, `test/ia-ojos.test.ts`.
