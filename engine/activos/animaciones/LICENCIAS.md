# Animaciones de la casa (.vrma) — licencias (J1)

Todas salen de **Quaternius — Universal Animation Library (UAL1, «Standard»)**, CC0, salvo `caer.vrma` (de la segunda biblioteca, UAL2, también CC0: ver «Caer y aterrizar»), `brioso.vrma` (abajo, CC BY 4.0 con crédito) y los cinco clips hechos a mano por el motor (`aplaudir`, `sentarse-suelo`, `sentado-suelo`, `lanzar`, `voltereta`; abajo, obra propia, CC0):
- <https://quaternius.com/packs/universalanimationlibrary.html>: «License: CC0» y «Free to use in personal,
  educational and commercial projects (CC0 License)» (página leída el 2026-10-15; copia en
  `work/movimientos/raw/quaternius/ual1.html`).
- <https://quaternius.itch.io/universal-animation-library> (licencia del recurso CC0).

Original: `work/movimientos/raw/quaternius/UAL1_Standard.fbx` (24.908.124 bytes, sha256 en `conversion.json`).
Un original → dos construcciones: estos `.vrma` para este motor (`tools/vrma/convertir.mjs`) y los `.glb` para para la referencia
(`work/movimientos/conversion/`). Nunca se edita una construcción a mano: se vuelve a lanzar el conversor.

| Fichero | Clip de UAL1 | Para qué |
|---|---|---|
| `quieto.vrma` | `Idle_Loop` | de pie, respirando |
| `andar.vrma` | `Walk_Loop` | andar (paso natural 0,80 alturas de cadera por segundo) |
| `trotar.vrma` | `Jog_Fwd_Loop` | andar deprisa / trotar (5,18 alturas de cadera por segundo) |
| `correr.vrma` | `Sprint_Loop` | correr, más de 5 m/s (7,77 alturas de cadera por segundo) |
| `saltar.vrma` | `Jump_Loop` | en el aire |

### La rueda de movimientos (J7b)

Los movimientos que un jugador elige en la rueda (`features/gestos/movimientos.ts`), del mismo original y con el mismo
conversor. Se descargan uno a uno, la primera vez que alguien cerca hace ese movimiento; nunca al entrar.
Fuera a propósito (11 de los 45 clips de UAL1; `Jump_Land` entró después, como `aterrizar`: ver «Caer y aterrizar»): `A_TPose` (la pose de referencia), los ciclos que necesitan desplazarse
(`Walk_Formal_Loop`, `Crouch_Fwd_Loop`, `Swim_Fwd_Loop`, `Jump_Start`), los gemelos con desplazamiento de
raíz `Roll_RM` y `Sword_Attack_RM` (la cadera se sale de la cápsula), dos poses de un solo fotograma (`Pistol_Aim_Down`,
`Pistol_Aim_Neutral`) y dos salidas (`Sitting_Exit`, `Spell_Simple_Exit`: andar termina el movimiento al momento).

