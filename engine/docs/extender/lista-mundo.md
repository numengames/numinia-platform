# Lista del mundo

Una colección, una ventana. `apps/plaza/lista-mundo.ts` monta el marco, la barra y el cuerpo desplazable. La colección aporta datos, etiquetas y acciones; no hace una segunda búsqueda ni su propia ventana. Importa la pieza desde un módulo de apertura diferida (incluye el CSS). Para pruebas sin navegador importa solo `lista-mundo-estado.ts`.

## Contrato

```ts
type VistaLista = "lista" | "cuadricula";
type Grupo<T> = { nombre: string; valores(t: T): string | readonly string[] };
type Orden<T> = {
  nombre: string; inverso?: string; columna?: string; comparar(a: T, b: T): number;
};
type Criterios<T> = {
  grupos?: readonly Grupo<T>[];
  tuyas?(t: T): boolean;
  resumen?(visibles: readonly T[]): string;
  texto(t: T): string;
  ordenes: readonly [Orden<T>, ...Orden<T>[]];
};
type Coleccion<T> = Criterios<T> & {
  id: string; titulo(): string; vistaInicial: VistaLista;
  elementos(): readonly T[]; clave(t: T): string;
  tarjeta(t: T, vista: VistaLista): HTMLElement; elegir(t: T): void;
  columnas?: readonly number[];
  sesion?(): boolean;
  crear?: { nombre(): string; permitido(): boolean; ejecutar(): void };
  suscribir?(repintar: () => void): () => void;
};
```

`crearListaMundo(coleccion)` registra una sola vez `lista-${id}` en la pila de ventanas. Devuelve `{ abrir, cerrar, abierta, repintar, ventana }`; los cuatro primeros son funciones sin argumentos, `abierta()` devuelve un booleano y `ventana` es el diálogo. Conserva la instancia al cambiar de pestaña del libro. Conecta el botón, la tecla o el verbo existente a la misma `abrir`; no registres un atajo global por cada apertura.

```ts
import { crearListaMundo } from "./lista-mundo.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

function montar(boton: HTMLButtonElement, leer: () => readonly string[], usar: (s: string) => void) {
  const lista = crearListaMundo<string>({
    id: "herramientas", titulo: () => tx("Tools", "Herramientas"), vistaInicial: "cuadricula",
    elementos: leer, clave: s => s, texto: s => s,
    ordenes: [{ nombre: "A–Z", inverso: "Z–A", comparar: (a, b) => a.localeCompare(b) }],
    tarjeta(s, vista) {
      const b = document.createElement("button");
      b.textContent = vista === "lista" ? s : `◇ ${s}`;
      return b;
    },
    elegir(s) { lista.cerrar(); usar(s); },
  });
  boton.setAttribute("aria-haspopup", "dialog");
  boton.onclick = lista.abrir;
  return lista;
}
```

- `clave` es única y estable; sirve para conservar el foco al refrescar. `texto` reúne las palabras buscables. Deben coincidir todas, en cualquier orden, sin distinguir acentos ni mayúsculas. Cada grupo da uno o varios valores por fila; se elige uno por grupo y los grupos se intersectan. El móvil confirma con «Ver resultados». `resumen` añade texto al recuento, por ejemplo «Misión 3».
- El primer orden es el inicial. `columnas` contiene índices de `ordenes` en el orden de las celdas, no en el del menú. El encabezado usa `columna` o `nombre`. Un segundo toque invierte. Usa getters con `tx` para rótulos dependientes del idioma; al cambiar de idioma se descartan filtros con valores traducidos.
- `tarjeta` devuelve un **botón nuevo** con nombre hablado, o un contenedor nuevo con un `button[data-elegir]` principal y controles hermanos. Nunca anides botones. Usa `textContent` para nombres del mundo. En lista, las tres celdas se alinean con los títulos; en cuadrícula usa `lm-imagen` para el dibujo y `lm-pie` para la acción. `elegir` decide si cerrar: si viaja, cierra; si edita, puede dejar la lista abierta.
- «Todas | Tuyas» requiere `tuyas` y `sesion()` verdadera. «+» requiere `crear` y `permitido()` verdadero; el servidor sigue comprobando permisos. La voz depende del reconocedor disponible y no envía la consulta al asistente. El robot llama a la primera IA a la que el mundo permite llamar; sin ella no aparece.
- `/` enfoca la búsqueda; flechas entre resultados, Intro elige, Escape cierra la ventana de delante. La pila anuncia la apertura; los cambios de consulta anuncian un recuento tras 400 ms de pausa. En escritorio arrastra el título, doble clic para restablecer, chincheta para fijar al borde más cercano. El asa de puntos distingue el arrastre de **Pantalla completa**: en PC se amplía entre las barras del HUD y en móvil hasta arriba. Al salir conserva el sitio y el anclaje. Solo se guarda la posición, nunca la vista.
- `elementos()` se lee al abrir y al notificar un cambio, no por fotograma. `suscribir` devuelve la baja, **no llama de entrada** y solo avisa si los datos, permisos o sesión cambian. Cerrar elimina las escuchas de datos, idioma, teclado y dictado y cancela el aviso pendiente. No añadas relojes por colección.

## Aventuras: catálogo del servidor

Desde misiones v16 el servidor publica, solo a cada jugador y tras cada libro, el catálogo de aventuras que puede coger ahora (eventos `catalogo` y `catalogoFila`: id, título, número de pasos y la primera persona que la da; sin datos de personas ni de progreso). No incluye las que ya tiene, las hechas no repetibles, las que piden otra antes, las de `pistas: false` ni las que nadie da. `crearCliente().misiones.catalogo()` lo lee; `portadas(vista, guias, dialogo, catalogo)` pone una fila por aventura de cada guía visible con su título y su duración reales (1 o 2 pasos, 3 o más), así que el filtro por duración funciona antes de hablar con nadie. Una guía sin filas en el catálogo (servidor antiguo o diálogo sin `dar_mision`) conserva la entrada por guía y la duración «Por consultar». El diálogo abierto aporta la vista previa y el libro recoge las aventuras aceptadas.

## Sitios del mapa

M o minimapa → **Sitios del mapa**. `mapa-sitios.ts` toma solo `mapa.puntos` de la ficha, no las marcas dinámicas. Zona: sur si `z > 0`, norte en otro caso. Distancia en metros redondeados desde la posición actual; los grupos separan hasta 40 m y más de 40 m. Elegir centra el mapa y marca sin quitar un destino ya seleccionado. «Ir» y «Ir de golpe» siguen en el detalle según capacidades. La búsqueda de otras marcas conserva personas y objetos de la sesión, incluidas capas ocultas.

En el Campo, el guía en (23, 4) ofrece `listas-sitios`: GAFAS por texto, PESCA por Sur y Cuadrícula, CONSOLA tras mover y fijar. Las tres llegadas las verifica el servidor. El juez de mecanismos recoge la valoración visual.
