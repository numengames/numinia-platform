# Compatibilidad: qué promete el motor entre versiones

Estado: **propuesta para 1.0**, no declarada. Hoy el motor está antes de 1.0.0 (`docs/VERSIONES.md`): una ruptura sube
el menor. Este documento dice qué superficies pasarían a estar bajo contrato el día que el propietario declare 1.0, con la
versión que cada una tiene **hoy**, leída del código. Desde 1.0.0, una ruptura de cualquiera de ellas sube el **mayor**
(`docs/VERSIONES.md`); un cambio aditivo sube el menor.

`test/contrato-compat.test.ts` lee las versiones reales del código y las compara con la columna «Hoy» de la tabla:
si una versión cambia sin cambiar esta tabla (o al revés), falla y dice qué fila arreglar. No hace migraciones ni
cambia ningún formato.

## Tabla del contrato

Columnas: **Hoy** (valor leído por la prueba; no lo edites a mano sin cambiar el código), **Aditivo** (compatible),
**Ruptura** (qué cuenta y qué exige), **Ante otra versión** (qué hace el motor), **Vigila** (prueba).

| Superficie | Hoy | Aditivo | Ruptura y qué exige | Ante otra versión | Vigila |
|---|---|---|---|---|---|
| `piezas` (`defineFeature` y lo que expone `api`; `packages/feature/src/index.ts:160`) | `bienes=2, burbuja=2, dardos=6, disparadores=2, entorno=2, ficha-mundo=2, gestos=2, ia=6, impulso=2, inventario=8, jetpack=3, misiones=24, movedores=2, objetos=11, pesca=6, pnj=9, web=4; resto=1` | verbo, evento o campo opcional nuevo; pieza nueva | quitar o renombrar un verbo, evento o campo, o cambiar su forma: sube `version` de la pieza (`docs/EXTENDER.md`) y, desde 1.0, el mayor del motor | el catálogo se envía al entrar; la página con otra `version` de una pieza lo avisa (`aquí versión a, en el servidor b`) y lee con la del servidor. Constante: `VERSIONES_PIEZAS` (`features/servidor.ts`) | `test/feature.test.ts`, `test/accesible.test.ts` |
| `api-piezas` (lo que un autor de piezas puede usar; `packages/feature/src/api-piezas.ts`) | `API_VERSION=1` | miembro nuevo; parámetro o campo opcional nuevo | quitar un miembro **estable** o cambiarlo de forma que una pieza deje de funcionar: sube `API_VERSION` y el mayor | la pieza que declara otra `api` no se carga y el error dice cuál hay y qué hacer; las demás siguen | `test/api-piezas.test.ts` |
| `datos-pieza` (esquema de `datos/<pieza>.json`; `store` y `state.persist`) | `numinia-engine/datos@1` | clave de `store` nueva; campo opcional nuevo en `state` | cambiar el campo de un `state` persistido o dejar de declarar `store` con datos guardados: sube `version` de la pieza y exige copia y vuelta atrás | rechazo antes de escribir. Otro `schema` o una `version` de pieza mayor que la del motor: `datos de otra versión (…): no se toca nada; actualiza el motor … o restaura la copia`. Datos anteriores que no cumplen el esquema: `datos incompatibles (a → b): vuelve a la versión anterior o haz una copia para migrar los datos`. No hay migración automática. Excepción para datos anteriores: una pieza con `state.tolerant` (hoy `objetos`) arranca, recorta al tope y conserva sin enseñar lo que no entiende | `test/actualizacion-datos.test.ts`, `test/actualizacion-retiro.test.ts`, `test/versiones-superficies.test.ts` |
| `cable` (protocolo de red) | `WIRE_FORMAT=4` | tipo de mensaje nuevo; campo nuevo al final de un mensaje de pieza (quien envía lo codifica con el catálogo del servidor y el campo que no da vale su valor por defecto) | cambiar un mensaje existente: sube `WIRE_FORMAT` y el mayor | la página compara su número con el del servidor al recibir WELCOME; si difiere no entra y pide recargar (`packages/client/src/formato-distinto.ts:9`); el servidor no valida el número de la página | `test/formato-distinto.test.ts`, `test/decodificadores-fuzz.test.ts` |
| `huella` (simulación) | `6b1ef57c` | nada: cualquier cambio de la huella es ruptura | cambiar la huella pinchada: cambia el formato de simulación, se documenta en el diario y sube el mayor | la página compara su huella con la del servidor y la muestra (`≠`); `npm run replay` rechaza una grabación de otra simulación. Constante: `HUELLA_REFERENCIA` | `test/engine.test.ts` («the reference fingerprint is pinned»), `test/versiones-superficies.test.ts`, `docs/DETERMINISM.md` |
| `zip` (copia del mundo; `packages/server/src/mundo-zip.ts`) | `numinia-engine/mundo@2; PARTES=datos,aventura,entorno,apps` | fichero nuevo dentro de una parte existente | parte nueva en `PARTES`, quitar una, o esquema nuevo: sube el esquema y el mayor | `mundo@2` y `mundo@1` se leen (`mundo-importar.ts:38`); otro esquema se rechaza antes de escribir con `mundo.json no es … (ni …)` (`mundo-importar.ts:39`); lo que ya está en disco no se toca | `test/mundo-zip.test.ts`, `test/restauracion-progreso.test.ts` |
| `mundo-json` (`mundo.json` de la carpeta; `packages/server/src/mundo-carpeta.ts:28`) | `numinia-engine/mundo@2` | campo opcional nuevo | cambiar el sentido de un campo o el esquema: sube el esquema y el mayor | un `mundo@N` posterior se rechaza antes de sembrar o escribir y dice qué hacer; sin manifiesto, ilegible o de otro nombre se reescribe como antes | `test/flota.test.ts`, `test/versiones-superficies.test.ts` |
| `limites` (`limits.json`) | `numinia-engine/limits@1; version=1` | entrada nueva; medida más precisa | quitar una entrada o cambiar la forma de una fila: sube `version` y el esquema | `tools/tamano.mjs` rechaza otro `schema` antes de leer el tope (`ESQUEMA_LIMITES`); el servidor no decide con el fichero (inferido, no probado) | `test/limits.test.ts`, `test/versiones-superficies.test.ts` |

