import { fx } from "../../packages/core/src/index.ts";
import { decodeLawZones, lawOffset } from "../../packages/core/src/law-zones.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import type { activeLaws } from "./leyes.ts";
import type { visualZones } from "./visual-zones.ts";

function notice(mask: number, language: string) {
  const es = language === "es";
  if (!mask) return es ? "Fin de la anomalía deliberada." : "Intentional anomaly ended.";
  const labels = es ? ["gravedad", "ritmo", "luz", "reloj solar", "escala del suelo"]
    : ["gravity", "pace", "light", "solar clock", "ground scale"];
  return (es ? "Anomalía deliberada: " : "Intentional anomaly: ") + labels.filter((_, i) => mask & (1 << i)).join(", ") + ".";
}

// Only installed for worlds that explicitly mark anomalies. No position or identity is persisted.
export function anomalyNotices(api: ServerApi, language: string, visual: ReturnType<typeof visualZones>) {
  const previous = new Map<number, number>();
  let markers: number[] = [], table: Int32Array | null = null;
  api.onLeave(e => { previous.delete(e); });
  api.onTick(() => {
    if (!table && !visual.marcada && !previous.size) return;
    for (const e of api.players()) {
      const p = api.position(e);
      if (!p) continue;
      const x = fx(p.x), z = fx(p.z);
      let mask = visual.marcada ? visual.marcas(x, z) : 0;
      if (table) {
        mask |= (markers[lawOffset(table, x, z, 0) / 6] & 1)
          | (markers[lawOffset(table, x, z, 1) / 6] & 2);
      }
      if (mask === (previous.get(e) ?? 0)) continue;
      if (mask) previous.set(e, mask); else previous.delete(e);
      api.emit("anomalia", { texto: notice(mask, api.idiomaDe(e) ?? language) }, { to: e });
    }
  });
  return (active: ReturnType<typeof activeLaws>) => {
    markers = active.markers;
    table = markers.some(m => m & 3) ? decodeLawZones(active.text) : null;
  };
}
