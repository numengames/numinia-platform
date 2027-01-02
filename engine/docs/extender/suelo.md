# Suelo (`features/suelo`): quien cae al vacío vuelve a un sitio seguro

El mundo dice bajo qué altura se ha caído al vacío. El servidor apunta cada medio segundo dónde pisaba cada persona y, si cae por debajo, la devuelve allí dentro de la simulación (queda grabado y se reproduce igual). La instancia hace el trabajo; la pieza avisa a la página y ofrece el verbo.

## Cómo se activa en un mundo
En `entorno/entorno.json`:

```json
{ "sueloMinimo": -4, "vuelta": { "x": 0, "y": 0, "z": 0, "siempre": false } }
```

- `sueloMinimo`: metros, de −500 a 500.
- `vuelta` (opcional): un punto fijo (`x`, `z` ±2000; `y` ±500). Con `siempre: true` se vuelve siempre ahí; si no, solo cuando aún no hay un sitio seguro apuntado.
- Un valor mal escrito no se usa y el registro del servidor dice su ruta y cómo arreglarlo.

Sin `sueloMinimo`, un mundo de suelo plano no tiene vacío y nadie es movido. Los mundos con relieve, sin suelo (`suelo: "ninguno"`) o de disco tienen vacío aunque no lo escriban.

## Quién hace qué
- **Instancia** (`packages/instance`): guarda el sitio seguro y ordena la vuelta.
- **Servidor** (`server.ts`): publica en el estado `mundo` los campos `activo` y `minimo`, que salen de `entorno.json`; convierte cada vuelta en el evento `vuelta`.
- **Página** (`client.ts`): cuando la que vuelve eres tú, funde la pantalla a oscuro y regresa en 900 ms.

## Verbo, evento y tarjeta
| | |
|---|---|
| Verbo `volver` (`spoken`: «volver a un sitio seguro») | Para quien se ha atascado. Sin campos; 1 cada 5 s. Vuelve adonde pisabas suelo aunque el mundo no tenga vacío. |
| Evento `vuelta { quien, x, y, z, motivo }` | Solo a quien vuelve. «Has vuelto a un sitio seguro», sonido `aviso`, importancia 2. `motivo`: `caida` o `pedido`. |
| Tarjeta | No tiene: no pone nada en el mundo. |

El cable tiene la acción `vuelve_a_seguro`, que pide lo mismo para quien la dispara.

## Camino accesible
La vuelta es automática, sin gesto, y se anuncia con texto y sonido. `volver` lo usan también los agentes.

## Interruptor y límites
No tiene interruptor: es la red de seguridad (`features/piezas-base.ts`). Si no hay ningún sitio al que volver, no se mueve a nadie y el registro lo dice una vez.

Más: [límites de esta primera versión](limites-de-esta-primera-version.md). Pruebas: `test/suelo.test.ts`, `test/suelo-disco.test.ts`.
