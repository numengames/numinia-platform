// objetos — the state and checks of the server part that its files share: server.ts builds it and hands it over.
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import type { Suelo } from "./geometria.ts";

export type Autor = { autor: string | null; nombre: string | null; cuando: string };
/** What any file of the server part needs: the engine, the world's words and how to say no. */
export type Base = {
  api: ServerApi;
  idioma: string;
  tx: (clave: string, vars?: Record<string, string | number>) => string;
  /** Tells `from` why not; always false, so a check can end with it. */
  rechazar: (from: number, motivo: string) => boolean;
};
/** What the verbs that live in their own file are handed. */
export type Obra = Base & {
  puede: (from: number) => boolean;
  /** The thing a verb is about, or nothing (already refused). `cambia` false = it is only read. */
  objeto: (from: number, id: unknown, cambia?: boolean) => Msg | undefined;
  apuntar: (from: number, item: { id: string; antes: Msg | null; video?: { archivo: string; sx: number } }, opts?: { mover?: boolean; lote?: string }) => void;
  /** A thing after a change of place, with its world box redone when it is solid. */
  conCaja: (id: string, o: Msg) => Msg;
  hecho: (from: number, id: string, accion: string, extra?: { oculto?: boolean }) => void;
  esIA: (e: number) => boolean;
  /** A06-M8: may `from` change this thing? (an AI only what it, or the person it acts for, signed) */
  suyo: (from: number, id: string) => boolean;
  /** The ground the shared states ask for right now. */
  sueloAhora: () => Suelo;
};
