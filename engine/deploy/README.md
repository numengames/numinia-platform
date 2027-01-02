# deploy/ — montar el motor en un servidor pequeño

Un solo fichero lo instala todo: `instalar-motor.sh`. No está en git (lleva dentro la página construida): se
publica en GitHub como versión `motor-<build>` con `instalar-motor.sh` y `SHA256SUMS` adjuntos, después de pasar
`deploy-check`, con `tools/publicar-version.sh`. El [flujo de publicación](../.github/workflows/publicar-motor.yml)
consulta `--toca` al recibir cambios en `main` o en ejecución manual. No toda fusión genera una versión.
El [flujo de CI](../.github/workflows/gates.yml) es la fuente de las pruebas, no `docs/ci/`.
The release workflow checks whether a release is due. A merge or local build does not prove publication.
Publica solo desde un commit limpio que ya esté en `main`.

## Instalar desde GitHub (lo normal)

En el servidor (Ubuntu 24.04 o Debian 12, x86_64 o arm64, recién hecho), como root:

```bash
curl -fsSLO https://github.com/numengames/numinia-engine/releases/latest/download/instalar-motor.sh &&
curl -fsSLO https://github.com/numengames/numinia-engine/releases/latest/download/SHA256SUMS &&
grep -E '^[0-9a-f]{64}  instalar-motor\.sh$' SHA256SUMS | sha256sum -c - && bash instalar-motor.sh --dominio motor.ejemplo.com
```

Comprueba solo el fichero descargado: el manifiesto también enumera otros adjuntos. Si falla, detente.
Only the downloaded installer is checked. Stop on mismatch. Automatic updates are opt-in on a fresh install.

`--auto-actualizar` es opcional: deja un temporizador (`numinia-actualizar.timer`) que cada 10 minutos mira la última versión
publicada y, si es otra, la descarga, comprueba su sha256 (contra `SHA256SUMS` y contra el que da GitHub) y se
reinstala con las mismas opciones (`/opt/numinia-engine/instalacion.env`). Conserva `/var/lib/numinia-motor`
(el mundo). Si hay gente dentro espera, hasta 6 h. Si falla la comprobación de salud, intenta recuperar la
versión anterior. No presupongas que cualquier error de instalación activa esa recuperación.

El instalador da una versión por instalada cuando responde en `/health` (hasta 90 s) y sigue en pie 20 s más. Si no,
repone la anterior (programa, página, Node y unidad del servicio), la arranca y sale con error diciendo cómo seguir.
La carpeta del mundo no se toca en esa vuelta atrás.

```bash
journalctl -u numinia-actualizar                      # qué hizo cada vuelta
sudo bash /opt/numinia-engine/actualizar.sh --ahora     # una vuelta ya, aunque haya gente
sudo touch /opt/numinia-engine/PAUSA                    # en pausa (p. ej. durante una medición); rm para seguir
```

## Verificación local / Local checks

Desde la raíz de una copia de desarrollo con dependencias instaladas (`npm ci`), sin privilegios, en Linux x86_64.
Usa Node 24, Git, Bash, GNU coreutils, tar, gzip, curl, setsid y unzip. No uses un mundo existente.
Run from a disposable checkout with dependencies installed, as a regular user. Use synthetic data only.

```bash
export TMPDIR="$(mktemp -d)" && test -d "$TMPDIR" || exit 1
npm run deploy && node tools/deploy-check.mjs && node --test test/instalar-salud.test.ts
```

1. `[deploy]` genera `deploy/instalar-motor.sh`, no instala. `[deploy-check] OK` confirma extracción,
   servidor real con el Node local, entrada por WebSocket, reinicio, roles y validación del zip. No abre un navegador.
   The build creates a file only. The check runs the unpacked server on loopback with local Node, not necessarily the pinned runtime.
2. La prueba de plantilla debe acabar sin fallos. Simula servicios y motor en carpetas temporales. Instala A,
   actualiza a B, revierte al fallar el arranque y desinstala. Compara los ficheros de muestra después de cada paso.
   The template test uses stand-ins for system services and the engine. It checks update, rollback and uninstall
   against synthetic world files. Stop on any failure. Temporary files remain under `$TMPDIR`.
