// e2e-auxiliar
// The index replaces duplicate toolbar buttons. A real click opens the index, not the last adventure.
export async function puertaLibro(p, id, modo = "click") {
  const pulsar = async (b) => {
    if (modo === "teclado") { await b.focus(); await p.keyboard.press("Enter"); }
    else if (modo === "toque") await b.tap();
    else await b.click();
  };
  await pulsar(p.locator("#misiones"));
  const fila = p.locator(`#libro button[data-sel="${id}"]`);
  await fila.waitFor({ state: "visible", timeout: 15000 });
  await pulsar(fila);
}

// The original share button lives in a hidden menu. The visible camera row forwards the gesture.
export async function compartirEnCamara(p, teclado = false) {
  const panel = p.locator("#camara-panel[open]");
  await panel.waitFor({ timeout: 5000 });
  const parar = await p.locator("#compartir-pantalla").getAttribute("aria-pressed") === "true";
  const name = parar ? /^(Stop sharing|Dejar de compartir)$/ : /^(Share screen|Compartir pantalla)$/;
  const fila = panel.locator("aside").getByRole("button", { name });
  await fila.waitFor({ timeout: 5000 });
  if (teclado) {
    // Reach it by Tab, not by scripting focus or assuming the order of the rows.
    const n = await panel.getByRole("button").count();
    for (let i = 0; i <= n && !await fila.evaluate(b => b === document.activeElement); i++) {
      await p.keyboard.press("Tab");
    }
    if (!await fila.evaluate(b => b === document.activeElement)) throw new Error(`Tab did not reach ${name}`);
    await p.keyboard.press("Enter");
  } else await fila.click();
  if (parar) return;
  // Capture is a separate confirmation; keep the default destination so a bad nearest-screen choice fails.
  const destino = p.locator("#pantalla-panel[open]");
  const elegir = destino.getByRole("button", { name: /^(Choose what to show|Elegir qué mostrar)$/ });
  await elegir.waitFor({ timeout: 6000 });
  if (teclado) await elegir.press("Enter"); else await elegir.click();
  await destino.waitFor({ state: "hidden", timeout: 10000 });
}
