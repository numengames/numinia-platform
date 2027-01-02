// e2e leg ANI1, part 1 (automatic clips) — no browser, no GPU. The page's own avatar code (createAvatares) dresses a house avatar with its
// real clips and is fed, frame by frame at 60 fps, what the simulation would give it: an ordinary jump, a drop off a 12 m roof, a flight flag,
// a flight that ends in the air, a downed flag and a confirmed pick-up. Right = the clip the avatar's stats show (the same list
// `__numinia.view.avatares()` reads in a page) is the one the policy chose:
//   · an ordinary jump (1.5 m): the fall and landing clips are neither played nor even fetched
//   · a 12 m drop off a roof: «caer» only once it has been falling 0.35 s, then «aterrizar» once, then back to «quieto»; both files fetched then, not before
//   · flying (the flag the page reads from the simulation): «flotar» while it is on; not once it is off; a flight that ends 6 m up falls
//   · down (what features/derribado tells): the «derribado» move (clip «caer-muerto»), held, the lowest point of the body on the floor, gone when stood up
//   · a confirmed pick-up (features/cogibles): the «coger» move plays, then the avatar is back on its idle
// The browser half (a real server and page, the real fall of the simulation, a picture) is tools/e2e-piernas/avatares-auto.mjs.
// Usage: node tools/e2e-piernas/avatares-auto-vrm.mjs [nomad|skelly|polybot|astrodisco]     (the house avatar, default nomad). Prints JSON; exit 0 only if all is right.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as THREE from "three/webgpu";
import "../medir-poses.ts"; // the page-less environment (files for URLs, textures that need no decoding) is set up on import
import { createAvatares } from "../../packages/render/src/avatares.ts";
import { MOV_COGER } from "../../features/cogibles/client.ts";

const RAIZ = resolve(import.meta.dirname, "../..");
const AVATAR = process.argv[2] ?? "nomad", GRAVEDAD = 20, PASO_MS = 1000 / 60;
const cat = JSON.parse(readFileSync(join(RAIZ, "activos/avatares/catalogo.json"), "utf8"));
const url = (f) => `file://${join(RAIZ, f)}`;
const modelo = cat.modelos.find((m) => m.id.toLowerCase().includes(AVATAR));
if (!modelo) { console.error(`no avatar «${AVATAR}»: ${cat.modelos.map((m) => m.id).join(", ")}`); process.exit(2); }
const catalogo = {
  modelos: [{ nombre: modelo.nombre, url: url(modelo.fichero) }],
  animaciones: Object.fromEntries(Object.entries(cat.animaciones).map(([k, a]) => [k, { url: url(a.fichero), pasoPorCadera: a.pasoPorCadera, duracion: a.duracion }])),
};
const world = new THREE.Group();
const fuera = { vuela: false }, nivel = { y: 0 }; // the flight flag, and the height of the ground under the body (a roof, then the street)
const avs = createAvatares({ world, mobile: false, xr: () => false, catalogo, yo: () => 0, mando: () => true, suelo: () => nivel.y, volando: () => fuera.vuela });
const ancla = new THREE.Object3D(); world.add(ancla); // the capsule's centre: the feet stand 0.85 m under it
let ahora = 1e5;
performance.now = () => ahora; // the moves are timed by the page's clock (performance.now): one clock for all, so a move does not end before it starts
const cuadro = async (espera = 2) => { ahora += PASO_MS; avs.sync(ancla, new Map(), false, ahora); await new Promise((r) => setImmediate(r)); await new Promise((r) => setTimeout(r, espera)); };
const pies = (h) => { ancla.position.set(0, 0.85 + h, 0); };
const yo = () => avs.stats().lista.find((x) => x.id === "yo");
const cargadas = () => avs.stats().animaciones;
/** the clips in the order they showed, one entry per change (null = no clip yet) */
const secuenciaDe = () => { const s = []; return { ver() { const c = yo()?.clip ?? null; if (s.at(-1) !== c) s.push(c); return c; }, s }; };
const hasta = async (cond, maxMs, espera = 5) => { const t0 = Date.now(); while (Date.now() - t0 < maxMs) { await cuadro(espera); if (cond()) return true; } return false; };
/** free fall from `h` m at rest down to the ground: when the loop first showed (s of falling) and how long the fall took */
async function caer(h, q) {
  let t = 0, primera = null;
  for (;;) {
    t += 1 / 60;
    const y = h - 0.5 * GRAVEDAD * t * t;
    if (y <= 0) break;
    pies(y); await cuadro(8);
    if (q.ver() === "caer" && primera === null) primera = t;
  }
  pies(0);
  return { caidaS: +t.toFixed(2), caerDesdeS: primera === null ? null : +primera.toFixed(2) };
}