3. Antes de actualizar, conserva el instalador anterior y una copia privada de la carpeta completa con el motor parado.
   El zip no incluye claves ni sesiones. Revertir el programa no revierte datos. Consulta [formatos](../docs/COMPATIBILIDAD.md).
   Before updating, keep the old installer and a private offline world backup. Program rollback does not undo data changes.
   Test restoration on a separate copy before relying on it; the export omits keys and sessions.

## Destinos previstos / Target systems

Ubuntu 24.04 y Debian 12 con systemd (x86_64 o arm64) son destinos del instalador, no certificaciones.
La prueba local no comprueba una máquina limpia, Caddy, ufw, la imagen en ejecución, ARM ni Windows nativo.
The shell installer targets Linux. Neither a real host install nor container, ARM or native Windows support
is established by the local checks. Verify each target separately, including first entry, restart and restore.

En un servidor nuevo dedicado, no como parte de la prueba local:

```bash
scp deploy/instalar-motor.sh root@IP:
ssh root@IP 'bash instalar-motor.sh'                              # pruebas: http://IP/
ssh root@IP 'bash instalar-motor.sh --dominio motor.ejemplo.com'  # HTTPS automático (el DNS ya debe apuntar)
```

Qué deja montado:

| Pieza | Dónde | Notas |
|---|---|---|
| Node LTS oficial | `/opt/numinia-engine/node` | versión y sha256 fijados en `tools/build-deploy.mjs` (`NODE`) |
| Habitantes IA (P4a) | servicio `numinia-habitantes`, mismo `app/` | usuario `numinia-hab`; solo habla con `127.0.0.1:8790` (`IPAddressDeny=any`); `MemoryMax=256M`, `CPUQuota=50%`; secreto de agentes en `/opt/numinia-engine/agentes.env` (lo lee systemd); quitarlos: `systemctl stop numinia-habitantes` o instalar con `--sin-habitantes` |
| Servidor de instancia | `/opt/numinia-engine/app`, servicio `numinia-motor` | escucha solo en `127.0.0.1:8790`; usuario `numinia`; `LimitNOFILE=65536`, `MemoryMax=75%` (cámbialo con `--memoria 1G`) |
| Página | `/opt/numinia-engine/www` | la sirve Caddy |
| El mundo | `/var/lib/numinia-motor` (`MOTOR_MUNDO`) | `datos/`, `aventura/` (un mundo nuevo nace con el onboarding del Taller —Lumen, 11 misiones, un cable de muestra: `plantillas/taller`—; desde entonces es del mundo y los habitantes leen esa), `entorno/`, `sesiones/`, `mundo.json`; reinstalar o actualizar no lo toca |
| Caddy | `/etc/caddy/Caddyfile` | página + `/ws` al servidor, mismo origen; guarda el Caddyfile anterior en `Caddyfile.antes-del-motor` |
| Cortafuegos | ufw | abre el puerto de ssh que esté en uso, 22, 80, 443 (tcp y udp); `--sin-cortafuegos` para no tocarlo |

La página construida busca su servidor en el mismo sitio desde el que se cargó: `wss://<dominio>/ws` con HTTPS,
`ws://<ip>/ws` sin él, y también en `localhost` (un mundo en contenedor o con `arrancar.sh`). La página de
desarrollo (`npm run dev`) sigue usando `ws://localhost:8790`. `?server=ws://…` en la dirección solo vale
para el mismo sitio de la página, o si página y servidor están los dos en esta máquina (desarrollo y pruebas); cualquier
otro se ignora, para que un enlace no pueda llevar a otro servidor la credencial guardada.

Volver a instalar (otra versión) es ejecutar el fichero nuevo: sustituye `app/` y `www/` y reinicia.

Quitarlo de la máquina (p. ej. para pasarla a la flota, que trae su propio Caddy en Docker):
`sudo bash instalar-motor.sh --desinstalar` para y borra los servicios (`numinia-motor`, `numinia-habitantes`,
`numinia-actualizar`), para y enmascara Caddy (deja libres 80 y 443) y borra `/opt/numinia-engine`. **Deja el mundo**
en `/var/lib/numinia-motor` y no toca ssh ni el cortafuegos. Instalar otra vez desenmascara Caddy.
Desinstalar borra las opciones guardadas: un mundo que nunca llegó a guardar sus roles queda cerrado al reinstalar; para
conservarlo abierto, `--construir todos`.

