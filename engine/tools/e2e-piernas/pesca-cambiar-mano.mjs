// e2e-tiempo: 240
// e2e leg (MIS-200, the rod in a headset): IWER as a Quest 3 on the fishing boardwalk, two runs, each by a new guest.
//  1. CAST AND REEL: the right controller takes the rod at its holder (grip); the rod shows in the hand; a flick casts;
//     at the bite the trigger reels and letting it go stops.
//  2. CHANGE HANDS: the LEFT controller comes to the right one and presses its grip: the rod is now in the left hand
//     (both controllers buzzed, the handover itself casts nothing); a flick with the LEFT controller casts (a float
//     lands); while waiting, the Bolsa row «Cambiar de mano» (manos.cambiarMano) passes it back with no gesture.
// 0 page errors. Needs the server + page running (tools/auto.sh e2e starts them). Env: BASE; SHOTS=<folder> saves
// pictures. Exit 0 = right. What both runs share: pesca-vr-comun.mjs.
import { alPantalan, ante, arrancarPesca, cogerCana, contar, ctl, entrarVR, esperar, fase, lanzar, sujeta } from "./pesca-vr-comun.mjs";

const { browser, errors, out, nota, foto, abrir, XR } = await arrancarPesca();

async function lanzarYRecoger() {
  const { ctx, p } = await abrir({}, XR);
  const r = {};
  try {
    r.pantalan = await alPantalan(p, process.env.DEPURAR);
    await entrarVR(p);
    r.soporte = await ctl(p, () => globalThis.__numinia.view.pesca.soporte("estanque"));
    // 1. the right controller takes the rod at the holder (grip)
    await cogerCana(p, r.soporte);
    r.cogida = await sujeta(p);
    // the rod (the same numbers as AR: packages/render/src/cana.ts `canaDeMano`) is visible in the hand
    const cana = () => ctl(p, () => { const o = globalThis.__numinia.view.scene.getObjectByName("cana-mano"); return o ? { visible: o.visible } : null; });
    r.cana = await cana();
    // 2. cast with a flick of the hand (no trigger), same swing reader as AR (features/pesca/mano.ts)
    r.lance = await lanzar(p, "right", 0.2);
    // 3. wait for the bite, then close the trigger (= closed hand) to reel and open it to let go: the same reader
    r.fase = await ctl(p, () => new Promise((res) => { const t = Date.now(); const id = setInterval(() => { const f = globalThis.__numinia.pesca.estado().fase; if (f === "picada" || f === "pelea" || Date.now() - t > 25000) { clearInterval(id); res(f); } }, 100); }));
    if (r.fase === "picada" || r.fase === "pelea") {
      await ctl(p, () => globalThis.__iwer.controllers.right.updateButtonValue("trigger", 1)); await p.waitForTimeout(500);
      r.recoge = await ctl(p, () => globalThis.__numinia.pesca.estado().recogiendo);
      await ctl(p, () => globalThis.__iwer.controllers.right.updateButtonValue("trigger", 0)); await p.waitForTimeout(400);
      r.suelta = await ctl(p, () => globalThis.__numinia.pesca.estado().recogiendo);
    }
    // 4. leaving: the same words as AR say how; the grip puts the rod back (VR's way out; AR's is the labelled button)
    r.texto = await ctl(p, () => document.querySelector("#pesca-hud .que")?.textContent ?? "");
    await foto(p, "vr-comun");
  } catch (e) { r.error = String(e?.message ?? e); }
  await ctx.close();
  r.ok = !!(r.cogida === "der" && r.cana?.visible === true && r.lance === "espera" && (r.fase === "picada" || r.fase === "pelea") && r.recoge === true && r.suelta === false && !r.error);
  out.vr = r; nota("vr", { ok: r.ok });
}