const fallos = [], out = { leg: "avatares-auto-vrm", avatar: modelo.nombre };
const mal = (t) => { fallos.push(t); };

// --- dress, settle on the idle ----------------------------------------------------------------------------------------------------------------
pies(0);
avs.precargar(["quieto"]);
for (let f = 0; f < 3000; f++) { await cuadro(); if (avs.raiz("yo") && cargadas().includes("quieto")) break; }
if (!avs.raiz("yo")) { console.error(`the avatar ${AVATAR} did not dress`); process.exit(2); }
for (let f = 0; f < 60; f++) await cuadro();
out.alEntrar = cargadas().slice().sort();
for (const c of ["caer", "aterrizar", "flotar", "caer-muerto", "coger"]) if (out.alEntrar.includes(c)) mal(`«${c}» was fetched before it was needed`);

// --- an ordinary jump ---------------------------------------------------------------------------------------------------------------------------
{
  const q = secuenciaDe(), v0 = Math.sqrt(2 * GRAVEDAD * 1.5);
  for (let t = 1 / 60; ; t += 1 / 60) {
    const h = v0 * t - 0.5 * GRAVEDAD * t * t;
    if (h <= 0) break;
    pies(h); await cuadro(); q.ver();
  }
  pies(0);
  for (let f = 0; f < 90; f++) { await cuadro(); q.ver(); }
  out.salto = { clips: q.s, cargadas: cargadas().slice().sort() };
  if (q.s.includes("caer") || q.s.includes("aterrizar")) mal("an ordinary jump played the fall or the hard landing: " + q.s.join(">"));
  if (cargadas().includes("caer") || cargadas().includes("aterrizar")) mal("an ordinary jump fetched the fall or landing files");
}

// --- a drop off a 12 m roof -----------------------------------------------------------------------------------------------------------------------
{
  nivel.y = 12; pies(12);
  for (let f = 0; f < 30; f++) await cuadro(); // standing on the roof
  const q = secuenciaDe();
  nivel.y = 0; // one step past the edge
  const c = await caer(12, q);
  for (let f = 0; f < 150; f++) { await cuadro(8); q.ver(); }
  out.caida = { alturaM: 12, ...c, clips: q.s, cargadas: cargadas().slice().sort() };
  if (c.caerDesdeS === null) mal("the 12 m drop never showed the fall loop: " + q.s.join(">"));
  else if (c.caerDesdeS < 0.35) mal(`the fall loop showed after ${c.caerDesdeS} s of falling (less than 0.35 s)`);
  const veces = q.s.filter((x) => x === "aterrizar").length;
  if (veces !== 1) mal(`the hard landing played ${veces} times after a 12 m drop (right: once): ${q.s.join(">")}`);
  if (q.s.includes("aterrizar") && q.s.indexOf("caer") > q.s.indexOf("aterrizar")) mal("the landing came before the fall loop: " + q.s.join(">"));
  if (q.s.includes("rodar")) mal("a fall off a roof showed the flip of a second jump: " + q.s.join(">"));
  if (!(cargadas().includes("caer") && cargadas().includes("aterrizar"))) mal("the fall and landing files were not fetched by the drop");
  const fin = await hasta(() => yo()?.clip === "quieto", 3000);
  out.caida.vuelveAQuieto = fin;
  if (!fin) mal("after the landing the idle did not come back: " + q.s.join(">"));
}

