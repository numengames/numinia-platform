# Enrutador de capas y menú del juego

`apps/plaza/capas.ts` es la única dueña de Esc, «atrás», B y Start: cada cosa que se puede cerrar registra una capa (`capas.capa({ id, rango, abierta, cerrar })`) y el enrutador cierra la de arriba. Sin capas abiertas, Esc avisa a quien se apuntó con `sinCapas`: el menú del juego (`menu-juego-puerta.ts` lo apunta; `menu-juego.ts` se carga aparte). Una función añade entradas con `menu.agregar({ id, etiqueta, describe, accion })`. Pruebas: `test/capas.test.ts`, `test/menu-juego.test.ts`.
