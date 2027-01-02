export type Aviso = { nombre: string; version: string; licencia: string; textos: string[]; motivo?: string };
export declare const FICHERO: string;
export declare function instalados(nm: string): string[];
export declare function paquete(dir: string): Aviso;
export declare function deProduccion(repo?: string): string[];
export declare function carpetaDeModulo(id: string, repo?: string): string | null;
export declare function avisos(entradas: Aviso[], declarados?: Record<string, string>): string;
export declare function generar(empaquetados?: string[], repo?: string): string;
export declare function faltan(texto: string, carpetas: string[]): string[];
export declare function avisosTerceros(): {
  generateBundle(this: { emitFile(f: { fileName: string; source: string }): void }, opciones: unknown, bundle: Record<string, { moduleIds: string[] }>): void;
};