Comandos útiles en el servidor:

```bash
systemctl status numinia-motor        # ¿está vivo?
journalctl -u numinia-motor -f        # cada 30 s: conectados, tick p99, kbit/s por persona
bash instalar-motor.sh --version      # qué versión lleva el fichero
curl -s localhost:8790/health         # {"ok":true,"version":…,"huella":"a4cd99ce","conectados":N}
curl -s localhost:8790/status         # {"uptime":s,"conectados":N,"commitHash":"<40 hex>","version":"<build>"} (lo lee la sala de Mundos; con aventura/ficha.json, también "nombre", "descripcion", "portada")
curl -s localhost:8790/metrics        # JSON: conectados, tick p50/p99/peor (últimos 10 s), respuesta del tick, bucle, CPU, steal, memoria, kbit/s por persona…
```

`/agentes` (gestión de agentes de fuera para el panel de numinia.com: pase de numinia.com con `manage-organization`, CORS solo para el panel (`MOTOR_PANEL_ORIGENES`, abajo; sin poner, `https://numinia.com`); 404 si el mundo no tiene `MOTOR_PASE_CLAVE`) también pasa por Caddy. `/health` y `/status` también se ven desde fuera (`https://<dominio>/health`); `/metrics` solo desde el propio
servidor. Para leerlo desde casa (8790 ya lo usa la plaza de tu PC): `ssh -L 18790:127.0.0.1:8790 root@IP`
y abrir `http://localhost:18790/metrics`; el enjambre lo lee con `--metrics http://localhost:18790/metrics`.

## El mundo en un zip: bajarlo y subirlo

`https://<dominio>/mundo` es una página con dos botones: **Descargar el mundo** (un `.zip`) y **Subir un mundo**
(sustituye el de ahora por el del zip). Pide el código de administración: en un servidor instalado lo hace el
instalador una vez y no lo enseña nunca (`sudo cat /opt/numinia-engine/admin.env`); en la flota lo da la sala de
Mundos (`ADMIN_CODE`); en tu PC está en `claves.env`, dentro de la carpeta del mundo. Quien escribe `/dueño <código>`
en el chat es dueño **con ese código**: si el código cambia, deja de serlo (vuelve a escribirlo con el nuevo).

Qué lleva el zip (`numinia-engine/mundo@2`): `mundo.json` (el motor que lo hizo — build, commit e imagen —, la fecha
y cada fichero con sus bytes y su sha256), `datos/` (lo que guardan las funciones y los modelos subidos,
`datos/activos/`), `aventura/` (las misiones y su gente: el mundo trae su aventura) y `entorno/`; y, para arrancarlo
uno mismo, `compose.yml` (la imagen exacta de ese motor), `arrancar.sh` (sin Docker: baja ese motor de su versión de
GitHub, comprueba el sha256 y lo arranca con tu Node) y `LEEME.txt`. Estos tres no son parte del mundo (al subir se
ignoran). No lleva nunca las claves (`claves.env`), quién entró (sesiones), quién subió qué (`subidas.jsonl`) ni el
motor. Los zips de ayer (`mundo@1`, solo `datos/`) se siguen leyendo. Al subir, el servidor lo comprueba entero
antes de tocar nada (zip con contraseña, enlaces, rutas con `..`, bombas de zip, ficheros que no son los que dice
`mundo.json`: rechazado con el motivo), guarda el mundo de ahora en `/var/lib/numinia-motor/datos.antes-<fecha UTC>`
(y `aventura.antes-…`, `entorno.antes-…`; los dos últimos), pone el nuevo y se reinicia (unos segundos).

Por terminal, lo mismo:

```bash
. /opt/numinia-engine/admin.env
curl -fsS -H "Authorization: Bearer $MOTOR_ADMIN" http://127.0.0.1:8790/mundo/zip -o mundo.zip     # bajar
curl -fsS -H "Authorization: Bearer $MOTOR_ADMIN" -T mundo.zip http://127.0.0.1:8790/mundo/zip     # subir
```

