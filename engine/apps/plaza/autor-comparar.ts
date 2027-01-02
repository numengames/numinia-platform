// Read-only comparison of two layouts at any screen size. Draws schematic boxes, never touches the game.
// Boxes arrive already placed for the current window: x,y are fractions of it, w,h are px before scale.
import { tx } from "../../packages/feature/src/idioma.ts";
import type { Plano, Caja } from "./autor-modelo.ts";
import { barLayout } from "./autor-layout.ts";
import { sampleBounds, textBounds, textCut, freeCenter, target, type TextBounds } from "./autor-access.ts";
import type { Sample } from "./autor-preview.ts";
import { barLines, reassignedLine, unmeasuredLine, iconLine, staleLine, projectedLine, sizeLine } from "./autor-comparar-informe.ts";

const presets = [[900,600],[1280,720],[1366,768],[1440,900],[1600,900],[1920,1080],[2560,1080],[2560,1440],[3440,1440],[3840,2160]] as const;
type Marco = { x:number; y:number; w:number; h:number; scale:number; oculta:boolean; condicional:boolean; recorte:boolean; textCut?:boolean };

export function colocar(cajas:ReadonlyMap<string,Caja>,ancho:number,alto:number,zoom:number,buttons:ReadonlySet<string>,plan?:Plano,fixtures?:ReadonlyMap<string,Sample>){
  const salida=new Map<string,Marco>(),projected=new Map<string,Caja>();
  // Match clean preview: editor-only drop targets must not shift a centered or trailing anchor.
  if(plan)for(const bar of plan.barras){
    for(const [id,c] of barLayout(plan,bar,buttons,ancho,alto,true,zoom).boxes)projected.set(id,c);
  }
  for(const [id,source] of cajas){
    // Sample offsets belong to the target viewport, unless the author placed the piece.
    const sample=plan?.piezas[id]?undefined:fixtures?.get(id)?.box;
    const c=projected.get(id)??sample??source,scale=c.escala*(projected.has(id)?1:zoom);
    const barra=c.barra?cajas.get(c.barra):undefined;
    const x=c.x*ancho,y=c.y*alto;
    const w=c.w*scale,h=c.h*scale,oculta=c.regla==="Oculto"||barra?.regla==="Oculto";
    // A button shows only while its bar does, as in the editor.
    const condicional=[c.regla,barra?.regla??"Base"].some(r=>!["Base","Siempre","Oculto"].includes(r));
    salida.set(id,{x,y,w,h,scale,oculta,condicional,
      recorte:!oculta&&(x<-1||y<-1||x+w>ancho+1||y+h>alto+1)});
  }
  return salida;
}

// The original is the live page, so a reassigned function is a change even if the box did not move.
export function estadoDe(a:Marco|undefined,b:Marco|undefined,funcion:string){
  if(!a)return b?"added":"";
  if(!b)return "removed";
  return funcion||a.x!==b.x||a.y!==b.y||a.w!==b.w||a.h!==b.h||a.oculta!==b.oculta||a.condicional!==b.condicional?"changed":"";
}

// Intersection of two boxes, only if both sides exceed 1 px (touching edges do not count).
function cruce(a:Marco,b:Marco){
  const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y),w=Math.min(a.x+a.w,b.x+b.w)-x,h=Math.min(a.y+a.h,b.y+b.h)-y;
  return w>1&&h>1?{x,y,w,h}:undefined;
}

// Only pairs active in the selected snapshot can collide.
function overlaps(antes:ReadonlyMap<string,Marco>,despues:ReadonlyMap<string,Marco>,
  emparentadas:(a:string,b:string,draft:boolean)=>boolean,invisible:(id:string)=>boolean){
  const vivas=[...despues].filter(([id,m])=>!m.oculta&&!invisible(id));
  const pares:{a:string;b:string;x:number;y:number;w:number;h:number;existing:boolean}[]=[];
  vivas.forEach(([a,ma],i)=>{for(const [b,mb] of vivas.slice(i+1)){
    const zona=cruce(ma,mb);if(!zona||emparentadas(a,b,true))continue;
    const va=antes.get(a),vb=antes.get(b);
    const existing=!!(va&&vb&&!va.oculta&&!vb.oculta&&!emparentadas(a,b,false)&&cruce(va,vb));
    pares.push({a,b,...zona,existing});
  }});
  return pares;
}

