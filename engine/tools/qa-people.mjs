// qa-people: exactly one visible character per QA zone (eight). It offers every mission of its zone and answers the old guides' dialogues itself.
// pnj@1 allows 16 entries and 64 nodes per file, and one checklist nearly fills that; so each checklist keeps its own file as the
// character's «voice»: same name, no body, a step in front, and silent (no «E») unless that checklist is active for the player.
import { readFileSync, writeFileSync, readdirSync, rmSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { glb, JUDGES } from "./qa-zones.mjs";

const read = (f) => JSON.parse(readFileSync(f, "utf8")), write = (f, d) => writeFileSync(f, JSON.stringify(d, null, 2) + "\n");
// zone -> name, body (`from`: a person of the art-gallery template; `house`: the library; none: the house figure) and the guides it takes over
export const PEOPLE = {
  move: { name: "Nara", from: "ana", guides: ["guide-qa"] },
  view: { name: "Iris", from: "iris", guides: ["guide-word"] },
  headset: { name: "Vega", guides: [] },
  screens: { name: "Orion", house: "robot", scale: 0.5, guides: ["astronomo"] },
  ai: { name: "Teo", from: "teo", guides: [] },
  games: { name: "Moni", house: "bolita-bn", y: 0.24, guides: ["guide-games"] },
  build: { name: "Bruno", from: "critico", guides: [] },
  interface: { name: "Alma", from: "comisaria", guides: ["guide-book", "guide-map", "guide-objects", "guide-people"] },
};
const T = {
  en: { hi: (n, z) => `I am ${n}. I look after zone ${z}. What shall we test?`, more: "More tests", bye: "Not now", other: "Other tests", start: "List started. Do the test the list shows, then come back to me.", ok: "Understood", guide: "Guided", busy: "That list is under way. Stand in front of me and talk to me again to mark the test." },
  es: { hi: (n, z) => `Soy ${n}. Cuido la zona ${z}. ¿Qué probamos?`, more: "Más pruebas", bye: "Ahora no", other: "Otras pruebas", start: "Lista empezada. Haz la prueba que marca la lista y vuelve conmigo.", ok: "Entendido", guide: "Guiada", busy: "Esa lista está en marcha. Ponte delante de mí y háblame otra vez para marcar la prueba." },
};
const EXTRA = { build: ["cable-cadena", "cable-colores", "cable-cubo", "cable-espera", "cable-hilos", "cable-lista", "script-cuenta"], interface: ["listas-aventuras"] };
const cut = (s, n) => { let r = s; while (Buffer.byteLength(r) > n) r = r.slice(0, -1); return r.trim(); };

export function onePerZone(dir, zoneInfo) {
  const act = join(dir, "datos/activos"), src = "plantillas/art-gallery", library = read("features/objetos/biblioteca.json").modelos;
  const empty = glb([[[0, -0.01, 0], [0.001, -0.01, 0], [0.001, -0.01, 0.001], [0, -0.01, 0.001], "#14110F"]]), none = createHash("sha256").update(empty).digest("hex");
  writeFileSync(join(act, `${none}.glb`), empty);
  const owner = Object.fromEntries(Object.entries(PEOPLE).flatMap(([zone, p]) => p.guides.map((g) => [g, zone])));
  for (const [lang, folder, pre, mis] of [["en", "aventura/pnj", "", "aventura/misiones/"], ["es", "aventura/idiomas", "es.pnj.", "aventura/idiomas/es.misiones."]]) {
    const t = T[lang], f = (id) => join(dir, folder, `${pre}${id}.json`), title = (id) => read(join(dir, `${mis}${id}.json`)).titulo.replace(/^\d [^·]*· /, "");
    for (const [zone, p] of Object.entries(PEOPLE)) {
      const z = zoneInfo[zone], label = `${z.n} · ${z[lang]}`, look = { escala: p.scale ?? 1 }, entradas = [], nodos = {}, offers = [];
      const bye = { texto: t.bye, accion: { tipo: "despedir" } }, ok = { texto: t.ok, accion: { tipo: "despedir" } };
      if (p.from) { Object.assign(look, read(join(src, "aventura/pnj", `${p.from}.json`)).apariencia); copyFileSync(join(src, "datos/activos", `${look.modelo}.glb`), join(act, `${look.modelo}.glb`)); }
      else if (p.house) look.modelo = library.find((m) => m.id === p.house).modelo;
      for (const g of p.guides) { // the guide's whole dialogue moves in, its nodes prefixed
        const old = read(f(g)), d = old.dialogo, k = (n) => `${g.replace("guide-", "")}-${n}`;
        for (const [n, node] of Object.entries(d.nodos)) {
          const opciones = node.opciones.map((o) => ({ ...o, ...(o.ir ? { ir: k(o.ir) } : {}), ...(o.ir_fallo ? { ir_fallo: k(o.ir_fallo) } : {}), ...(o.irFallo ? { irFallo: k(o.irFallo) } : {}) }));
          nodos[k(n)] = { ...node, opciones: opciones.length < 4 && !opciones.some((o) => o.accion?.tipo === "avanzar_paso") ? [...opciones, { texto: t.other, ir: "menu" }] : opciones };
        }
        const si = (e) => (Array.isArray(e.si) ? e.si : e.si ? [e.si] : []);
        for (const e of d.entradas) if (si(e).some((c) => c.estado === "activa")) entradas.push({ si: e.si, nodo: k(e.nodo) });
        offers.push({ texto: cut(`${t.guide}: ${old.oficio || old.nombre}`, 80), ir: k((d.entradas.find((e) => si(e).some((c) => c.estado === "disponible")) ?? d.entradas.at(-1)).nodo) });
        rmSync(f(g));
      }
      const judges = Object.keys(JUDGES).filter((j) => JUDGES[j] === zone);
      judges.forEach((j, i) => {
        const id = `qa-juez-${j}`, voice = read(f(id)), all = voice.dialogo.nodos;
        const mision = voice.dialogo.entradas.map((e) => [e.si].flat()[0]?.mision).find(Boolean), a = ((i - (judges.length - 1) / 2) * 35 + z.giro) * Math.PI / 180;
        voice.dialogo.entradas = voice.dialogo.entradas.filter((e) => [e.si].flat().some((c) => c?.estado === "activa"));
        const used = new Set(voice.dialogo.entradas.map((e) => e.nodo));
        for (const n of used) for (const o of all[n].opciones ?? []) for (const w of [o.ir, o.ir_fallo, o.irFallo]) if (w) used.add(w);
        voice.dialogo.nodos = Object.fromEntries(Object.entries(all).filter(([n]) => used.has(n)));
        write(f(id), Object.assign(voice, { nombre: p.name, oficio: cut(label, 40), apariencia: { modelo: none, escala: 1 }, posicion: { x: +(z.x + Math.sin(a) * 0.3).toFixed(2), z: +(z.z + Math.cos(a) * 0.3).toFixed(2) }, giro: z.giro, radio: 4, reposo: false, mira: false }));
        entradas.push({ si: { mision, estado: "activa" }, nodo: "en-curso" });
        offers.push({ texto: cut(title(mision), 80), accion: { tipo: "dar_mision", mision }, ir: "empieza" });
      });
      for (const m of EXTRA[zone] ?? []) offers.push({ texto: cut(title(m), 80), accion: { tipo: "dar_mision", mision: m }, ir: "empieza" });
      nodos.empieza = { texto: t.start, opciones: [ok] };
      nodos["en-curso"] = { texto: t.busy, opciones: [{ texto: t.other, ir: "menu" }, ok] };
      for (let i = 0; i < offers.length; i += 3) nodos[i ? `menu-${i / 3}` : "menu"] = { texto: t.hi(p.name, label), opciones: [...offers.slice(i, i + 3), i + 3 >= offers.length ? bye : { texto: t.more, ir: `menu-${i / 3 + 1}` }] };
      entradas.push({ nodo: "menu" });
      write(f(`zona-${zone}`), { formato: "pnj@1", id: `zona-${zone}`, nombre: p.name, oficio: cut(label, 40), descripcion: cut(label, 140), apariencia: look, posicion: { x: z.x, z: z.z, ...(p.y ? { y: p.y } : {}) }, giro: z.giro, radio: 4, dialogo: { entradas, nodos } });
      if (entradas.length > 16 || Object.keys(nodos).length > 64) console.log(`people: ${zone} over the limits (${entradas.length} entries, ${Object.keys(nodos).length} nodes)`);
    }
    const where = lang === "en" ? "aventura/misiones" : "aventura/idiomas";
    for (const file of readdirSync(join(dir, where)).filter((x) => lang === "en" || x.startsWith("es.misiones."))) { // the missions point at the character, not at the old guides
      const m = read(join(dir, where, file));
      for (const s of m.pasos ?? []) if (owner[s.pnj]) s.pnj = `zona-${owner[s.pnj]}`;
      write(join(dir, where, file), m);
    }
  }
}
