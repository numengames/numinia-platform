# Aviso al que habla (V13, trozo 2): alguien lee tu voz en subtítulos

Cuando una persona enciende **«Subtítulos de voz»** (Ajustes › Accesibilidad, apagado por defecto), quien le habla se entera: oye «Alguien cerca lee subtítulos de tu voz» y ve la insignia **CC** junto a su botón del micrófono. Cualquier espacio la tiene: está en la lista de funciones y no pide nada ni cuesta nada mientras nadie tenga subtítulos puestos.

## Quién hace qué
- **La página** que lee (`features/subtitulos/client.ts`, `subtitulosVoz.leo(si)`) dice solo si lee subtítulos, cuando cambia el ajuste y al entrar (el servidor manda `listo` y la página repite su ajuste; una reconexión empieza sin marca). Nunca dice quién ni a cuántos.
- **La retransmisión de voz** (`packages/instance`, `relayVoice`) ya decide quién oye a quién (tope de 8 voces, burbujas, silenciados, escenario). Al mandar una trama a alguien que lee subtítulos apunta, para quien habla, «este oyente, en este tick». Es una marca en memoria: no se guarda en disco ni se manda como nombres. `api.vozLectores(entidad)` cuenta los oyentes con subtítulos que recibieron esa voz en los últimos 2 s (`VOZ_LECTORES_TICKS` = 40).
- **El servidor** (`features/subtitulos/server.ts`) mira cada medio segundo, y solo mientras alguien lee o queda un aviso vivo, cuántos leen a cada persona (`decidirAviso`, función pura): el primer lector → evento `leen { n }` **solo a quien habla**; si dejan de leer no avisa hasta pasados 10 s (`OLVIDO_TICKS`), y entonces `dejanDeLeer` apaga la insignia. Si vuelven antes, no se repite el aviso.

## El camino accesible (regla 1)
- Evento `leen`: `announce` con texto en castellano («Alguien cerca lee subtítulos de tu voz.») y su inglés en `packages/feature/src/avisos-en.ts` («Someone nearby is reading captions of your voice.»); la página lee el que corresponde a su idioma, sonido `suave`, importancia 1: lo lee el lector de pantalla desde la región `#avisos` y lo dice la voz del motor si el ajuste «Avisos hablados» está encendido. No hace falta ningún gesto.
- La insignia **CC** lleva su texto para el lector («Alguien cerca lee subtítulos de tu voz»); el icono es solo adorno.
- Verbo `leer` (`spoken`: «decir que leo subtítulos de voz»), con `si`; los agentes lo usan igual que la página.

## Lo que no hace
- No dice **quién** lee (solo hay un número, y la página solo enciende o apaga la insignia).
- No cambia la huella de la simulación ni el formato de red: es una función más, con sus propios mensajes.
- No transcribe la voz: sin texto, quien lee ve `[habla · sin subtítulos]` (trozo 3, lo decide el propietario).

## Números (medidos con `test/subtitulos-aviso.test.ts`, 20 Hz)
Un lector a 5 m recibe a quien habla: aviso a los ~0,5 s de voz, una sola vez; a 50 m no cuenta; sin lectores no hay aviso ni estado en el servidor. Pierna de navegador con dos páginas: `tools/e2e-piernas/subtitulos-aviso.mjs`.
