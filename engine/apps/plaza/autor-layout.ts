import { anchors, limite, maxSlots } from "./autor-modelo.ts";
import type { Barra, Caja, Plano } from "./autor-modelo.ts";
import { occupants } from './autor-slots.ts';

export function origin(bar:Barra|undefined,c:Caja,width:number,height:number){
  const index=bar?.anchor ? anchors.indexOf(bar.anchor) : -1;
  const margin=bar?.margin??10;
  function axis(size:number,extent:number,fraction:number,edge:number){
    const room=Math.max(0,size-extent);
    return limite(index<0 ? fraction*size : [margin,room/2,room-margin][edge],0,room);
  }
  return {x:axis(width,c.w*c.escala,c.x,index%3),y:axis(height,c.h*c.escala,c.y,Math.floor(index/3))};
}

export function grid(bar:Barra,count:number,preview:boolean,sizes:readonly (number|undefined)[]=[],width=Infinity,height=Infinity){
  const preferred=bar.columnas;
  const spare=Math.min(maxSlots,Math.ceil((count+1)/preferred)*preferred);
  const reserved=Math.min(maxSlots,(bar.minLines??0)*preferred);
  const slots=Math.max(1,count,bar.slots??0,reserved,preview?0:spare);
  const size=(i:number)=>sizes[i]??bar.hueco;
  function measure(wrap:number){
    const col=(i:number)=>bar.vertical?Math.floor(i/wrap):i%wrap;
    const row=(i:number)=>bar.vertical?i%wrap:Math.floor(i/wrap);
    // Each track fits its largest physical button, including inactive buttons.
    function tracks(index:(i:number)=>number,gap:number){
      const lengths:number[]=[],offsets:number[]=[];
      for(let i=0;i<slots;i++){
        const k=index(i);lengths[k]=Math.max(lengths[k]??0,size(i));
      }
      let end=6;
      for(const length of lengths){offsets.push(end);end+=length+gap}
      return {extent:end-gap+6,count:lengths.length,at(i:number){
        const k=index(i);return offsets[k]+(lengths[k]-size(i))/2;
      }};
    }
    const x=tracks(col,bar.espacio),y=tracks(row,bar.rowGap??bar.espacio);
    return {slots,rows:y.count,columns:x.count,w:x.extent,h:y.extent,
      cell(i:number){return {x:x.at(i),y:y.at(i)}}};
  }
  const initial=measure(preferred);
  if(!bar.anchor)return initial;
  // Try the closest wrap that preserves both the anchor and its inset. Never rewrite the draft.
  const index=anchors.indexOf(bar.anchor),margin=bar.margin??10;
  const fits=(g:typeof initial)=>g.w+(index%3===1?0:margin)<=width && g.h+(Math.floor(index/3)===1?0:margin)<=height;
  if(fits(initial))return initial;
  const onScreen=(g:typeof initial)=>g.w<=width&&g.h<=height;
  let fallback=onScreen(initial)?initial:undefined;
  for(let distance=1;distance<24;distance++)for(const wrap of [preferred-distance,preferred+distance]){
    if(wrap<1||wrap>Math.min(24,slots))continue;
    const candidate=measure(wrap);
    if(fits(candidate))return candidate;
    if(!fallback&&onScreen(candidate))fallback=candidate;
  }
  return fallback??initial;
}

// Recompute at the target viewport, not from already clamped editor coordinates.
export function barLayout(plan:Plano,bar:Barra,buttons:ReadonlySet<string>,width:number,height:number,preview:boolean,zoom=1){
  const ids=occupants(plan,bar.id,buttons),box=plan.piezas[bar.id];
  const sizes=ids.map(id=>plan.piezas[id].buttonSize);
  const scale=box.escala*zoom;
  const layout=grid({...bar,margin:(bar.margin??10)/scale},ids.length,preview,sizes,width/scale,height/scale);
  const frame={...box,w:layout.w,h:layout.h,escala:scale};
  const {x,y}=origin(bar,frame,width,height);
  frame.x=x/width;frame.y=y/height;
  function cell(i:number){
    const offset=layout.cell(i),side=sizes[i]??bar.hueco;
    return {x:(x+offset.x*scale)/width,y:(y+offset.y*scale)/height,w:side,h:side,escala:scale};
  }
  const boxes=new Map<string,Caja>([[bar.id,frame]]);
  ids.forEach((id,i)=>boxes.set(id,{...plan.piezas[id],slot:i,...cell(i)}));
  return {boxes,ids,cell,layout};
}

// Put every box on the reference's left/top (0), center (.5) or right/bottom (1), kept on screen.
export function align(boxes:readonly Caja[],ref:Caja,axis:"x"|"y",edge:0|.5|1,size:number){
  const length=(c:Caja)=>(axis==="x"?c.w:c.h)*c.escala;
  const line=ref[axis]*size+length(ref)*edge;
  return boxes.map(c=>limite(line-length(c)*edge,0,Math.max(0,size-length(c)))/size);
}

// Translate the bounding box once. Clipping or snapping each member tears a group apart.
export function shift(boxes:Caja[],others:Caja[],axis:"x"|"y",size:number,delta:number,margin:number,snap:boolean){
  const start=(c:Caja)=>c[axis]*size;
  const end=(c:Caja)=>start(c)+(axis==="x"?c.w:c.h)*c.escala;
  const low=Math.min(...boxes.map(start)),high=Math.max(...boxes.map(end));
  const min=Math.min(0,-low),max=Math.max(0,size-high);
  const raw=limite(delta,min,max);
  let move=raw,line:number|undefined,best=snap?7:0.01;
  const targets=[margin,size/2,size-margin];
  for(const c of others)targets.push(start(c),(start(c)+end(c))/2,end(c));
  for(const target of targets)for(const edge of [low,(low+high)/2,high]){
    const candidate=target-edge,distance=Math.abs(candidate-raw);
    if(distance<best && candidate>=min && candidate<=max && (delta!==0||distance<0.01)){
      best=distance;line=target;if(snap&&delta!==0)move=candidate;
    }
  }
  return {move,line};
}
