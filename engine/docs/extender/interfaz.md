# La interfaz: una paleta, un marco y una caja de piezas

Toda ventana de la página se hace con tres cosas. Si usas las tres, sale igual que las demás sin pensar en ello. Nadie pinta su propia fila, botón, campo, título ni hueco vacío.

| Qué | Dónde | Para qué |
|---|---|---|
| Fichas `--n-…` | `apps/plaza/tema.css`, `:root` | color, letra y medidas: tinta sobre papel |
| El marco | `marco-casa.ts` · `marco-casa.css` | la caja, la cabecera y el pie |
| Las piezas | `piezas.ts` · `libro-secciones.css` | lo que va dentro: filas, botones, ajustes, campos, huecos vacíos |

## Las fichas de color

Se leen con `var(--n-…)`. Un mundo puede cambiarlas con su `tema` (`tema-mundo.ts`); por eso nada se escribe a mano.

| Ficha | Para qué |
|---|---|
| `--n-fondo` | el papel: fondo de la página izquierda y del pie |
| `--n-sup` | blanco: la página de lectura, las tarjetas del HUD, los campos |
| `--n-elev` | gris suave: botón en reposo del HUD, hueco vacío, fila bajo el ratón |
| `--n-texto` · `--n-texto2` · `--n-texto3` | texto principal · secundario (líneas de ayuda) · rótulos en mayúsculas |
| `--n-linea` | la raya fina entre filas y bloques |
| `--n-borde` | el borde de un control (se ve sin su texto, 3:1) |
| `--n-contorno` | el borde de una pieza entera (tarjeta, ficha) |
| `--n-cubierta` | la cubierta del libro y el lomo de la tarjeta de diálogo |
| `--n-accion` · `--n-accion-h` · `--n-accion-tinta` | lo elegido y lo principal: negro, su variante al pasar el ratón y la letra blanca encima |
| `--n-grana` · `--n-grana-h` | peligro, error, micrófono abierto |
| `--n-hecho` | hecho |
| `--n-poco` · `--n-raro` · `--n-epico` · `--n-legendario` | cuán rara es una cosa; siempre junto a su palabra |
| `--n-velo` · `--n-sombra` | el velo que oscurece el mundo tras una ventana y la única sombra (un filo gris de 2 px debajo) |
| `--n-turquesa` · `--n-ambar` · `--n-verdemar` · `--n-enfasis-tinta` | foco, énfasis y etiqueta del tema de un mundo; en la casa son tinta |

El color solo aparece con significado, y nunca solo: va con su palabra o su icono.

## Las piezas (`piezas.ts`)

| Pieza | Qué es |
|---|---|
| `dosPaginas(cuerpo)` | las dos páginas: a la izquierda se elige, a la derecha se lee; cada una se desplaza sola |
| `cabeza(rótulo, título)` | lo que abre una página: rótulo pequeño (puede ir vacío) y título con serifa |
| `etiqueta` · `titulo` · `parrafo` · `nota` | texto suelto: rótulo, título, texto de leer, línea de ayuda |
| `grupo(nombre)` | abre un bloque dentro de la página: su nombre y una raya |
| `fila({ icono, nombre, sub, marca, va, actual, alPulsar })` | una fila de lista; `actual` la marca como elegida (negro, sin depender solo del color) |
| `datos([[nombre, valor]])` | nombre y valor, uno bajo otro |
| `tecla(texto)` | una tecla dibujada |
| `boton(texto, { icono, tipo, titulo, alPulsar })` | `tipo`: `primario` (uno por página), `silencioso` (texto subrayado) o `destructivo` (borde grana) |
| `botonera(...botones)` | botones juntos; se pliegan si no caben |
| `pestanas({ rótulo, opciones, elegida, alElegir })` | pocas opciones lado a lado, una elegida |
| `ajuste({ nombre, ayuda, control })` con `interruptor`, `selector`, `deslizador`, `campo` | un ajuste: su nombre y ayuda a la izquierda, su control a la derecha |
| `buscador(rótulo, alEscribir)` | la búsqueda de una lista |
| `ilustracion(...)` | el dibujo de una página, siempre a la misma altura |
| `vacio(icono, mensaje, ...más)` | «aquí no hay nada»: dice qué hacer |
| `leer(raiz)` · `volverALista(raiz, texto)` | en una pantalla estrecha, mostrar la página elegida y volver a la lista |
| `ic(nombre, px)` | un icono de la casa, oculto a los lectores de pantalla |

Los textos entran siempre como texto: los nombres que vienen del mundo (personas, objetos, lugares) no se leen nunca como HTML.

## Los marcos (`marco-casa.ts`)

Una ventana elige marco en la tabla `VENTANAS` (su id → marco). Medidas en `MARCOS`.

