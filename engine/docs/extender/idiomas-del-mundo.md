# Idiomas del mundo: el inglés de una pieza nueva

1. Escribe los textos de la pieza en castellano en `features/<id>/feature.ts`, como siempre.
2. Añade a `packages/agent/src/textos-en.json` cada frase: `id.describe`, `id.<mensaje>.describe|spoken|announce`, `id.<mensaje>.f.<campo>`, `id.state`, `id.card.name|description|prompt`, `id.statef.<campo>`.
3. Mismos marcadores `{…}` que el castellano; los nombres de verbos, campos y órdenes se citan tal cual.
4. Apunta la huella del castellano: `node test/textos-ingles.test.ts --huellas`.
5. `node --test test/textos-ingles.test.ts` se pone en rojo si falta el inglés o si el castellano cambió y el inglés no.
