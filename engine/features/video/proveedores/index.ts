// The registry of video providers. Adding one = one file in this folder + one line here (R-1): nothing else changes.
import type { Proveedor } from "./tipos.ts";
import { local } from "./local.ts";
import { youtube } from "./youtube.ts";
import { twitch } from "./twitch.ts";
import { enlace } from "./enlace.ts";

export const PROVEEDORES: readonly Proveedor[] = [local, youtube, twitch, enlace];
export const PROVEEDOR_IDS: string[] = PROVEEDORES.map((p) => p.id);
export const proveedor = (id: string): Proveedor | undefined => PROVEEDORES.find((p) => p.id === id);
export type { Proveedor, Modo, ContextoRef } from "./tipos.ts";
