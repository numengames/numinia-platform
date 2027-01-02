// e2e leg: the generated terrain's heights are computed in floating point (docs/DETERMINISM.md, the exception), so a browser
// page must reach the very same rounded integers as Node. No server and no page of the plaza: sim/terreno-malla.ts is bundled
// into a blank tab. Prints JSON (one fingerprint per terrain, both sides); exit 0 only when all are equal.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { rolldown } from "rolldown";
import { triangulosDeTerreno } from "../../packages/sim/src/terreno-malla.ts";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

const MUNDOS = [
  { semilla: 42, tamano: 400, plaza: 12, estanque: false, base: true },
  { semilla: 7, tamano: 400, plaza: 12, estanque: false, base: true },
  { semilla: 2147483647, tamano: 400, plaza: 12, estanque: false, base: true },
  { semilla: 1234, tamano: 200, plaza: 12, estanque: true },
  { semilla: 99, tamano: 400, plaza: 20, estanque: false },
  { semilla: 5, tamano: 100, plaza: 4, estanque: true },
];

/** FNV-1a 32 over the mesh integers. Self-contained: its source also runs inside the page. */
function huella(tris) {
  let h = 0x811c9dc5;
  for (const v of tris) for (let k = 0; k < 32; k += 8) h = Math.imul(h ^ ((v >>> k) & 255), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}

const bundle = await rolldown({ input: join(REPO, "packages/sim/src/terreno-malla.ts"), platform: "browser" });
const { output } = await bundle.generate({ format: "iife", name: "M" });
await bundle.close();

const node = MUNDOS.map((m) => huella(triangulosDeTerreno(m).tris));
const browser = await chromium.launch({ executablePath: CHROME });
let pagina = [];
const errors = [];
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addScriptTag({ content: output[0].code });
  pagina = await page.evaluate(`(() => { ${huella}; return ${JSON.stringify(MUNDOS)}.map((m) => huella(M.triangulosDeTerreno(m).tris)); })()`);
} catch (e) { errors.push(String(e)); } finally { await browser.close(); }

const mundos = MUNDOS.map((m, i) => ({ ...m, node: node[i], pagina: pagina[i] ?? null }));
const ok = errors.length === 0 && mundos.every((m) => m.node === m.pagina);
console.log(JSON.stringify({ ok, mundos, errors }, null, 2));
process.exit(ok ? 0 : 1);
