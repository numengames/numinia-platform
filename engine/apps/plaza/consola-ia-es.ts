// i18n-ok-file: the Spanish catalogue of the console of an AI's bubble
// consola-ia-es: the words of the console that shows while you are inside an AI's bubble, in Spanish. One file per language with the SAME keys
// (test/consola-ia.test.ts compares them); a language without a file falls back to Spanish (consola-ia-nucleo.ts `textos`).
export const es = {
  /** The region's name for a screen reader, and the AI's name in it («Consola de Ada»). */
  consola: "Consola de la IA",
  consolaDe: "Consola de",
  /** The card of the bubble (UI-0200): after the name, and the spoken turn's button (the verb of «Record»). */
  enBurbuja: "En la burbuja", hablar: "Hablar",
  salir: "Salir de la burbuja", entrarBurbuja: "Entrar en la burbuja de {nombre}",
  /** The light: what the AI is doing now. */
  luzDormida: "Dormida", luzPensando: "Pensando…", luzAtenta: "Atenta", luzCallada: "Sin escuchar", luzHablando: "Hablando",
  luzTitulo: "Qué está haciendo la IA",
  /** «Modelo: claude-sonnet-5» (declared by its bridge) or, without it, the size class. */
  modelo: "Modelo",
  /** The strip of the last turns. */
  tu: "Tú", sinVueltas: "Aún no habéis hablado. Pulsa Hablar para empezar.",
  /** The buttons. */
  escribir: "Escribir", escribirTitulo: "Escríbele a la IA", cerrar: "Cerrar", cerrarTitulo: "Cerrar la conversación sin moverte",
  /** Story 8, the small box that E brings up: «⋯» (the verbs that are not in the three buttons), the field of «Escribir», and what is said to a screen reader on opening and closing it. */
  masTitulo: "Más: conversación sin manos y cortar a la IA", campoEtiqueta: "Escríbele a la IA", enviarTexto: "Enviar", campoVacio: "Escribe qué quieres decirle.",
  avisoEscribirTitulo: "Antes de escribirle", aceptarEscribir: "Entendido, escribir", noSePuedeEscribir: "Ahora no se puede escribir a {nombre} desde aquí.", escribirOcupada: "Estás grabando: envía o cancela la grabación antes de escribir.",
  abierta: "Conversación con {nombre}: Hablar, Escuchar y Escribir.", cerrada: "Has cerrado la conversación con {nombre}.",
  /** Said to a screen reader on entering and leaving, and when the light changes («Ada: pensando»). */
  entras: "Estás en la burbuja de {nombre}. Pulsa {tecla} para hablar con ella.", sales: "Has salido de la burbuja de {nombre}.", respondio: "{nombre} ha respondido.",
  /** The tip when you can write: «Enter» / the key you chose. */
  escribirAyuda: "{tecla}: escribir · Mayús+{chat}: chat",
  /** Story 2, «Listen» (X): say the last spoken answer again. The button, its tip, and the one that stops it. */
  escuchar: "Escuchar", escucharTitulo: "Oír otra vez lo último que dijo en voz alta (solo se guarda en esta página y se borra al salir de la burbuja)", parar: "Parar", pararTitulo: "Parar la repetición",
  /** Said to a screen reader: the repetition starts / ends / there is nothing to repeat / the browser gives no audio. */
  empezaEscucha: "Repitiendo la última respuesta de {nombre}.", terminaEscucha: "Fin de la repetición.",
  nadaQueEscuchar: "{nombre} aún no ha hablado en voz alta desde que entraste: no hay nada que repetir.", sinAudio: "Este navegador no da audio aquí: no se puede repetir la voz.",
  /** Story 3, «Record» (R): a voice message for this AI alone. The button, the one that sends, the one that cancels, and their tips. */
  grabar: "Grabar", grabarTitulo: "Graba un mensaje de voz para esta IA: solo lo recibe ella y no se guarda en el mundo", enviarGrab: "Enviar", enviarGrabTitulo: "Parar la grabación y enviarla a la IA",
  cancelarGrab: "Cancelar", cancelarGrabTitulo: "Tirar la grabación sin enviar nada",
  /** The line under the strip while it records, and what is said to a screen reader at each step. */
  grabandoEstado: "Grabando… {seg} s de {max} s · {tecla}: enviar · Esc: cancelar", grabando: "Grabando un mensaje para {nombre}. {tecla} para enviar, Esc para cancelar.",
  enviadoVoz: "Mensaje enviado a {nombre}. Su oído lo pasa a texto en el ordenador de su dueño.", cancelada: "Grabación cancelada: no se ha enviado nada.", sinGrabacion: "No se ha grabado nada: no hay mensaje que enviar.",
  sinConexion: "No hay conexión con el mundo: no se pudo enviar la voz.", tuVoz: "(voz)",
  /** What comes back: the AI's words about your clip (codes 0..3) and the world's refusals (codes 16..19). */
  entendido: "Te ha entendido: «{texto}»", sinOido: "{nombre} todavía no tiene oído: no puede entender tu voz. Escríbele.", noEntendi: "{nombre} no ha entendido nada de lo que grabaste. Prueba otra vez o escríbele.",
  falloOido: "El oído de {nombre} ha fallado. Prueba otra vez o escríbele.", fuera: "Ya no estás en la burbuja de {nombre}: la voz no se envió.", largo: "El mensaje era demasiado largo: la voz no se envió.",
  ordenVoz: "La voz llegó desordenada: no se envió. Prueba otra vez.", sinVozMundo: "En este mundo la voz está apagada: escríbele.",
  /** The notice of the first time. REVISAR-CON-ABOGADOS: provisional wording until the lawyers have read it. */
  avisoVozTitulo: "Antes de grabar tu voz", avisoVoz: "Tu voz se envía solo a esta IA y se transcribe en el ordenador de su dueño. El audio no se guarda: se descarta en cuanto se convierte en texto. El texto sí lo lee su cerebro.", aceptar: "Entendido, grabar", cancelarAviso: "Ahora no",
  /** Story 5, «Conversation» (hands free, turn by turn) and «Cut». The buttons, their tips, and the live line with the state. */
  conversar: "Conversación", conversarTitulo: "Hablar con esta IA sin manos: hablas, callas, te contesta y vuelve a escucharte (Esc para parar)", terminarConv: "Terminar conversación", terminarConvTitulo: "Cerrar el micrófono y terminar la conversación",
  cortar: "Cortar", cortarTitulo: "Que la IA deje de hablar ahora (también si está pensando)",
  convEscuchando: "Conversación: te escucho…", convGrabando: "Conversación: te oigo… (callas y envío)", convEnviando: "Conversación: enviando tu turno…", convPensando: "Conversación: {nombre} está pensando…",
  convHablando: "Conversación: {nombre} habla (tu micrófono está en silencio mientras habla)", convSufijo: "Esc: cancelar, luego terminar",
  /** Said to a screen reader: each state of the conversation, how it ended and what «Cut» did. */
  convEmpieza: "Conversación con {nombre} encendida. Habla cuando quieras: cuando calles, se envía. Esc la cancela.",
  convFase: { escuchando: "Te escucho.", grabando: "Te oigo.", enviando: "Enviando tu turno.", pensando: "{nombre} está pensando.", hablando: "{nombre} habla; tu micrófono está en silencio." },
  convFin: { usuario: "Conversación terminada. El micrófono está cerrado.", salir: "Has salido de la burbuja: la conversación terminó y el micrófono está cerrado.", reposo: "Nadie ha hablado en {min} minutos: la conversación terminó y el micrófono está cerrado.", micro: "Se perdió el micrófono: la conversación terminó.", voz: "Has abierto el micrófono de proximidad: la conversación terminó para no mezclarlas.", escribir: "Has empezado a escribir: la conversación terminó para no mezclarlas." },
  turnoCancelado: "Turno cancelado: no se envió nada.", cortada: "Has cortado a {nombre}: deja de hablar.", nadaQueCortar: "{nombre} no está hablando ni pensando: no hay nada que cortar.", convOcupada: "Estás en conversación: para grabar un mensaje suelto, termínala primero.", sinConexionCorte: "No hay conexión con el mundo: no se pudo avisar a {nombre} de que pare (aquí ya no suena).",
  /** Story 6: the wrist panel of a headset (consola-ia-vr-logica.ts), whose «Grabando…» line (`grabandoSinTeclas`) a phone also uses: no key is named where there is no keyboard. There is no keyboard in the headset, so «Escribir» is not there. */
  vrUltima: "Última respuesta", vrUltimaDetalle: "Vuelve a decir en voz alta lo último que dijo", vrVoz: "Mensaje de voz", vrVozListo: "Pulsa Hablar, di tu mensaje y pulsa Enviar", grabandoSinTeclas: "Grabando… {seg} s de {max} s",
  vrSinTeclado: "Desde el visor no se escribe a la IA: para decirle algo, graba un mensaje de voz.", vrFuera: "No estás dentro de la burbuja de ninguna IA.",
  /** Story 5 on the phone and the headset: the same rows without a key named where there is no keyboard (`grabandoSinTeclas`' sister lines). */
  vrConversacion: "Conversación sin manos", vrConversacionListo: "Habla, calla y te contesta; vuelve a escucharte", vrCortar: "Cortar a la IA", convSufijoSinTeclas: "termina con el botón", convEmpiezaSinTeclas: "Conversación con {nombre} encendida. Habla cuando quieras: cuando calles, se envía. El botón Terminar conversación la cierra.",
};
export type TextosConsola = typeof es;
