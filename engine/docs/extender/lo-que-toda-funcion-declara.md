# Lo que toda función declara (accesibilidad, V1: si falta, la función no se carga)

La accesibilidad va en la declaración, no aparte. `defineFeature` rechaza la función (y el error dice qué
falta) si:
- un **intento** no tiene `spoken`: el verbo como lo diría una persona («saludar», «abrir la puerta»);
- un **evento** no tiene `announce`: lo que alguien **oye y lee** cuando pasa —
  `announce: { text: "Gesto: {gesto}", sound: "suave", importance: 1, who: "quien" }` — o `announce: "silent"`
  si no se ve ni se oye nada. `{campo}` mete el valor de un campo; `sound` es uno de los del motor
  (`SOUNDS`: suave, aviso, exito, error, paso, campana, magia); `importance` 0 ambiente, 1 normal, 2 importante,
  3 seguridad; `at: ["x", "z"]` (dónde, en metros) o `who: "quien"` (sobre qué persona);
- algo que se **pone en el mundo** (`state.set(…, { at })`) no tiene ficha: `state.card` con `role`
  (`ROLES`: persona, puerta, boton, cartel, objeto, lugar, salida, criatura, punto, pantalla, asiento), `name`
  («Puerta {key}»), y si hace falta `description`, `importance`, `actions` (sus intentos) y `at`.

Lo que se anuncia llega a la página por `view.announce` (la plaza lo pone en una región `aria-live`, que leen
NVDA, VoiceOver y TalkBack; la voz propia del motor es V3) y queda en `features.announcements`; las fichas,
en `features.cards()`. Un agente de IA lee lo mismo en el catálogo. Ejemplos: `features/gestos` (anuncio con
`who`) y `features/despertar` (anuncio con `at`). Razones y fuentes: `docs/SABER.md` §3.6.

## La entrada: cómo llega una persona a la función (MIS-293)

Cada `features/<id>/feature.ts` declara además `entrada: { via, donde? }`, leída del código (los menús, el panel Construir, los
ficheros del mundo), no supuesta: `interruptor` (interruptor vivo en la ventana Funcionalidades, o en Entorno los de naturaleza y espacio base), `menu` (botón o tecla de un menú que ve
la persona), `construir` (panel Construir o ventana Entorno, para quien puede construir), `fichero` (solo editando los ficheros del mundo) o `ninguna` (hecha, sin camino:
sin `donde`). `donde` nombra el menú, el panel o el fichero (1-80 caracteres). `defineFeature` rechaza un valor mal escrito y
`test/funciones-motor.test.ts` falla si algún `feature.ts` no la declara, si `donde` nombra un rótulo que la página no tiene (se escribe en inglés, tal como sale)
o si la tecla entre paréntesis no es la de esa acción. Cada release publica la lista en `funciones-motor.json`
(`docs/VERSIONES.md`; se escribe a mano con `node tools/funciones-motor.ts [fichero]`). Al cablear una función que era `fichero` o
`ninguna`, cambia su `entrada` en el mismo PR.