// --- flying ---------------------------------------------------------------------------------------------------------------------------------------
{
  pies(6); fuera.vuela = true;
  const sube = await hasta(() => yo()?.clip === "flotar", 4000);
  if (!sube) mal("flying did not show the floating loop: " + yo()?.clip);
  for (let f = 0; f < 60; f++) await cuadro();
  const sigue = yo()?.clip === "flotar";
  if (!sigue) mal("the floating loop did not hold while flying: " + yo()?.clip);
  // the flight ends 6 m up (the flag goes off): the body falls from there, and the fall counts from zero
  fuera.vuela = false;
  const q = secuenciaDe();
  const c = await caer(6, q);
  const baja = await hasta(() => yo()?.clip === "quieto", 3000);
  out.vuelo = { flotar: sube, sigue, alTerminar: { ...c, clips: q.s, vuelveAQuieto: baja } };
  if (q.s.includes("flotar")) mal("the floating loop stayed after the flight ended: " + q.s.join(">"));
  if (c.caerDesdeS !== null && c.caerDesdeS < 0.35) mal(`after a flight the fall loop showed at ${c.caerDesdeS} s (less than 0.35 s)`);
  if (!baja) mal("after the flight and the fall the idle did not come back: " + q.s.join(">"));
}

// --- down -------------------------------------------------------------------------------------------------------------------------------------------
{
  const _v = new THREE.Vector3(), mallas = [];
  avs.raiz("yo").traverse((o) => { if (o.isSkinnedMesh) mallas.push(o); });
  /** the lowest vertex of the body in the world (m): every vertex as the skeleton moves it */
  const bajo = () => {
    world.updateMatrixWorld(true);
    let min = Infinity;
    for (const m of mallas) { if (m.bindMode === "attached") m.bindMatrixInverse.copy(m.matrixWorld).invert(); m.skeleton.update(); const p = m.geometry.getAttribute("position"); for (let i = 0; i < p.count; i++) { m.getVertexPosition(i, _v).applyMatrix4(m.matrixWorld); if (_v.y < min) min = _v.y; } }
    return min;
  };
  pies(0);
  avs.derribado("yo", true);
  const echado = await hasta(() => yo()?.movimiento === "derribado" && yo()?.clip === "caer-muerto", 4000);
  if (!echado) mal(`down: the lying pose did not start (move ${yo()?.movimiento}, clip ${yo()?.clip})`);
  for (let f = 0; f < 4 * 60; f++) await cuadro(); // longer than the clip (3 s): held, not ended
  const sigue = yo()?.movimiento === "derribado";
  if (!sigue) mal("down: the lying pose did not hold after its clip ended: " + yo()?.movimiento);
  const b = bajo(), cm = Math.round(b * 1000) / 10;
  if (!(b >= -0.01 && b <= 0.03)) mal(`down: the lowest point of the body is ${cm} cm from the floor (right: -1 to 3 cm)`);
  avs.derribado("yo", false);
  const dePie = await hasta(() => yo()?.movimiento === null && yo()?.clip === "quieto", 3000);
  if (!dePie) mal(`down: standing up did not bring the idle back (move ${yo()?.movimiento}, clip ${yo()?.clip})`);
  out.derribado = { echado, sigue, bajoCm: cm, dePie };
}

// --- a confirmed pick-up -----------------------------------------------------------------------------------------------------------------------
{
  const q = secuenciaDe();
  if (!avs.movimiento("yo", MOV_COGER)) mal("the avatar cannot play the pick-up move");
  const coge = await hasta(() => q.ver() === "coger", 4000);
  if (!coge) mal("the pick-up did not show the «coger» clip: " + q.s.join(">"));
  const acaba = await hasta(() => { q.ver(); return yo()?.movimiento === null && yo()?.clip === "quieto"; }, 6000);
  if (!acaba) mal(`the pick-up did not end back on the idle (move ${yo()?.movimiento}, clip ${yo()?.clip})`);
  out.coger = { clips: q.s, coge, acaba };
}

out.errores = avs.stats().errores;
if (out.errores) mal(`the avatars code counted ${out.errores} error(s)`);
out.ok = fallos.length === 0; out.fallos = fallos;
console.log(JSON.stringify(out));
process.exit(fallos.length ? 1 : 0);
