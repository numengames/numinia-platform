// vr-mandos-tabla (VRA1): everything a person does with a headset's controllers (and with the wrist menu's ray), as ONE table: a stable id
// (docs, agents, QA keys), what is pressed and how, the context it lives in, what happens and when it does nothing. Pure data, es + en.
// The code that reads the buttons is packages/render/src/vr.ts (update()) with the decisions of vr-mandos.ts; the sheet shown on entering
// is apps/plaza/xr-mandos.ts; the prose is docs/extender/vr-locomocion.md. test/vr-mandos.test.ts keeps them together: a control is added
// here, in the docs and in the code at once, and two rows may never claim the same input in the same context. Not imported by vr.ts
// (it is in the first load): the lazy VR menu hands it out as `__numinia.menuVR.mandos()` and the tests read it.

/** The xr-standard mapping vr.ts and manos.ts read: the trigger is `[0]`, the grip `[1]`, a stick's click `[3]`, A/X `[4]`, B/Y `[5]`. */
export const BOTON_VR = { gatillo: 0, agarre: 1, palancaClic: 3, ax: 4, by: 5 } as const;

type Texto = { en: string; es: string };
/** Where a control lives: anywhere, on foot, only while the server has you flying, on a hand that carries something, or inside the wrist menu. */
export type ContextoVR = "cualquiera" | "suelo" | "vuelo" | "mano-llena" | "menu";
export type MandoVR = {
  id: string;
  /** `<hand>/<input>`: the hand (`left`, `right`, `either`, `menu` = the wrist menu's ray from either hand) and the input (`stick`, `stick-x`, `stick-y+`, `stick-y-`, `stick-click`, `ax`, `by`, or a menu row). */
  entrada: string;
  /** How it is used: pushed, pressed once, held, or pointed at with the ray (then the trigger). */
  gesto: "empujar" | "pulsar" | "mantener" | "apuntar";
  contexto: ContextoVR;
  /** What is pressed or pushed, as the docs and the QA mission say it. */
  control: Texto;
  /** What happens. */
  efecto: Texto;
  /** When it does nothing (the comfort and safety rules). */
  salvo: Texto;
};