Notas de la tabla:

- `huella`: la prueba calcula la huella con `replayFingerprint(referenceRecording(REFERENCE…))`. El número de formato de
  simulación (hoy 9) no es una constante exportada: solo está en el comentario de `test/engine.test.ts`.
- `piezas`: los números son los `version` de las piezas que arranca `features/servidor.ts`. «resto=1» cubre las demás. No se
  cuenta cuántas son: la lista está en `docs/FUNCIONES.md`, que se genera.
- «Aditivo» dice que el cambio no rompe el motor, no que el número de la pieza se quede quieto: si cambia la forma de un
  mensaje o del estado, sube su `version` (`docs/EXTENDER.md`). Así un motor anterior rechaza lo guardado por uno
  posterior en vez de usarlo sin entenderlo.
- `objetos` 9: el estado termina con el área de un sonido (`area…`), la superficie de un vídeo (`superficie…`) y el emisor
  de un sonido (`emisor…`), con los verbos `area`, `superficie` y `emisor`. `objetos` 10 añade `fuenteVideo` al final
  (vacío por defecto, sin reescritura de 9) y `vincularVideo`. `objetos` 11 añade respecto de 10 `salidaVideo` al final
  del estado y el verbo `salidaVideo`: cada pantalla vinculada a un archivo elige `auto`, `imagen`, `audio` o `ambos`
  (permiso para editarla; vincular o desvincular la devuelve a `auto`). El paso 10→11 de `PASOS` es `null`: `migrate`
  no reescribe nada y lo guardado por 10 se lee como `auto`. `web` 4: los verbos `compartir`, `tomar`,
  `ceder` y `navegar` y los eventos `control` y `relevo`; lo que guarda no cambia de forma. Lo guardado por `objetos` 8 y
  `web` 3 se lee sin reescribirlo: los campos nuevos valen «como antes». Para volver atrás hace falta la copia: en cuanto
  el motor nuevo guarda un cambio de esa pieza, el anterior rechaza sus datos al arrancar. Ante una versión futura,
  `migrate` la señala como desconocida y conserva los ficheros sin convertirlos (`test/versiones-media.test.ts`).
- La versión del paquete (`package.json`) no está en la tabla: cambia en cada entrega y la gobierna `docs/VERSIONES.md`.

## API de piezas: niveles y versión

Cada miembro de `ServerApi`, `ClientApi` y `ViewHooks` tiene un nivel en `packages/feature/src/api-piezas.ts`
(`API_PIEZAS`), con el motivo en los que no son estables.

- **estable**: se puede usar; no se quita ni cambia de forma incompatible sin subir `API_VERSION`.
- **experimental**: se puede usar sabiendo que puede cambiar en cualquier entrega (se anota en el diario).
- **interno**: para las piezas de la casa; una pieza de fuera no debe usarlo. El motor no lo impide.

`API_VERSION` sube solo cuando un miembro estable se quita o cambia y una pieza escrita para la versión anterior dejaría
de funcionar. Añadir miembros, subir uno de nivel o tocar los experimentales e internos no la sube.

Una pieza puede declarar `api: 1` en `defineFeature`. Si pide otra versión no se carga (las demás sí) y el error dice qué
hacer. Sin declararla no se comprueba nada.

## Política de actualización y vuelta atrás

Una combinación de versiones solo se declara compatible si pasa el ensayo **actualizar → arrancar → volver atrás con la
misma identidad**: se guardan datos con la versión vieja, se arranca con la nueva, y se vuelve a arrancar con la vieja
sin perder lo guardado ni cambiar quién es cada persona. Ensayos que ya lo hacen:

- `test/actualizacion-datos.test.ts`: el arranque con una pieza más nueva se rechaza antes de ejecutar su `setup`, los
  ficheros quedan byte a byte, y la versión anterior vuelve a arrancar con el mismo estado y `store` (diario y foto).
