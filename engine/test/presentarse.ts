// For tests that open a bare socket: the server keeps at the door whoever does not say who it is, so they say it, as a page does.
import { encodeIdentityRequest } from "../packages/net/src/index.ts";

type Zocalo = { addEventListener(tipo: "open", f: () => void): void; send(b: Uint8Array): void };
/** The same socket, which asks for a guest identity as soon as it opens. */
export function presentado<T>(ws: T): T {
  const z = ws as Zocalo;
  z.addEventListener("open", () => z.send(encodeIdentityRequest("")));
  return ws;
}
/** For a `ClientSession`: a guest that keeps nothing. */
export const invitado = (): { load(): string; save(): void } => ({ load: () => "", save: () => {} });
