# Movedores (`features/movedores`): cosas del mundo que el servidor mueve y gira

Una plataforma, un ascensor, una puerta corredera, un engranaje: el servidor lleva cada uno de una postura a otra en el tiempo que diga, y todos lo ven igual. La página solo dibuja el modelo donde dice el servidor.

## Tres tipos
| `tipo` | Qué hace |
|---|---|
| `vaiven` | Va de A a B y vuelve, solo, esperando `espera` segundos en cada punta. No obedece órdenes. |
| `interruptor` | Espera en A; cada orden lo lleva al otro lado. |
| `paso` | Cada orden suma el mismo paso: ver [el movedor por pasos](movedor-por-pasos.md). |

## Cómo se activa en un mundo
Se escribe `entorno/movedores.json` (`numinia-engine/movedores@1`) en la carpeta del mundo; sin ficheros no hay nada que mover:

```json
{ "schema": "numinia-engine/movedores@1", "movedores": [
  { "id": "plataforma1", "nombre": "Plataforma", "modelo": "<hash del GLB>", "tipo": "vaiven",
    "ax": 0, "ay": 0, "az": 0, "bx": 0, "by": 4, "bz": 0, "duracion": 4 } ] }
```

Cada entrada lleva `id` (1–16: minúsculas, cifras, guiones), `nombre`, `modelo`, `tipo`, la postura A (`ax ay az`, giros `arx ary arz`), la B (`bx by bz`, `brx bry brz`; `paso` no la necesita), `duracion` (0,2–120 s) y, si hace falta, `espera` (0–600 s), `radio` (1–16 m, 2,5 por defecto), escala (`sx sy sz`), `empiezaEn` (`a` o `b`) y `evento` (lo que oye el cable). Una línea mal escrita se deja fuera y el registro del servidor dice su ruta y cómo arreglarla. Como mucho 24 por mundo.

## Interruptor
`movedores` está en las funciones del mundo: encendido por defecto, lo apaga y enciende quien dirige o manda ([interruptores](funciones-de-un-mundo.md); se guarda en `funciones.json`). Apagado, las cosas salen del estado compartido, el verbo se rechaza con su motivo y ni se mueven ni oyen al cable.

## Verbos, eventos y tarjeta
| | |
|---|---|
| Verbo `activa { id }` (`spoken`: «activar el movedor») | Para `interruptor` y `paso`, estando dentro de `radio` y sin que ya se esté moviendo. 2 por segundo, ráfaga de 4. |
| Evento `llegada` | «{nombre} ha llegado», sonido `paso`, importancia 1, a quien está a 64 m o menos. Un `paso` que se manda solo y no tiene `evento` no lo emite. |
| Evento `rechazado` | El motivo, solo a quien lo pidió, sonido `error`. |
| Tarjeta | Un `lugar` con su nombre, «Movedor del mundo: lo lleva el servidor, todos lo ven igual» y la acción «usar {nombre}». |

El cable lo mueve con el receptor `mueve`, sin mirar distancias: ver [mover a un lado concreto](cable-mueve-a-un-lado.md).

## Camino accesible
No hace falta ningún gesto: la tarjeta ofrece «usar {nombre}» y un agente usa el mismo verbo `activa`. La llegada y el rechazo se anuncian con texto y sonido.

## Límites
El estado se publica unas 5 veces por segundo mientras se mueve (cada 4 ticks) y llega a quien está a 64 m. Las posturas caben en ±2000 m. La posición no se guarda: al reiniciar el servidor vuelve a la de partida. No toca la simulación ni la huella. El coste con muchos en marcha está sin medir.

Pruebas: `test/movedores.test.ts`, `test/movedores-contrato.test.ts`, `test/movedor-paso.test.ts`.
