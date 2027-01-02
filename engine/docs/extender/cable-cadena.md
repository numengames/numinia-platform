# El cable: pasos en orden

En **Construir → Cable**, busca una regla y pulsa Intro. El encabezado «Cuando» fija el disparador.
Lee los pasos de arriba abajo: número, icono, verbo y destino. El coral con «Destino no válido» indica
que hay que revisar el destino. Un catálogo desconocido no basta para dar por perdido un objeto.

Con Tab llega a **Subir**, **Bajar**, **Abrir detalle** y **Borrar**. Al mover un paso, el foco lo sigue
y se anuncia la nueva posición. La papelera enfoca **Cancelar**; Escape conserva el paso. La última acción
no se puede eliminar. **+ Acción** abre el nuevo paso. Nada de esto cambia el mundo hasta que el servidor
acepta **Guardar**. Desde cerca del botón, pulsa **Probar**.

El tramo entre acciones dice «Sin pausa» o, si el paso lleva una espera, «espera 2 s». **Para volver a pulsar** es el tiempo
entre usos de la regla, no entre dos acciones. La espera de un paso es el campo opcional `espera` del receptor en
`disparadores.json` (segundos enteros de 0 a 60; ausente o 0 = sin espera). Se elige en el detalle del paso («Espera antes de
la acción N», desde el paso 2: el primero no tiene nada antes) y la cuenta el servidor en ticks, no la página. Las esperas
se suman a lo largo de la cadena: «1 explota; espera 2 s; 2 avanza la misión; espera 1 s; 3 suena» hace sonar el 3 a los 3 s.
No toca la simulación ni la huella. Si se borra la regla, sus acciones pendientes no se hacen; hasta 512 esperando a la vez.
Si pulsó una IA con un [encargo](construir-hablando.md) abierto o caducado, cada paso en espera vuelve a mirar ese encargo cuando le toca: si se cerró,
caducó o la persona ya no está o no puede construir, ese paso no se hace, los demás conservan su hora y la IA recibe un solo aviso por cadena. En las zonas, las acciones de salida se leen aparte y no se reordenan con las de entrada.

`fraseDeCadena` genera el resumen ES/EN del editor y del anuncio tras guardar. `narrarCadena` produce también
la frase de la ficha cercana del agente, sin traer el editor. Los nombres del mundo son datos: al leer la
ficha se limpian dentro del bloque `<material>`, nunca se interpolan en las instrucciones.

**Campo de pruebas**: pulsa Cadena de acciones (9, 5). En Explosión (aire) (5, 7,5), sube el paso 3 al 2,
añade una acción temporal y confirma su borrado. Guarda y prueba. Vuelve a subir el tercer paso y guarda para
restaurar el orden. Pruebas: `node --test test/cable*.test.ts` y `tools/e2e-piernas/cable.mjs`.

**Espera entre acciones, en el Campo de pruebas**: pulsa Espera de cadena (9, 2,5), a cuatro pasos de Cadena de
acciones. La regla `wait-chain` tiene dos acciones: 1 explota en el aire (13, 2,5) al momento; 2 da el paso 1 de la
aventura `cable-espera` con `espera: 2`, así que pasa al paso 2 unos 2 s después (en Cable, el paso 2 dice «espera 2 s»).
Pon 5 s, guarda, abandona la aventura en el libro y vuelve a pulsar: tarda unos 5 s. Pasar por el botón no hace nada;
solo pulsarlo. La prueba de QA es `cable-espera` (juez «espera», en -57, 68). Prueba: `node --test test/cable-espera-qa.test.ts`.
