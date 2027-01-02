// Run with node tools/autor-layout-smoke.mjs --preview. No world, socket or graphics context.
import assert from 'node:assert/strict';

export async function checkPreview(page) {
  const before = await page.evaluate(async () => {
    const { abrirAutor } = await import('/apps/plaza/autor-pc.ts');
    const { createCamara } = await import('/packages/render/src/camara.ts');
    const { leaveLayout, editingLayout } = await import('/apps/plaza/autor-input.ts');
    const xr = new EventTarget();
    const cam = createCamara({ position: { set() {} }, rotation: { set() {} }, updateProjectionMatrix() {} }, document.body);
    const draw = () => { cam.update(.016, {x:0,y:0,z:0}); return cam.estado(); };
    const trigger = document.querySelector('#menu-abrir');
    trigger.focus();
    window.leaks = [];
    for (const type of ['keydown','keyup','keypress','click','pointerdown','wheel']) {
      window.addEventListener(type, () => window.leaks.push(type));
    }
    window.preview = { draw, leaveLayout, editingLayout, xr,
      open: () => abrirAutor({cam, rumboPropio:()=>Math.PI/2, renderer:{xr}}) };
    return draw();
  });
  const open = async () => {
    await page.evaluate(() => window.preview.open());
    await page.locator('[data-foco="front"]').click();
  };
  const draw = () => page.evaluate(() => window.preview.draw());
  const restored = async () => {
    assert.equal(await page.locator('#autor-pc').count(),0);
    assert.equal(await page.evaluate(() => window.preview.editingLayout()),false);
    assert.equal(await page.evaluate(() => document.activeElement.id),'menu-abrir');
    assert.deepEqual(await draw(),before);
  };
  await open();
  await page.locator('summary',{hasText:'Simulate locally'}).click();
  for(const name of ['Combate','bag','dialogue']) await page.locator(`[data-foco="${name}"]`).click();
  await page.locator('[data-foco="variant-bag"]').selectOption('1');
  await page.locator('#autor-clean').click();
  const front = await draw();
  assert(front.bloqueada && front.camara.x > 0);
  assert.equal(front.yaw,before.yaw);
  assert.equal(await page.locator('.sample').count(),3);
  assert.equal(await page.locator('.sample-slot:not(:empty)').count(),42);
  assert.match(await page.locator('.muestra').innerText(),/Simulation/);
  for(const [width,height] of [[1280,720],[900,600]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const boxes = await page.locator('.sample').evaluateAll(nodes=>nodes.map(n=>{
      const {x,y,width,height}=n.getBoundingClientRect();return [n.dataset.pieza,x,y,width,height];
    }));
    console.log(width,height,boxes);
    for(const [id,x,y,w,h] of boxes){
      assert(x>=0 && y>=0 && x+w<=width && y+h<=height,id);
      assert(x+w<=width/2-100 || x>=width/2+100,`${id} covers the character`);
      for(const [other,l,t,a,b] of boxes) if(id!==other) assert(x+w<=l || l+a<=x || y+h<=t || t+b<=y,`${id} overlaps ${other}`);
    }
  }
  await page.keyboard.press('Comma');await page.keyboard.press('w');
  await page.keyboard.press('Control+s');
  assert.equal(await page.evaluate(()=>localStorage.length),0);
  await page.mouse.click(450,300);await page.mouse.wheel(0,200);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'autor-clean');
  await page.keyboard.down('Enter');
  await page.evaluate(()=>window.preview.leaveLayout());
  await page.keyboard.down('Enter');await page.keyboard.up('Enter');
  await restored();
  for(const event of ['blur','sessionstart','Escape']) {
    await open();
    await page.getByRole('combobox',{name:'Camera orbit'}).selectOption('90');
    const side=await draw();
    assert(side.camara.z < 0 && side.yaw===before.yaw);
    if(event==='blur') await page.keyboard.down('Enter');
    if(event==='Escape') await page.keyboard.press(event);
    else await page.evaluate(name=>(name==='blur'?window:window.preview.xr).dispatchEvent(new Event(name)),event);
    if(event==='blur') {await page.keyboard.down('Enter');await page.keyboard.up('Enter');}
    await restored();
  }
  await open();
  await page.locator('summary',{hasText:'Drafts and files'}).click();
  const chooser=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Import JSON'}).click();
  const file=await chooser;
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  assert.equal(await page.locator('#autor-pc[open]').count(),1);
  await page.evaluate(()=>window.preview.leaveLayout());
  await file.setFiles({name:'layout.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({formato:'interfaz-pc@1',nombre:'Late',piezas:{},barras:[]}))});
  assert.equal(await page.evaluate(()=>sessionStorage.length),0);
  await restored();
  assert.deepEqual(await page.evaluate(()=>window.leaks),[]);
  await page.keyboard.press('Enter');
  assert((await page.evaluate(()=>window.leaks)).includes('click'));
  console.log('PASS combined samples, camera, focus, held key, leaveLayout, blur, XR and Escape');
}
