# Lectura (v1): un libro o atril de varias páginas, con «leído» para el cable

**Ficha**
- **Qué es:** una pieza genérica de lectura por páginas (un libro, un atril, un tablón, un manual). «E» junto a ella abre un lector con título,
  «Página 2 de 4», Anterior / Siguiente. Llegar a la **última página** = leído (no hay tiempo mínimo por página: un lector de pantalla
  o una persona lenta nunca se queda bloqueada). No se saltan páginas. El progreso es de cada persona y sobrevive al reinicio del
  servidor. Solo texto en v1.
- **Cómo la enciende un mundo:** el fichero `entorno/lecturas.json` (`numinia-engine/lecturas@1`). Sin fichero está apagada y cuesta 0
  (sin estado, sin eventos, misma huella de la simulación). Además tiene interruptor «Lecturas» en Funcionalidades (quien dirige o manda):
  apagarla cierra los lectores abiertos y quita las lecturas (el fichero y el progreso se guardan).
- **Qué ve la persona:** el nombre de la lectura y «E: leer <nombre>» cerca de ella; un panel con el texto de la página (es o en,
  según el idioma de la página), «Página n de N» y los botones; al llegar a la última, «Has leído <título>». Si sale a medias
  (Esc, se aleja) y vuelve, retoma donde iba; si ya la había leído, empieza por la primera.
- **Camino accesible:** verbos hablados `leer`, `pasar de página`, `cerrar la lectura`. Anuncios: al abrir y en cada página
  («Leyendo <título>, página 1 de 4.») y al terminar («Has leído <título>.»). La ficha (card) lleva título y nº de páginas, nunca el
  texto. Teclado: `E` abre, ← / → pasan página, Esc cierra; el texto está en el DOM dentro de un `<article>` con el foco. Móvil: un panel
  a lo ancho, sin scroll horizontal; nada se crea hasta que se abre una lectura. Agente: ve la ficha y los anuncios
  de apertura/página/fin; el texto de página llega solo a quien lee (evento `pagina`).
- **Límites** (`limits.json`, state `config`): ≤ 24 lecturas por mundo, ≤ 12 páginas por lectura, ≤ 1 200 caracteres por página (≤ 1 800 bytes
  por idioma; el campo de un evento admite 512 bytes, así que la página viaja en hasta 4 trozos de 500 bytes que la página une).

## Los datos

```json
// entorno/lecturas.json
{ "schema": "numinia-engine/lecturas@1", "activa": true,
  "lecturas": [
    { "id": "book-1", "x": 5, "y": 0, "z": 0, "radio": 2.5,
      "titulo": { "es": "Libro corto", "en": "Short book" },
      "paginas": [ { "titulo": { "es": "Uno", "en": "One" }, "texto": { "es": "…", "en": "…" } } ],
      "senal": "book-read" } ] }
```

- `id`: 1–16 minúsculas, cifras o `-`. `titulo` y `texto` son un texto (igual en los dos idiomas) o `{ "es", "en" }` (el que falte lee el otro).
  El `titulo` de cada página es opcional. `radio`: desde cuánto se abre y se sigue leyendo (m, por defecto 2,5); si la persona se aleja el servidor cierra el lector.
- `senal` (opcional): el nombre que oye el cable al leerla entera.
- Una lectura con un fallo se deja fuera y el registro dice dónde: `[mundo] lecturas.json: lecturas[3].paginas[0].texto: como mucho 1200 caracteres por página (parte la página en dos)`.

## El servidor decide

- `leer {id}`: hay que estar cerca y haber aceptado las normas. Va a la página donde ibas.
- `pagina {id, n}`: solo si tienes la lectura abierta y estás cerca, y `n ≤ más lejana alcanzada + 1`. Ir atrás es libre.
- Progreso en el `store` de la pieza por persona (`m:<id>:<quienId>` página más lejana, `l:<id>:<quienId>` leído).
- Al alcanzar la última página por primera vez: evento `fin` a la persona (anuncio) y el evento **solo servidor** `leido { quien, id, evento }`, una sola vez.

## Cómo la usa el cable (y una misión)

`leido` está en `FUENTES_SENAL` (`features/disparadores/server.ts`): un disparador `tipo: "senal"` con el mismo nombre que `senal` se
dispara con la persona (`quien`) como destinataria: abrir una puerta, dar un paso de una misión (`da_paso`), una recompensa, teletransportar…

```json
{ "id": "door-opens", "nombre": "Door opens", "tipo": "senal", "senal": "book-read", "receptores": [ { "accion": "da_paso", "mision": "m1", "paso": 1 } ] }
```

## Pruebas

`test/lectura.test.ts`: formato y rutas de error · no saltar páginas · por persona · el reinicio retoma · `leido` una sola vez y el cable lo oye ·
sin tiempo mínimo · cerrar al alejarse · interruptor (quién, cierra el lector, escribe el fichero) · sin fichero huella intacta · idioma del mundo.
