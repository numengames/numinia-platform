# Guardar lo que tiene que sobrevivir a un reinicio (S4)

- `state: { …, persist: true }` — el estado compartido se guarda y vuelve al arrancar (antes de que entre
  nadie), comprobado contra el esquema de hoy.
- `store: { describe: "…", personas: false }` (o las claves de cada persona: `datos-de-una-persona.md`) — da `api.store.get/set/delete/keys`: datos solo del servidor, nunca van a las
  páginas (inventarios, quién reclamó qué y cuándo). JSON de hasta 4.096 bytes por clave, 10.000 claves.
- Se escribe en `DATOS_DIR/<id>.json` + `<id>.jsonl` (en casa `.run/datos/`; instalado
  `/var/lib/numinia-motor/datos/`). Un apagón pierde como mucho el último segundo.
- Si cambias la forma del estado, sube `version`: lo guardado que ya no cumpla el esquema NO se descarta: el arranque se rechaza
  antes de tocar nada y el mensaje dice cómo volver atrás o migrar una copia (ver «Copia del mundo y restauración»). Ejemplo: `features/despertar` (almacén con la última vez y cuántas veces).
- Leer lo guardado sin el servidor (herramientas de solo lectura): `leerFoto` y `repetirDiario` (`datos.ts`) pliegan una
  foto y su diario como al arrancar, y `leerFuncion` (`mundo-exportar.ts`) los toma del mismo momento con el servidor en marcha.
  Así lee `npm run concesiones` (`packages/server/src/concesiones.ts`) las recompensas concedidas (U14 (6)).

## Copia del mundo y restauración
- El zip del mundo (`mundo-zip.ts`) es una copia PRIVADA de recuperación: lleva el estado de las piezas y puede llevar datos de personas; excluye claves y sesiones. No es una plantilla para compartir.
- Al subir un zip, además de la estructura, el servidor pasa los mismos `preparar` del arranque sobre el `datos/` extraído (sin escribir en él). Si las piezas activas no aceptan los datos, responde 422 con la ruta y las versiones antes de apagar o intercambiar nada: el mundo vivo queda intacto, sin reinicio y sin crear `datos.antes-*`.
- No hay migración automática: para pasar datos a una versión incompatible, vuelve a la versión anterior o migra una copia.
- Una foto (`<pieza>.json`) o un diario (`.jsonl`) ilegible detiene el arranque sin tocar nada y el mensaje nombra el fichero y la causa; antes se apartaba como `.roto-<ts>` y el arranque seguía.
