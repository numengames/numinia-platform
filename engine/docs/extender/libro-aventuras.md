# Aventuras del viajero

Libro (J) → Aventuras → **Buscar aventuras** abre la [lista del mundo](lista-mundo.md) en Cuadrícula, con las aventuras en curso primero. `/` enfoca la búsqueda; flechas e Intro eligen. Se busca también en los pasos, lugares visibles y premios. En Lista se ordena por nombre, pasos o estado. «Tuyas» incluye las hechas. Duración distingue 1 o 2 pasos de 3 o más, no calcula minutos.

La ficha de una aventura aceptada conserva los pasos, el rumbo, la lectura en voz alta y sus acciones. «Por aceptar» muestra a quienes señala para este viajero, sin confundir un objetivo activo con otra oferta. El [catálogo del servidor](lista-mundo.md#aventuras-catálogo-del-servidor) da el título y la duración reales antes de hablar con nadie; solo una guía sin filas en él conserva su nombre y «Por consultar». Durante la conversación se usan el título y los objetivos ofrecidos. Se acepta en el diálogo, nunca desde la lista.

`libro-aventuras-lista.ts` une los datos y aporta criterios puros. `libro-aventuras.ts` conserva una sola ventana y vuelve al libro al elegir. `misiones.ts` avisa solo mientras la lista está abierta y agrupa los mensajes de una actualización. No hay reloj de lista.

En el Campo, pide al guía del libro (17, 4) la ruta `listas-aventuras`. Busca «bitacora», ve a CONSOLA, filtra En curso y 3 o más pasos, cambia a Lista, ve a GAFAS y comprueba la reapertura, el orden A–Z y el avance antes de ir a PANTALLAS. El servidor comprueba las llegadas; el juez de mecanismos recoge la valoración de la interfaz.
