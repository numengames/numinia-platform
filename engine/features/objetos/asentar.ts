// objetos — B4, settling: every thing keeps its height over the ground, by hand (`asentar`) and when the ground changes.
import type { Msg } from "../../packages/feature/src/index.ts";
import { PASO } from "./feature.ts";
import { q, sueloDe, sueloDeClave } from "./geometria.ts";
import type { Suelo } from "./geometria.ts";
import { emisorDe } from "./emisor.ts";
import type { Emisores } from "./emisor.ts";
import type { Obra } from "./obra.ts";

export function escucharAsentar({ api, tx, rechazar, puede, hecho, esIA, suyo, sueloAhora, emisores }: Obra & { emisores: Emisores }): void {
  // B4: put every thing back on the ground that is there now, at the height over it it keeps. `desde` = the ground they stood on until now (read from the
  // saved key): the height over it is then measured from where the thing IS, so a store that never had (or lost) `s:<id>` cannot sink a thing to 0.
  // Without it (the manual verb, an unknown key) the height is the stored `s:<id>`, 0 if it has none. Pinned things too: the ground moved under them.
  // A solid thing's box only moves up or down with it (a translation: never rebuilt from the stored own box, which an old world may hold in world space).
  // Returns how many moved. The `antes` of the undo stacks are left alone (undo re-reads the height over the ground then).
  const asentarTodo = (desde: Suelo | null = null) => {
    const suelo = sueloAhora();
    let n = 0;
    for (const id of api.state.keys()) {
      const o = api.state.get(id);
      if (!o || emisores.atado(id)) continue; // a sound that comes out of a thing goes with it, below
      const x = Number(o.x), z = Number(o.z);
      const guardado = Number(api.store.get(`s:${id}`) ?? 0);
      const sobre = desde ? Number(o.y) - desde.altura(x, z) : guardado;
      const alto = Number.isFinite(sobre) ? sobre : 0;
      const y = q(suelo.altura(x, z) + alto, PASO.pos);
      if (desde && q(alto, PASO.pos) !== guardado) api.store.set(`s:${id}`, q(alto, PASO.pos)); // heal a stale height, so the next change starts right
      if (y === o.y) continue;
      const dy = y - Number(o.y), r = (v: number) => q(Math.max(-2000, Math.min(2000, v)), PASO.pos);
      api.state.set(id, o.solido === true ? { ...o, y, by0: r(Number(o.by0) + dy), by1: r(Number(o.by1) + dy) } : { ...o, y });
      n++;
    }
    emisores.todos();
    return n;
  };
  /** Would the ground the proposed shared state asks for move a thing that is not `from`'s? (same height rule as `asentarTodo`) */
  const moveriaAjeno = (from: number, base: Msg | undefined, nat: Msg | undefined) => {
    const suelo = sueloDe(base, nat);
    if (suelo.clave === sueloAhora().clave) return false;
    return api.state.keys().some((id) => {
      if (suyo(from, id)) return false;
      const o = api.state.get(emisores.atado(id) ? emisorDe(api.state.get(id)) : id); // a sound that comes out of a thing moves if that thing does
      if (!o) return false;
      const sobre = Number(o.y) - sueloAhora().altura(Number(o.x), Number(o.z));
      return q(suelo.altura(Number(o.x), Number(o.z)) + sobre, PASO.pos) !== o.y;
    });
  };
  api.listen("espacio-base", "suelo", (m) => moveriaAjeno(Number(m.quien), JSON.parse(String(m.valor)) as Msg, api.estadoDe("naturaleza").get("mundo")));
  api.listen("naturaleza", "suelo", (m) => moveriaAjeno(Number(m.quien), api.estadoDe("espacio-base").get("mundo"), JSON.parse(String(m.valor)) as Msg));
  api.on("asentar", (from) => {
    if (!puede(from)) return;
    if (esIA(from) && !api.puede(from, "construir-ajeno")) return void rechazar(from, tx("ajeno")); // A06-M8: it moves everything
    const n = asentarTodo();
    api.log(`[objetos] asentados por la entidad ${from}: ${n} movidos`);
    hecho(from, "", "asentar");
  });
  // ... and by itself when the ground changes (the base switched on or off, another seed, the nature on or off). The key is kept in the store, so a
  // world whose files changed while the server was down settles at start too; with no key saved yet (first run, older store) it only records it.
  api.onTick(() => {
    const clave = sueloAhora().clave, antes = api.store.get("suelo");
    if (clave === antes) return;
    api.store.set("suelo", clave);
    if (antes === undefined) return;
    const n = asentarTodo(typeof antes === "string" ? sueloDeClave(antes) : null);
    api.log(`[objetos] el suelo cambió (${String(antes)} → ${clave}): ${n} objeto(s) asentados`);
  });
}
