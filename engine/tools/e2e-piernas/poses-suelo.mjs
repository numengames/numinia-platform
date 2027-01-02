// e2e leg GES1 (postures on the ground): no browser and no GPU. The page's own avatar code (createAvatares) dresses each house avatar and plays
// sitting, crouching and lying dead; every vertex of the body is read as the skeleton moves it (tools/medir-poses.ts). Right = once settled the
// lowest point of the body is within 1 cm under the ground and 3 cm over it (nothing sunk, nothing floating), on every avatar.
// GES2: the wheel's «Sentarse» is the floor sit, so it is judged a second way too: what a seated body rests on (the thighs and the underside of the
// buttock, `asiento_cm`) is within 5 cm over the ground and not under it, on every avatar — it sits on the floor, it does not hover on its toes.
// Usage: node tools/e2e-piernas/poses-suelo.mjs
import { AVATARES, medirPoses } from "../medir-poses.ts";
import { MOVIMIENTOS } from "../../features/gestos/movimientos.ts";

const ASIENTO_MAX_CM = 5, ASIENTO_MIN_CM = -1;
const ids = MOVIMIENTOS.filter((m) => m.suelo || m.apoya).map((m) => m.id);
const filas = [];
for (const a of AVATARES) filas.push(...await medirPoses(a, ids));
const flota = (f) => f.id === "sentarse" && !(f.asiento_cm >= ASIENTO_MIN_CM && f.asiento_cm <= ASIENTO_MAX_CM);
const mal = filas.filter((f) => !f.ok || flota(f));
for (const f of filas) console.error(`${f.avatar.padEnd(24)} ${f.id.padEnd(18)} final ${String(f.final_cm).padStart(6)} cm  ${f.id === "sentarse" ? `seat ${String(f.asiento_cm).padStart(5)} cm  ` : ""}${f.ok && !flota(f) ? "ok" : "FAIL"}`);
console.log(JSON.stringify({ leg: "poses-suelo", ok: mal.length === 0, posturas: ids, asiento_cm: Object.fromEntries(filas.filter((f) => f.id === "sentarse").map((f) => [f.avatar, f.asiento_cm])), mal: mal.map((f) => `${f.avatar}/${f.id}`) }));
process.exit(mal.length ? 1 : 0);
