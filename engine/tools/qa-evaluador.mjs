// qa-evaluador: adds the evaluator questions to the QA judges' dialogues (verdict → what failed → one observation → difficulty).
// Only pnj@1 content; the tester's engine logs the options chosen. The expected observation answer is marked in its own text.
// Usage: node tools/qa-evaluador.mjs [world folder] (idempotent). Also the last step of writeAdventures (qa-zones.mjs).
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const T = {
  en: { ok: "(expected)", verdict: "Did it work?", yes: "Yes", part: "Partly", no: "No", skip: "Skip the test", fail: "What failed?", fails: ["Placement or space", "I did not understand it", "Hard to control", "Error or slowness"], diff: "How hard was it?", diffs: ["Easy", "Normal", "Hard"] },
  es: { ok: "(esperado)", verdict: "¿Funcionó?", yes: "Sí", part: "En parte", no: "No", skip: "Saltar la prueba", fail: "¿Qué falló?", fails: ["Colocación o espacio", "No se entendía", "Control difícil", "Error o lentitud"], diff: "¿Qué dificultad ha tenido?", diffs: ["Fácil", "Normal", "Difícil"] },
};
// observation questions: [en, es]; the FIRST answer is the expected one
const PLACED = [["Is this station well placed?", "Yes, reachable and in plain view", "Something blocks or covers it", "It floats or is sunk", "I could not find it"], ["¿Está bien colocado lo de esta estación?", "Sí, a mano y a la vista", "Algo lo tapa o estorba", "Flota o está hundido", "No lo he encontrado"]];
const PLACED_KEYS = ["escaleras", "rampas", "bloques", "parkour", "materiales", "telas", "aforo", "video-local", "video-externo", "libro-abrir", "trepar", "clave-cerradura", "pantalla-poner", "auditorio", "holograma-hablar", "espacio-rincon", "listas-objetos"];
const ask = (en, es) => [en, es];
const SEEN = {
  impulso: ask(["What happened on the dash?", "About 6 m forward, golden trail", "It went through the wall or edge", "Nothing happened"], ["¿Qué ha pasado al dar el impulso?", "Unos 6 m hacia delante, estela dorada", "Atravesé la pared o el borde", "No ha pasado nada"]),
  "doble-salto": ask(["What happened on the second jump?", "I rose higher in mid-air", "It only fired on landing", "Nothing happened"], ["¿Qué ha pasado con el segundo salto?", "Subí más estando en el aire", "Solo saltó al tocar suelo", "No ha pasado nada"]),
  teletransporte: ask(["Where did you land?", "Where I asked, on firm ground", "Somewhere else", "Inside something or in the air", "I did not move"], ["¿Dónde has aterrizado?", "Donde pedí, en suelo firme", "En otro sitio", "Dentro de algo o en el aire", "No me he movido"]),
  chat: ask(["What happened to your message?", "It showed and Escape closed the chat", "It showed but Escape did not close", "It never showed"], ["¿Qué ha pasado con tu mensaje?", "Salió y Escape cerró el chat", "Salió pero Escape no lo cerró", "No ha salido"]),
  "cable-cubo": ask(["What did the squares do?", "First back to turquoise, second grey", "Both went back to turquoise", "Both stayed grey", "Nothing changed"], ["¿Qué han hecho los cuadrados?", "El primero volvió a turquesa, el segundo gris", "Los dos volvieron a turquesa", "Los dos quedaron grises", "No ha cambiado nada"]),
  "cable-hilos": ask(["What did you see on pressing Try?", "A dot ran the thread to the blast", "Blast without thread or dot", "Nothing happened"], ["¿Qué has visto al pulsar Probar?", "Un punto recorrió el hilo hasta la explosión", "Explosión sin hilo ni punto", "No ha pasado nada"]),
  "cable-espera": ask(["When did the step advance?", "About 2 s after the blast", "At once", "Never"], ["¿Cuándo avanzó el paso?", "Unos 2 s después de la explosión", "Al momento", "Nunca"]),
  "script-cuenta": ask(["On which press did it blast?", "The third and the sixth", "Every press", "Another one", "Never"], ["¿En qué pulsación estalló?", "En la tercera y la sexta", "En todas", "En otra", "Nunca"]),
  "clave-fallo": ask(["What happened with the wrong word?", "Rejected, with no hint", "Rejected, but it gave a hint", "It was accepted"], ["¿Qué ha pasado con la palabra equivocada?", "La rechazó sin dar pista", "La rechazó pero dio pista", "La dio por buena"]),
  "soltar-cosa": ask(["Where did the thing land?", "Where I stood, both times", "Somewhere else", "It vanished"], ["¿Dónde ha caído la cosa?", "Donde estaba yo, las dos veces", "En otro sitio", "Ha desaparecido"]),
  "mano-ocupada": ask(["What happened on taking a second thing?", "It said my hand was full", "I took both", "Nothing, with no message"], ["¿Qué pasó al coger otra cosa?", "Dijo que ya llevaba algo", "Cogí las dos", "Nada, sin ningún aviso"]),
  "pasarela-acepta": ask(["What appeared on accepting?", "The first stretch, in place", "A stretch, out of place", "Nothing"], ["¿Qué apareció al aceptar?", "El primer tramo, en su sitio", "Un tramo, mal colocado", "Nada"]),
  "pantalla-enlace": ask(["What did the screen do?", "Played, then cleared on removal", "Played but stayed", "It stayed dark"], ["¿Qué ha hecho la pantalla?", "Reprodujo y se fue al quitarlo", "Reprodujo pero no se quitó", "Se quedó oscura"]),
  "mando-desenchufar": ask(["What did the character do?", "Stopped at once", "Kept walking", "The page froze"], ["¿Qué hizo el personaje?", "Se paró al momento", "Siguió andando", "La página se congeló"]),
};
// a key may carry a prefix (colocar-pc, recoger-pc…): every «colocar-*» test is about placing
const observation = (key) => Object.hasOwn(SEEN, key) ? SEEN[key] : PLACED_KEYS.includes(key) || key.startsWith("colocar-") ? PLACED : null;

