// e2e leg «sitios-pantallas» (A7): the three layers of a window's spot, end to end, with two browsers (two contexts = two players).
//   layer 3, the player: B drags People by its title bar → it opens there again, and after a reload (the spot is stored as fractions on B's device);
//   layer 2, the world: the owner A drags Phrases, presses «Fix for this world» → B (not reloaded) opens Phrases at A's spot and is told; People stays B's own;
//   «the player's own wins»: B drags Phrases elsewhere → it stays there after closing and after a reload, A still sees the world's;
//   «Reset» → B's own spots are gone: Phrases at the world's, People back in the middle;
//   «Remove the world's» → B's OPEN Phrases goes back to the middle at once, no reload.
// Covered also (in more detail, with a frame and a hidden frame) by fijar-mundo.mjs: the owner's block, the notice, the late guest, the list's labels. This leg
// keeps to what a player does with the mouse on two windows, and to the order of the layers. Needs the server started with MOTOR_ADMIN=codigo-de-administracion-largo.
// Gets BASE (?webgl2&server=…) like the other legs; SHOTS=<dir> saves photos; VIEW=1600x900 changes the window size (default 1280x720).
import { entorno, sleep, ayudas } from "./datos/sitios-ayudas.mjs";
import { crearFoto } from "./_arnes.mjs";
import { puertaLibro } from "./_puerta-libro.mjs";
const { chromium, CHROME, BASE, ADMIN, SHOTS } = entorno();
const [VW, VH] = (process.env.VIEW ?? "1280x720").split("x").map(Number);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const r = { ok: true, fallos: [] };
const mal = (m) => { r.ok = false; r.fallos.push(m); };
const foto = crearFoto(SHOTS, `sitios-pantallas-${VW}x${VH}-`);
const { listo, abrir, nuevoCtx, caja, cerca, origen, abrirEditor, cerrarEditor, vigilar, avisos, aviso, hay } = ayudas({ browser, mal, BASE, viewport: { width: VW, height: VH } });

const pagina = {};
const abrirV = async (p, id) => {
  await puertaLibro(p, id === "gente" ? "ir-gente" : "frases");
  await p.waitForFunction((i) => document.getElementById(i)?.open, id, { timeout: 5000 }).catch(async (e) => { mal(`${p === pagina.A ? "owner" : "player"}: ${id} did not open on click (${await p.evaluate((i) => `open=${document.getElementById(i)?.open} modal=${!!document.querySelector("dialog:modal")} vida=${document.getElementById("avisos")?.textContent?.slice(-60)}`, id)})`); throw e; });
  await sleep(300); return caja(p, id);
};
const cerrarV = async (p, id) => {
  const panel = p.locator(`#${id}[open]`);
  await panel.locator("header").getByRole("button", { name: /^(Close|Cerrar)$/ }).click();
  await panel.waitFor({ state: "hidden", timeout: 5000 });
  if (await p.evaluate(i => document.getElementById(i).open, id)) mal(`the X did not close ${id}`);
};
// drag the window by its title bar with the mouse, as a player does
const arrastrar = async (p, id, dx, dy) => {
  const h = await p.evaluate((i) => { const b = (document.querySelector(`#${i} header h2`) ?? document.querySelector(`#${i} header`)).getBoundingClientRect(); return { x: b.left + 10, y: b.top + b.height / 2 }; }, id);
  await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x + dx / 2, h.y + dy / 2, { steps: 5 }); await p.mouse.move(h.x + dx, h.y + dy, { steps: 5 }); await p.mouse.up();
  await sleep(250);
};
const guardado = (p, id) => p.evaluate((i) => localStorage.getItem(`numinia.panel.${i}`), id);
const clavesPanel = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("numinia.panel.")));
const distinto = (a, b, min, m) => { if (!a || !b || Math.abs(a.x - b.x) < min && Math.abs(a.y - b.y) < min) mal(`${m}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`); };
const recargar = async (p) => { await p.reload(); await listo(p); await sleep(1500); await vigilar(p); };

