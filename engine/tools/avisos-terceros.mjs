// avisos-terceros: THIRD_PARTY_NOTICES.txt, made at build time from node_modules and from the files copied into the repo.
// The page's build writes it into dist/plaza (vite plugin below); the installer carries that folder; deploy-check reads it.
// Nothing here is written by hand except what a package or a copied file does not say about itself, and then with its reason.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const FICHERO = "THIRD_PARTY_NOTICES.txt";
const REPO = fileURLToPath(new URL("..", import.meta.url));
/** AGENTS.md: the licences a dependency may have. */
export const PERMITIDAS = ["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "CC0-1.0"];
/** Packages let in outside those rules (another licence, or no licence text): `"name": "reason"`. None today. */
export const DECLARADOS = {};
/** Our own stand-in (tools/vacio): not third party. */
export const PROPIOS = ["ndarray-pixels"];
const AVISO = /^(licen[cs]e|copying|notice|third[-_]?party)/i;

const leer = (ruta) => readFileSync(ruta, "utf8").replace(/\r\n?/g, "\n").trim();

/** The package.json and the licence texts of one package folder (its root, and codec/ where compiled codecs keep theirs). */
export function paquete(dir) {
  const p = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const textos = ["", "codec"].flatMap((sub) => (existsSync(join(dir, sub)) ? readdirSync(join(dir, sub)) : [])
    .filter((f) => AVISO.test(f)).sort().map((f) => {
      let t = leer(join(dir, sub, f));
      if (p.name === "vite") t = t.split("# Licenses of bundled dependencies")[0].trim(); // only vite's own code reaches the page
      return `--- ${sub ? `${sub}/` : ""}${f} ---\n${t}`;
    }));
  const licencia = typeof p.license === "string" ? p.license : "";
  return { nombre: p.name, version: p.version, licencia, textos };
}

/** Why this entry may not ship, or "" when it may. */
export function problema(e, declarados = DECLARADOS) {
  if (declarados[e.nombre] || e.motivo) return "";
  const alguna = (x) => x.replace(/[()]/g, "").split(/\s+OR\s+/).some((o) => o.split(/\s+AND\s+/).every((l) => PERMITIDAS.includes(l)));
  if (!alguna(e.licencia)) return `${e.nombre} ${e.version}: licence «${e.licencia || "not stated"}» is not one of ${PERMITIDAS.join(", ")}`;
  if (!e.textos.length) return `${e.nombre} ${e.version}: no licence text in the package`;
  return "";
}

/** The production packages of package-lock.json, as folders relative to the repo (links are our own stand-ins). */
export function deProduccion(repo = REPO) {
  const lock = JSON.parse(readFileSync(join(repo, "package-lock.json"), "utf8")).packages;
  return Object.entries(lock).filter(([k, v]) => k.startsWith("node_modules/") && !v.dev && !v.link).map(([k]) => k);
}

/** The package folder a bundled module comes from, or null when it is our own code. */
export function carpetaDeModulo(id, repo = REPO) {
  const virtual = /^\0(vite|rolldown)\//.exec(id);
  if (virtual) return join(repo, "node_modules", virtual[1]);
  return /^(.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(id.replace(/^\0/, ""))?.[1] ?? null;
}

/** Code and files of others that are copied into the repo or inside a package, under terms the package list does not say. */
export function copiados(repo = REPO) {
  const f = (r) => join(repo, r);
  const mit = (quien) => leer(f("LICENSES/MIT.txt")).replace("<year> <copyright holders>", quien);
  const apache = leer(f("node_modules/ses/LICENSE")).split("END OF TERMS AND CONDITIONS")[0].trim();
  const fuente = (familia, ficheros) => ({ nombre: `font ${familia}`, version: "(bundled file)", licencia: "OFL-1.1", textos: [leer(f(`apps/plaza/public/fuentes/${ficheros}`))],
    motivo: "a font file the page serves, not a code dependency; the SIL Open Font License allows redistribution with its text" });
  return [
    fuente("Alegreya", "LICENSE-Alegreya.txt"), fuente("Bebas Neue", "LICENSE-BebasNeue.txt"), fuente("Geist and Geist Mono", "LICENSE-Geist.txt"),
    { nombre: "Phosphor Icons", version: "(glyph paths copied into the page)", licencia: "MIT", textos: [mit("2023 Phosphor Icons (https://phosphoricons.com)")] },
    { nombre: "folio-2025 Foliage.js", version: "(parts copied into the tree crowns)", licencia: "MIT", textos: [mit("2025 Bruno Simon")] },
    { nombre: "Basis Universal transcoder", version: "(served at basis/, as shipped by three)", licencia: "Apache-2.0",
      textos: [`Binomial LLC, https://github.com/BinomialLLC/basis_universal\n\n${apache}`] },
    { nombre: "Zstandard decoder (zstddec)", version: "(inside three, examples/jsm/libs)", licencia: "not stated in the shipped file",
      textos: ["Compiled into three's zstddec.module.js. https://github.com/donmccurdy/zstddec-wasm"],
      motivo: "three (MIT) ships this file with no notice of its own for the wrapper or for the compiled Zstandard code; its terms are not asserted here" },
  ];
}

/** The head of one entry's section: what deploy-check looks for. */
const cabecera = (nombre, version) => `\n${"=".repeat(80)}\n${nombre} ${version}\nLicence: `;

/** The notices file: the same bytes for the same tree (sorted, no dates, no paths). Throws when something may not ship. */
export function avisos(entradas, declarados = DECLARADOS) {
  const mal = entradas.map((e) => problema(e, declarados)).filter(Boolean);
  if (mal.length) throw new Error(`third-party notices: fix it, or declare it with its reason in tools/avisos-terceros.mjs (DECLARADOS):\n  ${mal.join("\n  ")}`);
  const unicas = new Map(entradas.map((e) => [`${e.nombre} ${e.version}`, e]));
  const partes = [...unicas.keys()].sort().map((k) => {
    const e = unicas.get(k), motivo = declarados[e.nombre] ?? e.motivo;
    return `${cabecera(e.nombre, e.version)}${e.licencia || "not stated"}\n${motivo ? `Declared: ${motivo}\n` : ""}${"=".repeat(80)}\n\n${e.textos.join("\n\n") || "(no licence text in the package)"}\n`;
  });
  return `THIRD-PARTY NOTICES\n\nThe engine is AGPL-3.0-only. The page and the server also carry the work of others, listed here with its licence.\n${partes.join("")}`;
}

/** The whole file: production packages, what the page really bundles, and the copied files. */
export function generar(empaquetados = [], repo = REPO) {
  const carpetas = new Set([...deProduccion(repo).map((k) => join(repo, k)), ...empaquetados]);
  return avisos([...[...carpetas].map(paquete).filter((p) => !PROPIOS.includes(p.nombre)), ...copiados(repo)]);
}

/** Which of these package folders have no section with a text in `texto`: «name version». */
export function faltan(texto, carpetas) {
  return carpetas.map(paquete).filter((p) => !PROPIOS.includes(p.nombre)).filter((p) => {
    const i = texto.indexOf(cabecera(p.nombre, p.version));
    return i < 0 || (p.textos.length > 0 && !p.textos.every((t) => texto.includes(t)));
  }).map((p) => `${p.nombre} ${p.version}`);
}

/** The package folders under a node_modules folder (scopes opened, nested ones too). */
export function instalados(nm) {
  if (!existsSync(nm)) return [];
  return readdirSync(nm).filter((n) => !n.startsWith(".")).flatMap((n) => (n.startsWith("@") ? readdirSync(join(nm, n)).map((m) => join(nm, n, m)) : [join(nm, n)]))
    .flatMap((d) => [...(existsSync(join(d, "package.json")) ? [d] : []), ...instalados(join(d, "node_modules"))]);
}

/** Vite plugin: writes the file into the build from the modules that really ended in it; answers it in dev too. */
export function avisosTerceros() {
  return {
    name: "numinia-avisos-terceros",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if ((req.url ?? "").split("?")[0] !== `/${FICHERO}`) return next();
        res.setHeader("content-type", "text/plain; charset=utf-8");
        res.end(generar());
      });
    },
    generateBundle(_, bundle) {
      const ids = Object.values(bundle).flatMap((c) => c.moduleIds ?? []);
      this.emitFile({ type: "asset", fileName: FICHERO, source: generar(ids.map((id) => carpetaDeModulo(id)).filter(Boolean)) });
    },
  };
}
