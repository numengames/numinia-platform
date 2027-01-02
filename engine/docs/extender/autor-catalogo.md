# Catálogo del editor de diseño de PC

`apps/plaza/autor-catalogo.ts` dice qué componentes 2D de la página puede colocar el editor de diseño. Solo lee el DOM: no
monta nada, no cambia atributos, no añade listeners y no da permisos. Se consulta al abrir el editor, nunca por fotograma.

## Lo que devuelve

`catalogo(): Pieza[]`, sin argumentos. Cada pieza lleva:

| Campo | Qué es |
|---|---|
| `id` | Estable: lo guardan los borradores. `hud.*` en los marcos; en lo demás, el id del DOM, o `<ventana>.<parte>` si la parte no tiene |
| `nombre`, `grupo`, `descripcion` | En el idioma activo. Salen de tablas fijas, nunca del DOM, donde una etiqueta puede llevar el nombre de una persona |
| `nodo` | El elemento real |
| `funcion` | `true` solo en un `<button>` real que hace lo mismo esté donde esté |
| `disponible` | Solo en botones: `false` si está desactivado o si la barra lo oculta a esta persona, aparato o mundo |

Una pieza por nodo y por id. Manda este orden: marcos de `MARCOS_PLAZA`, tabla base, declaraciones, huecos de la barra de
acciones (`barra-huecos.<fila>.<hueco>`, desde 0) y, al final, lo que nadie declaró.

`disponible` describe el botón, no el permiso: el servidor puede rechazar la acción de un botón disponible.

## Declarar un componente nuevo

Una fila en `autor-catalogo-datos.ts` o, si la pieza se carga aparte, una llamada en su propio módulo:

```ts
import { declararPiezas } from "./autor-catalogo-registro.ts";

const r = declararPiezas([{ id: "brujula", en: "Compass", es: "Brújula", grupo: ["Map and clock", "Mapa y reloj"] }]);
if (!r.ok) console.error(r.errores); // cada error trae su ruta; o entran todas o ninguna
// r.quitar() las retira al desmontar
```

- Sin `selector` se busca `#<id>`. Con él cuenta el primer elemento que coincida.
- `hud.` y `barra-pc-` están reservados. Un marco nuevo va en `MARCOS_PLAZA` y entra solo.
- El id no se cambia nunca: un borrador guardado dejaría de encontrarlo.
- Se importa el registro, no `autor-catalogo.ts`: el registro no arrastra nada más.

### Cuándo lleva `funcion: true`

Solo si el botón no depende de un objetivo, de una ventana abierta ni de lo que el jugador haya puesto en un hueco. Por eso no
la llevan `hud.accion` (depende de lo que hay delante), los huecos de la barra (son sitios), «Recoger» de la pesca, las
pestañas del libro ni las herramientas de construir.

## Dejar un componente fuera

Con motivo técnico de ese componente, en `EXCEPCIONES_BASE` o con `exceptuarPieza({ id, motivo })` (mínimo 20 caracteres):

| Por qué | Cuáles |
|---|---|
| Es el propio editor | `autor-pc`, `editar-ui`, `editar-etiquetas`, `editar-silueta` |
| Solo existe antes de entrar | `carga`, `hud`, `condiciones-espera`, `elegir-avatar-entrar` |
| Aviso que sustituye al mundo | `formato-distinto`, `mundo-lleno` |
| Ocupa toda la pantalla por definición | `fundido`, `soltar`, `pantalla-completa` |
| No tiene caja visible | `avisos`, `avisos-urgentes`, `gemelos-mundo`, `hueco-fichero`, `subir-fichero` |
| Se ancla a otro botón al momento | `flecha-guia` |
| No es de PC | `joy`, `hoja-msg`, `nombres-ver`, `rueda-boton`, `ar-elegir`, `xr-reanudar` |

El motivo completo de cada una está en `autor-catalogo-datos.ts`.

## Comprobar que no falta nada

`auditarCatalogo()` devuelve `sinDeclarar` (está en la página y nadie lo declaró) y `sinMontar` (declarado, pero su mecánica no
se ha cargado). Mira los hijos directos de `body` y los botones de la barra superior, de Cámara y de Menú: una parte nueva dentro
de una ventana hay que declararla a mano. Lo no declarado que tenga un id válido sale también en el catálogo, en el grupo «Sin
declarar» y sin función.

## Límites

- Solo aparece lo que está montado. Abrir una ventana puede añadir piezas, así que el editor debe volver a pedir el catálogo y no
  tratar como inválido un id declarado que aún no está en la página.
- El id guarda el sitio del componente; el estado que lo muestra (chat, combate, pesca) lo decide el plano del editor.
- Los marcadores dibujados dentro del mundo 3D no son elementos de la página y no entran.
