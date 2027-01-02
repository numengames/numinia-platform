// e2e leg «fijar-mundo» (A5): the world's owner fixes the spots for everyone. Three pages: the owner (/dueño; ADMIN is the server's MOTOR_ADMIN), a guest who
// is there when it happens, and a guest who comes later. In «Edit interface»: a guest sees no «Fix for this world»; the owner does. The owner moves a frame
// and hides another (a stored layout) and moves People, presses «Fix for this world»: the guest's frame is moved and the hidden one is gone, People opens
// at the world's spot («the world's» in the list); the guest shows the hidden frame again; the guest's own spot wins; Reset brings the world's back;
// «Remove the world's» returns the engine's spots. Needs the server started with MOTOR_ADMIN=codigo-de-administracion-largo.
// Gets BASE (?webgl2&server=…) like the other legs; SHOTS=<dir> saves photos.
import { entorno, sleep, ayudas } from "./datos/sitios-ayudas.mjs"; // shared with sitios-pantallas.mjs
import { crearFoto } from "./_arnes.mjs";
const { chromium, CHROME, BASE, ADMIN, SHOTS } = entorno();
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const r = { ok: true, fallos: [] };
const mal = (m) => { r.ok = false; r.fallos.push(m); };
const foto = crearFoto(SHOTS, "fijar-mundo-");

const { listo, abrir, nuevoCtx, caja, cerca, origen, hay, abrirEditor, cerrarEditor, estilo, vigilar, avisos, aviso, pulsar } = ayudas({ browser, mal, BASE });