| Marco | Medida | Cuándo |
|---|---|---|
| `libro` | 1040 × 665 | una sección del libro: dos páginas, se elige a la izquierda y se lee a la derecha |
| `hoja` | 760 × 650 | una hoja suelta junto al libro: Mochila, Avatar, Recibos |
| `ficha` | 446 de ancho | una ficha centrada, sin pie: la persona (Personaje, Reserva) |
| `suelta` | 820 × 665 | una ventana propia fuera del libro: lectura, cerradura, actividades, combate |
| `otro` (sin apuntar) | el que ya tenía | preguntas pequeñas: solo se viste la cabecera |

La cabecera lleva «↶ · Libro / Nombre · A la barra · ✕»; el pie, las puertas a las demás secciones y «Esc». En `libro` el `.cuerpo` no tiene relleno ni desplazamiento: dentro van siempre las dos páginas. Las secciones comparten sitio: abrir una cierra la que estuviera (`familia`, en `ventanas.ts`). Una sección del libro lleva además su entrada en `indice-juego.ts` y su `acceso` en `VENTANAS`: así el índice, el pie, la barra y «A la barra» abren la misma ventana. Escape cierra la ventana de delante.

## Medidas

- Separaciones en pasos de 4: `--n-e1` … `--n-e6` = 4, 8, 12, 16, 24 y 32 px.
- Un control mide 36 px y 44 con el dedo (`--n-control`); una fila, 46 y 48 con el dedo (`--n-fila`); una casilla de la barra, 48 (`--n-casilla`). Dos controles, al menos 6 px de separación.
- Letra: título de página 33 px en serifa (`--n-serif`, sin descargar nada; 28 en pantalla estrecha); texto de leer 15; filas, botones y ajustes 14; notas 13; rótulos, líneas de ayuda y teclas 12. Nada baja de 12.
- Radios: 4 px en controles, 6 px en marcos. Un botón `primario` por página.

## Teléfono, letra grande e inglés

- **Teléfono.** Hasta 720 px de ancho las dos páginas pasan a una: la lista, y al elegir, lo elegido (`leer`), con «Volver a la lista» (`volverALista`). En un aparato móvil el marco ocupa la pantalla entera y los controles miden 44 px. No hay que escribir nada para esto; si la ventana usa las piezas, lo hace sola.
- **Letra grande.** Todo tamaño de letra se escribe `calc(Npx * var(--escala-texto, 1))`. «Tamaño del texto» va del 100 al 200 % y «Texto grande» fija al menos el 125 % (`escalaTextoEfectiva`, en `ajustes-motor.ts`). Un texto largo baja de línea (`overflow-wrap`) o acaba en «…» con su `title`; nunca se corta ni se sale de la caja.
- **Inglés.** Todo texto de pantalla es `tx("English", "Español")`. Una ventana se pinta de nuevo al cambiar de idioma: `alCambiarIdioma(pintar)`. El inglés es el texto de origen.
- **Teclado.** Cada control dice qué hace, el foco se ve y Escape cierra.

## Qué pruebas avisan si alguien se sale

| Prueba | Qué vigila |
|---|---|
| `test/paleta-pagina.test.ts` | ningún color escrito a mano en el css de la página (una ficha, o `color-mix()` de una); contrastes: el texto principal 7:1 sobre el papel y 4,5:1 el resto; borde de control 3:1; ni cristal ni desenfoque |
| `test/paleta.test.ts` | la paleta en números y en texto CSS dice el mismo color |
| `test/piezas.test.ts` | las piezas: los textos entran como texto, cada control tiene nombre; el aspecto de cada clase está en un solo fichero |
| `test/marco-casa.test.ts` | cabecera, pie y medidas de `MARCOS` |
| `test/texto-200.test.ts` | toda letra en px sigue a `--escala-texto` (salvo las excepciones listadas) |
| `test/idioma-barrido.test.ts` | ningún texto de pantalla solo en castellano |
| `test/pagina-texto-ajeno.test.ts` | un `innerHTML` nuevo que meta algo que no sea un icono o palabras nuestras |

Una ventana ajusta una pieza con UNA clase suya; sin ids y sin `!important`. Las reglas que queden sin uso se borran.

## Añadir una ventana: ejemplo mínimo

En un fichero nuevo de `apps/plaza/` (aquí `ventana-ejemplo.ts`, que no existe en el árbol). Este código está comprobado con el compilador de TypeScript contra las piezas de este árbol; un `tipo: "principal"` (que no existe) sale como error.