export function addEvaluation(dir) {
  let tests = 0, seen = 0;
  for (const [lang, k, folder, prefix] of [["en", 0, "aventura/pnj", "qa-juez-"], ["es", 1, "aventura/idiomas", "es.pnj.qa-juez-"]]) {
    for (const file of readdirSync(join(dir, folder)).filter((f) => f.startsWith(prefix))) {
      const path = join(dir, folder, file), pnj = JSON.parse(readFileSync(path, "utf8")), nodes = pnj.dialogo.nodos, t = T[lang];
      for (const name of Object.keys(nodes).filter((n) => n.startsWith("prueba-"))) {
        const key = name.slice(7), node = nodes[name], verdicts = node.opciones.filter((o) => o.qa);
        if (!verdicts.length || nodes[`d-${key}`]) continue;
        const advance = verdicts[0].accion, q = observation(key), next = q ? `o-${key}` : `d-${key}`;
        const go = (texto, ir) => ({ texto, ir, neutra: true });
        const old = node.texto.split(lang === "es" ? " ¿Cómo ha ido? " : " How did it go? ");
        node.texto = [`${old[0]} ${t.verdict}`, old[1] ? `${old[1]}` : ""].join(" ").trim();
        if (Buffer.byteLength(node.texto) > 400) node.texto = `${old[0]} ${t.verdict}`;
        node.opciones = [
          { ...go(t.yes, next), qa: verdicts[0].qa },
          { ...go(t.part, `f-${key}`), qa: verdicts[1].qa },
          { ...go(t.no, `f-${key}`), qa: verdicts[2].qa },
          { texto: t.skip, accion: advance },
        ];
        nodes[`f-${key}`] = { texto: t.fail, opciones: t.fails.map((x) => go(x, next)) };
        if (q) { const [question, ...answers] = q[k]; nodes[next] = { texto: question, opciones: answers.map((x, i) => go(x, `d-${key}`)) }; if (!k) seen++; }
        nodes[`d-${key}`] = { texto: t.diff, opciones: t.diffs.map((x) => ({ texto: x, accion: advance })) };
        if (!k) tests++;
      }
      writeFileSync(path, JSON.stringify(pnj, null, 2) + "\n");
    }
  }
  console.log(`evaluator: ${tests} tests, ${seen} with an observation question`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) addEvaluation(process.argv[2] ?? "plantillas/qa-range");
