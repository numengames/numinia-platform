// The members of the piece API, read from the source with the compiler's own parser: name and signature (comments and
// spacing do not count). Used by test/api-piezas.test.ts against the table in packages/feature/src/api-piezas.ts.
import { API } from "typescript/unstable/sync";
import { createVirtualFileSystem } from "typescript/unstable/fs";
import { SyntaxKind } from "typescript/unstable/ast";
import { createScanner } from "typescript/unstable/ast/scanner";

export const INTERFACES = ["ServerApi", "ClientApi", "ViewHooks"];

function firma(texto: string): string {
  const s = createScanner(true); // true = comments and line breaks are not tokens
  s.setText(texto);
  let out = "", palabra = false;
  for (let t = s.scan(); t !== SyntaxKind.EndOfFile; t = s.scan()) {
    const x = s.getTokenText(), esPalabra = /^[\w$"'`]/.test(x);
    if (out && ((palabra && esPalabra) || /[:;,=|{]$/.test(out) || /^(=|\||\{|\})/.test(x))) out += " ";
    out += x; palabra = esPalabra;
  }
  return out.replace(/;$/, "");
}

/** `"ServerApi.on"` → its signature. */
export function miembros(fuente: string): Map<string, string> {
  const api = new API({ cwd: "/v", fs: createVirtualFileSystem({ "/v/tsconfig.json": `{"compilerOptions":{"noLib":true,"noResolve":true},"files":["api.ts"]}`, "/v/api.ts": fuente }) });
  try {
    const file = api.updateSnapshot({ openProjects: ["/v/tsconfig.json"] }).getProjects()[0].program.getSourceFile("/v/api.ts")!;
    const out = new Map<string, string>();
    for (const st of file.statements as any) {
      if (st.kind !== SyntaxKind.TypeAliasDeclaration || !INTERFACES.includes(st.name.text)) continue;
      for (const m of st.type.members) {
        const k = `${st.name.text}.${m.name.text}`;
        const f = firma(file.text.slice(m.pos, m.end));
        out.set(k, out.has(k) ? `${out.get(k)} & ${f}` : f); // overloads count as one member
      }
    }
    return out;
  } finally { api.close(); }
}
