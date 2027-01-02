// What the comparison can and cannot measure, as plain text. Geometry only: no DOM, no game state.
import { tx } from "../../packages/feature/src/idioma.ts";
import type { Plano } from "./autor-modelo.ts";
import { barLayout } from "./autor-layout.ts";

type Frame = { w:number; h:number; oculta:boolean; recorte:boolean };

export function barLines(plan:Plano,buttons:ReadonlySet<string>,frames:ReadonlyMap<string,Frame>,
  name:(id:string)=>string,width:number,height:number,zoom:number){
  return plan.barras.flatMap(bar=>{
    const frame=frames.get(bar.id);if(!frame)return [];
    const {layout,ids}=barLayout(plan,bar,buttons,width,height,true,zoom);
    const clipped=ids.filter(id=>frames.get(id)?.recorte).length;
    return [`${tx('Draft bar','Barra del borrador')} · ${name(bar.id)}: ${layout.rows} × ${layout.columns} (${tx('rows × columns','filas × columnas')}) · `
      +`${Math.round(frame.w)} × ${Math.round(frame.h)} px · ${tx('buttons','botones')}: ${ids.length} · ${tx('clipped','recortados')}: ${clipped}`
      +(frame.oculta?tx(' · hidden',' · oculta'):'')];
  });
}

export function reassignedLine(plan:Plano,ids:readonly string[],name:(id:string)=>string){
  const moved=ids.flatMap(id=>{const f=plan.piezas[id]?.funcion;return f?[`${name(id)} → ${name(f)}`]:[]});
  return moved.length?`${tx('Reassigned functions','Funciones reasignadas')} (${moved.length}): ${moved.join(', ')}`:'';
}

// A text is listed as unmeasured instead of being counted as fitting.
function listed(title:string,label:string,ids:readonly string[],name:(id:string)=>string){
  return ids.length?`${title} · ${label} (${ids.length}): ${ids.map(name).join(', ')}`:'';
}
export function unmeasuredLine(title:string,ids:readonly string[],name:(id:string)=>string){
  return listed(title,tx('Text not measured (drawn by the editor)','Texto sin medir (lo dibuja el editor)'),ids,name);
}
export function iconLine(title:string,ids:readonly string[],name:(id:string)=>string){
  return listed(title,tx('Icon only: no text to measure, legibility not checked','Solo icono: no hay texto que medir, legibilidad sin comprobar'),ids,name);
}
export function staleLine(title:string,ids:readonly string[],name:(id:string)=>string){
  return listed(title,tx('Live button text not measured at this text size','Texto de botones reales sin medir a este tamaño de texto'),ids,name);
}

// Live pieces without a sample or a draft position keep their relative place: an estimate away from the real window.
export function projectedLine(count:number){
  return count?tx(`Estimate: ${count} live pieces keep their relative position; the game CSS is not recalculated.`,
    `Estimación: ${count} piezas reales conservan su posición relativa; no se recalcula el CSS del juego.`):'';
}

export function sizeLine(width:number,height:number,clipped:readonly [number,number],added:number){
  return `${width} × ${height} · ${tx('clipped original / draft','recortes original / borrador')}: ${clipped[0]} / ${clipped[1]} · ${tx('new overlaps','solapamientos nuevos')}: ${added}`;
}
