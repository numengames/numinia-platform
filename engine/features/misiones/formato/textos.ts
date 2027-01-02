// The words a player reads from the quests engine, in English and Spanish, and textoMision to look one up.
// i18n (5/5): the words a player READS from the quests engine, in English (the fallback) and Spanish. Same convention as
// franjas/esquema.ts: a catalogue of our own here (features may not import the client's t()); the language is the one the
// player's page asked for, else the WORLD's (`idioma` of its ficha.json). An omitted language is Spanish, which is what every call said before this catalogue; an
// unknown language, or a key missing in one language, reads the English text, never an empty one. `{x}` is filled from `vars`.
// Author-facing validation messages (the `issues` of leer*) are NOT here yet: they stay in Spanish.
export const IDIOMA_MISIONES = "es";
export const TEXTOS_MISIONES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  en: {
    // house defaults of a loaded file
    titulo_evaluacion: "Evaluation", etiqueta_tiempo: "Adventure time",
    cont_preguntas: "Questions answered", cont_aciertos_primera: "Right first time", cont_respuestas_erroneas: "Wrong answers", para_repasar: "To review", todas_primera: "All right first time", // P17
    marcar: "Mark", desechar: "Discard", desmarcar: "Unmark", dejar: "Leave marked",
    // what the server tells a player (rechazado / aviso events)
    espera_1: "Not yet: 1 s left for «{texto}».", espera_n: "Not yet: {s} s left for «{texto}».",
    mision_no_existe: "That adventure no longer exists.", eso_no_toca: "Not now.", antes_toca: "Not yet. First: {texto}", practica_no: "That step cannot be practised: it gives or changes things, or is not yours.", practica_toca: "That is your step now: just do it.", no_llevas: "You are not carrying what {nombre} is waiting for.",
    nadie: "There is nobody like that here.", acercate_hablar: "Go closer to {nombre} to talk.", nada_que_decir: "{nombre} has nothing to tell you right now.",
    no_hablas: "You are not talking to that person.", te_alejaste: "You have walked away from {nombre}.", respuesta_no: "That answer is not there.",
    solo_servidor: "The server sees that on its own: you do not need to tell me.", mision_no_hay: "There is no such adventure.",
    mision_la_da: "That adventure is given by {quien}: go closer to talk.", o: " or ", alguien_ausente: "someone who is not here",
    no_activa: "You do not have that adventure active.", dejaste: "You have left «{titulo}».", solo_seguir: "Only an active adventure can be followed.",
    foto_espera: "Wait a moment before taking another photo.", foto_lejos: "The camera is too far from you for that photo.",
    nada_asi: "There is nothing like that here.", acercate_mas: "Go closer to {nombre}.", nada_inspeccionar: "There is nothing to inspect on {nombre} right now.",
    no_hace_falta: "You do not need {nombre} right now.",
    no_puedes_dirigir: "Directing needs the «Manage rituals» permission of the organisation (Moderation and Administration have it).", // H2: the same words as the director's refusal
    solo_dirige_informes: "Only whoever directs the world may see everybody's results.",
    ya_la_tienes: "You already have «{titulo}» in your book.", ya_completaste: "You already completed «{titulo}».", antes_completar: "First you have to complete {lista}.", demasiadas: "You already have {max} adventures: finish or leave one.",
    no_marcable: "That cannot be marked.", nada_que_marcar: "There is nothing to mark right now.", ya_marcado: "You have already marked {nombre}.", demasiado_marcado: "You already have {max} things marked: unmark one first.", no_marcado: "You have not marked {nombre}.",
    foto_incompleta: "The photo arrived incomplete: take it again.", foto_direccion: "The photo arrived without a clear direction: take it again.", foto_encuadre: "The photo arrived with an impossible framing: take it again.",
    // what a step hands over and a quest gives; the page tells an «Item» from a «Badge» by these words (apps/plaza/misiones.ts)
    has_recibido: "You received: {nombre}", objeto: "Item", insignia: "Badge", fase: "Phase",
    semilla_verde: "Green seed", semilla_azul: "Blue seed", semilla_plateada: "Silver seed", semilla_dorada: "Golden seed", semilla_roja: "Red seed",
  },
  es: {
    titulo_evaluacion: "Evaluación", etiqueta_tiempo: "Tiempo de la aventura",
    cont_preguntas: "Preguntas respondidas", cont_aciertos_primera: "Acertadas a la primera", cont_respuestas_erroneas: "Respuestas erróneas", para_repasar: "Para repasar", todas_primera: "Todas a la primera", // P17
    marcar: "Marcar", desechar: "Desechar", desmarcar: "Desmarcar", dejar: "Dejar marcado",
    espera_1: "Todavía no: falta 1 s para «{texto}».", espera_n: "Todavía no: faltan {s} s para «{texto}».",
    mision_no_existe: "Esa aventura ya no existe.", eso_no_toca: "Eso ahora no toca.", antes_toca: "Todavía no. Antes: {texto}", practica_no: "Ese paso no se puede practicar: da o cambia cosas, o no es tuyo.", practica_toca: "Ese es tu paso de ahora: hazlo sin más.", no_llevas: "No llevas lo que {nombre} espera.",
    nadie: "No hay nadie así por aquí.", acercate_hablar: "Acércate a {nombre} para hablar.", nada_que_decir: "{nombre} no tiene nada que decirle ahora.",
    no_hablas: "No estás hablando con esa persona.", te_alejaste: "Te has alejado de {nombre}.", respuesta_no: "Esa respuesta no está.",
    solo_servidor: "Eso lo ve el servidor solo: no hace falta que me lo cuentes.", mision_no_hay: "No hay ninguna aventura así.",
    mision_la_da: "Esa aventura la da {quien}: acércate a hablar.", o: " o ", alguien_ausente: "alguien que no está",
    no_activa: "No tienes esa aventura activa.", dejaste: "Has dejado «{titulo}».", solo_seguir: "Solo se puede seguir una aventura activa.",
    foto_espera: "Espere un momento antes de hacer otra foto.", foto_lejos: "La cámara queda demasiado lejos de usted para esa foto.",
    nada_asi: "No hay nada así por aquí.", acercate_mas: "Acércate más a {nombre}.", nada_inspeccionar: "Ahora no hay nada que inspeccionar en {nombre}.",
    no_hace_falta: "Ahora no te hace falta {nombre}.",
    no_puedes_dirigir: "Para dirigir hace falta el permiso «Gestionar rituales» de la organización (lo tienen Moderación y Administración).",
    solo_dirige_informes: "Solo quien dirige el mundo puede ver los resultados de todos.",
    ya_la_tienes: "Ya tienes «{titulo}» en tu libro.", ya_completaste: "Ya completaste «{titulo}».", antes_completar: "Antes tienes que completar {lista}.", demasiadas: "Ya llevas {max} aventuras: termina o deja alguna.",
    no_marcable: "Eso no se puede marcar.", nada_que_marcar: "Ahora no hay nada que señalizar.", ya_marcado: "Ya ha marcado {nombre}.", demasiado_marcado: "Ya tiene {max} cosas marcadas: desmarque alguna antes.", no_marcado: "No tiene marcado {nombre}.",
    foto_incompleta: "La foto llegó incompleta: vuelva a hacerla.", foto_direccion: "La foto llegó sin una dirección clara: vuelva a hacerla.", foto_encuadre: "La foto llegó con un encuadre imposible: vuelva a hacerla.",
    has_recibido: "Has recibido: {nombre}", objeto: "Objeto", insignia: "Insignia", fase: "Fase",
    semilla_verde: "Semilla verde", semilla_azul: "Semilla azul", semilla_plateada: "Semilla plateada", semilla_dorada: "Semilla dorada", semilla_roja: "Semilla roja",
  },
};
/** The text for `clave` in `idioma` (fallback: English), with `{x}` filled from `vars`. Pure; never throws, never empty for a known key. */
export function textoMision(idioma: string, clave: string, vars: Readonly<Record<string, string | number>> = {}): string {
  const base = TEXTOS_MISIONES.en[clave] ?? clave;
  const t = TEXTOS_MISIONES[idioma]?.[clave] ?? base;
  return t.replace(/\{(\w+)\}/g, (_, k: string) => (Object.hasOwn(vars, k) ? String(vars[k]) : `{${k}}`));
}