| Fichero | Clip de UAL1 | Para qué |
|---|---|---|
| `saludar.vrma` | `Idle_Loop + saludo` | saludar con la mano (UAL1 gratis no trae saludo: el cuerpo de `Idle_Loop` y el brazo derecho escrito en `tools/vrma/convertir.js`; obra derivada, también CC0) |
| `asentir.vrma` | `Idle_Loop + asentir` | decir que sí con la cabeza (UAL1 gratis no trae ninguno: el cuerpo de `Idle_Loop` y la cabeza escrita en `tools/vrma/convertir.js`; obra derivada, también CC0) |
| `negar.vrma` | `Idle_Loop + negar` | decir que no con la cabeza (ídem) |
| `pensar.vrma` | `Idle_Loop + pensar` | la mano en la barbilla (ídem) |
| `senalar.vrma` | `Idle_Loop + senalar` | señalar con el brazo derecho extendido (ídem) |
| `hablar.vrma` | `Idle_Talking_Loop` | hablar con las manos |
| `antorcha.vrma` | `Idle_Torch_Loop` | alzar una antorcha |
| `bailar.vrma` | `Dance_Loop` | bailar |
| `agachado.vrma` | `Crouch_Idle_Loop` | en cuclillas |
| `caer-muerto.vrma` | `Death01` | caer y quedarse en el suelo |
| `conducir.vrma` | `Driving_Loop` | hacer que conduce (sentado en el aire) |
| `arreglar.vrma` | `Fixing_Kneeling` | arrodillarse y arreglar algo |
| `golpe-pecho.vrma` | `Hit_Chest` | encajar un golpe en el pecho |
| `golpe-cabeza.vrma` | `Hit_Head` | un golpe en la cabeza («¡Ay!») |
| `usar.vrma` | `Interact` | tocar algo delante |
| `coger.vrma` | `PickUp_Table` | coger algo de una mesa |
| `pistola-arriba.vrma` | `Pistol_Aim_Up` | manos arriba (se queda en la última pose) |
| `pistola-guardia.vrma` | `Pistol_Idle_Loop` | apuntar con las dos manos |
| `pistola-recargar.vrma` | `Pistol_Reload` | recargar |
| `pistola-disparar.vrma` | `Pistol_Shoot` | disparar |
| `directo.vrma` | `Punch_Cross` | golpe fuerte |
| `jab.vrma` | `Punch_Jab` | golpe rápido |
| `empujar.vrma` | `Push_Loop` | empujar algo pesado |
| `rodar.vrma` | `Roll` | voltereta en el sitio |
| `sentarse.vrma` | `Sitting_Enter` | sentarse (entrada) |
| `sentado.vrma` | `Sitting_Idle_Loop` | sentado |
| `sentado-hablar.vrma` | `Sitting_Talking_Loop` | sentado hablando |
| `hechizo-preparar.vrma` | `Spell_Simple_Enter` | preparar un hechizo (entrada) |
| `hechizo-sostener.vrma` | `Spell_Simple_Idle_Loop` | sostener el hechizo |
| `hechizo-lanzar.vrma` | `Spell_Simple_Shoot` | lanzar un hechizo |
| `flotar.vrma` | `Swim_Idle_Loop` | nadar en el sitio |
| `espada-tajo.vrma` | `Sword_Attack` | golpe de espada |
| `espada-guardia.vrma` | `Sword_Idle` | espada en guardia |

Los sha256 y bytes de cada uno están en `activos/avatares/catalogo.json`; la conversión (duraciones, pasos medidos,
huesos) en `conversion.json`.

### Caer y aterrizar (ANI1)

Dos clips más, para lo que el cuerpo hace solo (`packages/render/src/avatares-auto.ts`, docs `docs/extender/animaciones-auto.md`). Mismo conversor
(`tools/vrma/convertir.mjs`, que ahora también lee el original de UAL2) y misma licencia, CC0. Se bajan la primera vez que alguien cae de verdad
(más de 0,35 s bajando); nunca al entrar. El resto de casos de ANI1 usan clips que ya estaban: `caer-muerto` (derribado), `coger` (recoger) y `flotar` (volar).

| Fichero | Clip | Para qué |
|---|---|---|
| `aterrizar.vrma` | UAL1 `Jump_Land` | el golpe al caer de bastante altura (aterrizaje duro, una vez); el aterrizaje blando sigue siendo la sentadilla de `agachado` |
| `caer.vrma` | UAL2 `NinjaJump_Idle_Loop` | caer en el aire con el cuerpo encogido (bucle) |

- **UAL2** (Universal Animation Library 2, «Standard», Quaternius): la licencia está en el propio paquete descargado,
  `License.txt` de `work/movimientos/raw/quaternius/UAL2_Standard_download.zip` (sha256 `4008ea208a604773a2b2177d965f0f5d3195498b5bf838c3f5785d68e95f2a68`):
  «CC0 1.0 Universal (CC0 1.0) Public Domain Dedication, <https://creativecommons.org/publicdomain/zero/1.0/> … Models by @Quaternius» (leído el 2026-12-11).
