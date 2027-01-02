// Vite's ambient types for the plaza page: `import "./x.css"` and `import.meta.env`.
/// <reference types="vite/client" />

// The words of the features' declarations, kept out of the first load (tools/describe-diferido.mjs): `import()` it, never import it at the top.
declare module "virtual:describe-funciones" {
  const textos: Record<string, { describe: string; state?: string; store?: string; intents: Record<string, string>; events: Record<string, string> }>;
  export default textos;
}