## La imagen: el mismo motor en un contenedor (C1)

`Dockerfile` hace la imagen **a partir del instalador** de ese commit (`deploy/instalar-motor.sh --solo-extraer`, sin
nada más del repositorio) más el Node fijado en él (versión y sha256 por arquitectura, comprobados otra vez):

```bash
npm run deploy
docker build --build-arg COMMIT=$(git rev-parse HEAD) -t ghcr.io/numengames/numinia-engine:sha-$(git rev-parse HEAD) .
```

El flujo de publicación usa `ghcr.io/numengames/numinia-engine:sha-<commit de 40>` (linux/amd64 y linux/arm64).
Escucha en `0.0.0.0:8790`: la página (`/`, la sirve el propio motor), `/ws`, `/health`,
`/status`, `/a/*`, `/mundo*`. Corre como `10001:10001`. **El mundo es la carpeta montada en `/mundo`**
(`datos/`, `aventura/`, `entorno/`, `sesiones/`, `mundo.json`; un mundo nuevo nace con el onboarding del Taller: `plantillas/taller`). Las
claves vienen del entorno: `JWT_SECRET` y `ADMIN_CODE` (el fichero de claves de la flota) o `MOTOR_SECRET` y
`MOTOR_ADMIN`; sin ellas, el motor las hace una vez en `/mundo/claves.env` (600) y el registro dice dónde están, nunca
cuáles son. Al subir un mundo por `/mundo`, lo cambia y sale con 75: `restart: on-failure` lo vuelve a arrancar.

**Pase de numinia.com (H3b).** Para que el mundo acepte el pase de numinia.com (quién es cada persona y qué puede hacer),
el entorno del contenedor lleva tres variables: `MOTOR_PASE_CLAVE` (la clave pública de
`https://numinia.com/.well-known/world-pass-key.json`: el campo `publicKey`, o el documento entero), `MOTOR_PASE_MUNDO` (el id
de este mundo en numinia.com, el `aud` de sus pases) y, opcional, `MOTOR_PASE_ORG` (la organización: si se pone, el pase tiene
que ser de ella). Dos más, opcionales, también solo con `MOTOR_PASE_CLAVE` puesta: `MOTOR_PASE_ALGORITMOS` (lista separada por
comas de `Ed25519` y `ES384`; sin poner, los dos; un nombre desconocido, una lista sin ninguno o una sin el algoritmo de la clave no arranca) y
`MOTOR_PASE_EMISOR` (el `iss` exacto de los pases, sin espacios; sin poner, `numinia.com`). Con una clave ES384 se pone el
documento entero en `MOTOR_PASE_CLAVE` (`publicKey` suelto solo vale para Ed25519). Sin `MOTOR_PASE_CLAVE` el motor funciona como siempre y el registro lo dice en una línea; con la clave rota o
sin `MOTOR_PASE_MUNDO` no arranca y dice qué arreglar. La clave es pública (no es un secreto).

**Panel con otro dominio.** Las puertas de gestión (`/agentes`, `/habitantes`, `/funciones`, `/apps`) solo responden al navegador
desde un panel abierto en `https://numinia.com`. Una instalación con dominio propio lo dice en `MOTOR_PANEL_ORIGENES`: direcciones
separadas por comas, cada una como la manda el navegador (`https://panel.ejemplo.org` o `https://panel.ejemplo.org:8443`; sin ruta
ni barra final; `http` solo con `localhost` y `127.0.0.1`). La lista **sustituye** al valor por defecto, no lo amplía: para
cambiar de dominio sin corte, o para conservar numinia.com, se escriben las dos. Vacía es como sin poner; una entrada mal escrita no
deja arrancar y el registro dice qué corregir. No da permisos: el pase (o el código de administración) se exige igual. En un
contenedor va en su entorno; en la instalación con systemd, en un añadido de la unidad (`systemctl edit`, línea
`Environment=MOTOR_PANEL_ORIGENES=…`); con el portero, en el fichero de entorno de cada mundo.