- **Empaquetado:** `caer.vrma` pasó por `node tools/aligerar-activos.ts` (`EXT_meshopt_compression` sin pérdida, como `andar`): `conversion.json` guarda los bytes que sacó el conversor (100.392) y
  `catalogo.json` los del fichero que se sirve (89.436). `aterrizar.vrma` no gana nada empaquetado y queda como lo saca el conversor.
- **Original de UAL1 para `aterrizar`:** `work/movimientos/raw/quaternius/UAL1_Standard_2026-06.fbx` (23.754.684 bytes, sha256 `21b32d912da3cb93426d974fb945e86f5b2e86970acd2ce89905e0fbf9f1dcc2`,
  el que hay hoy en disco; el `fbx` de `conversion.json` (24.908.124 bytes, `05b7912f…`) es el de los demás clips y ya no está en disco, así que `conversion.json` conserva ese y no repite este).
- **Original de UAL2:** `work/movimientos/raw/quaternius/UAL2_Standard.fbx` (24.778.332 bytes, sha256 `d26d0e9f4a202d473194c056045143095a605a53ba1d823ef24055be4b86851d`,
  también en `conversion.json`, `fbx2`; es el que lleva el `.zip` descargado). Sin desplazamiento de raíz (no es el gemelo `_RM`): el cuerpo se queda donde la simulación lo pone.

E3 (2026-10-18): `andar`, `quieto` y `saltar` van empaquetados con `EXT_meshopt_compression` sin pérdida
(`node tools/aligerar-activos.ts` tras `tools/vrma/convertir.mjs`; cada valor decodifica igual). `correr` y `trotar`
no ganaban y se quedan como salen del conversor. La licencia (CC0) no cambia.

### Trepar (`trepar.vrma`, de UAL2 «Standard»)

Un solo clip viene del segundo paquete de la misma autoría, **Quaternius — Universal Animation Library 2 (UAL2, «Standard»)**, CC0:
- <https://quaternius.com/packs/universalanimationlibrary2.html> («License: CC0», «Free to use in personal, educational and commercial projects (CC0 License)») y
  <https://quaternius.itch.io/universal-animation-library-2> (la versión de pago es «Source», con los `.blend`: no se usa; el clip está en el «Standard» gratuito).
- El propio paquete descargado lleva `License.txt`: «CC0 1.0 Universal (CC0 1.0) Public Domain Dedication» (leído el 2026-12-10 en la copia
  `work/movimientos/raw/quaternius/UAL2_Standard_download.zip`; el `UAL2_Standard.fbx` convertido sale de ese zip, sha256 en `conversion.json`, `fbx2`).
- Mismo conversor (`tools/vrma/convertir.mjs`, clip marcado `ual2`; `--fbx2 <UAL2_Standard.fbx>`), mismo esqueleto.

| Fichero | Clip de UAL2 | Para qué |
|---|---|---|
| `trepar.vrma` | `ClimbUp_1m` | el cuerpo trepando una cara (`features/trepar`); se carga la primera vez que alguien cerca trepa, nunca al entrar |

### Clips hechos a mano (GES2) — obra propia del motor, CC0 1.0

Ni UAL1 ni UAL2 traen un aplauso, y su «sentarse» es el de una silla (el cuerpo queda a 0,51 m del suelo): no sirve en el suelo. Estos cinco clips los escribe
`tools/vrma/hacer-a-mano.mjs` desde unas pocas poses con nombre (ángulos de las articulaciones, resueltos una vez contra el esqueleto de la casa para que las
palmas se toquen y las rodillas y los tobillos no atraviesen el suelo) y una lista de fotogramas clave; escribe el `.vrma` a mano (sin navegador ni GPU) y su
entrada en `conversion.json` (`propio`). No hay original de nadie: **no hay terceros que acreditar**, y quien lo reutilice puede hacerlo sin pedir nada (CC0 1.0).
Nunca se edita el `.vrma`: se cambian las tablas del script y se vuelve a lanzar (`test/clips-a-mano.test.ts` comprueba que los ficheros son exactamente lo que
sale de las tablas). Tras volver a lanzar `tools/vrma/convertir.mjs` (que reescribe `conversion.json` sin ellos), lanza también este script y luego
`node tools/avatares-catalogo.ts`.

