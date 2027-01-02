// Types for tools/empaquetar-puente.mjs.
export const ENTRADA: string;
export const SALIDA: string;
export const ENTRADA_PROGRAMA: string;
export const SALIDA_PROGRAMA: string;
export const RECURSOS: string[];
export type Paquete = { codigo: string; bytes: number; gz: number; version: string };
export function importsDe(codigo: string): string[];
export function empaquetarPuente(opciones?: { salida?: string; entrada?: string }): Promise<Paquete>;
export function empaquetarPrograma(opciones?: { salida?: string; nodeMinimo?: number }): Promise<Paquete>;
export function fichaDe(salida: string): Promise<{ motor: string; sha256: string; bytes: number; herramientas: string[] }>;
