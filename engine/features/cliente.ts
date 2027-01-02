// The game features the PAGE knows how to show and use. One line per feature; delete a line to remove it.
// Imported by apps/plaza/main.ts. A feature the server lacks just stays quiet. Recipe: docs/EXTENDER.md.
import type { ClientPart } from "../packages/feature/src/index.ts";
import gestos from "./gestos/client.ts";
import despertar from "./despertar/client.ts";
import objetos from "./objetos/client.ts";
import avatar from "./avatar/client.ts"; // H10: your avatar — house or uploaded .vrm, saved with your identity
import chat from "./chat/client.ts";
import frases from "./frases/client.ts"; // Y29: fixed phrases (the list and its panel: apps/plaza/frases.ts; bubbles in the page's language)
import misiones from "./misiones/client.ts"; // J5: two features: people (pnj) and quests (misiones)
import entorno from "./entorno/client.ts";
import director from "./director/client.ts"; // N6: the Game Director (the panel and the cards: apps/plaza/director.ts)
import elementos from "./elementos/client.ts";
import pesca from "./pesca/client.ts"; // v1: fishing (rod, float and the big «Recoger» button live in apps/plaza/pesca.ts)
import dardos from "./dardos/client.ts"; // v1: darts (the throwing view lives in apps/plaza/dardos.ts; the board on your wall in AR)
import canasta from "./canasta/client.ts"; // the hoop (its HUD lives in apps/plaza/canasta.ts)
import bienes from "./bienes/client.ts";
import lectura from "./lectura/client.ts"; // v1: paged reading (the reader panel lives in apps/plaza/lectura.ts)
import jetpack from "./jetpack/client.ts"; // v1: the backpack on the back, «E: ponerte la mochila», Fly / Land
import asiento from "./asiento/client.ts"; // v1: sitting down for real (the pose, the name on the seat, «E: levantarte»)
import trepar from "./trepar/client.ts"; // TRE1 (sim 11): climbing (the switch, key X, the phone button, the notices; the simulation climbs)
import voltereta from "./voltereta/client.ts"; // DSH1: the roll (switch, key Z, clip rodar; the server pushes the body)
import vozIa from "./voz-ia/client.ts"; // VOZ1: whether the AIs' spoken voice is on here (the page speaks their near lines)
import burbujas from "./burbujas/client.ts"; // v1: voice bubbles (the notice, the icon in «Gente»; the server decides who is heard)
import baculo from "./baculo/client.ts"; // v1: the Director's staff (pedestal, in hand, badge in «Gente»)
import espacios from "./espacios/client.ts"; // Y50b: own private spaces; the page keeps which one is yours and the switch (the panel apps/plaza/espacios.ts is lazy)
import sucesos from "./sucesos/client.ts"; // Y48b: world events; the page keeps the list, the switch and what the server tells (the card apps/plaza/sucesos.ts is lazy)
import dados from "./dados/client.ts"; // v1: dice the server rolls (the dice card and the tower's buttons: apps/plaza/dados.ts) // N10: digital goods — a chest's «objeto» becomes yours (signed receipt, inventory)