**Mundo privado.** `MOTOR_PRIVADO=si` deja entrar solo a la gente de su comunidad (pase de numinia.com con `enter-worlds`, o un
rol del mundo que lo tenga); a quien no, se le dice por qué y se le saca. Necesita el pase de arriba: sin él, o con otro valor que
`si`/`no`, no arranca. Se cambia arrancando otra vez con el valor nuevo (`docs/extender/mundo-privado.md`).

```bash
docker run -d -p 8790:8790 -v /srv/mundos/m1:/mundo --env-file claves.env ghcr.io/numengames/numinia-engine:sha-<commit>
```

La carpeta tiene que ser de `10001` (`chown 10001:10001`), o arrancar con `--user 0:0`: entonces el motor toma el
usuario dueño de la carpeta y deja de ser root al momento (con podman o docker sin root, «root» ya eres tú; un root de
verdad con una carpeta de root no arranca). Es lo que hace el `compose.yml` del zip.

**Detrás de un proxy o con un dominio**, dos variables que la imagen no puede adivinar (van en `claves.env` o con `-e`):

- `MOTOR_PROXY_CONFIABLE=si`: el proxy está en otra máquina u otro contenedor y todo el mundo entra por él. Sin ella, todos los
  visitantes cuentan como una sola dirección (20 conexiones para todos) y el registro avisa una vez con `[proxy]`. No la pongas si
  el puerto del motor también se alcanza sin pasar por el proxy: cualquiera podría inventarse su dirección.
- `MOTOR_DOMINIO=mundo.ejemplo.com`: el nombre público del mundo (varios, separados por comas). Sin ella, un agente de fuera solo
  entra por `localhost` o `127.0.0.1`; por cualquier otro nombre su billete se rechaza y el registro dice que falta esta variable.

Sus propias herramientas, para que una máquina no tenga que saber las reglas del zip (salen 0 si bien; si no, 1 y una
línea con el motivo):

```bash
docker run --rm --network none -v /srv/mundos/m1:/mundo:ro <imagen> copia > mundo.zip      # también en marcha: lo guardado (≤ 1 s)
docker run --rm --network none -i <imagen> comprobar < mundo.zip                           # ¿es un mundo que este motor lee?
docker run --rm --network none -i -v /srv/mundos/m2:/mundo <imagen> importar < mundo.zip   # solo en una carpeta VACÍA
```

Sin contenedor, lo mismo: `node packages/server/src/entrada.ts copia|comprobar|importar` con `MOTOR_MUNDO=<carpeta>`.

## Ver cómo entra cada jugador (T1)

Cada sesión de un navegador se guarda en `/var/lib/numinia-motor/sesiones/sesiones-<día UTC>.jsonl` (14 días,
sin IP). Desde el servidor:

```
curl -s localhost:8790/sesiones                     # quién está dentro ahora y su último pulso (JSON)
cd /opt/numinia-engine/app && MOTOR_MUNDO=/var/lib/numinia-motor ../node/bin/node packages/server/src/sesiones-ver.ts
```

Desde casa, por el túnel (`ssh -L 18790:localhost:8790 …`): `npm run sesiones -- --url http://localhost:18790`.

## Lo que guardan las funciones (S4)

`/var/lib/numinia-motor/datos/<función>.json` + `.jsonl` (texto). Para una copia de seguridad basta copiar esa
carpeta; para empezar de cero, parar el servicio y vaciarla.

## Quién recibió una recompensa (U14 (6))

Cada recompensa de misión concedida a un jugador con identidad queda apuntada una vez en `datos/misiones.*`. En CSV
(`jugador,nombre,mision,recompensas,instante,estado`), con el servicio en marcha:

```
cd /opt/numinia-engine/app && ../node/bin/node packages/server/src/concesiones.ts /var/lib/numinia-motor > concesiones.csv
docker exec <contenedor> /opt/numinia-engine/node/bin/node packages/server/src/concesiones.ts /mundo vuelo-del-maestro > concesiones.csv
```

## Construir en el mundo (H1)

