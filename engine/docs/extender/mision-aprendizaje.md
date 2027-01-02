# Metadatos de aprendizaje y validación / Learning and validation notes (`mision@1` `aprendizaje`)

Campo opcional de una aventura para dejar escrito qué se quiere comprobar y cómo. Son notas de autor: el motor las valida y las
conserva. **No** puntúan, no dan veredicto, no ponen cuenta atrás, no viajan por el cable ni se muestran todavía.

An optional field of a quest to write down what it is meant to check. Author's notes: the engine validates and keeps them. They
**never** score, give a verdict or start a countdown, are not sent on the wire and are not shown yet.

```json
"aprendizaje": {
  "pregunta": "What do we want to find out?",
  "utilidad": "What it is good for.",
  "experiencia": "What the player should live through.",
  "funcion": "The engine function being validated.",
  "evidencia": "The evidence needed to say it was checked.",
  "expectativas": "The expected result.",
  "fuentes": ["A cultural, historical or scientific source"],
  "duracion_orientativa_min": 22
}
```

| Campo / Field | Límite / Limit |
|---|---|
| `pregunta` | 200 bytes UTF-8 |
| `utilidad`, `experiencia`, `evidencia`, `expectativas` | 300 bytes |
| `funcion` | 100 bytes |
| `fuentes` | 1–8, 200 bytes |
| `duracion_orientativa_min` | entero / integer 1–999 |

Todos son opcionales; un campo desconocido o mal escrito rechaza la aventura con su ruta (`aprendizaje.fuentes[1]`), como el resto
de `mision@1`. All optional; a bad or unknown field rejects the quest with its path. Esquema / schema: `schemas/mision@1.schema.json`.
No escriba datos de personas ni claves. Do not put personal data or keys here.
