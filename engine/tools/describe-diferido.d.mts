// Types for tools/describe-diferido.mjs.
export const MARCA: string;
export const MODULO_VIRTUAL: string;
export type AstNode = { type: string; start: number; end: number; [k: string]: unknown };
export function textosSueltos(decl: AstNode): AstNode[];
export function quitarDescribe(codigo: string, parse: (c: string) => AstNode): { codigo: string; cuantos: number };
export type TextosDeFuncion = { describe: string; state?: string; store?: string; intents: Record<string, string>; events: Record<string, string> };
export function textosDe(f: { describe: string; state?: { describe: string }; store?: { describe: string }; intents?: Record<string, { describe: string }>; events?: Record<string, { describe: string }> }): TextosDeFuncion;
export function leerTextos(repo: string): Promise<Record<string, TextosDeFuncion>>;
export function describeDiferido(o: { repo: string }): unknown;
