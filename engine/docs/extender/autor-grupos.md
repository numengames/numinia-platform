# Diseño de PC: grupos anidados y alineación

Código: `apps/plaza/autor-grupos.ts`. Formato: `interfaz-pc@1` (`schemas/interfaz-pc@1.schema.json`).

## Formato
- `piezas.<id>.grupo` es el grupo más interior de la pieza, como antes.
- `grupos` (opcional) relaciona cada subgrupo con su padre: `{"Grupo 1": "Grupo 2"}`.
- Un borrador sin anidar no lleva `grupos`: los anteriores se leen y se exportan igual. Uno **con** `grupos` no lo
  lee una versión anterior del editor (rechaza campos desconocidos).
- El lector rechaza ciclos, más de 8 niveles, más de 256 subgrupos, nombres vacíos o de más de 80 caracteres y
  los de miembros de `Object.prototype`.

## Manejo (ratón o teclado)
- Elegir una pieza toma su grupo más exterior. **Nivel de selección** baja a un subgrupo o a la pieza sola.
- **Agrupar selección** envuelve los grupos completos y las piezas sueltas; si comparten padre, el nuevo queda dentro.
- **Extraer** saca la pieza un nivel; **Extraer grupo**, el subgrupo elegido. **Desagrupar** quita solo el nivel elegido.
- Alinear izquierda, centro, derecha, arriba, medio y abajo usa como referencia la pieza elegida, con su escala, sin
  sacar nada de la pantalla. Actúa sobre cada pieza seleccionada, no sobre cada subgrupo como bloque.
- Cada acción es un paso de deshacer.