Un mundo nuevo (instalado o en la imagen) nace **cerrado a construir**: los visitantes solo juegan, no colocan ni suben
nada, y los habitantes IA tampoco construyen. Quien lo instala se hace dueño (`/dueño <código>`) y construye; para abrirlo
a todos: `--construir todos` en el instalador, `-e MOTOR_CONSTRUIR=todos` en el contenedor, o `/construir todos` en el chat.
El registro de arranque dice «@todos construye» o «@todos no construye».
Actualizar el motor no cambia un mundo que ya existe: sus roles guardados mandan, y el instalador conserva la opción que
tenía guardada.
La opción solo siembra el mundo la primera vez; desde entonces lo dicen sus roles, que viven en su carpeta y viajan en su zip
(`datos/roles`), y lo cambia un dueño en el chat: `/construir nadie` o `/construir todos` (igual `/voz no` | `/voz sí` para
los micrófonos, que `MOTOR_VOZ=no` solo siembra). Volver a instalar con otro `--construir` ya no cambia un mundo hecho. Lo construido se guarda en `datos/objetos.json` + `.jsonl`. Los modelos que
se pueden colocar son los de la biblioteca de la casa (`app/activos/`, CC0), servidos en `/a/<sha256>.glb`.

**Los habitantes IA dentro del contenedor (E1).** Los habitantes de un mundo (`aventura/habitantes/*.json`) los mueve un
proceso aparte (`packages/agent`). En una instalación con systemd es su propia unidad (`numinia-habitantes`); en la imagen,
**el propio motor lo arranca** como proceso hijo cuando el mundo tiene al menos un habitante válido, hablando con el
servidor por `127.0.0.1` y leyendo la aventura del mundo (`/mundo/aventura`). Sin habitantes no hay proceso hijo: cuesta
una lectura de carpeta cada 2 s. Qué hace, en una línea cada cosa:

- **Cuándo.** Solo si el motor arranca por `entrada.ts` (la imagen, `arrancar.sh`, el `compose.yml` del zip). Una instalación
  con systemd arranca `main.ts` y su unidad aparte, y el instalador pone además `MOTOR_HABITANTES=no` en la unidad del motor:
  nunca hay dos copias. `MOTOR_HABITANTES=no` en el entorno del contenedor los apaga (también con `AVENTURA_DIR=` vacío).
- **Cómo entran.** Cada habitante firma su billete con `MOTOR_AGENTES_SECRET` y el servidor lo comprueba con el mismo. Nadie
  escribe nada: si el entorno no trae uno (16 caracteres o más), el motor hace uno al azar al arrancar, solo en memoria, y se lo
  da al servidor y al hijo; no va a un fichero, al zip ni al registro. Si la flota pone el suyo, se usa ese.
- **Qué ve el hijo.** Un entorno corto: `PATH`, idioma, `NODE_ENV`, `CEREBRO_*`, `ANTHROPIC_API_KEY` y los ficheros de
  certificados. **No** las claves del mundo (`JWT_SECRET`, `MOTOR_SECRET`, `ADMIN_CODE`, `MOTOR_ADMIN`, el pase): como en la
  unidad de systemd, puede hacer identidades de IA y nunca de invitado ni el código de administración.
- **El cerebro.** Si el contenedor trae `CEREBRO_CLAVE` (y, si quiere, `CEREBRO_MODELO`, `CEREBRO_DIA_MAX`) en su fichero de
  entorno, los habitantes con `escalon` 2 o 4 piensan con Claude; sin clave contestan con su guion, como siempre. En la flota:
  la línea va en `/srv/fleet/env/<mundo>.env`.
- **Si se cae.** Vuelve a arrancar a los 5 s (10, 20, 40 y 60 s si sigue cayéndose joven; tras un minuto vivo, otra vez 5 s). Si
  el servidor para (SIGTERM, SIGINT, salida 75 al subir un zip, un fallo), el hijo para con él.
- **Altas y bajas.** El panel de numinia.com (`POST`/`DELETE /habitantes`) o la orden de chat escriben el fichero y el servidor
  lo vuelve a leer; el hijo lee `habitantes/` solo al arrancar, así que el motor mira la carpeta cada 2 s y lo reinicia si algo
  cambia (el primero que se añade lo arranca; al quitar el último, se para). El aviso de siempre al servidor
  (`systemctl restart numinia-habitantes`) no existe en un contenedor y se apaga (`MOTOR_HABITANTES_SIN_RECARGA=1`).
  Un fichero nuevo copiado a mano **no** lo conoce el servidor hasta que se reinicia (la lista de quién puede entrar la lee al
  arrancar y tras cada alta por el panel).
