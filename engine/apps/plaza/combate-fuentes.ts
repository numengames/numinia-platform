// The `estado` / `carga` hooks the character HUD reads from the lucha client. Apart from combate.ts because the HUD needs them
// from the first line, while the skill slots land after the first frame (puertas-hud.ts).
import { CARGA_MAX } from "../../features/lucha/habilidades.ts";

type Fuente = { activo(): boolean; carga(): number; estado(): string | undefined };

/** The sources the page hands to hud-personaje.ts and the sheet. `actual` is absent (not undefined-returning) until there is fighting, because
 * the HUD reads «no `actual`» as «this page does not receive it» (row left out) and «`actual()` says nothing» as «Estable». */
export function fuentesDeLucha(lucha: Fuente) {
  return {
    estado: { get actual() { return lucha.activo() ? () => lucha.estado() : undefined; } },
    carga: { get actual() { return lucha.activo() ? () => ({ valor: lucha.carga(), max: CARGA_MAX }) : undefined; } },
  };
}
