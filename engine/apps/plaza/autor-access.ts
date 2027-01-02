// Store only numeric bounds, never live labels or markup.
export type TextBounds = {left:number;top:number;right:number;bottom:number;cut:boolean};
import { renderSample, type Sample } from './autor-preview.ts';

type Rect = {x:number; y:number; w:number; h:number};

// Sweep the union, not the sum: frames can contain other frames or overlap.
export function freeCenter(boxes: Rect[], width:number, height:number) {
  const clipped=boxes.map(b=>({left:Math.max(width/4,b.x),right:Math.min(width*.75,b.x+b.w),
    top:Math.max(height/4,b.y),bottom:Math.min(height*.75,b.y+b.h)}))
    .filter(b=>b.right>b.left&&b.bottom>b.top).sort((a,b)=>a.top-b.top);
  const edges=[...new Set(clipped.flatMap(b=>[b.left,b.right]))].sort((a,b)=>a-b);
  let covered=0;
  for(let i=1;i<edges.length;i++){
    let end=0;
    for(const b of clipped){
      if(b.left>=edges[i]||b.right<=edges[i-1])continue;
      covered+=Math.max(0,b.bottom-Math.max(end,b.top))*(edges[i]-edges[i-1]);
      end=Math.max(end,b.bottom);
    }
  }
  return Math.round(1000*(1-covered/(width*height/4)))/10;
}

export function target(b:Rect,width:number,height:number){
  const w=Math.min(width,b.x+b.w)-Math.max(0,b.x);
  const h=Math.min(height,b.y+b.h)-Math.max(0,b.y);
  return Math.min(w,h)<=0?'outside':Math.min(w,h)<24?'small':'ok';
}

// The editor scales existing controls as a whole. Project glyph bounds relative to that control.
export function textBounds(root:HTMLElement,probe=false):TextBounds|undefined {
  const frame=root.getBoundingClientRect();
  if(!frame.width||!frame.height)return;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),range=document.createRange();
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity,cut=false;
  for(let node=walker.nextNode();node;node=walker.nextNode()){
    const line=node.parentElement;
    if(!line||line.closest('svg,[aria-hidden=true],script,style')||!probe&&!line.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue;
    range.selectNodeContents(node);
    for(const text of range.getClientRects()){
      if(!text.width||!text.height)continue;
      left=Math.min(left,text.left);right=Math.max(right,text.right);
      top=Math.min(top,text.top);bottom=Math.max(bottom,text.bottom);
      for(let p:HTMLElement|null=line;p;p=p.parentElement){
        const style=getComputedStyle(p),box=p.getBoundingClientRect();
        if(style.overflowX!=='visible'&&(text.left<box.left-1||text.right>box.right+1))cut=true;
        if(style.overflowY!=='visible'&&(text.top<box.top-1||text.bottom>box.bottom+1))cut=true;
        if(p===root)break;
      }
    }
  }
  if(left===Infinity)return;
  return {left:(left-frame.left)/frame.width,right:(right-frame.left)/frame.width,
    top:(top-frame.top)/frame.height,bottom:(bottom-frame.top)/frame.height,cut};
}

export function textCut(text:TextBounds,box:Rect,width:number,height:number){
  return text.cut||box.x+text.left*box.w < -1||box.x+text.right*box.w > width+1||
    box.y+text.top*box.h < -1||box.y+text.bottom*box.h > height+1;
}

// Resolve the preview's untransformed dimensions before measuring its styled text.
export function sampleBounds(parent:HTMLElement, samples:ReadonlyMap<string,Sample>, boxes:ReadonlyMap<string,Rect & {scale:number}>,width:number,height:number){
  const host=document.createElement('div');
  host.inert=true;
  host.style.cssText=`position:absolute;left:0;top:0;width:${width}px;height:${height}px;visibility:hidden;overflow:hidden;pointer-events:none;contain:strict`;
  const probes=new Map<string,HTMLElement>();
  for(const [id,sample] of samples){
    const box=boxes.get(id);if(!box)continue;
    const node=document.createElement('button');node.className='pieza';node.dataset.pieza=id;
    Object.assign(node.style,{width:box.w/box.scale+'px',height:box.h/box.scale+'px'});
    renderSample(node,sample);host.append(node);probes.set(id,node);
  }
  const result=new Map<string,TextBounds>();
  parent.append(host);
  try{
    for(const [id,node] of probes){
      const bounds=textBounds(node,true);if(bounds)result.set(id,bounds);
    }
  }finally{host.remove()}
  return result;
}