const T = (en: string, es: string): Texto => ({ en, es });
/** The headset's whole control scheme, in the order the docs list it. */
export const MANDOS_VR: readonly MandoVR[] = [
  { id: "andar", entrada: "left/stick", gesto: "empujar", contexto: "cualquiera", control: T("Left stick", "Palanca izquierda"),
    efecto: T("Walk any way, relative to where your head looks; held at the edge it runs.", "Andar en cualquier dirección, según mira la cabeza; al borde, correr."),
    salvo: T("A dialogue open: the right stick chooses answers instead.", "Con un diálogo abierto, la derecha elige respuestas.") },
  { id: "girar", entrada: "right/stick-x", gesto: "empujar", contexto: "cualquiera", control: T("Right stick left / right", "Palanca derecha, izquierda / derecha"),
    efecto: T("Snap turn, one step per push.", "Giro a saltos, un paso por empujón."),
    salvo: T("Never a smooth turn: the view only turns when you ask.", "Nunca un giro suave: la vista solo gira cuando lo pides.") },
  { id: "saltar", entrada: "either/ax", gesto: "pulsar", contexto: "cualquiera", control: T("A (right) or X (left)", "A (derecha) o X (izquierda)"),
    efecto: T("Jump (in a dialogue: choose the answer you are on; with the jetpack on the ground: take off).", "Saltar (en un diálogo: elegir la respuesta marcada; con la mochila a reacción en el suelo: despegar)."),
    salvo: T("Held down it does not repeat: one press, one jump.", "Mantenido no se repite: una pulsación, un salto.") },
  { id: "usar", entrada: "either/trigger", gesto: "apuntar", contexto: "cualquiera", control: T("Trigger, with the ray on it", "Gatillo, con el rayo sobre ello"),
    efecto: T("Talks to or uses what the ray points at: a person, a thing with a card, a button of the wrist menu.", "Habla con lo que apunta el rayo o lo usa: una persona, una cosa con ficha, un botón del menú de la muñeca."),
    salvo: T("—", "—") },
  { id: "agarrar", entrada: "either/grip", gesto: "pulsar", contexto: "cualquiera", control: T("Grip (or a pinch with a tracked hand)", "Agarre (o pellizco con la mano sin mando)"),
    efecto: T("Picks up what the hand touches; the free hand next to the one that carries something takes it over.", "Coge lo que toca la mano; la mano libre junto a la que lleva algo se lo pasa."),
    salvo: T("—", "—") },
  { id: "impulso", entrada: "either/stick-click", gesto: "pulsar", contexto: "cualquiera", control: T("Click of either stick", "Clic de cualquiera de las palancas"),
    efecto: T("The dash: the same request as the T key (6 m, 2 s to recharge), the way you last walked, or straight ahead if you have not walked yet.", "El impulso: la misma petición que la tecla T (6 m, 2 s de espera), hacia donde andabas por última vez, o de frente si aún no has andado."),
    salvo: T("Not while a menu or a dialogue is in front, nor where the world has no dash; while it recharges it is refused and the reason is shown in the notices.", "No con un menú o un diálogo delante, ni donde el mundo no tiene impulso; mientras se recarga se rechaza y el motivo sale en los avisos.") },
  { id: "soltar", entrada: "either/stick-click", gesto: "mantener", contexto: "mano-llena", control: T("Stick click held 0.5 s on the hand that carries something", "Clic de palanca mantenido 0,5 s en la mano que lleva algo"),
    efecto: T("Lets it go (the press itself also asks for the dash, as it does anywhere).", "Lo suelta (la propia pulsación también pide el impulso, como en cualquier sitio)."),
    salvo: T("A tracked hand has no stick: the Bag row «Soltar» does it.", "Una mano sin mando no tiene palanca: lo hace la fila «Soltar» de la Bolsa.") },
  { id: "subir", entrada: "right/stick-y+", gesto: "empujar", contexto: "vuelo", control: T("Right stick up (while flying)", "Palanca derecha arriba (volando)"),
    efecto: T("Climb: the same input as Space on the computer; the server moves you, the view never accelerates by itself, and the comfort vignette closes in as when walking.", "Subir: la misma entrada que Espacio en el ordenador; el servidor te mueve, la vista no acelera por sí sola y el viñeteado de confort se cierra como al andar."),
    salvo: T("Not flying, or a dialogue or the entry bubble open: nothing.", "Sin volar, o con un diálogo o la burbuja de entrada abiertos: nada.") },
  { id: "bajar", entrada: "right/stick-y-", gesto: "empujar", contexto: "vuelo", control: T("Right stick down (while flying)", "Palanca derecha abajo (volando)"),
    efecto: T("Descend: the same input as Ctrl on the computer.", "Bajar: la misma entrada que Ctrl en el ordenador."),
    salvo: T("Not flying, or a dialogue or the entry bubble open: nothing.", "Sin volar, o con un diálogo o la burbuja de entrada abiertos: nada.") },
  { id: "aterrizar", entrada: "right/stick-y-", gesto: "mantener", contexto: "vuelo", control: T("Right stick held down, standing on the floor (while flying)", "Palanca derecha mantenida abajo, sobre el suelo (volando)"),
    efecto: T("Land: held 0.6 s with the floor under you it asks the same as «Land» in the menu or /aterrizar; then walk, run and A/X jump are yours again.", "Aterrizar: mantenida 0,6 s con el suelo bajo los pies pide lo mismo que «Aterrizar» del menú o /aterrizar; después andar, correr y saltar con A/X vuelven a ser tuyos."),
    salvo: T("Still going down (the height changes): that is a descent, not a request; not flying, or a dialogue open: nothing.", "Si aún bajas (la altura cambia): es un descenso, no una petición; sin volar, o con un diálogo abierto: nada.") },
  { id: "menu", entrada: "left/by", gesto: "pulsar", contexto: "cualquiera", control: T("Y (left)", "Y (izquierda)"),
    efecto: T("Opens or closes the wrist menu (the same as «Menú» on the watch).", "Abre o cierra el menú de la muñeca (igual que «Menú» en el reloj)."),
    salvo: T("—", "—") },
  { id: "atras", entrada: "right/by", gesto: "pulsar", contexto: "cualquiera", control: T("B (right)", "B (derecha)"),
    efecto: T("Closes the menu; with no menu, leaves the dialogue.", "Cierra el menú; sin menú, sale del diálogo."),
    salvo: T("—", "—") },
  { id: "gestos", entrada: "menu/gestos", gesto: "apuntar", contexto: "menu", control: T("Wrist menu › Gestures, ray + trigger", "Menú de la muñeca › Gestos, rayo + gatillo"),
    efecto: T("Makes one of your favourite gestures (up to eight): the same list and the same request as the wheel (G on the computer); «Stop» ends it.", "Hace uno de tus gestos favoritos (hasta ocho): la misma lista y la misma petición que la rueda (G en el ordenador); «Parar» lo termina."),
    salvo: T("One a second, three in a burst, as on the wheel; the reason is shown when it is refused; the row is not there where the world hides the gestures or has no such piece.", "Uno por segundo, tres en ráfaga, como en la rueda; si se rechaza, se dice por qué; la fila no está donde el mundo oculta los gestos o no tiene la pieza.") },
  { id: "ir", entrada: "menu/ir", gesto: "apuntar", contexto: "menu", control: T("Wrist menu › People («Go to them»), ray + trigger", "Menú de la muñeca › Gente («Ir a su lado»), rayo + gatillo"),
    efecto: T("Takes you next to that person: the same request as the computer's «Go to them».", "Te lleva junto a esa persona: la misma petición que «Ir a su lado» en el ordenador."),
    salvo: T("A person's button is greyed out where trips between people are off (an AI's leaves a beacon to walk to); the server may still refuse and the reason is shown.", "El botón de una persona sale apagado donde los viajes entre personas están desactivados (el de una IA deja una baliza a la que andar); el servidor aún puede rechazarlo y se dice por qué.") },
  { id: "controles", entrada: "menu/controles", gesto: "apuntar", contexto: "menu", control: T("Wrist menu › VR settings › Controls, ray + trigger", "Menú de la muñeca › Ajustes de VR › Controles, rayo + gatillo"),
    efecto: T("Shows the controls sheet again in front of you (it comes up on entering and steps aside when the menu opens).", "Vuelve a enseñar la hoja de mandos delante de ti (sale al entrar y se aparta al abrir el menú)."),
    salvo: T("—", "—") },
  { id: "recentrar", entrada: "menu/recentrar", gesto: "apuntar", contexto: "menu", control: T("Wrist menu › VR settings › Recenter, ray + trigger", "Menú de la muñeca › Ajustes de VR › Recentrar, rayo + gatillo"),
    efecto: T("Puts your body under your head: the gap room-scale steps leave between where you stand and where the world has you (pads, zones and «within 2 m» measure from the body). Done once on entering when the gap is over 0.3 m.", "Pone tu cuerpo bajo tu cabeza: el desvío que dejan los pasos reales entre donde estás y donde el mundo te tiene (plataformas, zonas y «a menos de 2 m» miden desde el cuerpo). Se hace solo al entrar si el desvío pasa de 0,3 m."),
    salvo: T("Under 0.1 m there is nothing to do and it says so; only the view moves, the avatar's position is the server's.", "Con menos de 0,1 m no hay nada que hacer y lo dice; solo se mueve la vista, la posición del avatar es del servidor.") },
];

/** Two rows claim the same input in overlapping contexts (the same push or press means two things at once). Returns the pairs, empty when the table is sound. */
export function conflictos(tabla: readonly MandoVR[] = MANDOS_VR): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 0; i < tabla.length; i++) for (let j = i + 1; j < tabla.length; j++) {
    const a = tabla[i], b = tabla[j];
    if (a.entrada !== b.entrada || a.gesto !== b.gesto) continue;
    if (a.contexto === b.contexto || a.contexto === "cualquiera" || b.contexto === "cualquiera") out.push([a.id, b.id]);
  }
  return out;
}