- `test/actualizacion-retiro.test.ts`: dejar de persistir una pieza no esconde el progreso guardado.
- `test/restauracion-progreso.test.ts`: copia privada → restaurar → reiniciar → volver atrás, con el progreso y la
  identidad de la persona; el permiso de restaurar se prueba concedido y denegado.
- `test/mundo-zip.test.ts`: ida y vuelta de la copia; el zip `mundo@1` se sigue leyendo; un zip que no es el mundo se
  rechaza sin dejar nada.

El motor **no migra datos automáticamente**. La única reescritura automática que existe es el índice de `bienes` (una
pasada, una vez: `features/bienes/server.ts:82`); no cambia el formato de los ficheros. Ante datos de otra versión el
motor rechaza antes de escribir y dice cómo volver atrás.
Para subir un mundo antiguo a los formatos de hoy hay una orden, sin servidor en marcha: `npm run migrate -- <mundo> <carpeta nueva>`
(`--ensayo` solo dice qué cambiaría). No toca el original; nombra lo que no sabe migrar (salida 1). Cada versión nueva de un formato
añade su paso en `PASOS` (`packages/cli/src/migrate.ts`).

El ZIP es una **copia privada de recuperación** del mundo de su dueño, no una plantilla para distribuir: puede contener
datos de personas que las piezas guardan, aunque no lleve claves ni sesiones.

## Cómo saber si un commit está listo para salir

`npm run listo` responde ocho condiciones con sí, no o «sin dato», con la prueba de cada una, y deja el informe en
`.run/listo/`. Solo cuentan los informes hechos sobre ese commit con el árbol limpio; `--correr` lanza los que falten
(`--solo` elige cuáles). Aprobar cada PR y declarar la versión estable lo decide el dueño.

## Excepción: el visor se reconoce por el nombre del navegador

`AGENTS.md` pide decidir por capacidad, nunca por nombre de navegador. Hay una excepción, `esVisor`
(`packages/client/src/aparato.ts`): solo responde si la página corre en el navegador de unas gafas autónomas. Motivo:
ninguna capacidad consultable al momento distingue unas gafas de un móvil (puntero grueso y varios toques en los dos) y
el perfil de aparato se decide antes del primer fotograma, antes de que responda `navigator.xr`. Unas gafas cuyo
navegador no esté en la lista no se reconocen como gafas. No autoriza otros usos del nombre del navegador en la página.

## Pendientes y excepciones conocidas (lo que NO cubre)

1. La prueba de la API compara el texto de cada miembro de `ServerApi`, `ClientApi` y `ViewHooks`: un cambio en un tipo
   que un miembro nombra (`Msg`, `Scope`, `PlacedObject`…) o en lo que hace sin cambiar de firma lo tiene que ver la revisión.
2. El número de formato de simulación (9) no se exporta: la versión que se vigila es la huella.
3. Un `mundo.json` ilegible o con un nombre que no es `mundo@N` se reescribe al arrancar, como antes.
4. Datos de una `version` de pieza anterior que cumplen el esquema actual se aceptan. Volver a un motor anterior después
   de que uno nuevo haya guardado con una `version` mayor exige restaurar la copia de antes de actualizar. El diario
   (`.jsonl`) no lleva `schema`, solo la `version` de la pieza.
5. El servidor no rechaza a una página de otro `WIRE_FORMAT`; es la página la que se aparta.
6. Otros esquemas con nombre (`numinia-engine/manifiesto@1`, `numinia-engine/app@1`, `numinia-engine/funciones@1`,
   `numinia-engine/ajustes-mundo@1`, `habitante@1`, `evento@1`) no están bajo este contrato todavía.
7. No hay ensayo automático que cubra a la vez todas las piezas persistentes: el ensayo de actualizar y volver atrás se
   hace con una pieza de prueba.
8. Acuses perdidos o repetidos (`features/objetos/server.ts`): la recuperación existe, pero es parcial. Cubierto: la
   apertura, renovación y cierre de un encargo a la IA llevan número (`op`), el mundo contesta a un reenvío con el mismo
   acuse (`server.ts:288-295`) y el cuerpo del agente lo casa por ese número (`packages/agent/src/obra.ts:99`); un
   `colocar` o un `duplicar` numerado que llega dos veces deja un solo objeto y repite solo el acuse, sin gastar cupo
   (`server.ts:327-331`, `test/acuse-doble.test.ts`). No cubierto, y no se promete: el mundo recuerda los últimos 16
   números por conexión y los olvida al salir (`server.ts:276`, `server.ts:325`), así que un reenvío tras reconectar o
   reiniciar se hace otra vez; un envío sin número (`op` 0) cuenta cada vez; el acuse de `colocar` y `duplicar` no lleva
   el número; `mover`, `borrar`, `deshacer` y demás verbos no se numeran, ni los que crean cosas en otras piezas
   (`colocar` de `espacios`, `poner` de `elementos`, `crearDisparador` de `disparadores`).
9. Fuera de contrato: la apariencia, los textos, el rendimiento medido y todo lo que `docs/SABER.md` marque como
   estimado.
