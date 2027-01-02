# Gestos (`features/gestos`): movimientos que ven quienes están cerca

Una persona elige un movimiento de una lista cerrada (saludar, bailar, sentarse, aplaudir, lanzar…) y quienes están cerca lo ven en su avatar. No toca la simulación ni mueve a nadie de su sitio.

## Quién hace qué
- **La lista** (`movimientos.ts`, datos puros): cada movimiento tiene `id`, nombre, grupo (Social, Acciones, Combate, Reacciones, Lanzar), los clips de animación que toca, su `modo` (`una` = una vez; `bucle` = el último clip se repite; `quedarse` = se queda en la última postura) y un máximo de segundos (`hastaS`). La usan el servidor, la página y los agentes.
- **El servidor** (`server.ts`): a quien pide un gesto le responde con el evento `hecho` para todos los que están a 30 m o menos, también para él (`ALCANCE_M`).
- **La página** (`client.ts`): toca el movimiento en el avatar (`view.movimiento`). Donde no hay un avatar que pueda hacerlo (cápsulas), pone un rótulo sobre la cabeza y, si es un baile en bucle, da saltitos. Saludar además escribe «¡Hola!».

## Verbos, eventos y lo que se ve
| | |
|---|---|
| Verbo `hacer { gesto }` (`spoken`: «hacer un gesto») | Un `id` de la lista, o `parar`. 1 por segundo, ráfaga de 3 (la página lleva la misma cuenta y dice «Espera un momento»). |
| Evento `hecho { quien, gesto }` | Se anuncia: «Gesto: {gesto}», sonido `suave`, importancia 1. |
| Estado y tarjeta | No tiene: no pone nada en el mundo. |

Un movimiento acaba al andar o saltar, al elegir otro, con `parar` o al cumplir su máximo. La postura de un asiento (`SENTADO_EN_ASIENTO`) no está en la lista: la pone y la quita la pieza del asiento, y andar no la termina.

## El camino accesible
- **Teclado:** tocar **G** saluda; mantener G abre la rueda; **H** baila. En la rueda: flechas, 1–8 o Intro para hacer, F favorito, 0 parar, Escape cerrar.
- **Sin teclado:** el botón de la rueda (táctil y lectores de pantalla) y las acciones «Saludar», «Bailar» y «Movimientos».
- **Agentes:** el mismo verbo `hacer`, con la lista en el catálogo.
- En gafas, ver [los mandos de las gafas](vr-mandos.md).

## Activarlo y límites
- Está en todos los mundos (lo listan `features/servidor.ts` y `features/cliente.ts`), encendido por defecto. Se apaga con `gestos` en `entorno/funciones.json` (ver `funciones-de-un-mundo.md`).
- Un mundo puede quitar de la pantalla los botones con `"gestos"` en `interfaz.ocultar` de su `ficha.json`; no es un interruptor de la pieza.
- Alcance 30 m. Las posturas tranquilas se dibujan al ritmo de reposo (`viva: false`) para que el móvil no se caliente.

## Más
- [La rueda de movimientos](rueda-de-movimientos.md) y [los clips hechos a mano](clips-a-mano.md).
- Pruebas: `test/gestos-servidor.test.ts`, `test/gestos-vistos.test.ts`, `test/rueda.test.ts`.
