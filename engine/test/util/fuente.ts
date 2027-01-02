// The code of a repository file without its comments, read with the compiler's own parser: for tests that assert the
// code does NOT contain something, so that a comment can neither break them nor satisfy them.
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { API } from "typescript/unstable/sync";
import { createVirtualFileSystem } from "typescript/unstable/fs";
import { SyntaxKind } from "typescript/unstable/ast";
import { createScanner } from "typescript/unstable/ast/scanner";

const EXTENSIONS = [".ts", ".mts", ".js", ".mjs", ".cjs"];
// The only tokens whose text may hold `//` or `/*`: outside them, those two always open a comment.
const LITERALS = new Set([
  SyntaxKind.StringLiteral, SyntaxKind.RegularExpressionLiteral, SyntaxKind.NoSubstitutionTemplateLiteral,
  SyntaxKind.TemplateHead, SyntaxKind.TemplateMiddle, SyntaxKind.TemplateTail,
]);

/** `[start, end)` of every literal of `text`, in order. */
function literals(name: string, text: string): [number, number][] {
  const files = { [`/v/${name}`]: text, "/v/tsconfig.json": JSON.stringify({ compilerOptions: { noLib: true, noResolve: true, allowJs: true }, files: [name] }) };
  const api = new API({ cwd: "/v", fs: createVirtualFileSystem(files) });
  try {
    const source = api.updateSnapshot({ openProjects: ["/v/tsconfig.json"] }).getProjects()[0].program.getSourceFile(`/v/${name}`)!;
    const scanner = createScanner(true);
    scanner.setText(source.text);
    const out: [number, number][] = [];
    const visit = (node: any): void => {
      if (LITERALS.has(node.kind)) {
        scanner.resetTokenState(node.pos); // node.pos includes the comments before the literal
        scanner.scan();
        out.push([scanner.getTokenStart(), node.end]);
      } else node.forEachChild(visit);
    };
    source.forEachChild(visit);
    return out.sort((a, b) => a[0] - b[0]);
  } finally { api.close(); }
}

/** `ruta` (from the repository root) without comments; a block comment keeps its line breaks, so line numbers hold. */
export function codigo(ruta: string): string {
  const ext = extname(ruta);
  if (!EXTENSIONS.includes(ext)) throw new Error(`codigo("${ruta}"): only ${EXTENSIONS.join(" ")} files have comments it can strip; read other files with readFileSync`);
  const text = readFileSync(new URL(`../../${ruta}`, import.meta.url), "utf8");
  const comment = /\/\/[^\r\n\u2028\u2029]*|\/\*[\s\S]*?\*\//g;
  const strip = (chunk: string) => chunk.replace(comment, (c) => (c[1] === "/" ? "" : c.replace(/[^\r\n]/g, "") || " "));
  let out = "", from = 0;
  for (const [start, end] of literals(`file${ext}`, text)) {
    // A literal that starts before `from` cannot happen in code that parses; keep the text once if it ever does.
    if (start < from) continue;
    out += strip(text.slice(from, start)) + text.slice(start, end);
    from = end;
  }
  return out + strip(text.slice(from));
}
