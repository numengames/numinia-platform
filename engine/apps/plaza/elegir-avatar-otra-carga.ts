// The late download of elegir-avatar-otra.ts. The wardrobe panel is built only once, so nobody would ask again after a
// failure: mountWhenLoaded retries on its own (bounded), logs, mounts at most once and never rejects.
import { mountWhenLoaded } from "./bounded-load.ts";

type Piece = typeof import("./elegir-avatar-otra.ts");

export function cargarOtraVez(o: Parameters<Piece["montarOtraVez"]>[0], load: () => Promise<Piece> = () => import("./elegir-avatar-otra.ts")): void {
  mountWhenLoaded("ask-again", load, (m) => m.montarOtraVez(o));
}