| Fichero | Origen | Para qué |
|---|---|---|
| `aplaudir.vrma` | `tools/vrma/hacer-a-mano.mjs` | aplaudir: los brazos suben, cuatro palmadas, bajan (1,6 s, una vez) |
| `sentarse-suelo.vrma` | `tools/vrma/hacer-a-mano.mjs` | sentarse en el suelo: de pie, cuclillas, piernas cruzadas (1,5 s, una vez) |
| `sentado-suelo.vrma` | `tools/vrma/hacer-a-mano.mjs` | sentado en el suelo, respirando (3 s, en bucle) |
| `lanzar.vrma` | `tools/vrma/hacer-a-mano.mjs` | lanzar con el brazo derecho por encima del hombro: arma, suelta a los 0,37 s, sigue (0,73 s, una vez) |
| `voltereta.vrma` | `tools/vrma/hacer-a-mano.mjs` | la voltereta hacia delante, en el sitio (la mueve el servidor): se agacha, una vuelta entera encogido sobre la cadera, se levanta (0,9 s, una vez) |

### El andar brioso (`brioso.vrma`) — la única que no es CC0

El andar de la casa pasó de 1,6 a 2,0 m/s (formato 7 de la simulación) y el paseo de UAL1 (0,72 m/s) no lo dibuja sin que los pies patinen:
UAL1 y UAL2 no traen un andar rápido. Este sale de una captura de movimiento real.

- **Fuente:** *The 100STYLE Dataset*, Ian Mason (2022), <https://ianxmason.github.io/100style/> y <https://zenodo.org/records/8127870>.
  Licencia **CC BY 4.0** (<https://creativecommons.org/licenses/by/4.0/>): la ficha de Zenodo dice `cc-by-4.0`, y la página del conjunto pide, para uso
  creativo o comercial, citarlo de forma adecuada, «The 100STYLE Dataset - Ian Mason».
- **Crédito que hay que mantener** (aquí y en cualquier lista de créditos del producto): *The 100STYLE Dataset — Ian Mason, CC BY 4.0*.
- **Original usado:** `Rushed_FW.bvh` (andar hacia delante, estilo «Rushed»), 60 fps, esqueleto XSens de 28 huesos; fotogramas 1893–1941 (un ciclo de
  0,8 s, dos pasos). sha256 del original: `c6fd20797c3d75afd99ea9c8588ac89d722912083703ef778012d0c7e1a91758` (también en `conversion.json`, `externo`). El
  `.bvh` no está en el repositorio (≈ 2,5 MB): se baja de la página del conjunto.
- **Cambios (CC BY 4.0 los pide por escrito):** `tools/vrma/bvh-a-vrma.mjs` quita el desplazamiento del cuerpo (el ciclo anda en el sitio), cierra el bucle
  repartiendo la diferencia entre el último fotograma y el primero, lleva el esqueleto al humanoide VRM 1.0 (la captura va con la T como pose de reposo),
  baja el ciclo para que el dedo del pie más bajo toque el suelo y remuestrea a 30 fps. Los dedos de la mano no vienen en la captura: llevan la mano relajada
  de `andar.vrma`. Obra derivada, también CC BY 4.0.
- **Rechazadas por la licencia** (mirado el 2026-12-05): LAFAN1 (CC BY-NC-ND 4.0: no comercial y sin derivadas). Sin mirar a fondo y no usadas: ACCAD
  (CC BY 3.0, exige crédito igual) y CMU (sus términos no son CC0/CC BY).

| Fichero | Clip | Para qué |
|---|---|---|
| `brioso.vrma` | `Rushed_FW` (100STYLE), 1893–1941 | andar a paso vivo, 2,0 m/s (paso natural 1,87 alturas de cadera por segundo) |
