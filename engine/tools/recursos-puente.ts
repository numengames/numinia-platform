// recursos-puente (A10-M7): everything the bridge's launcher takes from the repository around it, in one place, so that the one-file program can
// carry it inside: tools/empaquetar-puente.mjs replaces THIS module (same exports) with the texts themselves. Nothing else in the launcher may read
// a file of the repository by its path: next to the program there is no repository.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { infoMotor } from "../packages/server/src/version.ts";

const raiz = new URL("../", import.meta.url);
/** The text of a file of the engine (path from the repository's root), or null when it cannot be read. */
export function recurso(ruta: string): string | null { try { return readFileSync(new URL(ruta, raiz), "utf8"); } catch { return null; } }
/** sha256 of the house library's .glb, for the checker where there is no activos/ to read; empty here: the folder itself is read. */
export const MODELOS_DE_CASA: readonly string[] = [];
/** The engine this bridge comes from. */
export const version = (): string => infoMotor().build;
/** How the bridge and the key maker are started, for the messages that tell a person what to type. */
export const ORDEN_PUENTE = `node ${fileURLToPath(new URL("tools/mcp-mundo.ts", raiz))}`;
export const ORDEN_CLAVE = "node tools/agente.ts";
/** What `proponer` runs with Node to check a folder (the folder is added at the end). */
export const COMPROBADOR: readonly string[] = [fileURLToPath(new URL("tools/aventura.ts", raiz))];
/** The settings file next to the program (the one-file program only); null = the environment alone. */
export const AJUSTES: string | null = null;