// Lay out the editor's stand-in off screen: same classes as the editor, which draws it at its scaled size with unscaled text.
function proxyBounds(parent:HTMLElement,texts:ReadonlyMap<string,string>,boxes:ReadonlyMap<string,Marco>){
  const result=new Map<string,TextBounds>();
  if(!texts.size)return result;
  const host=document.createElement("div");
  host.inert=true;
  host.style.cssText="position:absolute;left:0;top:0;width:0;height:0;visibility:hidden;overflow:hidden;pointer-events:none";
  const probes=new Map<string,HTMLElement>();
  for(const [id,text] of texts){
    const box=boxes.get(id)!,node=document.createElement("button");
    node.className="pieza silueta";node.textContent=text;
    Object.assign(node.style,{left:"0",top:"0",width:box.w+"px",height:box.h+"px"});
    host.append(node);probes.set(id,node);
  }
  parent.append(host);
  try{
    for(const [id,node] of probes){const bounds=textBounds(node,true);if(bounds)result.set(id,bounds)}
  }finally{host.remove()}
  return result;
}

// What a rebuild after a window resize must give back: selection, open section and focus.
export type Estado = { sel:string; par:string; abierta:boolean; foco:string };

export function comparar(padre:HTMLElement,original:ReadonlyMap<string,Caja>,borrador:ReadonlyMap<string,Caja>,nombre:(id:string)=>string,
  emparentadas:(a:string,b:string,draft:boolean)=>boolean,invisible:(id:string)=>boolean,plan:Plano,buttons:ReadonlySet<string>,
  preview:(width:number,height:number)=>ReadonlyMap<string,Sample>,controls:ReadonlySet<string>,
  labels:ReadonlyMap<string,TextBounds>,edit:(id:string)=>void,
  // `chosen` marks a resolution the author picked; without it the size follows the window.
  viewport:{width:number;height:number;scale:number;text?:number;chosen?:boolean},
  real?:{width:number;height:number;lines:readonly string[]},
  // What the editor itself draws for a draft piece: its visible text, null for an icon, "" for nothing, undefined if it is not a stand-in.
  drawn?:(id:string)=>string|null|undefined){
  function el<K extends keyof HTMLElementTagNameMap>(p:HTMLElement,k:K,t="",css=""){
    const n=document.createElement(k);n.textContent=t;n.style.cssText=css;p.append(n);return n;
  }
  const ids=[...new Set([...original.keys(),...borrador.keys()])].sort((a,b)=>nombre(a).localeCompare(nombre(b)));
  const size=!viewport.chosen&&real?real:viewport;
  let ancho=size.width,alto=size.height,zoom=viewport.scale,sel="",par="";
  padre.replaceChildren();
  // No header/aside/footer tags: the editor dialog positions those absolutely.
  const raiz=el(padre,"div","","position:absolute;inset:0;box-sizing:border-box;display:flex;flex-direction:column;gap:8px;padding:12px;background:var(--n-fondo);color:var(--n-texto);font:inherit;overflow:auto;pointer-events:auto");
  // Right padding leaves room for the close button placed by the caller.
  const barra=el(raiz,"div","","display:flex;flex-wrap:wrap;gap:10px;align-items:end;padding-right:120px");
  el(barra,"strong",tx("Compare · schematic only","Comparar · solo esquema"),"align-self:center;font-size:calc(16px * var(--escala-texto,1))");
  const control="display:grid;gap:4px;flex:0 0 auto";
  const estiloControl="min-height:var(--n-control)";
  const lista=el(el(barra,"label",tx("Resolution","Resolución"),control),"select","",estiloControl);
  for(const [w,h] of presets)el(lista,"option",`${w} × ${h}`).value=`${w}x${h}`;
  el(lista,"option",tx("Custom","Personalizada")).value="";
  function medida(t:string,min:number,max:number){
    const n=el(el(barra,"label",t,control),"input","",estiloControl+";width:100px");
    n.type="number";n.min=String(min);n.max=String(max);n.step="1";n.required=true;return n;
  }
  const campoAncho=medida(tx("Width (px)","Ancho (px)"),320,7680),campoAlto=medida(tx("Height (px)","Alto (px)"),240,4320);
  const scale=medida(tx("Piece zoom (%)","Zoom de piezas (%)"),50,200);scale.value="100";
  lista.dataset.cmp="size";campoAncho.dataset.cmp="width";campoAlto.dataset.cmp="height";scale.dataset.cmp="zoom";
  el(raiz,"div",tx("Samples and bars adapt to the selected size. Visible button text is projected without CSS reflow. Dashed box: central half of each axis.","Las muestras y barras se adaptan al tamaño elegido. Se proyecta el texto de botones visibles sin recalcular el CSS del juego. Recuadro discontinuo: mitad central de cada eje."));
  const avisos=el(raiz,"div","","white-space:pre-line;border-left:3px solid var(--n-borde);padding:2px 10px;max-height:4.2em;overflow:auto;flex:0 0 auto");
  // Zoom resizes boxes in these plans; text size is a separate setting that this view only reads.
  const textScale=Number(globalThis.getComputedStyle?.(padre)?.getPropertyValue?.("--escala-texto")||1)||1;
  let textSize=viewport.text??textScale;
  // Local to this view: it never writes the setting, the root or storage.
  const textField=medida(tx("Comparison text size (%)","Tamaño de texto al comparar (%)"),50,300);
  textField.dataset.cmp="text";
  el(raiz,"div",tx("Text size (from settings, not changed here): ","Tamaño de texto (de Ajustes, aquí no cambia): ")+Math.round(textScale*100)+"% · "
    +tx("Both plans use the same simulation, size and zoom. The background is a drawn reference, not the live world.","Los dos planos usan la misma simulación, tamaño y zoom. El fondo es una referencia dibujada, no el mundo real."));
  avisos.setAttribute("role","status");
  avisos.style.maxHeight="7em";
  avisos.tabIndex=0;avisos.dataset.cmp="notes";
  const cuerpo=el(raiz,"div","","display:flex;flex-wrap:wrap;gap:10px;flex:1;min-height:260px;overflow:auto");
  const planos=el(cuerpo,"div","","display:flex;flex-wrap:wrap;gap:10px;flex:999 1 560px;min-width:0;min-height:260px");
  const indice=el(cuerpo,"div","","display:flex;flex-direction:column;gap:4px;flex:1 1 230px;min-height:160px;max-height:100%;overflow:auto");
  indice.setAttribute("aria-label",tx("Components","Componentes"));
  const detalle=el(raiz,"div","","min-height:2.7em;white-space:pre-line;user-select:text;flex:0 0 auto");
  const porTamano=el(raiz,"details","","flex:0 0 auto;max-height:9em;overflow:auto");
  el(porTamano,"summary",tx("Clipping and overlaps by size (geometry only, text not measured)","Recortes y solapes por tamaño (solo geometría, sin medir texto)")).dataset.cmp="sizes";
  const tamanos=el(porTamano,"div","","white-space:pre-line");

  let marcos:Map<string,Marco>[]=[],solapes:ReturnType<typeof overlaps>=[];
  const clave=(s:{a:string;b:string})=>JSON.stringify([s.a,s.b]);
  const nombrePar=(s:{a:string;b:string})=>`${ids.indexOf(s.a)+1}. ${nombre(s.a)} ↔ ${ids.indexOf(s.b)+1}. ${nombre(s.b)}`;
  const parejas:{k:string;n:HTMLButtonElement}[]=[];
  let indicador:HTMLElement|undefined;
  const nodos:{id:string;n:HTMLButtonElement;borde:string}[]=[];
  const funcion=(id:string)=>plan.piezas[id]?.funcion??"";
  const conFuncion=(id:string)=>nombre(id)+(funcion(id)?" → "+nombre(funcion(id)):"");
  function marcar(){
    const s=solapes.find(i=>clave(i)===par);
    for(const {k,n} of parejas){n.setAttribute("aria-pressed",String(k===par));n.style.border=k===par?"3px solid var(--n-accion)":"1px solid var(--n-grana)"}
    if(indicador){
      indicador.style.display=s?"block":"none";
      if(s)Object.assign(indicador.style,{left:s.x/ancho*100+"%",top:s.y/alto*100+"%",width:s.w/ancho*100+"%",height:s.h/alto*100+"%"});
    }
    for(const {id,n,borde} of nodos){
      const activo=id===sel||id===s?.a||id===s?.b;n.setAttribute("aria-pressed",String(activo));
      n.style.border=activo?"3px solid var(--n-accion)":borde;
      if(n.dataset.plano){n.style.zIndex=activo?"2":"1"}
    }
    const describir=(m:Marco|undefined)=>m?`x ${Math.round(m.x)}, y ${Math.round(m.y)} · ${Math.round(m.w)} × ${Math.round(m.h)} px`
      +(m.oculta?tx(" · hidden"," · oculto"):m.condicional?tx(" · conditional"," · condicional"):"")+(m.recorte?tx(" · CLIPPED"," · RECORTADO"):"")
      +(m.textCut?tx(" · CLIPPED TEXT"," · TEXTO CORTADO"):""):tx("not present","no está");
    detalle.textContent=s?`${nombrePar(s)}\n${tx("Overlap in draft","Solapamiento en el borrador")}: x ${Math.round(s.x)}, y ${Math.round(s.y)} · ${Math.round(s.w)} × ${Math.round(s.h)} px`
      :sel?`${ids.indexOf(sel)+1}. ${conFuncion(sel)}\n${tx("Original","Original")}: ${describir(marcos[0].get(sel))}   |   ${tx("Draft","Borrador")}: ${describir(marcos[1].get(sel))}`
      :tx("Select a component in either plan or in the list.","Elige un componente en un plano o en la lista.");
    for(const id of s?[s.a,s.b]:[sel])if(id&&borrador.has(id)){
      const action=el(detalle,'button',tx('Edit draft: ','Editar borrador: ')+nombre(id),'margin-left:8px;overflow-wrap:anywhere');
      action.type='button';action.dataset.edit=id;action.onclick=()=>edit(id);
    }
  }
  function boton(p:HTMLElement,id:string,t:string,css:string,borde:string){
    const n=el(p,"button",t,css);n.type="button";n.title=nombre(id);n.setAttribute("aria-label",`${ids.indexOf(id)+1}. ${nombre(id)}`);
    n.onclick=()=>{sel=id;par="";marcar()};nodos.push({id,n,borde});return n;
  }
  // Computed on demand: every preset means a new placement of both plans. Both are frozen while this view
  // is open, so only the zoom can change the result.
  let zoomTabla=0;
  function medirTamanos(){
    if(!porTamano.open||zoomTabla===zoom)return;
    zoomTabla=zoom;
    tamanos.textContent=presets.map(([w,h])=>{
      const samples=preview(w/zoom,h/zoom);
      const a=colocar(original,w,h,zoom,buttons,undefined,samples),b=colocar(borrador,w,h,zoom,buttons,plan,samples);
      const count=(m:ReadonlyMap<string,Marco>,draft:boolean)=>[...m].filter(([id,f])=>f.recorte&&(!draft||!invisible(id))).length;
      return sizeLine(w,h,[count(a,false),count(b,true)],overlaps(a,b,emparentadas,invisible).filter(s=>!s.existing).length);
    }).join("\n");
  }
  porTamano.ontoggle=medirTamanos;
  function pintar(){
    Object.assign(viewport,{width:ancho,height:alto,scale:zoom,text:textSize});
    // Inherited by the plans and by the hidden measuring nodes below.
    raiz.style.setProperty?.("--escala-texto",String(textSize));
    textField.value=String(Math.round(textSize*100));
    const sameText=Math.abs(textSize-textScale)<.001;
    campoAncho.value=String(ancho);campoAlto.value=String(alto);
    lista.value=presets.some(([w,h])=>w===ancho&&h===alto)?`${ancho}x${alto}`:"";
    scale.value=String(Math.round(zoom*100));
    const samples=preview(ancho/zoom,alto/zoom);
    marcos=[colocar(original,ancho,alto,zoom,buttons,undefined,samples),colocar(borrador,ancho,alto,zoom,buttons,plan,samples)];
    // A piece this state does not draw in the draft cannot be clipped: no mark in the list, detail or bar totals.
    for(const [id,m] of marcos[1])if(invisible(id))m.recorte=false;
    planos.replaceChildren();indice.replaceChildren();nodos.length=0;parejas.length=0;indicador=undefined;
    solapes=overlaps(marcos[0],marcos[1],emparentadas,invisible);
    const added=solapes.filter(s=>!s.existing).length;
    if(!solapes.some(s=>clave(s)===par))par="";
    const titulos=[tx("Original","Original"),tx("Draft","Borrador")],texto:string[]=[];
    marcos.forEach((marco,i)=>{
      const active=[...marco].filter(([id,m])=>!m.oculta&&(!i||!invisible(id)));
      const cortados=active.filter(([,m])=>m.recorte).map(([id])=>nombre(id));
      const free=freeCenter(active.map(([,m])=>m),ancho,alto);
      const report=(label:string,items:string[])=>{
        if(items.length)texto.push(`${titulos[i]} · ${label} (${items.length}): ${items.map(nombre).join(', ')}`);
      };
      const buttons=active.filter(([id])=>controls.has(id));
      report(tx('Controls outside screen','Controles fuera de pantalla'),buttons.filter(([,m])=>target(m,ancho,alto)==='outside').map(([id])=>id));
      report(tx('Visible target < 24 px','Zona visible < 24 px'),buttons.filter(([,m])=>target(m,ancho,alto)==='small').map(([id])=>id));
      report(tx('Hidden controls','Controles ocultos'),[...marco].filter(([id,m])=>m.oculta&&controls.has(id)).map(([id])=>id));
      const measured=sampleBounds(raiz,samples,marco,ancho,alto);
      const texts=new Map<string,string>(),icons:string[]=[],unread:string[]=[],stale:string[]=[];
      const standIns=new Set<string>();
      for(const [id] of active){
        if(!i||samples.has(id))continue;
        const text=drawn?.(id),c=borrador.get(id);
        if(text===undefined){
          if(!drawn&&(c?.barra||c?.funcion)){standIns.add(id);unread.push(id)}
          continue;
        }
        standIns.add(id);
        if(text===null)icons.push(id);else if(text)texts.set(id,text);
      }
      const proxies=proxyBounds(raiz,texts,marco);
      unread.push(...[...texts.keys()].filter(id=>!proxies.has(id)));
      for(const [id,m] of active){
        let bounds=samples.has(id)?measured.get(id):proxies.get(id);
        // Live glyph bounds were read at the setting's text size only.
        if(!samples.has(id)&&!standIns.has(id)&&labels.has(id)){if(sameText)bounds=labels.get(id);else stale.push(id)}
        if(bounds)m.textCut=textCut(bounds,m,ancho,alto);
      }
      for(const line of [unmeasuredLine(titulos[i],unread,nombre),iconLine(titulos[i],icons,nombre),staleLine(titulos[i],stale,nombre)]){
        if(line)texto.push(line);
      }
      const cuts=active.filter(([,m])=>m.textCut).map(([id])=>id);
      report(tx('Clipped sample text','Texto de muestra cortado'),cuts.filter(id=>samples.has(id)));
      report(tx('Clipped button text','Texto de botón cortado'),cuts.filter(id=>!samples.has(id)&&!standIns.has(id)));
      report(tx('Clipped editor stand-in text','Texto cortado en la silueta del editor'),cuts.filter(id=>standIns.has(id)));
      if(cortados.length)texto.push(`${titulos[i]} · ${tx("clipped","recortados")} (${cortados.length}): ${cortados.join(", ")}`);
      const columna=el(planos,"div","","display:flex;flex-direction:column;gap:5px;flex:1 1 420px;min-width:0;min-height:240px");
      el(columna,"strong",`${titulos[i]} · ${ancho} × ${alto} · ${tx("Free center","Centro libre")}: ${free}% · ${tx("Clipped","Recortes")}: ${cortados.length}`);
      const escena=el(columna,"div","","flex:1;min-height:0;container-type:size;display:grid;place-items:center");
      // Both plans share size and ratio, so they are drawn at the same scale.
      const plano=el(escena,"div","",`position:relative;overflow:hidden;background:var(--n-sup);outline:1px solid var(--n-borde);width:min(100cqw,calc(100cqh * ${ancho/alto}));aspect-ratio:${ancho}/${alto}`);
      plano.setAttribute("role","group");plano.setAttribute("aria-label",titulos[i]);
      el(plano,'div','','position:absolute;inset:25%;border:1px dashed currentColor;pointer-events:none');
      // Identical in both plans; it never takes input and never reads the game.
      const fondo=el(plano,"div","","position:absolute;inset:0;pointer-events:none;top:55%;background:var(--n-elev);border-top:1px solid var(--n-linea)");
      fondo.setAttribute("aria-hidden","true");fondo.dataset.referencia="";
      el(fondo,"div","","position:absolute;left:47.5%;top:-29%;width:5%;height:67%;border-radius:40% 40% 20% 20%;background:var(--n-linea)");
      for(const [id,m] of marco){
        if(m.oculta||i&&invisible(id))continue;
        const borde=m.recorte||m.textCut?"2px solid var(--n-grana)":m.condicional?"1px dashed var(--n-borde)":"1px solid var(--n-contorno)";
        const n=boton(plano,id,`${ids.indexOf(id)+1} ${i?conFuncion(id):nombre(id)}`,
          `position:absolute;box-sizing:border-box;left:${m.x/ancho*100}%;top:${m.y/alto*100}%;width:${m.w/ancho*100}%;height:${m.h/alto*100}%;min-width:0;min-height:0;padding:0 1px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:calc(12px * var(--escala-texto, 1))/1.2 var(--n-sans);background:${id.startsWith("barra-pc-")?"var(--n-velo)":"var(--n-sup)"}`,borde);
        n.dataset.plano=String(i);n.dataset.component=id;
        if(i&&funcion(id)){n.title=conFuncion(id);n.setAttribute("aria-label",`${ids.indexOf(id)+1}. ${conFuncion(id)}`)}
        if(m.textCut)n.dataset.textCut='';
      }
      if(i===1){
        indicador=el(plano,"div","","position:absolute;box-sizing:border-box;min-width:6px;min-height:6px;border:2px solid var(--n-grana);background:color-mix(in srgb, var(--n-grana) 28%, transparent);z-index:3;pointer-events:none");
        indicador.dataset.solape="";
      }
    });
    const grupo=el(indice,"div","","display:flex;flex-direction:column;gap:4px;flex:0 0 auto;margin-bottom:8px");
    grupo.id="autor-solapes";grupo.setAttribute("role","group");grupo.setAttribute("aria-label",tx("Draft overlaps","Solapamientos del borrador"));
    el(grupo,"strong",`${tx("New overlaps","Solapamientos nuevos")}: ${added}`);
    if(solapes.length>added)el(grupo,'span',tx('Also in original: ','También en el original: ')+(solapes.length-added));
    for(const s of solapes.sort((a,b)=>Number(a.existing)-Number(b.existing))){
      const n=el(grupo,"button",nombrePar(s),"width:100%;overflow-wrap:anywhere");
      if(s.existing)n.textContent+=' · '+tx('existing','previo');
      n.type="button";n.onclick=()=>{par=clave(s);sel="";marcar();indicador?.scrollIntoView({block:"nearest"})};parejas.push({k:clave(s),n});n.dataset.pair=clave(s);
    }
    el(indice,"strong",tx("Components","Componentes"),"flex:0 0 auto");
    ids.forEach((id,i)=>{
      const a=marcos[0].get(id),b=marcos[1].get(id);
      const kind=estadoDe(a,b,funcion(id));
      const estado=kind==="added"?tx("added","añadido"):kind==="removed"?tx("removed","quitado"):kind?tx("changed","cambiado"):"";
      const item=boton(indice,id,`${i+1}. ${conFuncion(id)}${estado?" · "+estado:""}${a?.recorte||b?.recorte?" · ⚠":""}${a?.textCut||b?.textCut?tx(' · clipped text',' · texto cortado'):''}`,
        "width:100%;overflow-wrap:anywhere;flex:none","1px solid var(--n-borde)");
      item.dataset.component=id;item.setAttribute('aria-label',item.textContent!);
    });
    if(!texto.length)texto.push(tx("No clipped components at this size.","Sin componentes recortados a este tamaño."));
    texto.push(...barLines(plan,buttons,marcos[1],nombre,ancho,alto,zoom));
    const moved=reassignedLine(plan,ids.filter(id=>borrador.has(id)),nombre);if(moved)texto.push(moved);
    if(!real||ancho!==real.width||alto!==real.height||zoom!==1){
      const line=projectedLine([...original.keys()].filter(id=>!samples.has(id)&&!plan.piezas[id]).length);if(line)texto.push(line);
    }
    texto.unshift(added?tx("New overlaps (see list): ","Solapamientos nuevos (ver lista): ")+added
      :tx("No new overlaps at this size.","Sin solapamientos nuevos a este tamaño."));
    if(ancho<900)texto.push(tx("Below 900 px wide the PC editor does not open.","Por debajo de 900 px de ancho el editor de PC no se abre."));
    if(!samples.size)texto.push(tx('Enable simulation to check sample text.','Activa la simulación para medir textos de muestra.'));
    // Hit tests only exist for the window on screen; other sizes stay schematic.
    if(real)texto.push(...ancho===real.width&&alto===real.height&&zoom===1&&sameText?real.lines
      :[tx('Real occlusion and text check only at this window: ','Comprobación real de oclusión y texto solo en esta ventana: ')+`${real.width} × ${real.height} · 100%`]);
    avisos.textContent=texto.join("\n");medirTamanos();marcar();
  }
  lista.onchange=()=>{if(!lista.value){campoAncho.focus();return}[ancho,alto]=lista.value.split("x").map(Number);viewport.chosen=true;pintar()};
  const personalizar=(campo:HTMLInputElement)=>{campo.onchange=()=>{
    if(!campoAncho.reportValidity()||!campoAlto.reportValidity()||!scale.reportValidity()||!textField.reportValidity())return;
    // Zoom and text size alone do not pin the resolution.
    if(campo===campoAncho||campo===campoAlto)viewport.chosen=true;
    ancho=Number(campoAncho.value);alto=Number(campoAlto.value);zoom=Number(scale.value)/100;textSize=Number(textField.value)/100;pintar();
  }};
  personalizar(campoAncho);personalizar(campoAlto);personalizar(scale);personalizar(textField);
  pintar();
  const todos=(n:HTMLElement):HTMLElement[]=>[n,...Array.from(n.children).flatMap(child=>todos(child as HTMLElement))];
  // Identity that survives a rebuild: the same control, piece (per plan or list), pair or edit action.
  const identidad=(n:HTMLElement)=>{
    const {cmp,component,plano,pair,edit}=n.dataset;
    return cmp??(component!==undefined?JSON.stringify([component,plano??""]):pair!==undefined?"pair "+pair:edit!==undefined?"edit "+edit:"");
  };
  return {
    save():Estado{
      const activo=todos(raiz).find(n=>n===document.activeElement);
      return {sel,par,abierta:porTamano.open,foco:activo?identidad(activo):""};
    },
    // False when there was nothing to focus here, so the caller picks its own target.
    restore(e:Estado){
      sel=ids.includes(e.sel)?e.sel:"";par=solapes.some(s=>clave(s)===e.par)?e.par:"";
      porTamano.open=e.abierta;medirTamanos();marcar();
      if(!e.foco)return false;
      // A piece no longer drawn in its plan is still in the component list.
      const enLista=e.foco.startsWith("[")?JSON.stringify([JSON.parse(e.foco)[0],""]):e.foco;
      const nodes=todos(raiz),target=nodes.find(n=>identidad(n)===e.foco)??nodes.find(n=>identidad(n)===enLista);
      target?.focus();
      return !!target;
    },
  };
}
