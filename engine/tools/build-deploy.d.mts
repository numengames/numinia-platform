// Types for tools/build-deploy.mjs.
export const NODE: { version: string; sha256: { x64: string; arm64: string } };
export function serverPackages(): string[];
export function stageTemplates(app: string): void;
export function stageApp(app: string): void;
export function stageWeb(page: string, www: string): void;
export function fillTemplate(template: string, datos: { build: string; payloadB64: string }): string;
export const OPTIMIZAR_DEPS: string[];
export const APPS_DEPS: string[];
