import { validGroups } from "./autor-grupos.ts";
// A draft contains geometry and registry references only. No DOM, commands or player slots.
export const estados = ["Chat", "Combate", "Aventura", "Objetivo", "Evento", "bag", "dialogue", "Criatura", "interaction", "Habilidad", "Panel", "Aviso"] as const;
export const reglas = ["Base", "Siempre", "Oculto", "A demanda", "Temporal", ...estados];
export type Caja = { x:number; y:number; w:number; h:number; escala:number; grupo:string; fija:boolean; regla:string; funcion:string; barra:string; orden:number; segundos:number; slot?:number; buttonSize?:number };
export const maxSlots = 96;
export const anchors = ["nw","n","ne","w","center","e","sw","s","se"] as const;
// The legacy column count is the wrap length (rows for vertical flow).
export type Barra = { id:string; nombre:string; columnas:number; hueco:number; espacio:number;
  vertical?:boolean; anchor?:typeof anchors[number]; margin?:number; slots?:number; rowGap?:number; minLines?:number };
function validBar(b:Barra){
  if(!b || typeof b!=="object" || Array.isArray(b))return false;
  const {vertical,anchor,margin,slots,rowGap,minLines,...base}=b;
  return exacto(base,{id:0,nombre:0,columnas:0,hueco:0,espacio:0}) &&
    (vertical===undefined||typeof vertical==="boolean") && (anchor===undefined||anchors.includes(anchor)) &&
    (margin===undefined||Number.isInteger(margin)&&numero(margin,0,200)) &&
    (rowGap===undefined||Number.isInteger(rowGap)&&numero(rowGap,0,40)) &&
    (minLines===undefined||Number.isInteger(minLines)&&numero(minLines,1,maxSlots)&&minLines<=Math.ceil(maxSlots/b.columnas)) &&
    (slots===undefined||Number.isInteger(slots)&&numero(slots,0,maxSlots));
}
export type Plano = { formato:"interfaz-pc@1"; nombre:string; piezas:Record<string,Caja>; barras:Barra[];
  // Child group -> parent group. Absent in flat drafts.
  grupos?:Record<string,string> };
export const nuevo = (nombre:string):Plano => ({formato:"interfaz-pc@1",nombre,piezas:{},barras:[]});
export const caja = (x=0,y=0,w=48,h=48):Caja => ({x,y,w,h,escala:1,grupo:"",fija:false,regla:"Base",funcion:"",barra:"",orden:0,segundos:5});
export const limite = (n:number,a:number,b:number) => Math.min(b,Math.max(a,n));
const texto = (s:unknown) => typeof s === "string" && s.length<=80 && !/[\u0000-\u001f]/.test(s);
const exacto = (o:object,modelo:object) => o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).sort().join("|")===Object.keys(modelo).sort().join("|") && Object.keys(modelo).every(k=>Object.hasOwn(o,k));
const numero = (v:number,a:number,b:number) => Number.isFinite(v) && v>=a && v<=b;
export function leer(raw:string,ids:Set<string>,funciones:Set<string>): {ok:true;valor:Plano}|{ok:false;ruta:string} {
  const mal = (ruta:string) => ({ok:false as const,ruta});
  if(raw.length>524288)return mal("512 KiB");
  try {
    const p:Plano=JSON.parse(raw);
    const {grupos,...base}=p;
    if(grupos!==undefined&&!validGroups(grupos))return mal("grupos");
    if(!exacto(base,nuevo("")) || p.formato!=="interfaz-pc@1" || !texto(p.nombre) || !p.nombre.trim()||p.nombre.startsWith("~"))return mal("formato/nombre");
    if(!Array.isArray(p.barras)||p.barras.length>32)return mal("barras");
    const barras=new Set<string>();
    for(const b of p.barras){
      if(!validBar(b)||typeof b.id!=="string"||!/^barra-pc-[0-9]+$/.test(b.id)||ids.has(b.id)||barras.has(b.id)||!texto(b.nombre)|| !b.nombre.trim()|| !Number.isInteger(b.columnas)||!numero(b.columnas,1,24)||!numero(b.hueco,32,96)||!numero(b.espacio,0,40))return mal("barras[]");
      barras.add(b.id);
    }
    if(!p.piezas||typeof p.piezas!=="object"||Array.isArray(p.piezas)||[...barras].some(id=>!Object.hasOwn(p.piezas,id)))return mal("piezas");
    const occupied=new Set<string>();
    for(const [id,box] of Object.entries(p.piezas)){
      const {slot,buttonSize,...c}=box;
      if(buttonSize!==undefined&&(!funciones.has(id)||!Number.isInteger(buttonSize)||!numero(buttonSize,32,96)))return mal(`piezas.${id.slice(0,90)}.buttonSize`);
      if(slot!==undefined){
        const key=`${c.barra}:${slot}`;
        if(!c.barra||!Number.isInteger(slot)||!numero(slot,0,maxSlots-1)||occupied.has(key))return mal(`piezas.${id.slice(0,90)}.slot`);
        occupied.add(key);
      }
      if(Object.hasOwn(Object.prototype,id)||!ids.has(id)&&!barras.has(id)||!exacto(c,caja())||!numero(c.x,0,1)||!numero(c.y,0,1)||!numero(c.w,16,8192)||!numero(c.h,16,8192)||!numero(c.escala,.5,2)||!numero(c.orden,-9999,9999)||!numero(c.segundos,1,300)||typeof c.fija!=="boolean"||!texto(c.grupo)||!reglas.includes(c.regla)||typeof c.barra!=="string"||typeof c.funcion!=="string"||c.funcion&&(!funciones.has(id)||!funciones.has(c.funcion))||c.barra&&(!funciones.has(id)||!barras.has(c.barra)))return mal("piezas."+id.slice(0,90));
    }
    return {ok:true,valor:p};
  }catch{return mal("JSON")}
}