async function cambiarDeMano() {
  const { ctx, p } = await abrir({}, XR);
  const r = {};
  try {
    r.pantalan = await alPantalan(p, process.env.DEPURAR);
    await entrarVR(p);
    // count the haptic pulses each controller receives (the handover buzzes both from inside the hands layer)
    await ctl(p, () => { globalThis.__zumbidos = []; const s = globalThis.__numinia.view.renderer.xr.getSession(); for (const src of s.inputSources) { const h = src.gamepad?.hapticActuators?.[0]; if (!h) continue; const v = h.pulse.bind(h); h.pulse = (f, ms) => { globalThis.__zumbidos.push([src.handedness === "left" ? "izq" : "der", Math.round((f ?? 0.5) * 100) / 100]); return v(f, ms); }; } });
    r.soporte = await ctl(p, () => globalThis.__numinia.view.pesca.soporte("estanque"));
    // 1. the right controller takes the rod at the holder
    await cogerCana(p, r.soporte);
    r.cogida = await sujeta(p);
    // 2. bring the rod hand up in front of you and the left controller next to it; the left grip hands it over
    await ante(p, "right", 0.2); await p.waitForTimeout(500);
    r.zumbidosAntes = await ctl(p, () => globalThis.__zumbidos.length);
    await ante(p, "left", 0.08);
    await p.waitForTimeout(400);
    await ctl(p, () => globalThis.__iwer.controllers.left.updateButtonValue("squeeze", 1)); await p.waitForTimeout(450);
    r.paso = await sujeta(p);
    r.lanzadoPorElPase = await fase(p);
    await ctl(p, () => globalThis.__iwer.controllers.left.updateButtonValue("squeeze", 0)); await p.waitForTimeout(300);
    r.zumbidosPase = await ctl(p, (n) => globalThis.__zumbidos.slice(n), r.zumbidosAntes);
    await foto(p, "cambiar-1-izquierda");
    // 3. cast with the LEFT controller (the right one rests)
    await ctl(p, () => globalThis.__poner(globalThis.__iwer.controllers.right, { x: 0, y: 0.2, z: 0 }));
    r.lance = await lanzar(p, "left", -0.2);
    r.pescadores = (await contar(p)).pescadores;
    r.sujetaTrasLance = await sujeta(p);
    // 4. while waiting, the button path (Bolsa › Cambiar de mano) passes it back to the right hand; the cast stays
    r.boton = await ctl(p, () => globalThis.__numinia.view.manos.cambiarMano());
    await p.waitForTimeout(300);
    r.trasBoton = { sujeta: await sujeta(p), fase: await fase(p) };
    r.filaBolsa = await ctl(p, () => { const f = globalThis.__numinia.menuVR.contenido("bolsa").filas[0]; return f && { texto: f.texto, detalle: f.detalle }; });
    await esperar(p, () => !globalThis.__numinia.view.vr.active, null, 100).catch(() => {});
  } catch (e) { r.error = String(e?.message ?? e); }
  await ctx.close();
  const z = r.zumbidosPase ?? [];
  r.ok = !!(r.cogida === "der" && r.paso === "izq" && r.lanzadoPorElPase === "nada" && z.some(([l]) => l === "izq") && z.some(([l]) => l === "der")
    && r.lance === "espera" && r.pescadores === 1 && r.sujetaTrasLance === "izq"
    && r.boton?.ok === true && r.trasBoton?.sujeta === "der" && r.trasBoton.fase === "espera" && /Cambiar de mano/.test(r.filaBolsa?.texto ?? "") && !r.error);
  out.cambiar = r; nota("cambiar", { ok: r.ok });
}

for (const tramo of [lanzarYRecoger, cambiarDeMano]) {
  try { await tramo(); } catch (e) { errors.push("leg: " + String(e?.message ?? e)); }
}
await browser.close();
const ok = out.vr?.ok && out.cambiar?.ok && errors.length === 0;
console.log(JSON.stringify(out, null, 1));
console.log(ok ? "PESCA-CAMBIAR-MANO OK" : "PESCA-CAMBIAR-MANO FALLA");
process.exit(ok ? 0 : 1);