- **Peso.** Corre con `nice` 10 y el montón de Node limitado a 192 MB (medido: ~150 MB de memoria con los 15 del mundo TRG26).

## El cerebro de los habitantes IA (P5a)

Lía (y cualquier habitante con `escalon` 2 o 4) contesta con Claude cuando la llamas por su nombre y, si el mundo
deja construir, pone, mueve, escala y borra objetos. Hace falta la clave de Anthropic, una vez:

```bash
sudo bash instalar-motor.sh --clave-ia          # la pide sin mostrarla, la comprueba y elige modelo (sonnet si hay)
sudo bash instalar-motor.sh --modelo-ia claude-haiku-4-5   # cambiar de modelo · --quitar-clave-ia para quitarla
journalctl -u numinia-habitantes -f              # cada respuesta: modelo, tokens, acciones
```

La clave queda en `/opt/numinia-engine/cerebro.env` (0640, solo el servicio de habitantes; el motor no la lee) y
ese servicio solo puede hablar con el motor de la máquina y con Anthropic (`IPAddressAllow`). Topes: 300 llamadas al
día entre todos (`CEREBRO_DIA_MAX` en ese fichero), 6 por minuto por habitante, 3 por minuto por persona. Sin clave,
pasado un tope o con el proveedor caído, contestan con su guion. El mundo puede decir más en el fichero de cada
habitante (`aventura/habitantes/<id>.json`, viaja en el zip): `"cerebro": { "persona": …, "modelo": "claude-haiku-4-5",
"tope": 100 }` = ese habitante piensa con ese modelo (si no, el de la instalación) y hace como mucho 100 llamadas al día
(UTC), además de los topes de arriba. La clave nunca va ahí: el fichero que lleve algo con pinta de clave no se carga.

## Subir tus modelos (H9)

Con el mundo abierto a construir, quien construye arrastra un `.glb` desde su ordenador al mundo (o usa «Subir
modelo…» en el panel de construir) y aparece donde lo suelta, para todos. Se guarda por su sha256 en
`/var/lib/numinia-motor/datos/activos/` (lo crea el servidor; `ACTIVOS_DIR` en la unidad de systemd) y quién subió
qué y cuándo, en `datos/activos/subidas.jsonl` (no se sirve nunca). Topes: 12 MB por `.glb` y 1 GB entre todas las
subidas (`limits.json`, `upload_*`). La copia de seguridad de `datos/` ya lo incluye.

## Medir los límites

Todo está explicado en [`docs/MEDIDAS.md`](../docs/MEDIDAS.md). Lo mínimo:

```bash
# 1) en la máquina nueva, antes de nada (15 s, sin red): cuánto rinde UN núcleo
cd /opt/numinia-engine/app && /opt/numinia-engine/node/bin/node packages/server/src/bench.ts

# 2) desde tu PC, con el túnel abierto (ssh -N -L 18790:127.0.0.1:8790 usuario@IP): la escalera
tools/swarm.sh --url wss://motor.ejemplo.com/ws --metrics http://localhost:18790/metrics --pasos 100,300,600,1000 --etiqueta vps1

# 3) remojo (memoria, 30 min) y tormenta (todos entran a la vez)
tools/swarm.sh --url … --metrics … --n 500 --remojo 30
tools/swarm.sh --url … --metrics … --n 500 --tormenta 3 --retener 10
```

Cada orden escribe un informe (`informes/*.json` y `.md`) con el límite medido, el steal y si la medida es de fiar.
Robots y servidor en la misma máquina (`--en-servidor`) compiten por la CPU: el número bueno es el remoto.
`GET /metrics.prom` (solo desde la propia máquina) da lo mismo en formato Prometheus.

Para distinguir la prueba local de la instalación real, consulta «Destinos previstos / Target systems» arriba.
