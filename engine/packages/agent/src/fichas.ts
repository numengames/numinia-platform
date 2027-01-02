// Composition of client-side card descriptions for the body and its read-only viewer.
import type { Msg } from "../../feature/src/index.ts";
import { narrarCadena } from "../../../features/disparadores/cable-voz.ts";

/** A card is data, never policy. The material writer cleans the entire description. */
export function fichaParaAgente<T extends { feature: string; key: string; description?: string }>(c: T, reglas: ReadonlyMap<string, Msg>): T {
  const d = c.feature === "disparadores" && reglas.get(c.key);
  if (!d) return c;
  try {
    const receptores: unknown = JSON.parse(String(d.receptores));
    const alSalir: unknown = JSON.parse(String(d.alSalir ?? "[]"));
    if (!Array.isArray(receptores)) return c;
    const frase = narrarCadena({ ...d, receptores, alSalir });
    return { ...c, description: [frase, c.description].filter(Boolean).join(" ") };
  } catch { return c; } // retain the catalogue card on malformed state
}
