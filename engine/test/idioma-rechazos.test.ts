// Rejections follow the world's language: no piece refuses with a literal that has no pair, and in an English world the
// pieces fixed so far never answer in Spanish. A static scan of features/ plus one live run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { API } from "typescript/unstable/sync";
import { createVirtualFileSystem } from "typescript/unstable/fs";
import { SyntaxKind } from "typescript/unstable/ast";
import { conMundo } from "../features/mundo.ts";
import frasesServer from "../features/frases/server.ts";
import { ID_BYTES, RITMO } from "../features/frases/feature.ts";

/** Unpaired literals still allowed, per piece (folder or loose file of features/). A ceiling: lower it when one is fixed. */
const PENDIENTES: Record<string, number> = {
  "colocar.ts": 5, "interruptor.ts": 1, ancestros: 2, asiento: 12, aspecto: 16, avatar: 2, baculo: 24, burbujas: 2, canasta: 10,
  capsulas: 1, cerradura: 4, cogibles: 9, dados: 5, dardos: 14, derribado: 10, elementos: 9, entorno: 3, espaciobase: 9,
  espacios: 29, espejo: 17, funciones: 3, inventario: 8, jetpack: 13, lectura: 1, lucha: 16, movedores: 4, naturaleza: 6, pesca: 4,
  trampolin: 2, trepar: 3, vuelo: 1,
  "ficha-mundo": 2, "interfaz-mundo": 3, "voz-ia": 2,
};

const RAIZ = fileURLToPath(new URL("../features/", import.meta.url));

/** Parses `{ name: code }` with the compiler's own parser and hands each file to `ver`. */
function analizar(ficheros: Record<string, string>, ver: (nombre: string, fuente: any) => void): void {
  const virtual: Record<string, string> = { "/v/tsconfig.json": JSON.stringify({ compilerOptions: { noLib: true, noResolve: true }, files: Object.keys(ficheros) }) };
  for (const [n, c] of Object.entries(ficheros)) virtual[`/v/${n}`] = c;
  const api = new API({ cwd: "/v", fs: createVirtualFileSystem(virtual) });
  try {
    const programa = api.updateSnapshot({ openProjects: ["/v/tsconfig.json"] }).getProjects()[0].program;
    for (const n of Object.keys(ficheros)) ver(n, programa.getSourceFile(`/v/${n}`)!);
  } finally { api.close(); }
}

function recorrer(n: any, ver: (n: any) => void): void { ver(n); n.forEachChild((h: any) => { recorrer(h, ver); }); }

const texto = (f: any, n: any): string => f.text.slice(n.pos, n.end).trim();
const conLetras = (t: string) => /\p{L}{2}/u.test(t);
const CADENAS = new Set([SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral]);

/** Does this expression put a bare literal in front of a person? A call that looks a key up (`tx`, `t`) and a choice by language are pairs. */
function suelto(f: any, e: any, constantes: Set<string>): boolean {
  const s = (x: any) => suelto(f, x, constantes);
  if (CADENAS.has(e.kind)) return conLetras(e.text);
  if (e.kind === SyntaxKind.TemplateExpression) return conLetras(e.head.text) || [...e.templateSpans].some((p: any) => conLetras(p.literal.text) || s(p.expression));
  if (e.kind === SyntaxKind.Identifier) return constantes.has(e.text);
  if (e.kind === SyntaxKind.ParenthesizedExpression) return s(e.expression);
  if (e.kind === SyntaxKind.ConditionalExpression) return !/idioma|lang/i.test(texto(f, e.condition)) && (s(e.whenTrue) || s(e.whenFalse));
  if (e.kind === SyntaxKind.BinaryExpression) return s(e.left) || s(e.right);
  if (e.kind === SyntaxKind.CallExpression) {
    if (e.expression.kind === SyntaxKind.PropertyAccessExpression) return s(e.expression.expression); // "…".replace(…), .slice(…)
    return texto(f, e.expression) === "cortar" && e.arguments.length > 0 && s(e.arguments[0]);
  }
  return false;
}

/** The expressions a file sends as the reason of a rejection: `rechazar*(who, reason)` and `emit("rechazado", { motivo })`. */
function motivos(f: any): any[] {
  const out: any[] = [];
  recorrer(f, (n) => {
    if (n.kind !== SyntaxKind.CallExpression) return;
    const nombre: string = n.expression.kind === SyntaxKind.PropertyAccessExpression ? n.expression.name.text : texto(f, n.expression);
    if (/^rechazar/.test(nombre) && n.arguments.length > 1) out.push(n.arguments[1]);
    const [evento, msg] = n.arguments;
    if (nombre !== "emit" || !evento || !CADENAS.has(evento.kind) || evento.text !== "rechazado" || msg?.kind !== SyntaxKind.ObjectLiteralExpression) return;
    for (const p of msg.properties) if (p.kind === SyntaxKind.PropertyAssignment && p.name.text === "motivo") out.push(p.initializer);
  });
  return out;
}

