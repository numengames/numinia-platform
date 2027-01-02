// Run with node tools/autor-layout-smoke.mjs --oclusion. Real hit tests, no world, socket or graphics context.
import assert from 'node:assert/strict';

export async function checkOclusion(page) {
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', `
      <div id="velo" style="position:fixed;left:100px;top:200px;width:50px;height:50px;background:#900;pointer-events:none">PRIVATE-COVER</div>
      <div id="muro" style="position:fixed;left:300px;top:200px;width:50px;height:50px"></div>
      <div id="vacio" style="position:fixed;left:500px;top:200px;width:50px;height:50px;pointer-events:none"></div>`);
    document.querySelector('#avisos-abrir').innerHTML = '<span style="display:block;width:20px;overflow:hidden;white-space:nowrap">PRIVATE-LONG-TEXT</span>';
    document.querySelector('#menu-abrir').focus();
    window.events = [];
    for (const type of ['click', 'pointerdown', 'keydown', 'focusin'])
      document.addEventListener(type, e => { if (!e.target.closest('#autor-pc')) window.events.push(type); });
  });
  await page.evaluate(async () => {
    const { abrirAutor } = await import('/apps/plaza/autor-pc.ts');
    abrirAutor({ rumboPropio: () => 0, cam: { estado: () => ({ yaw: 0, pitch: 0 }), bloquear() {}, previewOrbit() {} } });
  });
  await page.locator('#autor-comparar').click();
  const status = page.locator('#autor-planos [role=status]');
  const report = await status.innerText();
  console.log(report);
  for (const side of ['Original', 'Draft']) {
    const own = report.split('\n').filter(l => l.startsWith(side + ' · '));
    // Roots nobody declared are catalogued by their DOM id.
    assert(own.some(l => /Camera .*painted over by #velo · 5\/5/.test(l)), side + ' cover');
    assert(own.some(l => /Menu .*click blocked by #muro · 5\/5/.test(l)), side + ' blocker');
    assert(own.some(l => /2 occlusions · 1 clipped texts/.test(l)), side + ' totals (a transparent pass-through box is not one)');
    assert(own.some(l => /Clipped HUD text: .*Notices/.test(l)), side + ' text');
  }
  assert(!report.includes('PRIVATE'));
  // Still open and modal after the queued close event, and nothing was touched outside the editor.
  await page.evaluate(() => new Promise(r => setTimeout(r, 50)));
  assert.equal(await page.locator('#autor-pc[open]:modal').count(), 1);
  assert.deepEqual(await page.evaluate(() => window.events), []);
  assert(!await page.evaluate(() => [...document.head.querySelectorAll('style')].some(s => s.textContent.startsWith('*,*::before'))));
  await page.getByLabel('Resolution').selectOption('1920x1080');
  assert.match(await status.innerText(), /only at this window: 1280 × 720/);
  await page.getByRole('button', { name: 'Back' }).click();
  // Move the real Camera button under the blocker: only the draft changes, with the page's own stacking order.
  const id = await page.locator('#autor-pc .pieza[title=Camera]').getAttribute('data-pieza');
  await page.getByRole('combobox', { name: 'Select', exact: true }).selectOption(id);
  for (let i = 0; i < 20; i++) await page.keyboard.press('Shift+ArrowRight');
  await page.locator('#autor-comparar').click();
  await page.getByLabel('Resolution').selectOption('1280x720');
  const moved = await status.innerText();
  assert.match(moved, /Original · Camera .*painted over by #velo/);
  assert.match(moved, /Draft · Camera .*click blocked by #muro · 5\/5/);
  assert.doesNotMatch(moved, /Draft · Camera .*#velo/);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#autor-pc'));
  assert.equal(await page.evaluate(() => document.activeElement.id), 'menu-abrir');
  console.log('PASS real occlusion, click blocking, clipped HUD text, no data, no actions, editor stays modal');
}