try {
  const ctxA = await nuevoCtx();
  const A = await abrir(ctxA, "owner"); pagina.A = A; await vigilar(A);

  // 0. A becomes the owner and starts from a world that fixes nothing (a run that died halfway leaves the world's layer behind)
  await A.evaluate((c) => globalThis.__numinia.chat.decir(`/dueño ${c}`), ADMIN);
  let tiene = false;
  for (let i = 0; i < 30 && !tiene; i++) { await sleep(400); await abrirEditor(A); tiene = await hay(A, "#editar-fijar"); if (!tiene) await cerrarEditor(A); }
  if (!tiene) { mal("the owner never got «Fix for this world»"); throw new Error("no owner"); }
  if (await A.evaluate(() => !document.getElementById("editar-quitar-mundo").disabled)) {
    await A.evaluate(() => document.getElementById("editar-quitar-mundo").click());
    await A.waitForFunction(() => document.getElementById("editar-quitar-mundo").disabled, null, { timeout: 10000 }).catch(() => mal("could not clear the world's layer before starting"));
  }
  await cerrarEditor(A);

  const ctxB = await nuevoCtx();
  const B = await abrir(ctxB, "player"); await vigilar(B);
  // where the engine puts them (the middle), for the end
  const frasesCentro = await abrirV(B, "frases"); await cerrarV(B, "frases");
  const genteCentro = await abrirV(B, "gente"); await cerrarV(B, "gente");
  r.centro = { frases: frasesCentro, gente: genteCentro };
  if (!frasesCentro || !genteCentro) throw new Error("the windows did not open");
  if (await guardado(B, "gente") || await guardado(B, "frases")) mal("the player starts with spots already stored");

  // 1. layer 3 alone: B drags People (300 left, 60 down), closes it, opens it: same spot; reload: same spot
  await abrirV(B, "gente"); await arrastrar(B, "gente", -300, 60);
  const genteB = await caja(B, "gente");
  if (Math.abs(genteB.x - (genteCentro.x - 300)) > 3 || Math.abs(genteB.y - (genteCentro.y + 60)) > 3) mal(`dragging People by (-300, +60) gave ${JSON.stringify(genteB)} from ${JSON.stringify(genteCentro)}`);
  const gAlmacen = await guardado(B, "gente");
  if (!gAlmacen || !/"fx"/.test(gAlmacen)) mal(`the player's spot for People is not stored as fractions: ${gAlmacen}`);
  await foto(B, "1-gente-movida");
  await cerrarV(B, "gente");
  cerca(await abrirV(B, "gente"), genteB, 2, "People did not come back where it was left");
  await cerrarV(B, "gente");
  await recargar(B);
  cerca(await abrirV(B, "gente"), genteB, 2, "People is not at the player's spot after a reload");
  await cerrarV(B, "gente");
  await abrirEditor(B);
  if (await origen(B, "gente") !== "jugador") mal(`the list should say People is the player's, says ${await origen(B, "gente")}`);
  await cerrarEditor(B);

  // 2. layer 2: the owner drags Phrases (300 left, 60 down) and fixes it for the world
  const frasesA0 = await abrirV(A, "frases"); await arrastrar(A, "frases", -300, 60);
  const mundoFrases = await caja(A, "frases");
  distinto(mundoFrases, frasesA0, 100, "the owner's drag of Phrases did not move it");
  await cerrarV(A, "frases");
  await abrirEditor(A);
  await A.evaluate(() => document.getElementById("editar-fijar").click());
  await A.waitForFunction(() => /Saved for this world|Guardado para este mundo/.test(document.getElementById("editar-aviso")?.textContent ?? ""), null, { timeout: 10000 }).catch(() => mal(`the owner got no «saved» notice: «${r.avisoDueno}»`));
  r.avisoDueno = await aviso(A);
  r.estadoMundo = await A.evaluate(() => document.getElementById("editar-mundo-estado")?.textContent);
  if (!/1 windows|1 ventanas/.test(r.estadoMundo ?? "")) mal(`the world's line should count 1 window: «${r.estadoMundo}»`);
  if (await origen(A, "frases") !== "mundo" || await origen(A, "gente") !== "motor") mal(`the owner's list: Phrases ${await origen(A, "frases")} (want mundo), People ${await origen(A, "gente")} (want motor)`);
  await cerrarEditor(A);
  cerca(await abrirV(A, "frases"), mundoFrases, 2, "the owner's Phrases moved after fixing it");
  await cerrarV(A, "frases");

  // 3. B, not reloaded: told, Phrases opens at the world's spot; People stays B's own
  await B.waitForFunction(() => globalThis.__dicho.some((t) => /screen spots changed|sitios de las pantallas del mundo/i.test(t)), null, { timeout: 10000 }).catch(() => mal(`the player was told nothing when the world's layer arrived («${r.avisosB}»)`));
  r.avisosB = await avisos(B);
  const frasesB = await abrirV(B, "frases"); await foto(B, "2-frases-del-mundo");
  cerca(frasesB, mundoFrases, 3, "the player's Phrases is not at the owner's spot");
  if (await guardado(B, "frases")) mal("opening a window at the world's spot stored it as the player's");
  await cerrarV(B, "frases");
  cerca(await abrirV(B, "gente"), genteB, 2, "the world's layer moved the player's own People");
  await cerrarV(B, "gente");
  await abrirEditor(B);
  const lista3 = { frases: await origen(B, "frases"), gente: await origen(B, "gente"), inventario: await origen(B, "inventario") };
  r.lista3 = lista3;
  if (lista3.frases !== "mundo" || lista3.gente !== "jugador" || lista3.inventario !== "motor") mal(`the player's list should say Phrases mundo, People jugador, Bag motor: ${JSON.stringify(lista3)}`);
  await foto(B, "3-editor-tres-capas");
  await cerrarEditor(B);

  // 4. the player's own spot wins over the world's: B drags Phrases (250 right, 60 up); closing, opening and a reload keep it; the owner still has the world's
  await abrirV(B, "frases"); await arrastrar(B, "frases", 250, -60);
  const propiaB = await caja(B, "frases");
  distinto(propiaB, mundoFrases, 100, "the player's drag did not take Phrases off the world's spot");
  if (!await guardado(B, "frases")) mal("the player's own spot for Phrases was not stored");
  await cerrarV(B, "frases");
  cerca(await abrirV(B, "frases"), propiaB, 2, "Phrases did not come back to the player's own spot");
  await cerrarV(B, "frases");
  await recargar(B);
  cerca(await abrirV(B, "frases"), propiaB, 2, "after a reload the world's spot beat the player's own");
  await cerrarV(B, "frases");
  cerca(await abrirV(A, "frases"), mundoFrases, 2, "the owner's Phrases left the world's spot because the player moved theirs");
  await cerrarV(A, "frases");
  await abrirEditor(B);
  if (await origen(B, "frases") !== "jugador") mal(`Phrases should say the player's own, says ${await origen(B, "frases")}`);

  // 5. «Reset»: every spot of the player's goes; the world's comes back and People is in the middle again
  await B.evaluate(() => document.getElementById("editar-restablecer").click()); await sleep(300);
  r.avisoReset = await aviso(B);
  if (await origen(B, "frases") !== "mundo" || await origen(B, "gente") !== "motor") mal(`after Reset the list should say Phrases mundo, People motor: ${await origen(B, "frases")}, ${await origen(B, "gente")}`);
  await cerrarEditor(B);
  r.clavesTrasReset = await clavesPanel(B);
  if (r.clavesTrasReset.length) mal(`Reset left spots on the device: ${JSON.stringify(r.clavesTrasReset)}`);
  cerca(await abrirV(B, "frases"), mundoFrases, 3, "after Reset Phrases is not at the world's spot");
  await cerrarV(B, "frases");
  cerca(await abrirV(B, "gente"), genteCentro, 2, "after Reset People is not back in the middle");
  await cerrarV(B, "gente");

  // 6. «Remove the world's»: B has Phrases OPEN at the world's spot; it goes back to the middle at once, without a reload
  await abrirV(B, "frases");
  await abrirEditor(A);
  await A.evaluate(() => document.getElementById("editar-quitar-mundo").click());
  await A.waitForFunction(() => /removed|Quitados/.test(document.getElementById("editar-aviso")?.textContent ?? ""), null, { timeout: 10000 }).catch(() => mal(`no «removed» notice for the owner: «${r.avisoQuitar}»`));
  r.avisoQuitar = await aviso(A);
  await B.waitForFunction((c) => { const b = document.getElementById("frases").getBoundingClientRect(); return Math.abs(b.left - c.x) < 3 && Math.abs(b.top - c.y) < 3; }, frasesCentro, { timeout: 10000 })
    .catch(async () => mal(`B's open Phrases did not go back to the middle when the world dropped its layer: ${JSON.stringify(await caja(B, "frases"))} (middle ${JSON.stringify(frasesCentro)})`));
  await foto(B, "4-frases-al-centro");
  await cerrarV(B, "frases");
  cerca(await abrirV(B, "frases"), frasesCentro, 2, "Phrases does not open in the middle after «Remove the world's»");
  await cerrarV(B, "frases");
  await abrirEditor(B);
  for (const id of ["frases", "gente", "inventario"]) if (await origen(B, id) !== "motor") mal(`after «Remove the world's» ${id} should say the engine's, says ${await origen(B, id)}`);
  await cerrarEditor(B);
  await abrirEditor(A);
  if (!await A.evaluate(() => document.getElementById("editar-quitar-mundo").disabled)) mal("«Remove the world's» should be off again");
  await cerrarEditor(A);
  cerca(await abrirV(A, "frases"), frasesCentro, 3, "the owner's Phrases is not in the middle after removing the layer");
} catch (e) { r.error = String(e).split("\n")[0]; r.ok = false; }
await browser.close();
console.log(JSON.stringify(r));
process.exit(r.ok ? 0 : 1);