/** Per piece, where a bare literal is sent. Constants in capitals count wherever they are declared (some are imported),
 * so a first pass learns them and a second one counts. */
function contar(ficheros: Record<string, string>): Map<string, string[]> {
  const porPieza = new Map<string, string[]>(), constantes = new Set<string>();
  analizar(ficheros, (_nombre, f) => recorrer(f, (n) => {
    if (n.kind === SyntaxKind.VariableDeclaration && /^[A-Z][A-Z0-9_]+$/.test(n.name.text ?? "") && n.initializer && suelto(f, n.initializer, constantes)) constantes.add(n.name.text);
  }));
  analizar(ficheros, (nombre, f) => {
    for (const m of motivos(f)) {
      if (!suelto(f, m, constantes)) continue;
      const pieza = nombre.split("/")[0];
      porPieza.set(pieza, [...(porPieza.get(pieza) ?? []), `features/${nombre}:${f.text.slice(0, m.end).split("\n").length}`]);
    }
  });
  return porPieza;
}

const FEATURES = Object.fromEntries(readdirSync(RAIZ, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"))
  .map((f) => [f.replaceAll("\\", "/"), readFileSync(RAIZ + f, "utf8")]));

test("the scan tells a bare literal from a paired text", () => {
  const casos = ['"No hay nada."', "`No hay «${id}».`", "APAGADO", 'cortar("Nada que ver", 8)', 'tx("no_hay", { id })', 't(lang, "apagado")', 'lang === "es" ? "Está apagada" : "It is off"', "fallo"];
  const lineas = ['const APAGADO = "Está apagado.";', ...casos.map((c) => `rechazar(e, ${c});`), 'api.emit("rechazado", { motivo: "Nope, sorry." });'];
  assert.deepEqual(contar({ "x/a.ts": lineas.join("\n") }).get("x")?.map((s) => Number(s.split(":")[1])), [2, 3, 4, 5, 10]);
});

test("no piece refuses with a literal that has no pair, beyond what is pending", () => {
  const demas = [...contar(FEATURES)].filter(([pieza, sitios]) => sitios.length > (PENDIENTES[pieza] ?? 0))
    .map(([pieza, sitios]) => `${pieza}: ${sitios.length} unpaired (pending ${PENDIENTES[pieza] ?? 0}): ${sitios.join(", ")}`);
  assert.deepEqual(demas, [], "give each reason a text per language (a `tx(key)` table, as features/cerradura/textos.ts) instead of a literal");
});

/** The four reasons the fixed phrases give, in a world built with `idioma`: off, unknown id, silenced, too fast. */
function rechazosDeFrases(idioma: string | undefined): string[] {
  const [parte] = conMundo([frasesServer], () => undefined, () => {}, undefined, idioma === undefined ? {} : { idioma });
  const oidos: string[] = [], oyentes = new Map<string, (m: Record<string, unknown>) => boolean>();
  let decir: (from: number, msg: Record<string, unknown>) => void = () => {}, apagadas = true;
  parte.setup({
    estadoDe: () => ({ get: () => (apagadas ? { activa: false } : undefined) }), state: new Map(), tick: () => 0, who: () => undefined, onTick() {}, onLeave() {},
    on: (_verbo: string, fn: typeof decir) => { decir = fn; },
    listen: (_pieza: string, evento: string, fn: (m: Record<string, unknown>) => boolean) => { oyentes.set(evento, fn); },
    emit: (evento: string, msg: { motivo?: string }) => { if (evento === "rechazado") oidos.push(String(msg.motivo)); },
  } as unknown as Parameters<typeof parte.setup>[0]);
  decir(1, { id: "hello" });
  apagadas = false;
  decir(1, { id: "x".repeat(ID_BYTES) });
  oyentes.get("silencio")!({ quien: 1, segundos: 5 });
  decir(1, { id: "hello" });
  oyentes.get("silencio")!({ quien: 1, segundos: 0 });
  for (let i = 0; i <= RITMO.burst; i++) decir(1, { id: "hello" });
  return oidos;
}

test("an English world, or no language, hears the fixed phrases' reasons in English", () => {
  for (const idioma of ["en", "fr", undefined]) {
    const r = rechazosDeFrases(idioma);
    assert.equal(r.length, 4, String(idioma));
    [/switched off.*Features of this world/, /^Unknown phrase/, /^You are silenced/, /^Too fast/].forEach((re, i) => assert.match(r[i], re, String(idioma)));
  }
});

test("a Spanish world hears them in Spanish, and each fits the wire", () => {
  const r = rechazosDeFrases("es");
  assert.equal(r.length, 4);
  [/apagadas.*Funciones de este mundo/, /^No existe la frase «x+»/, /silencio/, /^Demasiado rápido/].forEach((re, i) => assert.match(r[i], re));
  for (const m of r) assert.ok(new TextEncoder().encode(m).length <= 160, m);
});
