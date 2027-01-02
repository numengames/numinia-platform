// Opt-in component check: the actual lazy panel and dialogue shell, isolated from worlds and services.
// Pass a Chromium executable as the first argument. No camera, microphone, shared desktop or network.
import assert from 'node:assert/strict';
import { readFile, mkdtempDisposable } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pantallaVacia } from '../apps/plaza/pantalla-vacia.ts';
import { createHash } from 'node:crypto';
import { build } from 'vite';
import { chromium } from 'playwright-core';

const root = new URL('../', import.meta.url).pathname;
const read = file => readFile(`${root}apps/plaza/${file}`, 'utf8');
async function bundle() {
const result = await build({ root, configFile: false, publicDir: false, logLevel: 'error',
  plugins: [{ name:'screen-test', transform(code,id) {
    if (id.endsWith('/apps/plaza/pantalla-panel.ts')) return code + `
      export { montarSoltar } from './soltar.ts'; export { montarCapas } from './capas.ts';
      export { mountRequests } from './pantalla-solicitudes.ts';
      export { teclas } from './teclas.ts';
      export { montarPantalla } from './pantalla.ts'; export { fijarIdioma } from '../../packages/feature/src/idioma.ts';
      export { montarPantallaCompleta } from './pantalla-completa.ts'; export { sharingTitle } from './pantalla-red-logica.ts';
      export { montarVideoMandos } from './video-mandos.ts';
      export { montarBarra } from './barra-huecos.ts'; export { montarSitios } from './sitio-marcos.ts';
      export { cssMarcos } from '../../packages/client/src/densidad.ts';`;
  }}],
  build: { write: false, minify: false, lib: { entry: 'apps/plaza/pantalla-panel.ts', name: 'screenPanel', formats: ['iife'] } } });
const chunks = (Array.isArray(result) ? result : [result]).flatMap(r => r.output);
return chunks.find(c => c.type === 'chunk' && c.isEntry).code;
}
let script;
// Also accepts an isolated page from the shared browser, without launching a second one.
export async function checkScreenPanel(page, log = console.log) {
    const {width,height} = page.viewportSize();
    const css = await Promise.all(['mapa','tema','marco-juego','interactuar','marco-casa','cerrar','libro-secciones','foto',...(width<500?['movil']:[])].map(name => read(`${name}.css`)));
    script ??= await bundle();
    page.setDefaultTimeout(4000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => route.request().isNavigationRequest() ? route.fulfill({ contentType:'text/html', body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><button id="interactuar">Use</button>' }) : route.abort());
    const clip = pantallaVacia('clip', () => false), bytes = Buffer.from(await clip.arrayBuffer());
    const digest = createHash('sha256').update(bytes).digest('hex');
    await page.route(`https://localhost/a/${digest}.webm`, route => route.fulfill({ contentType:'video/webm', body:bytes }));
    await page.goto('https://localhost/');
    await page.addStyleTag({ content: css.join('\n') });
    await page.addScriptTag({ content: script });
    await page.evaluate(() => {
      if (innerWidth < 500) document.documentElement.dataset.aparato = 'movil-vertical';
      screenPanel.montarCapas(); screenPanel.fijarIdioma('en');
      const screens = [{ key:'near', x:1, y:1, z:0 },{ key:'chosen', x:4, y:1, z:0 }];
      const state = { puede:false, monitores:true, mias:[], ultimoRechazo:'', ultimoSitio:'', ultimoHecho:'' };
      const positions = () => ({x:0,y:0,z:0});
      window.pickers=0; window.publicTargets=[];
      navigator.mediaDevices.getDisplayMedia = async () => {
        window.pickers++;
        if (!window.accept) throw new DOMException('Cancelled','NotAllowedError');
        window.stream = document.createElement('canvas').captureStream(1);
        return stream;
      };
      const share = screenPanel.montarPantalla({view:{pantallas:()=>screens,pantallaEnVivo:(key,stream)=>{if(stream) publicTargets.push(key);return true;}},
        abrirPanel:()=>panel.abrir(undefined,'capture'), yo:positions, nombreDe:k=>k, decir(){} });
      const callbacks = [];
      window.world = { estado:{compartir:true}, actual:()=>({compartir:world.estado.compartir?'todos':'moderadores'}), alPermiso(){},
        live:{inbox:new Map(),mine:null,subscribe:f=>callbacks.push(f),allowed:key=>world.live.mine?.outcome==='allowed' && key===world.live.mine.screen,
          request(key,cancel=false){window.lastRequest=[key,cancel];return {ok:true};},decide(ticket,action){window.decision=[ticket,action];return {ok:true};}} };
      window.updateAccess = outcome => {world.live.mine={screen:'chosen',outcome};callbacks.forEach(f=>f());};
      window.panelState = state;
      const output = { volume:0.6, muted:false, pausado:()=>false, alternarPausa:()=>{throw Error('wrong control');},
        volumen:()=>output.volume, fijarVolumen:v=>{output.volume=v;if(v>0) output.muted=false;}, silenciado:()=>output.muted,
        alternarSilencio:()=>{output.muted=!output.muted;}, audioAvailable:()=>!window.silent };
      window.output = output;
      const view = { pantallas: () => screens, controlVideo: k => window.live && k==='chosen' ? output : null,
        editor:{cajaPropia:()=>null}, superficieVideo:{estado:()=>null}, vr:{active:false}, pantallasMostrando:()=>[],
        pantallaFuente: k => window.live && k==='chosen' ? {video:window.source,enVivo:true} : null };
      view.aspectoPantalla = () => 4/3;
      const soltar = screenPanel.montarSoltar({ view, puede:()=>window.builder, origen:location.origin, billete:()=> 'test',
        session:{features:{stats:{events:0},log:[],send(piece,verb,msg){window.request={piece,verb,msg};return {ok:false,why:'offline'};}}} });
      window.panel = screenPanel.montarPantallaPanel({ soltar, cargarPeticiones:async()=>window.openRequests,
        yo: () => ({x:0,y:0,z:0}), nombreDe: k => k, gente: () => [], puedeConstruir: () => window.builder === true,
        project: () => ({x:0,y:0,z:0}), view,
        loadFullscreen: async () => window.player ??= screenPanel.montarPantallaCompleta({view,sentado:()=>null,escribiendo:()=>false,teclaLibre:()=>true}),
        objetos: { estado:{}, objeto: id => ({id,tipo:'video',modelo:'a'.repeat(64),ext:'mp4'}), lista: () => [], vincularVideo: () => ({ok:true}) },
        web: { estado: state, alCambiar: f => {window.reply=f;}, pantallas: () => [], poner: p => { window.sent=p; return {ok:true}; } },
        mundo: world, red:{liveAt:k=>k==='chosen' ? window.live ?? null : null, recibida:()=>window.received,
          pararAjena:k=>{window.stopKey=k;return true;}, confirmar:id=>{window.confirmed=id;window.received=0;return true;}}, compartir:share,
      });
      panel.abrir('chosen');
    });
    const dialog = page.locator('#pantalla-panel');
    const button = name => dialog.getByRole('button',{name});
    const list = async () => {
      const back = dialog.locator('.lb-volver');
      if (await back.isVisible()) await back.click();
    };
    const go = async name => {
      await list();
      await dialog.locator('.lb-fila').filter({hasText:name}).click();
      assert(await dialog.locator('.lb-pag').isVisible());
    };
    const placed = async () => {
      const box = await dialog.boundingBox();
      assert(box && box.x>=0 && box.y>=0 && box.x+box.width<=width+1 && box.y+box.height<=height+1,JSON.stringify(box));
      assert.equal(await dialog.getAttribute('data-marco'),'libro');
      if (width>500) {
        assert.equal(box.width,1040);
        assert(Math.abs(box.x+box.width/2-width/2)<1 && box.y+box.height<=height-84);
        assert(await dialog.locator('.lb-izq').isVisible());
      } else {
        assert(box.width>=width-20 && !(await dialog.locator('.lb-izq').isVisible()));
        assert(await dialog.locator('.lb-volver').isVisible());
      }
      assert(await dialog.locator('.lb-pag').evaluate(el=>el.scrollWidth<=el.clientWidth));
      return box;
    };
    const box = await placed();
    assert.equal(await dialog.locator('h2:focus').textContent(),'chosen');
    assert.equal(await dialog.locator('#pantalla-cual:visible').count(),0);
    await go('Link');
    await dialog.locator('input[type=url]:visible').fill('example.org');
    await button(/Show everyone/).click();
    assert.equal(await page.evaluate(()=>sent.en),'chosen');
    assert.equal(await page.locator('#pantalla-feedback').textContent(),'');
    await page.evaluate(()=>{panelState.ultimoRechazo='Not allowed';reply('rechazado');});
    assert.equal(await page.locator('#pantalla-feedback').innerText(),'Not allowed');
    const refusal = await page.locator('#pantalla-feedback').boundingBox();
    await button(/Show everyone/).click();
    await page.evaluate(()=>{panelState.ultimoHecho='poner w1';reply('hecho');});
    assert.equal(await dialog.isVisible(),false);
    assert.equal(await page.locator('#pantalla-feedback').innerText(),'Everyone can see it now');
    assert.equal((await page.locator('#pantalla-feedback').boundingBox()).y,refusal.y);
    assert(await page.locator('#pantalla-feedback').evaluate(el=>{
      const r=el.getBoundingClientRect(); return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;
    }));
    await page.evaluate(()=>{window.builder=true;panel.abrir('chosen');});
    await list();
    assert.deepEqual(await dialog.locator('.lb-fila:visible .lb-fila-n').allTextContents(),['Camera','Share screen','Screen settings','Link','My own video','Watch live']);
    await go('My own video');
    assert(await button('Choose video file').isEnabled());
    assert.equal(await button('Keep in the world').count(),0);
    await dialog.locator('input[type=file]').setInputFiles({name:clip.name,mimeType:clip.type,buffer:bytes});
    assert(await button('Keep in the world').isEnabled());
    assert.match(await dialog.innerText(),/Replaces the file on this screen/);
    assert.equal(await button(/Upload video to a new screen/).count(),0);
    await button('Keep in the world').click();
    await page.waitForFunction(()=>window.request);
    assert.deepEqual(await page.evaluate(()=>window.request),{piece:'objetos',verb:'sustituirVideo',msg:{id:'chosen',anterior:'a'.repeat(64)+'.mp4',modelo:digest,ext:'webm',op:1,proporcion:750000}});
    assert.match(await page.locator('#subida-estado').innerText(),/offline/);
    await page.evaluate(()=>panel.abrir('chosen'));
    await go('Share screen');
    assert.equal(await dialog.locator('#pantalla-cual').inputValue(),'m:chosen');
    assert(await dialog.locator('#pantalla-cual').isDisabled());
    assert.equal(await page.evaluate(()=>pickers),0);
    await button(/Choose what to show/).click();
    assert.match(await dialog.locator('.feedback').innerText(),/cancelled/);
    await go('Screen settings'); await go('Surface');
    assert.equal(await dialog.getByText('Mirror on another screen').isVisible(),true);
    await button(/Upload video to a new screen/).click();
    await dialog.locator('input[type=file]').setInputFiles({name:clip.name,mimeType:clip.type,buffer:bytes});
    assert.match(await dialog.innerText(),/new screen in front/);
    assert.equal(await button('Just now').count(),0);
    await page.evaluate(()=>panel.abrir());
    assert.equal(await dialog.locator('#pantalla-cual').inputValue(),'m:near');
    await page.evaluate(()=>{screenPanel.fijarIdioma('es');window.accept=true;panel.abrir('chosen');});
    await go('Compartir pantalla'); await button(/Elegir qué mostrar/).click();
    await page.locator('#pantalla-live').waitFor();
    assert.match(await page.locator('#pantalla-live').innerText(),/Compartiendo en «chosen»/);
    await page.locator('#pantalla-live button').click();
    assert.equal(await page.evaluate(()=>stream.getVideoTracks()[0].readyState),'ended');
    assert.deepEqual(await page.evaluate(()=>publicTargets),['chosen']);
    await page.evaluate(()=>{window.builder=false;world.estado.compartir=false;panelState.monitores=false;});
    await page.locator('#compartir-pantalla').press('Space');
    assert.equal(await dialog.locator('#pantalla-panel-titulo').textContent(),'Compartir pantalla');
    assert.equal(await page.evaluate(()=>pickers),2);
    await button('Vista privada').press('Enter');
    await page.locator('#pantalla-vista').waitFor();
    assert.deepEqual(await page.evaluate(()=>publicTargets),['chosen']);
    await page.locator('#pantalla-vista button').click();
    assert.equal(await page.evaluate(()=>stream.getVideoTracks()[0].readyState),'ended');
    await page.evaluate(()=>{window.builder=false;world.estado.compartir=false;panelState.monitores=false;panel.abrir('chosen');});
    const noLink = async () => {
      assert.equal(await dialog.locator('input[type=url]:visible').count(),0);
      assert.equal(await button(/Mostrar a todos|Retirar enlace/).count(),0);
    };
    await noLink();
    assert.match(await dialog.innerText(),/Solo pueden compartir los moderadores/);
    await go('Mi propio vídeo');
    assert(await button('Elegir archivo de vídeo').isDisabled());
    await go('Compartir pantalla');
    assert.equal(await button('Elegir qué mostrar').count(),0);
    assert(await dialog.locator('button.lb-primario').filter({hasText:'Elegir qué mostrar'}).isDisabled());
    assert.equal(await dialog.locator('#pantalla-cual').inputValue(),'m:chosen');
    const ask=button('Pedir permiso');
    if(width<500) await ask.tap(); else await ask.press('Enter');
    assert.deepEqual(await page.evaluate(()=>lastRequest),['chosen',false]);
    await button('Cancelar solicitud').click();
    assert.deepEqual(await page.evaluate(()=>lastRequest),['chosen',true]);
    await ask.click(); await page.evaluate(()=>updateAccess('denied'));
    assert.match(await dialog.innerText(),/Solicitud rechazada/);
    await ask.click(); await page.evaluate(()=>updateAccess('allowed'));
    assert(await button('Elegir qué mostrar').isEnabled());
    await go('Pantalla de vídeo'); await noLink();
    await go('Compartir pantalla');
    await page.evaluate(()=>updateAccess('revoked'));
    assert.match(await dialog.innerText(),/Permiso retirado/);
    assert.equal(await button('Elegir qué mostrar').count(),0);
    assert.equal(await page.locator('#pantalla-completa').count(),0);
    const prompt = await page.evaluate(()=>{
      window.source=document.createElement('video'); source.srcObject=document.createElement('canvas').captureStream(1);
      window.sender='<i>Guest</i>'; window.live={id:12,title:()=>screenPanel.sharingTitle(window.sender)};
      const bar=screenPanel.montarVideoMandos({panel:document.createElement('section'),lista:()=>[{tipo:'video',id:'chosen',x:0,z:1}],
        puedeCambiar:()=>false,watching:()=>true,controlVideo:()=>output,abrirPantalla:k=>panel.abrir(k)});
      const cue=bar.cerca(0,0)[0];cue.local();return cue.prompt;
    });
    assert.equal(prompt,'Mandos del directo');
    assert.equal(await dialog.locator('h2:focus').textContent(),'<i>Guest</i> está compartiendo');
    assert.equal(await dialog.locator('h2 i').count(),0);
    await noLink();
    assert.equal(await button(/Elegir qué mostrar|Elegir archivo|Confirmar para misiones|Parar lo que/).count(),0);
    assert.match(await dialog.innerText(),/Estos mandos solo cambian tu vista/);
    await placed();
    assert(await dialog.evaluate(el=>{
      const controls=[...el.querySelectorAll('.viewer button,.viewer input')];
      return el.scrollWidth<=el.clientWidth && controls.length===3 && controls.every(c=>c.getBoundingClientRect().height>=44);
    }));
    const mute = button('Silenciar');
    if (width<500) await mute.tap(); else await mute.press('Enter');
    assert.equal(await mute.getAttribute('aria-pressed'),'true');
    await dialog.getByRole('slider',{name:'Volumen'}).press('ArrowRight');
    assert.deepEqual(await page.evaluate(()=>[output.volume,output.muted,!!window.stopKey]),[0.61,false,false]);
    await page.evaluate(()=>{window.received=12; reply('control');});
    await button(/Confirmar para misiones/).click();
    assert.equal(await page.evaluate(()=>window.confirmed),12);
    assert.match(await dialog.innerText(),/No acredita/);
    await page.evaluate(()=>{window.sender='';screenPanel.fijarIdioma('en');window.silent=true;reply('control');});
    assert.equal(await dialog.locator('.lb-pag h2.lb-titulo').textContent(),'Someone is sharing');
    assert.equal(await dialog.getByRole('slider').count(),0);
    assert.match(await dialog.innerText(),/No audio/);
    await go('Screen settings');
    assert.equal(await dialog.locator('#pantalla-panel-titulo').textContent(),'Screen settings');
    await go('Video screen'); await go('Watch live');
    assert.equal(await dialog.locator('h2:focus').textContent(),'Someone is sharing');
    await button('Watch full screen').click();
    assert.equal(await dialog.isVisible(),false);
    assert(await page.evaluate(()=>{player.mirar();const v=document.querySelector('#pantalla-completa video');return player.estado.abierta && v.muted && v.srcObject===source.srcObject;}));
    await page.evaluate(()=>{source.srcObject.getTracks()[0].stop();player.mirar();});
    await page.locator('#pantalla-completa').waitFor({state:'hidden'});
    await page.evaluate(()=>{panelState.puede=true;panel.abrir('chosen');});
    await page.evaluate(()=>{window.live={...live};document.querySelector('#pantalla-parar-ajena').click();});
    assert.equal(await page.evaluate(()=>!!window.stopKey),false);
    await button(/Stop the live share/).click();
    assert.equal(await page.evaluate(()=>window.stopKey),'chosen');
    await page.evaluate(()=>{window.live=null;reply('control');});
    assert.equal(await button(/Watch full screen|Stop the live share/).count(),0);
    await page.keyboard.press('Escape');
    assert.equal(await dialog.isVisible(),false);
    await page.evaluate(()=>{
      world.live.inbox.set(9,{screen:'chosen',ticket:9,applicant:3,outcome:'pending'});
      window.openRequests=screenPanel.mountRequests(world.live,()=>'<i>Guest</i>',()=>'<b>Monitor</b>',()=>panelState.puede);
    });
    const boxRequests=page.locator('dialog#live-requests');
    assert.equal(await boxRequests.isVisible(),false);
    await page.locator('#abrir-directos').click();
    assert.equal(await boxRequests.getByRole('button',{name:/^Allow:/}).count(),0);
    await boxRequests.locator('.lb-fila').filter({hasText:'<b>Monitor</b>'}).click();
    assert.match(await boxRequests.locator('.lb-pag').innerText(),/<i>Guest<\/i>/);
    assert.equal(await boxRequests.locator('i,b').count(),0);
    await boxRequests.getByRole('button',{name:/^Deny:/}).click();
    assert.deepEqual(await page.evaluate(()=>decision),[9,'deny']);
    await boxRequests.getByRole('button',{name:/^Allow:/}).click();
    assert.deepEqual(await page.evaluate(()=>decision),[9,'allow']);
    await page.evaluate(()=>{world.live.inbox.get(9).outcome='allowed';updateAccess('cancelled');});
    await boxRequests.getByRole('button',{name:/^Revoke/}).click();
    assert.deepEqual(await page.evaluate(()=>decision),[9,'revoke']);
    // The real action bar, placed and measured as the page does: «Back» at the end of Settings stays clickable.
    await page.evaluate(()=>{world.live.inbox.clear(); updateAccess('cancelled');});
    assert.match(await boxRequests.innerText(),/No live requests/);
    await page.evaluate(()=>{panelState.puede=false;updateAccess('cancelled');});
    assert.match(await boxRequests.innerText(),/Restricted access/);
    await page.keyboard.press('Escape');
    assert.equal(await boxRequests.isVisible(),false);
    await page.locator('#compartir-pantalla').press('Enter');
    await list();
    await dialog.locator('.lb-fila').filter({hasText:'Live requests'}).click();
    await boxRequests.waitFor();
    assert.equal(await boxRequests.count(),1);
    assert.equal(await dialog.isVisible(),false);
    assert.match(await boxRequests.innerText(),/Restricted access/);
    await page.keyboard.press('Escape');
    const pageCss = [...(await read('index.html')).matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
    await page.evaluate(text => { const style = document.createElement('style'); style.textContent = text; document.head.prepend(style); }, pageCss);
    await page.evaluate(mobile => {
      const root = document.documentElement;
      root.dataset.densidadNivel = 'normal';
      if (mobile) root.dataset.aparato = 'movil-vertical';
      const style = document.createElement('style'); style.textContent = screenPanel.cssMarcos(); document.head.append(style);
      // Same nesting as montar-hud.ts: the slots live inside #acciones on a computer and on the body on a phone.
      const frame = document.createElement('div'); frame.id = 'acciones'; document.body.append(frame);
      const bar = document.createElement('div'); bar.id = 'barra-huecos'; (mobile ? document.body : frame).append(bar);
      screenPanel.montarBarra({ raiz: bar, movil: mobile, libre: () => true, oculta: () => false, enfria() {}, teclas: screenPanel.teclas,
        acts: Array.from({length:10}, (_, i) => ({ id:`a${i}`, feature:'test', label:`Action ${i}`, describe:'', key:'', run() {} })),
        inv: { barra: () => ({ guardada:false, huecos:[], segunda:false }), lista: () => [], alCambiar() {} } });
      screenPanel.montarSitios();
      window.builder = true; screenPanel.fijarIdioma('en'); panel.abrir('chosen');
    }, width<500);
    await page.waitForFunction(mobile=>parseFloat(document.documentElement.style.getPropertyValue('--sitio-hud-acciones'))>0 || mobile, width<500);
    await go('Screen settings'); await placed();
    const back = dialog.locator(width<500 ? '.lb-volver' : '.mc-esc');
    await back.scrollIntoViewIfNeeded();
    const geometry = await back.evaluate(back=>{
      const panel=document.querySelector('#pantalla-panel'), rect=panel.getBoundingClientRect();
      const hit = r => document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
      const prompt=document.querySelector('#interactuar');
      return { hit:back.contains(hit(back.getBoundingClientRect())), panelBottom:rect.bottom,
        barTop:document.querySelector('#acciones').getBoundingClientRect().top,
        // The book hides the prompt entirely. It must return when the book closes.
        promptHidden:!prompt.getClientRects().length };
    });
    log(width,height,'action bar',geometry);
    if (process.env.SHOTS) await page.screenshot({ path:`${process.env.SHOTS}/settings-${width}.png` });
    assert(geometry.hit);
    if (width>500) assert(geometry.panelBottom <= geometry.barTop && geometry.promptHidden);
    await back.click();
    if (width<500) {
      assert(await dialog.locator('.lb-izq').isVisible());
      await go('Video screen'); await list();
    } else {
      assert.equal(await dialog.isVisible(),false);
      assert(await page.locator('#interactuar').isVisible());
      await page.evaluate(()=>panel.abrir('chosen'));
    }
    assert(await dialog.locator('.lb-fila').filter({hasText:'Screen settings'}).isVisible());
    assert.deepEqual(errors,[]);
    log(width,height,box,'OK: focus, placement, selection, rejection, acknowledgement, cancellation, settings, viewer, mission, moderation, fullscreen');
}

if (import.meta.main) {
  await using home = await mkdtempDisposable(`${tmpdir()}/panel-`);
  const browser = await chromium.launch({ executablePath: process.argv[2], headless: true,
    env: { PATH: process.env.PATH, HOME: home.path, TMPDIR: home.path }, args: ['--disable-background-networking', '--disable-gpu'] });
  try {
    for (const [width, height] of [[1280,720],[390,844]]) {
      const page = await browser.newPage({ viewport: {width,height}, hasTouch: width < 500, isMobile: width < 500, locale:'en-US' });
      await checkScreenPanel(page);
      await page.close();
    }
  } finally { await browser.close(); }
}