```ts
import { tx, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { crearDialogo } from "./paneles.ts";
import { boton, botonera, cabeza, datos, dosPaginas, fila, grupo, leer, nota, vacio, volverALista } from "./piezas.ts";

export type Cosa = { id: string; nombre: string; detalle: string };

export function montarEjemplo(abrir: HTMLButtonElement, cosas: () => readonly Cosa[], usar: (id: string) => void): void {
  let elegida = "";
  const pintar = (): void => {
    const { raiz, izq, pag } = dosPaginas(d.cuerpo); // vacía el cuerpo y construye las dos páginas
    const lista = cosas(), c = lista.find((x) => x.id === elegida);
    izq.append(...cabeza(tx("Things", "Cosas"), tx("Example", "Ejemplo")), grupo(tx("Nearby", "Cerca")));
    if (!lista.length) izq.append(vacio("magnifying-glass", tx("Nothing here yet.", "Aquí no hay nada todavía.")));
    for (const x of lista) izq.append(fila({ nombre: x.nombre, sub: x.detalle, va: true, actual: x.id === elegida, alPulsar: () => { elegida = x.id; pintar(); } }));
    if (!c) { pag.append(vacio("hand-pointing", tx("Choose one on the left.", "Elige una a la izquierda."))); return; }
    pag.append(volverALista(raiz, tx("Back to the list", "Volver a la lista")), ...cabeza("", c.nombre),
      datos([[tx("Detail", "Detalle"), c.detalle]]), nota(tx("It stays with you.", "Se queda contigo.")),
      botonera(boton(tx("Use", "Usar"), { icono: "check", tipo: "primario", alPulsar: () => usar(c.id) }), boton(tx("Close", "Cerrar"), { alPulsar: () => d.cerrar() })));
    leer(raiz); // en pantalla estrecha, enseña la página elegida
  };
  const d = crearDialogo({ id: "ejemplo", titulo: () => tx("Example", "Ejemplo"), tecla: "KeyX", boton: abrir, alAbrir: () => { elegida = ""; pintar(); } });
  alCambiarIdioma(pintar); // cada texto se construye de nuevo al cambiar de idioma
}
```

Para que sea una ventana de la casa, faltan tres cosas:

1. Apunta su id en `VENTANAS` (`marco-casa.ts`): `ejemplo: { marco: "libro" }`.
2. Si es una sección del libro, dale su entrada en `indice-juego.ts` y su `acceso` en `VENTANAS`.
3. Tecla: la de `crearDialogo` es solo la de origen; si es una acción de `teclas.ts`, pasa `accion` y la tecla en vigor (la de quien juega) gana. Elige una libre.

Después: `node tools/tipos.ts` y `node --test test/paleta-pagina.test.ts test/piezas.test.ts test/marco-casa.test.ts test/texto-200.test.ts test/idioma-barrido.test.ts`.

## Los bloques de la edición

«Editar interfaz» (Libro → Editar interfaz) deja mover los bloques de la pantalla de juego. Cada bloque es una fila de `MARCOS_PLAZA` (`packages/client/src/densidad.ts`: su `id`, su `selector`, el nivel de densidad desde el que se ve y su `caja`), y su nombre es el `nombre` de esa fila sin lo que va entre paréntesis. Estos son los que ve la persona, en castellano (inglés entre paréntesis):

| Nombre | Qué es | Se ve desde |
|---|---|---|
| Personaje (Character) | Estado, Carga y Aliento | Normal |
| Último aviso (Latest notice) | el aviso más reciente; se va a los 6 s | Mínimo |
| Acción contextual (Contextual action) | el cartel «E · …» de lo que tienes cerca | Mínimo |
| Chat (Chat) | el contenedor: lista, línea de escribir y pastilla | Mínimo |
| Micrófono (Microphone) | el botón del micrófono | Mínimo |
| Aviso de micrófono (Microphone notice) | el aviso bajo la brújula: rojo cuando el micrófono está abierto o no puede abrirse | Mínimo |
| Reloj (Clock) | la hora, bajo la brújula | Normal |
| Barra de botones (Button bar) | la fila de botones de arriba a la derecha | Normal |
| Barra de acciones (Action bar) | los huecos de abajo, en una o dos filas | Normal |
| Libro (Book) | el botón «Aventuras (J)» que abre el libro | Normal |

La misma tabla tiene más bloques: la línea de «ahora», el minimapa, los contadores, el objetivo, las habilidades y la ayuda de teclas; salen en la lista cuando están en pantalla, y un mundo puede ocultar los suyos. Para que una pieza nueva del HUD aparezca en la lista: una fila con su `nombre` en los dos idiomas, y `test/densidad.test.ts` y `test/marcos.test.ts` dicen si la caja choca con otra. La guía de niveles y cajas está en [densidad-y-marcos-de-la-interfaz.md](densidad-y-marcos-de-la-interfaz.md).

El tema de un mundo (`aventura/ficha.json`, `tema`) cambia las fichas, no las piezas: véase `aspecto.md`.