try {
  const ctxA = await nuevoCtx(), ctxB = await nuevoCtx();
  // the owner has a frame moved and another hidden before (a stored layout of this device)
  await ctxA.addInitScript(() => { if (!sessionStorage.getItem("__ed")) { sessionStorage.setItem("__ed", "1"); localStorage.setItem("numinia.ui.disposicion", JSON.stringify({ mov: { "hud.chat": [30, -20] }, oculto: ["hud.reloj"] })); } });
  const A = await abrir(ctxA, "owner"), B = await abrir(ctxB, "guest");
  await vigilar(A); await vigilar(B);

  // 1. nobody may fix yet: no block in «Edit interface», for the guest nor for the owner before /dueño
  await abrirEditor(B);
  if (await hay(B, "#editar-mundo, #editar-fijar")) mal("a guest sees «Fix for this world»");
  await cerrarEditor(B);
  await abrirEditor(A);
  if (await hay(A, "#editar-fijar")) mal("the owner sees «Fix for this world» before being the owner");
  await cerrarEditor(A);

  // 2. /dueño: the block appears (and only for the owner)
  await A.evaluate((c) => globalThis.__numinia.chat.decir(`/dueño ${c}`), ADMIN);
  let tiene = false;
  for (let i = 0; i < 30 && !tiene; i++) { await sleep(400); await abrirEditor(A); tiene = await hay(A, "#editar-fijar"); if (!tiene) await cerrarEditor(A); }
  if (!tiene) { mal("the owner never got «Fix for this world»"); throw new Error("no owner"); }
  // a clean slate (a run that died halfway leaves the world's layer behind)
  if (await A.evaluate(() => !document.getElementById("editar-quitar-mundo").disabled)) {
    await pulsar(A, "#editar-quitar-mundo");
    await A.waitForFunction(() => document.getElementById("editar-quitar-mundo").disabled, null, { timeout: 10000 }).catch(() => mal("could not clear the world's layer before starting"));
    await A.evaluate(() => { localStorage.setItem("numinia.ui.disposicion", JSON.stringify({ mov: { "hud.chat": [30, -20] }, oculto: ["hud.reloj"] })); });
    await A.reload(); await listo(A); await sleep(1500); await vigilar(A);
    await A.evaluate((c) => globalThis.__numinia.chat.decir(`/dueño ${c}`), ADMIN); await sleep(1500); await abrirEditor(A);
  }
  const bt = await A.evaluate(() => ["editar-fijar", "editar-quitar-mundo"].map((i) => { const b = document.getElementById(i), q = b.getBoundingClientRect(); return [i, b.textContent, Math.round(q.width), Math.round(q.height), b.disabled]; }));
  r.botones = bt;
  if (!/Fix for this world|Fijar para este mundo/.test(bt[0][1])) mal(`wrong text on the fix button: ${bt[0][1]}`);
  if (!/Remove the world's|Quitar el del mundo/.test(bt[1][1])) mal(`wrong text on the remove button: ${bt[1][1]}`);
  for (const [i, , w, h] of bt) if (w < 44 || h < 44) mal(`${i} under 44 px: ${w}×${h}`);
  if (!bt[1][4]) mal("«Remove the world's» should be off while the world fixes nothing");
  await abrirEditor(B);
  if (await hay(B, "#editar-fijar")) mal("a guest sees «Fix for this world» once someone else is the owner");
  await cerrarEditor(B);

  // 3. the owner moves People (silhouette: Shift+Left to the left edge), then fixes what they see
  await pulsar(A, "#editar-mover-gente");
  for (let i = 0; i < 40; i++) await A.keyboard.press("Shift+ArrowLeft");
  for (let i = 0; i < 4; i++) await A.keyboard.press("Shift+ArrowDown");
  await A.keyboard.press("Enter"); await sleep(200);
  await foto(A, "1-dueno-antes-de-fijar");
  await pulsar(A, "#editar-fijar");
  await A.waitForFunction(() => /Saved for this world|Guardado para este mundo/.test(document.getElementById("editar-aviso")?.textContent ?? ""), null, { timeout: 10000 }).catch(() => mal(`the owner got no «saved» notice: «${r.avisoDueno}»`));
  r.avisoDueno = await aviso(A);
  await foto(A, "2-dueno-guardado");
  const guardadoA = await A.evaluate(() => ({ gente: localStorage.getItem("numinia.panel.gente"), disp: localStorage.getItem("numinia.ui.disposicion") }));
  if (guardadoA.gente || guardadoA.disp) mal(`the owner's own layer should now be the world's, but the device still holds ${JSON.stringify(guardadoA)}`);
  r.avisosDueno = await avisos(A);
  if (await origen(A, "gente") !== "mundo") mal(`People should say «the world's» for the owner, says ${await origen(A, "gente")}`);
  const quitar = await A.evaluate(() => document.getElementById("editar-quitar-mundo").disabled);
  if (quitar) mal("«Remove the world's» should be on once the world fixes spots");
  const estadoMundo = await A.evaluate(() => document.getElementById("editar-mundo-estado")?.textContent);
  r.estadoMundo = estadoMundo;
  if (!/1 frames, 1 hidden and 1 windows|1 marcos, 1 ocultos y 1 ventanas/.test(estadoMundo ?? "")) mal(`the world's line should count 1 frame, 1 hidden, 1 window: «${estadoMundo}»`);
  const gA = await (async () => { await cerrarEditor(A); await A.evaluate(() => document.activeElement?.blur()); await A.keyboard.press("Tab"); await sleep(400); const c = await caja(A, "gente"); await A.keyboard.press("Escape"); await sleep(200); return c; })();
  if (!gA || gA.x !== 0) mal(`People of the owner is not at the left edge: ${JSON.stringify(gA)}`);
  r.gente = gA;

  // 4. the guest that was there: the frame is moved, the other is hidden, People is at the world's spot, and was told
  await B.waitForFunction(() => getComputedStyle(document.querySelector("#chat")).translate === "30px -20px", null, { timeout: 10000 }).catch(() => mal(`the guest's chat was not moved by the world: ${JSON.stringify(r.chatB)}`));
  r.chatB = await estilo(B, "#chat"); r.relojB = await estilo(B, "#reloj");
  if (r.relojB?.display !== "none") mal(`the guest's clock should be hidden by the world: ${JSON.stringify(r.relojB)}`);
  r.avisosGuest = await avisos(B);
  if (!/screen spots changed|sitios de las pantallas del mundo/i.test(r.avisosGuest)) mal(`the guest was told nothing (on screen) when the layer arrived («${r.avisosGuest}»)`);
  await B.keyboard.press("Tab"); await sleep(400);
  const gB = await caja(B, "gente"); await foto(B, "3-invitado-gente-del-mundo");
  cerca(gB, gA, 3, "the guest's People is not where the owner fixed it");
  await B.keyboard.press("Escape"); await sleep(200);
  await abrirEditor(B);
  if (await origen(B, "gente") !== "mundo") mal(`the guest's People should say «the world's», says ${await origen(B, "gente")}`);
  const marcoB = await B.evaluate(() => { const c = document.getElementById("ed-hud.reloj"), l = c?.nextElementSibling; return { marcado: c?.checked, texto: l?.textContent }; });
  r.marcoB = marcoB;
  if (marcoB.marcado !== false || !/hidden by the world|oculto por el mundo/.test(marcoB.texto ?? "")) mal(`the clock's box should be off and say the world hides it: ${JSON.stringify(marcoB)}`);
  await foto(B, "4-invitado-editor");

  // 5. the guest shows the clock again; Reset brings the world's hiding back
  await B.evaluate(() => document.getElementById("ed-hud.reloj").click()); await sleep(200);
  await cerrarEditor(B); await sleep(150);
  const st = await estilo(B, "#reloj");
  if (!st || st.display === "none") mal(`the guest could not show the frame the world hides: ${JSON.stringify(st)}`);
  const guardadoB = await B.evaluate(() => JSON.parse(localStorage.getItem("numinia.ui.disposicion") ?? "null"));
  if (!guardadoB || JSON.stringify(guardadoB.mostrado) !== '["hud.reloj"]') mal(`the player's layer should keep «mostrado»: ${JSON.stringify(guardadoB)}`);
  // the guest moves the world's chat frame back to the engine's spot: a zero offset against the world's offset is kept
  await B.evaluate(() => { const d = JSON.parse(localStorage.getItem("numinia.ui.disposicion")); d.mov = { "hud.chat": [0, 0] }; localStorage.setItem("numinia.ui.disposicion", JSON.stringify(d)); });
  await B.reload(); await listo(B); await sleep(2500);
  r.tras = { chat: await estilo(B, "#chat"), reloj: await estilo(B, "#reloj") };
  if (r.tras.reloj?.display === "none") mal("after a reload the clock the guest showed is hidden again");
  if (r.tras.chat?.translate === "30px -20px") mal("the guest's «back at the engine's spot» was lost on reload (the world's offset came back)");

  // 6. the guest's own spot wins; Reset takes everything of the guest's away (the world's comes back)
  await abrirEditor(B);
  await pulsar(B, "#editar-mover-gente");
  for (let i = 0; i < 30; i++) await B.keyboard.press("Shift+ArrowRight");
  await B.keyboard.press("Enter"); await sleep(200);
  if (await origen(B, "gente") !== "jugador") mal("the guest's own spot should win");
  await B.evaluate(() => globalThis.__numinia.edicion.restablecer()); await sleep(300);
  if (await origen(B, "gente") !== "mundo") mal("Reset should bring the world's spot back");
  r.avisoGuestEditor = await aviso(B);
  await cerrarEditor(B); await sleep(150);
  const relojB2 = await estilo(B, "#reloj"), chatB2 = await estilo(B, "#chat");
  if (relojB2?.display !== "none") mal("Reset should hide the clock again (the world hides it)");
  if (chatB2?.translate !== "30px -20px") mal(`Reset should bring the world's chat offset back: ${JSON.stringify(chatB2)}`);

  // 7. a guest who comes later gets the world's spots at once, and is not told news at joining
  const ctxC = await nuevoCtx(); const C = await abrir(ctxC, "late"); await vigilar(C);
  await C.waitForFunction(() => getComputedStyle(document.querySelector("#chat")).translate === "30px -20px", null, { timeout: 10000 }).catch(() => mal("the late guest's chat was not moved"));
  await sleep(1500);
  r.avisosTarde = await avisos(C);
  if (/screen spots changed|sitios de las pantallas del mundo/.test(r.avisosTarde)) mal(`the late guest got a notice at joining: «${r.avisosTarde}»`);
  await ctxC.close();

  // 8. «Remove the world's» → the engine's spots; the guest is told; People goes back to the middle
  await abrirEditor(B); // the guest has the editor open when the owner removes the layer
  await abrirEditor(A);
  await pulsar(A, "#editar-quitar-mundo");
  await A.waitForFunction(() => /removed|Quitados/.test(document.getElementById("editar-aviso")?.textContent ?? ""), null, { timeout: 10000 }).catch(() => mal(`no «removed» notice for the owner: «${r.avisoQuitar}»`));
  r.avisoQuitar = await aviso(A);
  await B.waitForFunction(() => getComputedStyle(document.querySelector("#reloj")).display !== "none", null, { timeout: 10000 }).catch(() => mal("the guest's clock did not come back after the world dropped its layer"));
  const chatB3 = await estilo(B, "#chat");
  if (chatB3?.translate && chatB3.translate !== "none" && chatB3.translate !== "0px 0px") mal(`the guest's chat should be at the engine's spot: ${JSON.stringify(chatB3)}`);
  r.avisoGuestQuitar = await aviso(B);
  if (!/removed|quitado/i.test(r.avisoGuestQuitar)) mal(`the guest, editing, was not told the world's layer was removed: «${r.avisoGuestQuitar}»`);
  await cerrarEditor(B); await B.evaluate(() => document.activeElement?.blur()); await B.keyboard.press("Tab"); await sleep(400);
  const gB2 = await caja(B, "gente"); await foto(B, "5-invitado-sin-mundo");
  if (!gB2 || Math.abs((gB2.x + gB2.w / 2) - 640) > 4) mal(`People of the guest is not centred after «Remove the world's»: ${JSON.stringify(gB2)}`);
  r.gente2 = gB2;
  await abrirEditor(A);
  if (!await A.evaluate(() => document.getElementById("editar-quitar-mundo").disabled)) mal("«Remove the world's» should be off again");
} catch (e) { r.error = String(e).split("\n")[0]; r.ok = false; }
await browser.close();
console.log(JSON.stringify(r));
process.exit(r.ok ? 0 : 1);
