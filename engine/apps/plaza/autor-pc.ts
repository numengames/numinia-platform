import "./autor-pc.css";
import { ownLayoutInput } from "./autor-input.ts";
import { escapeDeEditor } from "./capas.ts";
import { DENSIDADES, nivelDensidad, NOMBRES_DENSIDAD, type Densidad } from "../../packages/client/src/densidad.ts";
import { defaults, previewStyles, renderSample, sampleScene, variants, type Variant } from "./autor-preview.ts";
import { comparar } from "./autor-comparar.ts";
import { textBounds, type TextBounds } from './autor-access.ts';
import { revisarHud, type Revision } from './autor-oclusion.ts';
import { asignar, describeButton, iconoDe, meterEnBarra, pintarFunciones } from "./autor-funciones.ts";
import type { Destino } from "./autor-funciones.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { catalogo, referencias } from "./autor-catalogo.ts";
import { anchors, caja, estados, leer, limite, maxSlots, nuevo, reglas } from "./autor-modelo.ts";
import { align, barLayout, shift } from "./autor-layout.ts";
import { chain, dissolve, groupName, inside, lift, parentOf, prune, units, wrap } from "./autor-grupos.ts";
import { emptySlot, moveButton, occupants, placeAt, routeFunction } from "./autor-slots.ts";
import type { Caja } from "./autor-modelo.ts";
import type { createView } from "../../packages/render/src/index.ts";
const clave="numinia.autor.pc.v1/";
const traduccion=(s:string)=>({bag:tx("Bag","Mochila"),dialogue:tx("Conversation","Diálogo"),interaction:tx("Interaction","Interacción")} as Record<string,string>)[s]??tx(["Base","Always","Hidden","On demand","Timed","Chat","Combat","Adventure","Objective","Event","Bag","Conversation","Creature","Interaction","Skill","Panel","Notice"][reglas.indexOf(s)]??s,s);
export function abrirAutor(view:Awaited<ReturnType<typeof createView>>){
  if(document.getElementById("autor-pc")||innerWidth<900||view.vr?.active||view.renderer?.xr?.isPresenting||document.querySelector("#mundo-lleno:not([hidden])"))return;
  const piezas=catalogo(), mapa=new Map(piezas.map(p=>[p.id,p])), ids=new Set(mapa.keys());
  const funciones=new Set(piezas.filter(p=>p.funcion).map(p=>p.id));
  const refs=referencias();
  const validar=(s:string)=>leer(s,new Set([...ids,...refs.ids]),new Set([...funciones,...refs.funciones]));
  const dlg=document.createElement("dialog");dlg.id="autor-pc";dlg.setAttribute("aria-label",tx("Default design","Diseño predeterminado"));
  function el<K extends keyof HTMLElementTagNameMap>(padre:HTMLElement,k:K,t="",cl=""){
    const n=document.createElement(k);n.textContent=t;n.className=cl;padre.append(n);return n;
  }
  const zona=el(dlg,"div","","zona"),top=el(dlg,"header"),panel=el(dlg,"aside"),mensaje=el(dlg,"footer");mensaje.setAttribute("role","status");
  const aviso=(t:string)=>{mensaje.textContent=t};
  const anterior=document.activeElement,estilo=document.querySelector<HTMLStyleElement>("#disposicion"),media=estilo?.media;
  const cam=view.cam.estado();let frente=false,angle=0;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced=()=>motion.matches||document.documentElement.classList.contains('menos-movimiento');
  function orbit(){
    const rotate=!base&&(frente||limpia&&!reduced());
    view.cam.previewOrbit(rotate?(view.rumboPropio()??cam.yaw+Math.PI)+angle*Math.PI/180:undefined);
  }
  const abort=new AbortController(),signal=abort.signal;
  motion.addEventListener('change',orbit,{signal});
  let plano=nuevo(tx("Draft 1","Borrador 1")),sel="",filtro="",izq=false,imanes=false,limpia=false,base=false,demanda=false;
  const atras:string[]=[],adelante:string[]=[],sim=new Set<string>(),abiertos=new Set(["funciones","piezas"]);
  let density:Densidad="completo",settings=defaults();
  const preview=(width=innerWidth,height=innerHeight)=>sampleScene(sim,settings,width,height,density);
  let {fixtures,suppressed}=preview();
  let inicio=performance.now(),timer=0,buscada="";
  const alturas=new Map<string,Caja>(),medidas=new Map<string,Caja>();
  const invisibles=new Set<string>();
  const resueltas=new Map<string,Caja>();
  let comparador:HTMLElement|undefined;
  // Keep the comparison size for rechecking a correction, only until this editor closes.
  let comparisonSize:{width:number;height:number;scale:number;chosen?:boolean}|undefined;
  let comparison:ReturnType<typeof comparar>|undefined;
  function salirComparacion(){
    comparador?.remove();comparador=undefined;
    for(const n of [zona,top,panel,mensaje])n.inert=false;
    top.querySelector<HTMLButtonElement>("#autor-comparar")?.focus();
  }
  // A modal dialog makes the page inert and hit tests skip it. Close and reopen in one task: nothing paints or runs in between.
  function revisarReal(){
    const skip=new Set([...suppressed,...fixtures.keys()]);
    dlg.close();
    try{
      limpiar();const original=revisarHud(piezas,skip,dlg);
      dibujar();const draft=revisarHud(piezas,skip,dlg);
      // Bar buttons and reassigned functions are drawn by the editor: they have no real stacking order yet.
      const proxies=[...resueltas].filter(([id,c])=>mapa.has(id)&&!skip.has(id)&&(c.barra||c.funcion)).map(([id])=>id);
      return {width:innerWidth,height:innerHeight,lines:[...informe(tx("Original","Original"),original),...informe(tx("Draft","Borrador"),draft),
        ...proxies.length?[tx("Draft · not verifiable, drawn by the editor: ","Borrador · no comprobable, dibujado por el editor: ")+proxies.map(nombre).join(", ")]:[]]};
    }finally{dlg.showModal()}
  }
  function informe(titulo:string,r:Revision){
    const lines=[`${titulo} · ${tx("Real check","Comprobación real")}: ${r.controls} ${tx("controls","controles")} · ${r.found.length} ${tx("occlusions","oclusiones")} · ${r.texts.length} ${tx("clipped texts","textos cortados")}`];
    for(const o of r.found)lines.push(`${titulo} · ${nombre(o.id)} (${tx("control","control")} ${o.control}): `
      +(o.kind==="blocked"?tx("click blocked by ","clic bloqueado por "):tx("painted over by ","tapado por "))
      +(o.by?nombre(o.by):tx("an unlisted element","un elemento sin catalogar"))+` · ${o.points}/5`);
    if(r.texts.length)lines.push(`${titulo} · ${tx("Clipped HUD text","Texto del HUD cortado")}: ${r.texts.map(nombre).join(", ")}`);
    return lines;
  }
  function abrirComparacion(){
    if(comparador||base||limpia)return;
    comparador=el(dlg,"div");comparador.id="autor-planos";
    comparador.style.cssText="position:absolute;inset:0;z-index:20";
    montarComparacion();
  }
  // `previous` rebuilds the open view: read it before the real check, which closes the dialog and moves focus.
  function montarComparacion(previous?:ReturnType<ReturnType<typeof comparar>["save"]>){
    const real=revisarReal(),host=comparador!;
    // Related: a bar and its buttons, or DOM container and child (unless one moved into a bar).
    const emparentadas=(a:string,b:string,isDraft:boolean)=>{const ba=draft.get(a)?.barra,bb=draft.get(b)?.barra;if(isDraft&&(ba||bb))return ba===b||bb===a;
      const na=mapa.get(a)?.nodo,nb=mapa.get(b)?.nodo;return !!(na&&nb&&(na.contains(nb)||nb.contains(na)))};
    // A piece drawn by the draft as a proxy (in a bar or with another function) is visible even if its node was not.
    const original=new Map([...medidas].filter(([id])=>!invisibles.has(id)&&!suppressed.has(id)));
    for(const [id,sample] of fixtures)original.set(id,sample.box);
    // Freeze timed visibility while the comparison is open. Do not copy live text.
    const draft=new Map(resueltas),active=new Set(alturas.keys());
    const controls=new Set(piezas.filter(p=>p.funcion||p.nodo.matches('button,input,select,textarea,a[href],[role=button]')).map(p=>p.id));
    comparison=comparar(host,original,draft,nombre,emparentadas,id=>{
      const c=draft.get(id);
      return !active.has(id)||!fixtures.has(id)&&invisibles.has(id)&&!c?.barra&&!c?.funcion;
    },plano,funciones,(w,h)=>preview(w,h).fixtures,controls,labels,id=>{
      salirComparacion();elegir(id);
      panel.querySelector<HTMLElement>('[data-inspector] summary')?.focus();
    },comparisonSize??={width:innerWidth,height:innerHeight,scale:1},real,id=>{
      const c=draft.get(id);
      // Same rule as dibujar(): pieces in a bar, reassigned or not mounted are stand-ins drawn by the editor.
      if(!c||fixtures.has(id)||!c.barra&&!c.funcion&&medidas.has(id))return;
      const piece=mapa.get(id),f=mapa.get(c.funcion||id);
      return iconoDe(f)?null:piece?f?.nombre??nombre(id):"";
    });
    const cerrarPlanos=boton(host,tx("Back","Volver"),salirComparacion,true);
    cerrarPlanos.style.cssText="position:absolute;right:14px;top:14px;z-index:4";
    for(const n of [zona,top,panel,mensaje])n.inert=true;
    if(!previous||!comparison.restore(previous))cerrarPlanos.focus();
  }
  const nombre=(id:string)=>mapa.get(id)?.nombre??fixtures.get(id)?.title??plano.barras.find(b=>b.id===id)?.nombre??id;
  const referencia=(id:string)=>plano.piezas[id]??fixtures.get(id)?.box??medidas.get(id)??caja(.36,.36,200,70);
  const tocar=(id=sel)=>plano.piezas[id]??={...referencia(id)};
  const historial=()=>JSON.stringify(plano);
  // Tab-local recovery never writes a named design or a player's layout.
  const sesion="numinia.autor.sesion.pc.v1";
  let ultima=historial(), respaldo=true, origen="", version="";
  try {
    const raw=sessionStorage.getItem(sesion);
    if(raw){const r=validar(raw);if(r.ok){plano=r.valor;ultima=historial()}}
  }catch{respaldo=false}
  // A recovered draft identical to the saved one is that design: saving again updates it.
  try{if(localStorage.getItem(clave+plano.nombre)===ultima){origen=clave+plano.nombre;version=ultima}}catch{/* Export remains available. */}
  function recordar(){
    const raw=historial();if(raw===ultima)return;
    try{sessionStorage.setItem(sesion,raw);ultima=raw;respaldo=true}catch{respaldo=false}
  }
  function guardarAntes(s:string){if(s!==historial()){atras.push(s);if(atras.length>80)atras.shift();adelante.length=0;}}
  function cambiar(fn:()=>void){const s=historial();fn();prune(plano);guardarAntes(s);pintar()}
  function volver(de:string[],a:string[]){const s=de.pop();if(s){a.push(historial());plano=JSON.parse(s);pintar()}}
  const activos=()=>[...ids,...[...fixtures.keys()].filter(id=>!ids.has(id)),...plano.barras.map(b=>b.id)];
  const extra=new Set<string>();
  let margin=10;
  const movable=(id:string)=>!referencia(id).fija&&!referencia(id).barra;
  // The group level in use: undefined = outermost, "" = only the piece.
  let level:string|undefined;
  const grouped=(id:string)=>movable(id)&&activos().includes(id);
  function nivel(){
    const path=chain(plano,referencia(sel).grupo);
    return level===""||level&&path.includes(level)?level:path.at(-1)??"";
  }
  function conjunto(){
    if(!sel||!movable(sel))return [];
    const group=extra.size?"":nivel();
    return activos().filter(i=>movable(i)&&(i===sel||extra.has(i)||!!group&&inside(plano,referencia(i).grupo,group)));
  }
  function boton(p:HTMLElement,t:string,fn:()=>void,on=false){const b=el(p,"button",t,on?"activo":"");b.type="button";b.onclick=fn;return b}
  function opciones(p:HTMLElement,t:string,lista:string[],valor:string,fn:(v:string)=>void,et=(id:string)=>id){
    const n=el(el(p,"label",t,"ancho"),"select");for(const i of lista){const o=el(n,"option",et(i));o.value=i}n.value=valor;n.onchange=()=>fn(n.value);return n;
  }
  function campo(p:HTMLElement,t:string,v:string|number,fn:(s:string)=>void,min=0,max=8192){
    const n=el(el(p,"label",t),"input");n.maxLength=80;n.value=String(v);
    if(typeof v==="number"){n.type="number";n.required=true;n.min=String(min);n.max=String(max)}
    else {n.title=v;n.oninput=()=>{n.title=n.value}}
    n.onchange=()=>{if(n.checkValidity())cambiar(()=>fn(n.value.trim()));else n.reportValidity()};return n;
  }
  function seccion(id:string,t:string){const d=el(panel,"details");el(d,"summary",t);d.open=abiertos.has(id);d.ontoggle=()=>{if(d.isConnected){if(d.open)abiertos.add(id);else abiertos.delete(id)}};return d}
  function cargar(s:string,k=""){const r=validar(s);if(!r.ok){aviso(tx("Invalid file: ","Archivo no válido: ")+r.ruta);return}origen=k;version=s;cambiar(()=>{plano=r.valor;sel=""});const ausentes=Object.keys(plano.piezas).filter(id=>!activos().includes(id));aviso(ausentes.length?tx("Inactive: ","Sin montar: ")+ausentes.join(", "):tx("Draft loaded","Borrador cargado"))}
  function guardar(copia=false){try{
    const r=validar(historial());if(!r.ok){aviso(r.ruta);return}
    let n=plano.nombre;
    const actual=localStorage.getItem(clave+n);
    // Never overwrite a namesake from another tab, an import or a fresh design.
    const conflicto=actual!==null && actual!==historial() && (origen!==clave+n||version!==actual);
    for(let i=2;(copia||conflicto)&&localStorage.getItem(clave+n)!==null;i++)n=plano.nombre.slice(0,70)+" ("+i+")";
    const vieja=localStorage.getItem(clave+n);if(vieja&&vieja!==historial())localStorage.setItem(clave+"~"+n,vieja);
    localStorage.setItem(clave+n,JSON.stringify({...plano,nombre:n}));plano.nombre=n;origen=clave+n;version=historial();pintar();
    aviso((conflicto?tx("Saved as a separate copy: ","Guardado como copia independiente: "):tx("Saved locally: ","Guardado local: "))+n);
  }catch{aviso(tx("Storage unavailable. Export JSON.","Almacenamiento no disponible. Exporta el archivo JSON."))}}
  let pickingFile=false;
  function archivos(){const d=seccion("archivos",tx("Drafts and files","Borradores y archivos"));campo(d,tx("Name","Nombre"),plano.nombre,v=>{if(v&&!v.startsWith("~"))plano.nombre=v});
    boton(d,tx("Duplicate","Duplicar"),()=>guardar(true));boton(d,tx("New","Nuevo"),()=>cambiar(()=>{plano=nuevo(tx("New design","Nuevo diseño"));sel=""}));
    try{const llaves=Object.keys(localStorage).filter(k=>k.startsWith(clave)&&!k.startsWith(clave+"~"));
      opciones(d,tx("Open","Abrir"),["",...llaves],"",k=>{if(k)cargar(localStorage.getItem(k)??"",k)},k=>k.slice(clave.length)||"—");
      const previa=localStorage.getItem(clave+"~"+plano.nombre);if(previa)boton(d,tx("Previous save","Copia anterior"),()=>cargar(previa));
    }catch{ /* Export remains available. */ }
    boton(d,tx("Export JSON","Exportar JSON"),()=>{const a=document.createElement("a");a.download="interfaz-pc.json";a.href=URL.createObjectURL(new Blob([historial()],{type:"application/json"}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)});
    const f=document.createElement("input");f.type="file";f.accept=".json";
    f.oncancel=()=>{pickingFile=false};
    f.onchange=async()=>{
      pickingFile=false;
      const a=f.files?.[0];
      if(signal.aborted)return;
      if(!a)return;
      if(a.size>524288){aviso(tx("Choose a file up to 512 KiB.","Elige un archivo de hasta 512 KiB."));return}
      const raw=await a.text();
      if(!signal.aborted)cargar(raw);
    };
    boton(d,tx("Import JSON","Importar JSON"),()=>{pickingFile=true;f.click()});
    boton(d,tx("Reset all","Restaurar todo"),()=>cambiar(()=>{plano=nuevo(plano.nombre);sel=""}));
  }
  const styles=previewStyles();
  function limpiar(){styles.restore();zona.replaceChildren();clearTimeout(timer)}
  const labels=new Map<string,TextBounds>();
  function medir(){medidas.clear();invisibles.clear();labels.clear();for(const p of piezas){if(!p.nodo.checkVisibility({opacityProperty:true,visibilityProperty:true}))invisibles.add(p.id);
    if(p.nodo instanceof HTMLButtonElement&&!invisibles.has(p.id)){
      const bounds=textBounds(p.nodo);if(bounds)labels.set(p.id,bounds);
    }
    const r=p.nodo.getBoundingClientRect();if(!r.width||!r.height||getComputedStyle(p.nodo).visibility==="hidden")continue;
    medidas.set(p.id,caja(limite(r.left/innerWidth,0,1),limite(r.top/innerHeight,0,1),limite(r.width,16,8192),limite(r.height,16,8192)))}}
  function visible(c:Caja){if(c.regla==="Temporal"){const espera=inicio+c.segundos*1000-performance.now();if(espera<=0)return false;return true}
    return c.regla==="Siempre"||c.regla==="Base"||c.regla==="A demanda"&&demanda||sim.has(c.regla)}
  const resolved=(id:string)=>resueltas.get(id)??referencia(id);
  function release(id:string){
    const bar=plano.barras.find(b=>b.id===id),box=resolved(id),c=tocar(id);
    if(bar){delete bar.anchor;c.x=box.x;c.y=box.y}
    return c;
  }
  function movement(){
    const ids=conjunto(),boxes=ids.map(id=>({...resolved(id)}));
    const others=[...alturas].filter(([id,c])=>!ids.includes(id)&&!c.barra&&!invisibles.has(id)).map(([,c])=>c);
    return (dx:number,dy:number,snap:boolean)=>{
      const x=shift(boxes,others,"x",innerWidth,dx,margin,snap),y=shift(boxes,others,"y",innerHeight,dy,margin,snap);
      ids.forEach((id,i)=>{
        const c=release(id);
        c.x=limite(boxes[i].x+x.move/innerWidth,0,1);c.y=limite(boxes[i].y+y.move/innerHeight,0,1);
      });
      return {x:x.line,y:y.line};
    };
  }
  let gesto:{x:number;y:number;antes:string;move:ReturnType<typeof movement>;pointer:number;dragging?:boolean}|undefined;
  function focusPiece(){zona.querySelector<HTMLElement>("[data-sel]")?.focus({preventScroll:true})}
  function elegir(id:string,add=false){
    if(add&&sel&&movable(sel)&&movable(id)){
      const members=new Set(conjunto());
      if(!members.delete(id)){members.add(id);sel=id}else if(id===sel)sel=[...members].at(-1)??"";
      extra.clear();for(const member of members)extra.add(member);
    }else{if(!conjunto().includes(id))level=undefined;extra.clear();sel=id}
    abiertos.add("pos");pintar();focusPiece();
  }
  function bindPiece(n:HTMLButtonElement,id:string){
    n.onpointerdown=e=>{
      if(e.button!==0||gesto)return;
      e.preventDefault();
      if(e.shiftKey||e.ctrlKey||e.metaKey){elegir(id,true);return}
      if(!conjunto().includes(id)){extra.clear();level=undefined}
      sel=id;abiertos.add("pos");zona.setPointerCapture(e.pointerId);
      gesto={x:e.clientX,y:e.clientY,antes:historial(),move:movement(),pointer:e.pointerId};dibujar();
    };
    n.onclick=e=>{if(!e.detail)elegir(id,e.shiftKey||e.ctrlKey||e.metaKey)};
  }
  function dibujar(){limpiar();alturas.clear();zona.classList.toggle("guias",!limpia&&!base);
    if(base)return;
    zona.style.outlineOffset=`-${margin+1}px`;
    const selected=new Set(conjunto());
    const posiciones=new Map<string,Caja>();const lista=activos();let proximo=Infinity;
    for(const b of plano.barras){
      const {boxes,ids:hijos,cell,layout}=barLayout(plano,b,funciones,innerWidth,innerHeight,limpia);
      for(const [id,box] of boxes)posiciones.set(id,box);
      if(!limpia&&visible(referencia(b.id)))for(let j=0;j<Math.min(maxSlots,layout.slots);j++){
        if(hijos[j])continue;
        const h=el(zona,"button","+","hueco");h.type="button";h.dataset.huecoBarra=b.id;h.dataset.slot=String(j);
        h.title=tx("Free slot ","Hueco libre ")+(j+1)+" · "+b.nombre;h.setAttribute("aria-label",h.title);
        const box=cell(j);
        Object.assign(h.style,{left:box.x*innerWidth+"px",top:box.y*innerHeight+"px",width:box.w*box.escala+"px",height:box.h*box.escala+"px",zIndex:"10500"});
        h.onclick=()=>{
          if(!funciones.has(sel)){elegir(b.id);return}
          place(b.id,j);
        };
      }
    }
    let recortes=0;resueltas.clear();
    for(const id of lista){const p=mapa.get(id),m=medidas.get(id),c=posiciones.get(id)??referencia(id),f=mapa.get(c.funcion||id);
      const fixture=fixtures.get(id);
      if(suppressed.has(id)){
        if(p)styles.set(p.nodo.style,"opacity","0");
        continue;
      }
      if(!fixture&&!m&&!plano.piezas[id]&&id!==sel)continue;
      if(fixture||m||plano.piezas[id])resueltas.set(id,c);
      const ver=visible(c)&&(!c.barra||visible(referencia(c.barra)));
      if(c.regla==="Temporal"&&ver)proximo=Math.min(proximo,c.segundos*1000+inicio-performance.now());
      const w=c.w*c.escala,h=c.h*c.escala,x=c.x*innerWidth,y=c.y*innerHeight;
      const proxy=!!fixture||!!c.barra||!!c.funcion||!m;
      if(p&&(fixture||m&&(plano.piezas[id]||!ver))){
        const style=p.nodo.style;
        if(!ver||proxy)styles.set(style,"opacity","0");
        else if(m){
          styles.set(style,"translate",`${x-m.x*innerWidth}px ${y-m.y*innerHeight}px`);
          styles.set(style,"transform-origin","top left");
          styles.set(style,"scale",`${w/m.w} ${h/m.h}`);
        }
      }
      if(!ver)continue;
      if(x+w>innerWidth+1||y+h>innerHeight+1)recortes++;
      alturas.set(id,c);if(limpia&&!proxy)continue;
      const n=el(zona,"button","","pieza");n.type="button";n.title=nombre(id);n.setAttribute("aria-label",nombre(id));n.dataset.pieza=id;
      Object.assign(n.style,{left:x+"px",top:y+"px",width:w+"px",height:h+"px",zIndex:id===sel?(p?"30000":"10000"):String(Math.max(0,(p?11000:1)+c.orden))});
      if(id===sel&&!limpia)n.dataset.sel="";
      if(limpia){n.style.outline="none";n.tabIndex=-1;n.style.pointerEvents="none"}
      if(fixture){
        renderSample(n,fixture);
        n.style.zIndex=id===sel?"30000":String(21000+c.orden);
        Object.assign(n.style,{width:c.w+"px",height:c.h+"px",transformOrigin:"top left",scale:String(c.escala)});
      }else if(proxy){n.classList.add("silueta");const icono=iconoDe(f);
        if(icono)n.append(icono);
        else if(p||limpia&&!lista.some(i=>referencia(i).barra===id))n.textContent=f?.nombre??nombre(id);
        if(p?.funcion){n.dataset.binding=c.funcion||id;describeButton(n,f,nombre(id),c.slot)}
      }
      if(!limpia){n.setAttribute("aria-pressed",String(id===sel||selected.has(id)));bindPiece(n,id)}
      if(c.barra&&c.slot!==undefined){n.dataset.huecoBarra=c.barra;n.dataset.slot=String(c.slot)}
    }
    if(Number.isFinite(proximo))timer=window.setTimeout(dibujar,Math.max(16,proximo+2));
    if(sim.size||demanda)el(zona,"div",tx("Simulation · Local only","Simulación · Solo local"),"muestra");
    const a=alturas.get(sel),choques:string[]=[];
    if(a)for(const [id,b] of alturas){if(id===sel||b.barra===sel||a.barra===id)continue;const n=mapa.get(id)?.nodo,o=mapa.get(sel)?.nodo;if(n&&o&&(n.contains(o)||o.contains(n)))continue;
      if((a.x-b.x)*innerWidth<b.w*b.escala&&(b.x-a.x)*innerWidth<a.w*a.escala&&(a.y-b.y)*innerHeight<b.h*b.escala&&(b.y-a.y)*innerHeight<a.h*a.escala)choques.push(nombre(id))}
    aviso(`${innerWidth} × ${innerHeight} · ${tx("Clipped","Recortes")}: ${recortes} · `+(choques.length?tx("Overlap: ","Solapamiento: ")+choques.slice(0,3).join(", "):tx("Local draft · Esc to leave","Borrador local · Esc para salir")));
  }
  function slotUnder(e:PointerEvent){
    if(!funciones.has(sel)||conjunto().length>1)return;
    const hit=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n.closest('[data-pieza]')?.getAttribute('data-pieza')!==sel);
    const cell=hit?.closest<HTMLElement>('[data-hueco-barra]');
    return cell&&zona.contains(cell)?cell:undefined;
  }
  zona.onpointermove=e=>{
    if(!gesto||e.pointerId!==gesto.pointer)return;
    const dx=e.clientX-gesto.x,dy=e.clientY-gesto.y;
    if(!gesto.dragging&&Math.hypot(dx,dy)<2)return;
    gesto.dragging=true;
    const lines=gesto.move(dx,dy,imanes);dibujar();
    const cell=slotUnder(e);
    if(cell){
      cell.classList.add('destino');
      aviso((cell.dataset.pieza?tx('Replace function','Sustituir función'):tx('Move button','Mover botón'))+' · '+nombre(cell.dataset.huecoBarra!)+' · '+(Number(cell.dataset.slot)+1));
    }
    if(lines.x!==undefined)el(zona,"div","","guide-x").style.left=lines.x+"px";
    if(lines.y!==undefined)el(zona,"div","","guide-y").style.top=lines.y+"px";
  };
  zona.onpointerup=e=>{
    if(gesto?.pointer!==e.pointerId)return;
    const cell=gesto.dragging&&slotUnder(e),before=gesto.antes;
    gesto=undefined;
    if(cell){
      // Discard the free-movement preview: one drop, one undo, original detached geometry.
      plano=JSON.parse(before);place(cell.dataset.huecoBarra!,Number(cell.dataset.slot));
    }else{guardarAntes(before);pintar();focusPiece()}
  };
  zona.onpointercancel=zona.onlostpointercapture=e=>{if(gesto?.pointer===e.pointerId){plano=JSON.parse(gesto.antes);gesto=undefined;pintar()}};
  function nuevaBarra(){
    if(plano.barras.length>=32){aviso(tx("32 bars at most","32 barras como máximo"));return}
    extra.clear();
    cambiar(()=>{let n=1;while(activos().includes("barra-pc-"+n))n++;sel="barra-pc-"+n;plano.barras.push({id:sel,nombre:tx("Bar ","Barra ")+n,columnas:3,hueco:44,espacio:8});plano.piezas[sel]=caja(.38,.7-(plano.barras.length-1)%6*.1);abiertos.add("pos")});
  }
  // The bar «Add to bar» means: the selected one, the selected button's, or the last one made.
  const barraElegida=()=>plano.barras.some(b=>b.id===sel)?sel:referencia(sel).barra||plano.barras.at(-1)?.id||"";
  function soltar(fn:string,a:Destino){
    if(base||limpia)return;
    const barra=a.pieza&&funciones.has(a.pieza)?"":a.barra||(plano.barras.some(b=>b.id===a.pieza)?a.pieza:"");
    if(!barra&&!(a.pieza&&funciones.has(a.pieza))){aviso(tx("Drop it on a button or a free slot","Suéltala en un botón o en un hueco libre"));return}
    let hecho=false;
    cambiar(()=>{hecho=barra?meterEnBarra(plano,barra,fn,funciones,referencia,a.slot):asignar(plano,a.pieza!,fn,referencia);if(hecho){extra.clear();sel=barra||a.pieza!;abiertos.add("pos")}});
    aviso(hecho?nombre(fn)+" → "+nombre(barra||a.pieza!):tx("Not changed: locked or already there","Sin cambios: bloqueado o ya está ahí"));
  }
  function attempt(edit:()=>boolean){
    let done=false;cambiar(()=>{done=edit()});
    if(!done)aviso(tx("No change. Check locks and free slots.","Sin cambios. Comprueba los bloqueos y los huecos libres."));
  }
  function place(bar:string,index:number){
    attempt(()=>{
      const target=placeAt(plano,sel,bar,index,funciones,referencia);
      if(!target)return false;
      extra.clear();sel=target;return true;
    });
    focusPiece();
  }
  function destination(d:HTMLElement){
    const bar=opciones(d,tx('Destination bar','Barra de destino'),plano.barras.map(b=>b.id),barraElegida(),refresh,nombre);
    const slot=opciones(d,tx('Destination slot','Hueco de destino'),[],'',label);
    const apply=boton(d,'',()=>place(bar.value,Number(slot.value)));
    function label(){
      const target=slot.selectedOptions[0]?.dataset.target;
      apply.textContent=target?tx('Replace function','Sustituir función'):tx('Move here','Mover aquí');
      apply.disabled=referencia(bar.value).fija||!!target&&(target===sel||!funciones.has(target)||referencia(target).fija);
    }
    function refresh(){
      const cells=occupants(plano,bar.value,funciones);
      slot.replaceChildren();
      for(let i=0;i<maxSlots;i++){
        const id=cells[i],text=id?nombre(referencia(id).funcion||id):tx('Free','Libre');
        const option=el(slot,'option',`${i+1} · ${text}`);option.value=String(i);
        if(id)option.dataset.target=id;
      }
      label();
    }
    refresh();
  }
  function inspector(){const c=referencia(sel),d=seccion("pos",nombre(sel));
    d.dataset.inspector=sel;
    const b=plano.barras.find(i=>i.id===sel);
    boton(d,c.fija?tx("Unlock","Desbloquear"):tx("Lock","Bloquear"),()=>cambiar(()=>{tocar().fija=!c.fija}));
    boton(d,tx("Reset","Restaurar"),()=>cambiar(()=>{
      if(b){delete b.anchor;plano.piezas[sel]=caja(.36,.36)}
      else if(!c.barra||moveButton(plano,sel,'',funciones,referencia))delete plano.piezas[sel];
    })).disabled=c.fija||!!c.barra&&referencia(c.barra).fija;
    // Recover through the catalogue, even if the piece cannot be clicked. Keep its binding and group.
    const owner=c.barra||sel;
    const recover=boton(d,c.barra?tx('Show and center bar and control','Mostrar y centrar barra y control'):tx('Show and center','Mostrar y centrar'),()=>{
      cambiar(()=>{
        const box=resolved(owner),place=release(owner);
        place.x=Math.max(0,(1-box.w*box.escala/innerWidth)/2);
        place.y=Math.max(0,(1-box.h*box.escala/innerHeight)/2);
        place.regla='Base';tocar().regla='Base';
      });
      focusPiece();
    });
    recover.disabled=c.fija||referencia(owner).fija;
    if(!c.fija&&!c.barra){
      const current=resolved(sel),members=conjunto();
      campo(d,"X",Math.round(current.x*innerWidth),v=>release(sel).x=Number(v)/innerWidth,0,innerWidth);
      campo(d,"Y",Math.round(current.y*innerHeight),v=>release(sel).y=Number(v)/innerHeight,0,innerHeight);
      if(!b){campo(d,tx("Width","Ancho"),Math.round(c.w),v=>tocar().w=Number(v),16);campo(d,tx("Height","Alto"),Math.round(c.h),v=>tocar().h=Number(v),16);campo(d,tx("Scale %","Escala %"),Math.round(c.escala*100),v=>tocar().escala=Number(v)/100,50,200)}
      campo(d,tx("Group name","Nombre de grupo"),c.grupo,v=>{
        if(v&&!groupName(v)){aviso(tx("Name not allowed","Nombre no permitido"));return}
        for(const id of extra.size?members:[sel])tocar(id).grupo=v;extra.clear();level=undefined;
      }).dataset.foco="group-name";
      const path=chain(plano,c.grupo),group=extra.size?"":nivel();
      const action=(key:string,t:string,fn:()=>void)=>{
        const n=boton(d,t,()=>{cambiar(()=>{fn();extra.clear();level=undefined});focusPiece()});
        n.dataset.foco=key;return n;
      };
      if(path.length){
        opciones(d,tx("Selection level","Nivel de selección"),["",...path],group,v=>{extra.clear();level=v;pintar()},
          g=>g?`${g} · ${tx("level","nivel")} ${path.length-path.indexOf(g)}`:tx("Only this piece","Solo esta pieza")).dataset.foco="level";
        action("detach",tx("Detach","Extraer"),()=>{tocar().grupo=parentOf(plano,c.grupo)});
        if(group&&parentOf(plano,group))action("lift",tx("Detach group","Extraer grupo"),()=>lift(plano,group));
      }
      if(members.length>1){
        el(d,"span",tx("Selected: ","Selección: ")+members.length,"ancho");
        const held=units(plano,members,grouped,referencia);
        action("group",tx("Group selection","Agrupar selección"),()=>{
          const names=new Set([...Object.values(plano.piezas).map(p=>p.grupo),...Object.entries(plano.grupos??{}).flat()]);
          const prefix=tx("Group ","Grupo ");let n=1;while(names.has(prefix+n))n++;
          if(!wrap(plano,members,prefix+n,grouped,referencia))aviso(tx("Group depth limit reached","Límite de niveles de grupo"));
        }).disabled=held.groups.length+held.pieces.length<2;
        action("ungroup",tx("Ungroup","Desagrupar"),()=>{
          if(group){dissolve(plano,group);return}
          for(const id of held.pieces)tocar(id).grupo=parentOf(plano,referencia(id).grupo);
          for(const g of held.groups)dissolve(plano,g);
        });
        boton(d,tx("Select only this one","Seleccionar solo esta pieza"),()=>{extra.clear();level="";pintar()});
        const edges=[
          ["x",0,tx("Align left","Alinear izquierda")],["x",.5,tx("Center horizontally","Centrar en horizontal")],["x",1,tx("Align right","Alinear derecha")],
          ["y",0,tx("Align top","Alinear arriba")],["y",.5,tx("Center vertically","Centrar en vertical")],["y",1,tx("Align bottom","Alinear abajo")],
        ] as const;
        for(const [k,edge,t] of edges)boton(d,t,()=>cambiar(()=>{
          const places=align(members.map(resolved),current,k,edge,k==="x"?innerWidth:innerHeight);
          members.forEach((id,i)=>release(id)[k]=places[i]);
        })).dataset.foco=`align-${k}-${edge}`;
        for(const k of ["x","y"] as const)boton(d,tx("Distribute ","Distribuir ")+k,()=>cambiar(()=>{
          const arr=members.slice().sort((i,j)=>resolved(i)[k]-resolved(j)[k]);
          const start=resolved(arr[0])[k],step=(resolved(arr[arr.length-1])[k]-start)/(arr.length-1);
          arr.forEach((id,j)=>release(id)[k]=start+j*step);
        })).disabled=members.length<3;
      }
    }
    campo(d,tx("Order","Orden"),c.orden,v=>tocar().orden=Number(v),-9999,9999);
    opciones(d,tx("Visibility","Visibilidad"),reglas,c.regla,v=>cambiar(()=>{tocar().regla=v;inicio=performance.now()}),traduccion);
    if(c.regla==="Temporal")campo(d,tx("Seconds","Segundos"),c.segundos,v=>{tocar().segundos=Number(v);inicio=performance.now()},1,300);
    if(b&&!c.fija){
      campo(d,tx("Name","Nombre"),b.nombre,v=>b.nombre=v||b.nombre);
      opciones(d,tx("Orientation","Orientación"),["horizontal","vertical"],b.vertical?"vertical":"horizontal",v=>cambiar(()=>{if(v==="vertical")b.vertical=true;else delete b.vertical}),v=>v==="vertical"?"Vertical":"Horizontal");
      campo(d,b.vertical?tx("Rows","Filas"):tx("Columns","Columnas"),b.columnas,v=>{
        b.columnas=Number(v);
        if(b.minLines)b.minLines=Math.min(b.minLines,Math.ceil(maxSlots/b.columnas));
      },1,24);
      const {layout}=barLayout(plano,b,funciones,innerWidth,innerHeight,true);
      campo(d,b.vertical?tx('Min. columns','Columnas mín.'):tx('Min. rows','Filas mín.'),b.minLines??0,
        v=>{if(Number(v))b.minLines=Number(v);else delete b.minLines},0,Math.ceil(maxSlots/b.columnas));
      campo(d,tx("Min. slots","Huecos mín."),b.slots??0,v=>b.slots=Number(v),0,maxSlots);
      campo(d,tx("Button (px)","Botón (px)"),b.hueco,v=>b.hueco=Number(v),32,96);
      campo(d,tx("Column gap (px)","Separación X (px)"),b.espacio,v=>b.espacio=Number(v),0,40);
      campo(d,tx("Row gap (px)","Separación Y (px)"),b.rowGap??b.espacio,v=>b.rowGap=Number(v),0,40);
      if(b.rowGap!==undefined)boton(d,tx('Link gaps','Igualar separaciones'),()=>cambiar(()=>{delete b.rowGap}));
      el(d,'span',tx('Clean view · rows × columns: ','Vista limpia · filas × columnas: ')+`${layout.rows} × ${layout.columns}`,'ancho nota');
      const labels=[tx("Free","Libre"),tx("Top left","Arriba izquierda"),tx("Top","Arriba"),tx("Top right","Arriba derecha"),tx("Left","Izquierda"),tx("Center","Centro"),tx("Right","Derecha"),tx("Bottom left","Abajo izquierda"),tx("Bottom","Abajo"),tx("Bottom right","Abajo derecha")];
      const choices=["",...anchors];
      opciones(d,tx("Anchor","Anclaje"),choices,b.anchor??"",v=>cambiar(()=>{
        if(!v)release(sel);else{b.anchor=anchors.find(a=>a===v);b.margin??=margin}
      }),v=>labels[choices.indexOf(v)]);
      if(b.anchor){campo(d,tx("Inset (px)","Margen (px)"),b.margin??10,v=>b.margin=Number(v),0,200);
        el(d,"span",tx("Wrap adapts to fit. Moving the bar releases its anchor.","Las filas y columnas se adaptan al espacio. Mover la barra suelta el anclaje."),"nota ancho")}
      boton(d,tx("Delete bar","Eliminar barra"),()=>cambiar(()=>{for(const x of Object.values(plano.piezas))if(x.barra===sel){x.barra="";delete x.slot}plano.barras=plano.barras.filter(i=>i!==b);delete plano.piezas[sel];sel=""})).disabled=Object.values(plano.piezas).some(x=>x.barra===sel&&x.fija)}
    if(funciones.has(sel)){
      if(c.fija||c.barra&&referencia(c.barra).fija){el(d,"span",tx("Unlock the button and bar to edit bindings.","Desbloquea el botón y la barra para editar funciones."),"ancho nota");return}
      el(d,"span",tx("Drag or choose a destination. A free slot takes the button. An occupied slot keeps its button and replaces its function, hiding the source. Assign or swap to keep both positions.","Arrastra o elige un destino. Un hueco libre recibe el botón. Si está ocupado, cambia su función y oculta el botón de origen. Usa «Asignar» o «Intercambiar» para conservar los dos."),"ancho nota");
      if(plano.barras.length)destination(d);
      opciones(d,tx("Move button to bar","Mover botón a barra"),["",...plano.barras.map(b=>b.id)],c.barra,v=>attempt(()=>moveButton(plano,sel,v,funciones,referencia)),i=>i?nombre(i):tx("Free","Libre"));
      if(c.barra){
        const ownerBar=plano.barras.find(i=>i.id===c.barra)!;
        campo(d,tx('This button (px)','Este botón (px)'),c.buttonSize??ownerBar.hueco,v=>tocar().buttonSize=Number(v),32,96);
        if(c.buttonSize!==undefined)boton(d,tx('Use bar size','Usar tamaño de barra'),()=>cambiar(()=>{delete tocar().buttonSize}));
        const cells=occupants(plano,c.barra,funciones);
        boton(d,tx('Empty slot','Vaciar hueco'),()=>{
          const bar=c.barra,index=cells.indexOf(sel);
          attempt(()=>{
            if(!emptySlot(plano,sel,funciones,referencia))return false;
            sel=bar;extra.clear();return true;
          });
          zona.querySelector<HTMLElement>(`.hueco[data-hueco-barra="${bar}"][data-slot="${index}"]`)?.focus();
        });
        const free=Array.from({length:maxSlots},(_,i)=>i).filter(i=>!cells[i]||cells[i]===sel);
        opciones(d,tx("Button slot","Hueco del botón"),free.map(String),String(cells.indexOf(sel)),v=>attempt(()=>moveButton(plano,sel,c.barra,funciones,referencia,Number(v))),i=>String(Number(i)+1));
      }
      const lista=[...funciones];opciones(d,tx("Assign function","Asignar función"),lista,c.funcion||sel,v=>attempt(()=>asignar(plano,sel,v,referencia)),nombre);
      const otra=opciones(d,tx("Other button","Otro botón"),lista.filter(i=>i!==sel),lista.find(i=>i!==sel)??"",()=>{},nombre);
      if(otra.value){boton(d,tx("Swap","Intercambiar"),()=>attempt(()=>routeFunction(plano,sel,otra.value,true,funciones,referencia)));
        boton(d,tx("Transfer","Transferir"),()=>attempt(()=>routeFunction(plano,sel,otra.value,false,funciones,referencia)))}
    }
  }
  function pintar(){
    ({fixtures,suppressed}=preview());
    recordar();if(!activos().includes(sel))sel="";const y=panel.scrollTop,foco=(document.activeElement as HTMLElement|null)?.dataset.foco;top.replaceChildren();panel.replaceChildren();panel.style.left=izq?"12px":"auto";panel.style.right=izq?"auto":"12px";
    mensaje.style.left=izq?"auto":"12px";mensaje.style.right=izq?"12px":"auto";
    panel.style.display=limpia||base?"none":"flex";mensaje.style.display=limpia?"none":"flex";top.style.display=limpia?"none":"flex";
    el(top,"strong",tx("Default design","Diseño predeterminado"));
    const titulo=el(panel,"strong",plano.nombre,"ancho");titulo.style.overflowWrap="anywhere";
    if(!respaldo)el(panel,"span",tx("No recovery. Export JSON.","Sin recuperación. Exporta el archivo JSON."),"ancho");
    boton(top,tx("Undo","Deshacer"),()=>volver(atras,adelante)).disabled=!atras.length;
    boton(top,tx("Redo","Rehacer"),()=>volver(adelante,atras)).disabled=!adelante.length;
    boton(top,base?tx("Draft","Borrador"):tx("Original","Original"),()=>{base=!base;orbit();pintar();top.querySelector<HTMLButtonElement>("#autor-base")?.focus()},base).id="autor-base";
    if(!base)boton(top,tx("Compare","Comparar"),abrirComparacion).id="autor-comparar";
    boton(top,tx("Clean · Esc","Vista limpia · Esc"),()=>{limpia=true;orbit();pintar();dlg.focus()}).id="autor-clean";
    boton(top,tx("Save draft","Guardar borrador"),()=>guardar(),true);boton(top,tx("Exit","Salir"),cerrar);
    boton(panel,tx("Move panel","Cambiar lado"),()=>{izq=!izq;pintar()});boton(panel,tx("Snap","Imán"),()=>{imanes=!imanes;pintar()},imanes);
    const front=boton(panel,tx("Front","De frente"),()=>{frente=!frente;angle=0;orbit();pintar()},frente);
    front.dataset.foco="front";front.setAttribute("aria-pressed",String(frente));
    if(frente)opciones(panel,tx("Camera orbit","Órbita de cámara"),["-90","-45","0","45","90","180"],String(angle),v=>{angle=Number(v);orbit()},v=>v+"°");
    if(!base)pintarFunciones(seccion("funciones",tx("Functions","Funciones")+" · "+funciones.size),{
      dlg,funciones:piezas.filter(p=>p.funcion),sel,barra:barraElegida(),filtro:buscada,signal,nombre,nuevaBarra,soltar,
      filtrar:s=>{buscada=s},anadir:fn=>soltar(fn,{barra:barraElegida()}),
      asignar:fn=>{const b=sel;soltar(fn,{pieza:b})},
    });
    const d=seccion("piezas",tx("Components","Componentes")+" · "+activos().length);
    const search=el(d,"input","","ancho");search.placeholder=tx("Search","Buscar");search.setAttribute("aria-label",search.placeholder);search.value=filtro;
    const lista=opciones(d,tx("Select","Seleccionar"),["",...activos()],sel,elegir,i=>i?(mapa.get(i)?.grupo??tx("Bars","Barras"))+" · "+nombre(i):"—");
    const filtrar=()=>{filtro=search.value;for(const o of lista.options)o.hidden=!o.text.toLowerCase().includes(filtro.toLowerCase())};search.oninput=filtrar;filtrar();
    if(!sel||!movable(sel))extra.clear();
    else {
      const members=new Set(conjunto());
      opciones(d,tx("Add or remove","Añadir o quitar"),["",...activos().filter(movable)],"",
        id=>{if(id)elegir(id,true)},id=>id?(members.has(id)?tx("Remove: ","Quitar: "):tx("Add: ","Añadir: "))+nombre(id):"—");
    }
    campo(d,tx("Guide margin (px)","Margen de guías (px)"),margin,v=>margin=Number(v),0,200);
    el(d,"span",tx("Shift + click or Shift + Space toggles a piece. Arrows move 1 px, Shift + arrows 10 px.","Mayús + clic o Mayús + espacio añade o quita una pieza. Flechas: 1 px. Mayús + flechas: 10 px."),"nota ancho");
    dibujar();
    if(sel)inspector();const s=seccion("sim",tx("Simulate locally","Simular localmente"));
    el(s,"span",tx("Sample data only. No game actions.","Solo datos de ejemplo. Sin acciones de juego."),"nota ancho");
    opciones(s,tx("Sample density","Densidad de las muestras"),[...DENSIDADES],density,v=>{
      density=nivelDensidad(v);pintar();
    },v=>NOMBRES_DENSIDAD[nivelDensidad(v)]).dataset.foco="density";
    const labels=variants();
    for(const k of estados){
      const toggle=boton(s,traduccion(k),()=>{if(sim.has(k))sim.delete(k);else sim.add(k);pintar()},sim.has(k));
      toggle.dataset.foco=k;toggle.setAttribute("aria-pressed",String(sim.has(k)));
    }
    for(const k of Object.keys(labels) as Variant[])if(sim.has(k)){
      opciones(s,traduccion(k),labels[k].map((_,i)=>String(i)),String(settings[k]),v=>{
        settings[k]=Number(v);({fixtures,suppressed}=preview());dibujar();
      },v=>labels[k][Number(v)]).dataset.foco="variant-"+k;
    }
    const demand=boton(s,traduccion("A demanda"),()=>{demanda=!demanda;pintar()},demanda);
    demand.dataset.foco="demand";demand.setAttribute("aria-pressed",String(demanda));
    boton(s,tx("Clear","Limpiar"),()=>{sim.clear();settings=defaults();density="completo";demanda=false;inicio=performance.now();pintar()}).dataset.foco="clear";
    // Enlarged text wraps the header: the panel starts below it, never over its buttons.
    panel.style.setProperty("--autor-top",Math.max(88,top.offsetTop+top.offsetHeight+8)+"px");
    archivos();panel.scrollTop=y;if(foco)panel.querySelector<HTMLElement>(`[data-foco="${foco}"]`)?.focus({preventScroll:true});
  }
  function cerrar(){
    if(signal.aborted)return;
    if(gesto){plano=JSON.parse(gesto.antes);gesto=undefined}
    recordar();abort.abort();limpiar();if(estilo)estilo.media=media??"";
    view.cam.previewOrbit();view.cam.bloquear(cam.bloqueada);
    dlg.close();dlg.remove();
    for(const target of [anterior,document.getElementById("ajustes-abrir"),document.getElementById("misiones")]){
      if(!(target instanceof HTMLElement)||target===document.body||!target.isConnected)continue;
      target.focus({preventScroll:true});if(document.activeElement===target)break;
    }
  }
  // Only watch status changes, never the style changes made by the editor itself.
  const statuses=new MutationObserver(()=>{
    for(const handle of zona.querySelectorAll<HTMLButtonElement>('[data-binding]')){
      const id=handle.dataset.pieza!;
      describeButton(handle,mapa.get(handle.dataset.binding!),nombre(id),resolved(id).slot);
    }
  });
  for(const p of piezas)if(p.funcion)statuses.observe(p.nodo,{
    subtree:true,childList:true,attributes:true,attributeFilter:['disabled','aria-disabled','hidden','title','data-estado'],
  });
  signal.addEventListener('abort',()=>statuses.disconnect(),{once:true});
  // The close event is queued: ignore the one from the real check, which reopens at once.
  dlg.onclose=()=>{if(!dlg.open)cerrar()};
  dlg.oncancel=e=>{
    e.preventDefault();
    if(comparador)salirComparacion();
    else if(limpia||base){
      const back=limpia?"#autor-clean":"#autor-base";
      if(limpia)limpia=false;else base=false;
      orbit();pintar();top.querySelector<HTMLButtonElement>(back)?.focus();
    }else cerrar();
  };
  for(const type of ["pointerdown","pointerup","pointermove","click","dblclick","wheel","mousedown","mouseup","contextmenu"]){
    // Keep this on the detached dialog through the closing click's bubble phase.
    dlg.addEventListener(type,e=>e.stopPropagation());
  }
  ownLayoutInput(e=>{if(!dlg.open)return;
    if(gesto){e.preventDefault();escapeDeEditor(e,()=>{plano=JSON.parse(gesto!.antes);gesto=undefined;pintar();focusPiece()});return}
    if(escapeDeEditor(e,dlg.querySelector(".autor-fantasma")?()=>dlg.dispatchEvent(new Event("autor-cancelar")):null))return;
    if(limpia||comparador){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s")e.preventDefault();return}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"){
      e.preventDefault();if(e.target instanceof HTMLInputElement)e.target.blur();guardar(e.shiftKey);return;
    }
    if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||base)return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();if(e.shiftKey)volver(adelante,atras);else volver(atras,adelante);return}
    if(!sel||!e.key.startsWith("Arrow"))return;e.preventDefault();const n=e.shiftKey?10:1;
    cambiar(()=>movement()(e.key==="ArrowLeft"?-n:e.key==="ArrowRight"?n:0,e.key==="ArrowUp"?-n:e.key==="ArrowDown"?n:0,false));focusPiece();
  },cerrar,signal);
  window.addEventListener("resize",()=>{if(innerWidth<900||view.vr?.active){cerrar();return}const previous=comparador&&comparison?.save();limpiar();medir();pintar();if(previous)montarComparacion(previous)},{signal});
  window.addEventListener("pagehide",cerrar,{signal});
  // Native file selection can blur the window without leaving the editor.
  window.addEventListener("blur",()=>{if(!pickingFile)cerrar()},{signal});
  window.addEventListener("focus",()=>{pickingFile=false},{signal});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)cerrar()},{signal});
  document.body.append(dlg);try{
    const xr=view.renderer?.xr;
    xr?.addEventListener("sessionstart",cerrar);
    signal.addEventListener("abort",()=>xr?.removeEventListener("sessionstart",cerrar),{once:true});
    // No previous focus to restore: closing for the real check must not focus anything in the game.
    if(anterior instanceof HTMLElement)anterior.blur();
    dlg.showModal();view.cam.bloquear(true);view.cam.previewOrbit();
    if(estilo)estilo.media="not all";medir();pintar();top.querySelector<HTMLButtonElement>("#autor-base")?.focus();
  }catch(error){cerrar();throw error}
}
