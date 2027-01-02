# Sonido (S6): el catálogo de la casa, con ficheros de verdad y su texto

La pieza `sonido@1` (`features/sonido`) es el catálogo de sonidos del motor: **27 ids, 89 variantes, 178 ficheros**
(`.opus` + respaldo `.m4a`), **todo CC0 1.0** (Kenney y OpenGameArt), en `activos/sonidos/`. Antes de S6 los siete
avisos de la casa eran osciladores: pitidos sintetizados. Ahora son sonidos.

- **El servidor manda** (R-1 y D-041): nadie elige un sonido en su página. El servidor dice **qué id**, **dónde** y
  con **qué semilla**; cada página calcula con esa semilla la misma variante y la misma pizca de tono y volumen
  (`azarDe(semilla, id)`, xorshift32 con mezclador de murmur3, en `packages/render/src/audio/voces.ts`). Dos personas
  en el mismo sitio oyen **el mismo golpe de madera**, no dos distintos.
- **Cómo lo pide un mundo:** el receptor `suena` del cable (`{ "accion": "suena", "sonido": "golpe-madera" }`). Vale el
  id del catálogo o el nombre del aviso de la casa (`campana`, `exito`, `error`, `aviso`, `suave`, `paso`, `magia`,
  `completada`), que el motor traduce a su id. Un nombre que no está **no rompe nada**: el registro lo dice y el
  mundo sigue.
- **Cómo lo pide otra función del motor:** `crearSonido({ alArrancar: (suena) => … })` te da `suena(id, { donde, quien,
  volumen })`; `donde: null` = en la cabeza (sin panner), `donde: {x,y,z}` = en el mundo, y solo lo oye quien esté a
  `OYE_M`.
- **Qué eventos del servidor suenan solos** (la pieza los oye, nadie pide nada; el evento trae el sitio y suena a quien
  esté a `OYE_M` de él): `puertas.cambio` (x/z de la puerta, también al cerrarse sola), `cerradura.abierta` (x/z de la
  cerradura), `movedores.llegada` (x/z donde se para; id `maquina`), `dardos.dardo` (el lanzamiento donde está quien tira,
  el impacto en `sx`/`sz`: el sitio de la diana, porque `x`/`y` son la cara), `dados.tirada`, `pesca.fin`,
  `cogibles.cambio` y `teletransporte.llega`. Y `gestos.hecho` con el gesto `aplaudir`: el aplauso (cuatro palmadas, **obra propia** sintetizada por `tools/aplauso-sintetizar.ts`, CC0, tres variantes) suena donde está quien aplaude. Una función nueva que quiera sonar así añade `x`/`z` (campos al final: es
  aditivo) a su evento y UNA línea `api.listen` en `features/sonido/server.ts`. Si un evento llega varias veces a la pieza
  (un `emit` por cada grupo de oyentes, como en los dardos), la línea se protege de sonar dos veces. La página no los toca:
  `COMPARTIDOS` en `apps/plaza/sonidos.ts` la frena.
- **Accesibilidad (XAUR, WCAG 2.2):** cada sonido del catálogo trae su **texto** y viaja en el evento; la página lo
  lleva a la región de avisos (`anunciar`). Ningún sonido sin texto, y el aviso de la casa no se solapa con el
  fichero (`announce: "silent"`: el sonido del evento *es* el fichero).
- **El peso:** ni un `.opus` entra en el paquete de arranque. La página pide **una** tabla (`GET /sonidos.json`, media
  hora de caché, ~9 kB) con id → variantes por su sha256, bus, prioridad, cooldown y texto; los ficheros se piden
  luego a `/a/<sha256>.opus` (un año, inmutable), y solo los que hagan falta.
- **Si falta un fichero:** al arrancar, la pieza compara el catálogo con lo que hay en disco (ids repetidos, sha256
  que no cuadra, fichero que no está) y **avisa en el registro sin tirar el motor**; quien entra recibe `faltan`.
- **Rehacer el catálogo:** `node tools/sonidos-catalogo.ts --biblioteca <carpeta>` copia los lotes `nucleo` y
  `funcion` de la biblioteca verificada, recalcula el sha256 de cada fichero y reescribe `features/sonido/catalogo.json`
  y `activos/sonidos/LICENCIAS.md`. Es idempotente: si nada cambió, no toca nada.
- **Sonidos propios del mundo:** un mundo suma los suyos sin tocar el catálogo de la casa. Los ficheros van en
  `datos/activos/<sha256>.opus` (se sirven en `/a/<sha256>.opus`, bajo demanda, nunca en la página de primer dibujado) y la
  tabla en `entorno/sonidos.json` (`numinia-engine/sonidos-mundo@1`): `{ "sonidos": [{ "id", "bus", "prioridad", "cooldown_ms",
  "texto", "procedencia": { "licencia": "CC0-1.0", "autor", "fuente" }, "sha256", "bytes", "duracion_s"?, "bucle"?,
  "respaldo_sha256"? }] }` (`features/sonido/mundo.ts`). La propia pieza (`features/sonido/server.ts`) se la pasa a `crearSonido({ mundo })`, que la lee junto
  a `catalogo.json`: los ids del mundo suenan por el mismo evento `suena`, con su semilla y su texto accesible, y el cable los
  nombra igual. Reglas: solo CC0-1.0 con autor y fuente; un efecto pesa como mucho 450 kB (`limits.json` `sonido_efecto_max_bytes`,
  medido sobre el fichero real con `api.tamano`); un id que ya es de la casa no se pisa; fichero que no está, demasiado pesado o
  fila mal escrita → ese sonido no suena, se dice en el registro y el resto sigue. Sin `.m4a` de respaldo, Safari viejo usa el `.opus`.
- **La tabla evento → sonido del mundo** (`entorno/sonido-cues.json`, `numinia-engine/sonido-cues@1`; lector en
  `features/sonido/cues.ts`). Un mundo dice qué evento del servidor toca qué id del catálogo, sin escribir código:
  `{ "cues": [{ "id": "tira-3d6", "evento": "dados.tirada", "cuando": { "dados": "3d6", "oculta": false }, "sonido": "dados", "oyen": "cerca-de-quien" }] }`.
  El servidor la lee, escucha cada evento **una vez** y, cuando llega y todos los campos de `cuando` encajan (se comparan
  como texto; un valor o una lista), toca el sonido. `oyen`: `quien` (solo quien lo provocó, en la cabeza), `cerca-de-quien`
  (por defecto), `cerca-del-evento` (el x/z del evento) o `todos`. Si la tabla trae algún cue para un evento, **la fila de la
  casa de ese evento se aparta** (no suenan los dos). Un cue sin `evento` es un cue que el mundo declara y el motor aún no
  puede disparar: lleva `pendiente` (qué evento falta), se cuenta en el registro y no se pierde. Un sonido que no está en el
  catálogo se dice al arrancar y no suena. Cada línea mala se queda fuera con su ruta. Ojo: un evento que llega varias veces
  por una acción (la tirada oculta de `dados` se manda a cada oyente) suena varias veces; se filtra con `cuando`
  (`"oculta": false`). Pruebas: `test/sonido-cues.test.ts`. El Gabinete (`tabletop-rpg-room`) la usa con sus 55 cues.
