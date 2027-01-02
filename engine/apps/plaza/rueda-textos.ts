// The gesture catalogue supplies Spanish names and descriptions. Keep the display language out of its ids and clips.
import { tx } from "../../packages/feature/src/idioma.ts";

const grupos: Record<string, string> = { social: "Social", acciones: "Actions", combate: "Combat", reacciones: "Reactions", lanzar: "Throw" };
const gestos: Record<string, [string, string]> = {
  saludar: ["Wave", "Wave your hand"], hablar: ["Talk", "Talk with your hands"], bailar: ["Dance", "Dance until you stop"],
  sentarse: ["Sit down", "Sit on the ground"], "charlar-sentado": ["Sit and talk", "Sit down and chat"], agacharse: ["Crouch", "Stay in a squat"],
  conducir: ["Drive", "Pretend to drive"], antorcha: ["Raise a torch", "Hold up an imaginary torch"],
  usar: ["Use", "Touch something in front of you"], coger: ["Pick up", "Pick something up from a table"], arreglar: ["Repair", "Kneel to fix something"],
  empujar: ["Push", "Push something heavy"], rodar: ["Roll", "Do a somersault in place"], flotar: ["Float", "Hover in place"],
  conjurar: ["Prepare a spell", "Prepare a spell and hold it"], "lanzar-hechizo": ["Cast a spell", "Release a spell"],
  jab: ["Jab", "Throw a quick punch"], directo: ["Straight punch", "Throw a strong punch"], tajo: ["Slash", "Swing a sword"],
  "en-guardia": ["On guard", "Take a guard stance with a sword"], apuntar: ["Aim", "Aim a pistol with both hands"],
  disparar: ["Shoot", "Fire once"], recargar: ["Reload", "Reload a pistol"], encajar: ["Take a hit", "React to a blow to the chest"],
  asentir: ["Nod", "Nod yes"], negar: ["Shake your head", "Shake your head no"], pensar: ["Think", "Put your hand to your chin"],
  senalar: ["Point", "Point ahead"], ay: ["Ouch!", "React to a blow to the head"], "manos-arriba": ["Hands up", "Raise your hands and keep them up"],
  "hacerse-el-muerto": ["Play dead", "Fall to the ground and stay there"], aplaudir: ["Clap", "Clap your hands four times"],
  lanzar: ["Throw", "Throw something overhand"],
};

export const nombreGrupo = (id: string, nombre: string): string => tx(grupos[id] ?? nombre, nombre);
export function textoGesto(m: { id: string; nombre: string; describe: string }): { nombre: string; describe: string } {
  const en = gestos[m.id];
  return { nombre: tx(en?.[0] ?? m.nombre, m.nombre), describe: tx(en?.[1] ?? m.describe, m.describe) };
}
