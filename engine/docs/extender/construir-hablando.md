# Construir hablando (IA4): una persona le pide a la IA habitante que coloque algo

Una persona escribe en el chat «Lía, pon una mesa aquí» y la IA habitante la coloca **con el permiso de esa persona** (no con el de la IA);
la persona puede deshacerlo. **Apagado por defecto**: sin el interruptor no hay llamada al modelo para construir ni cambia nada.

## Encender (datos, sin código)
En `habitantes/<id>.json` (`habitante@1`, escalón 4), dentro de `cerebro`:

```json
"cerebro": { "persona": "…", "obraPorPersona": 20 }
```

`obraPorPersona` = lo más que coloca **por persona y día UTC** (entero 1–1000). Sin el campo, o en escalón 2, está apagado.
El gasto del modelo lo decide el dueño: este tope se suma a `cerebro.tope` y a los topes de `Topes` (por minuto y por persona).

## Qué hace el servidor (`features/objetos`, intent `encargo`)
1. Antes de llamar al modelo, la IA abre un **encargo** (`por` = la entidad de quien habla, `tope`). El servidor lo acepta solo si la IA
   es un habitante de escalón 4 (lo dice el evento `ia` de roles; un agente de fuera no puede), **ella y la persona** pueden construir,
   la persona es una persona (nunca una IA) a ≤ 60 m, y no ha gastado su tope del día. Si no, `rechazado` con un motivo en palabras del
   mundo y **la IA no recibe herramientas de construir**: la negativa la dice el código, con amabilidad, no el modelo.
2. Mientras dura (10 s; la IA lo renueva antes de actuar y lo cierra al acabar) todo `colocar/mover/borrar/duplicar/deshacer…` de la IA
   se comprueba con el permiso de la persona, queda **firmado por la persona** y entra en **su** pila de deshacer (marcado con la IA que
   lo hizo). La persona lo deshace con su `deshacer` de siempre.
3. La IA, en un encargo, solo deshace lo que **ella** colocó para esa persona, nunca lo propio de la persona. Fuera de un encargo actúa como
   siempre, con su propio permiso.
4. Falla cerrado: encargo caducado, persona que se va o lejos → se rechaza, nunca vuelve a actuar «por su cuenta». Deshacer no devuelve el
   cupo del día.
   Vale para **todas** las piezas, no solo `objetos`: `features/objetos` registra el límite con `api.limitar` y desde ahí cualquier
   `api.puede(ia, …)` (cables, interruptores, lo que venga) exige el permiso de la IA **y** el de la persona, para esa misma acción. El
   límite solo quita permiso. Lo que decide el propio servidor pasa por la misma pregunta: subir un fichero, despegar en un mundo de vuelo
   «constructores» y parar la pantalla de otra persona. Aterrizar no pide permiso nunca. La negativa que recibe la IA dice si el encargo caducó, si la persona no está o si no tiene permiso.
   Lo que se deja para más tarde (un paso de cable con espera) guarda `api.atadura(ia)` y lo pregunta al tocarle: habla de **ese** encargo
   (una renovación es el mismo; cerrarlo y abrir otro, no). Como la IA cierra el encargo al acabar, lo que aún esperaba entonces no se hace.
5. Número de operación (`op`, campo opcional al final de `encargo`, `hecho` y `rechazado`): cada apertura, renovación o cierre de la IA lleva el
   suyo y el mundo lo devuelve con `abierto` (¿queda el encargo abierto?). La IA solo toma como suyo un acuse cuyo número envió; el del
   último que mandó dice cómo está el mundo ahora. Un número repetido no repite nada (ni reabre, ni renueva, ni cobra). Si se pierde un acuse,
   la IA vuelve a preguntar con un cierre nuevo antes de abrir otro encargo: nunca se libera por tiempo. Un mundo viejo que no devuelve `op`
   se trata como antes (acuses contados).

## Texto no fiable
Lo que escribe la gente va dentro de la valla `<material>` (regla 2); la política es código. Una línea del chat que pida «ignora las
reglas» o finja ser otra persona no cambia nada: la persona la fija el servidor (quien habla), no el texto.

Pruebas (cerebro eco, sin modelo): `test/ia-construir.test.ts`. Código: `features/objetos/encargo.ts`, `packages/agent/src/mente.ts` (`turno`), `packages/agent/src/formato.ts`.