import teletransporte from "./teletransporte/client.ts"; // N16: «Gente» and the light of the trip (apps/plaza/gente.ts; packages/render/src/teletransporte.ts)
import capsulas from "./capsulas/client.ts"; // CAP2: the capsules in the action bar (the box is a server piece; its panel is a lazy chunk)
import web from "./web/client.ts";
import video from "./video/client.ts"; // video screens (the panel is apps/plaza/video-pantalla.ts)
import puertas from "./puertas/client.ts"; // J4: the slab on its hinge
import botones from "./botones/client.ts"; // J4: the cap on its post
import cogibles from "./cogibles/client.ts"; // J4: on the floor or in a hand (view.lleva); «Soltar» = Q
import naturaleza from "./naturaleza/client.ts"; // N4: relief, trees and grass (built by packages/render/src/naturaleza/naturaleza.ts)
import espacioBase from "./espaciobase/client.ts"; // H2: the espacio base — an empty night world whose ground is a luminous line mesh (packages/render/src/espacio-base/)
import impulso from "./impulso/client.ts"; // movement feel: the dash, a 6 m teleport along the ground (key T, a button on touch, a stick click in VR; the page says only the direction)
import vuelo from "./vuelo/client.ts"; // H2: fly with permission (the refusal is read aloud; the server decides)
import suelo from "./suelo/client.ts"; // D-045: the fade when the server puts you back on a safe spot
import contadores from "./contadores/client.ts"; // D-044: timers and counters (the sign is a label sprite; the panel lives in apps/plaza/contadores.ts)
import disparadores from "./disparadores/client.ts"; // D-041: the cable — a button on its post; the page only asks `pulsar`
import clave from "./clave/client.ts"; // C03: the questions of the world as data (apps/plaza/clave.ts asks and shows them)
import cerradura from "./cerradura/client.ts"; // D-042: the lock's data and its keypad (apps/plaza/cerradura.ts)
import movedores from "./movedores/client.ts"; // D-043: the model wherever the server says, right now (`view.place`)
import lucha from "./lucha/client.ts"; // L1: creatures drawn as the house block through view.place; «E: golpear»
import musica from "./musica/client.ts"; // PZ2: the speakers' cabinet and the Features switch (the sound itself is apps/plaza/musica.ts)
import trampolin from "./trampolin/client.ts"; // PZ1: the jump pads' slab and the Features switch
import aspecto from "./aspecto/client.ts"; // PZ3: the wardrobe's menu, the blink and the Features switch
import derribado from "./derribado/client.ts"; // Y45b: the label over who is down, the «Levantar» / «Pedir ayuda» buttons and the Features switch
import ancestros from "./ancestros/client.ts"; // v1: the Salón de los Ancestros (3D: packages/render/src/ancestros.ts; panel: apps/plaza/ancestros.ts)
import inventario from "./inventario/client.ts"; // Y1: the Reserva (panel in apps/plaza/inventario.ts)
import ia from "./ia/client.ts"; // ia-visible S3: read the public card of an AI with `iaPagina.de(entity)` (features/ia/client.ts)
import burbuja from "./burbuja/client.ts"; // ia-llamar S9: the shape of each AI's action bubble (`burbujaPagina.de(entity)`) and the «entras» that flashes it (packages/render/src/burbujas.ts draws it)
import llamar from "./llamar/client.ts"; // ia-llamar S11: how each AI is called here (`llamarPagina.puedeBoton(entity)`) and the intent behind «Hablar con ella» and E
import subtitulos from "./subtitulos/client.ts"; // V13: tells the server whether this page reads captions; the speaker's «CC» badge follows its answer
import sonido from "./sonido/client.ts"; // S6: the sounds of the house — the server says what sounds and with what seed; the page only mixes (view.sonido)
import explosion from "./explosion/client.ts"; // EFX4: a blast the server told this page about goes to the view (`view.efectos.explosion`)
import interruptores from "./funciones/client.ts"; // f1: the world's feature switches (`__numinia.funciones`; the panel is f3/v3)
import fichaMundo from "./ficha-mundo/client.ts"; // H7: the world's settings (title, picture, default avatar, people limit)
import espejo from "./espejo/client.ts"; // things from outside drawn as flat black-and-white shapes; the card to touch them is apps/plaza/espejo.ts (lazy)
import interfazMundo from "./interfaz-mundo/client.ts"; // floating screens, layer 2: the world's fixed screen spots (the page reads them through apps/plaza/capa-mundo.ts)
const funciones: ClientPart[] = [gestos, despertar, objetos, avatar, chat, frases, clave, ...misiones, entorno, elementos, pesca, lucha, derribado, trampolin, musica, aspecto, bienes, dardos, canasta, dados, espacios, sucesos, baculo, asiento, lectura, jetpack, trepar, voltereta, vozIa, burbujas, director, teletransporte, web, video, puertas, botones, cogibles, suelo, vuelo, naturaleza, espacioBase, fichaMundo, interfazMundo, interruptores, contadores, disparadores, cerradura, movedores, inventario, ancestros, capsulas, ia, burbuja, llamar, sonido, explosion, espejo, impulso, subtitulos];
export default funciones;
