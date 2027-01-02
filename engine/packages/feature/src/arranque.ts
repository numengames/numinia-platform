// What almost every piece needs at start: refuse with a reason, name a person, key a person, hear a chat order.
// They go through `this`, so a wrapper of the API (a switched-off piece) keeps its own emit and listen.
import type { ServerApi } from "./index.ts";
import { cortarBytes as cortar } from "./plano.ts";

export const arranque: Pick<ServerApi, "rechazar" | "nombreDe" | "clavePersona" | "ordenDeChat"> = {
  rechazar(this: ServerApi, entity, motivo) { this.emit("rechazado", { motivo: cortar(motivo, 160) }, { to: entity }); },
  nombreDe(this: ServerApi, entity) { return cortar(this.who(entity)?.nombre ?? `Persona ${entity}`, 40) || `Persona ${entity}`; },
  clavePersona(this: ServerApi, entity) { return this.who(entity)?.id ?? `e${entity}`; },
  ordenDeChat(this: ServerApi, palabras, fn) {
    this.listen("chat", "orden", (m) => {
      const partes = String(m.texto ?? "").trim().split(/\s+/), palabra = (partes[0] ?? "").toLowerCase();
      return palabras.includes(palabra) ? fn(Number(m.quien), partes, palabra) : false;
    });
  },
};
