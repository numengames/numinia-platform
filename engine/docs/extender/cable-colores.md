# El cable: colores de las acciones

`features/disparadores/importancia.ts` se comparte sin DOM ni render. `familiaDe(receptor, contexto)` devuelve una clave de `FAMILIAS`; `estiloDe(receptor, contexto, idioma)` añade `color`, `icono` (nombre del catálogo) y `verbo` en español o inglés. El número es la posición desde 1, sin ordenar por color. Tras las acciones de entrada vienen las de `alSalir`, marcadas «al salir».

| Familia | Acción |
| --- | --- |
| `mision` · ámbar | `da_paso` |
| `mueve` · azul | `teletransporta`, `vuelve_a_seguro`, `abre_enlace` |
| `efectos` · verde | `explota`, `suena` |
| `decorado` · arena | `muestra`, `oculta`, `mueve` (el objeto, no la persona), `da_aspecto` y tipos futuros |
| `roto` · coral | Destino ausente de un catálogo conocido o datos inválidos de una acción conocida |

Pasa los catálogos completos que tengas en forma de opciones del editor (`objetos`, `movedores`, `sonidos`, `misiones`, `aspectos`); `idsObjetos` admite además los identificadores de objetos con nombre. Omitir un catálogo no equivale a enviarlo vacío. El libro personal no contiene todas las aventuras: el cajón no deduce de él que un paso esté roto. El diagnóstico no sustituye al lector ni cambia lo que ejecuta el servidor.

En **Construir → Cable**, la barra de la fila avisa primero de una rotura; si no la hay usa la primera familia presente en el orden de la tabla. El filtro incluye un cable si coincide **cualquiera** de sus acciones. «Rotas» cuenta cables, no acciones. Filtrar no descarta cambios sin guardar ni oculta hilos en el mundo.

En el Campo de pruebas, `colour-check` mezcla un paso y una señal de decorado; `colour-trip` lleva a otro punto, `colour-sign` muestra el cartel y `colour-lost` apunta a un cartel ausente. Los dos botones de explosión son los efectos. La fuente de los ejemplos es `tools/plantilla-qa-range-demo/entorno/disparadores.json`, copiada a la plantilla por `tools/plantilla-qa-range.mjs`.
