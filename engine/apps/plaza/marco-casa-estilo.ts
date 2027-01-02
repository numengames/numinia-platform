// Only here so the look of the house frame (marco-casa.css) and of the pieces inside it (libro-secciones.css) is loaded by Vite; marco-casa.ts
// and piezas.ts ask for it, and under node (the tests) the import fails quietly.
import "./marco-casa.css";
import "./libro-secciones.css";
