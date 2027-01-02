// vuelo — server part (H2). Asks the instance (`api.ordenar({ volar })`): the permission is the instance's (`puedeVolar`: the
// world's `vuelo`, or a feature's grant), so a page that sends `volar` on its own gets nothing. Landing (`activa: false`) is
// always allowed. Every change is written to the world's log.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { vuelo } from "./feature.ts";

export const NO_SE_VUELA = "En este mundo no se vuela: quien lo dirige lo permite en su entorno (vuelo).";

export const crearVuelo = () => serverPart(vuelo, (api: ServerApi) => {
  const vuelan = new Set<number>();
  const nombreDe = (e: number) => api.who(e)?.nombre ?? `Persona ${e}`;
  const volar = (e: number, activa: boolean) => {
    // landing always asks the instance: another piece (the jetpack) may have lifted this person off without this set knowing
    if (activa && vuelan.has(e)) { api.emit("vuela", { quien: e, activa }, { to: e }); return; }
    if (!api.ordenar(e, { volar: activa })) {
      api.emit("rechazado", { motivo: activa ? NO_SE_VUELA : "Ahora no puedes aterrizar." }, { to: e });
      return;
    }
    if (activa) vuelan.add(e); else vuelan.delete(e);
    api.emit("vuela", { quien: e, activa }, { to: e });
    api.log(`[vuelo] ${nombreDe(e)} ${activa ? "vuela" : "aterriza"}`);
  };
  api.on("volar", (e, m) => volar(e, m.activa !== false));
  api.onLeave((e) => { vuelan.delete(e); });
  // MOV1: tell the person whether they may fly (the phone shows its «Volar» button by it); asked again when who they are, or their role, changes
  const avisar = (e: number) => api.emit("permiso", { puede: api.puedeVolar(e) }, { to: e });
  api.onJoin(avisar);
  api.onIdentify((e) => avisar(e));
  api.listen("roles", "cambio", (m) => { avisar(Number(m.quien)); });
  api.ordenDeChat(["volar", "aterrizar"], (e, _partes, palabra) => {
    volar(e, palabra === "volar");
    return true;
  });
});

export default crearVuelo();
