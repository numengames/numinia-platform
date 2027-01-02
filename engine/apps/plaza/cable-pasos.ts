import { FRASES, idiomaDe } from "../../features/disparadores/cable-frase.ts";

export function destinoPaso(r: Record<string, unknown>, idioma: string): string {
  const lang = idiomaDe(idioma), t = FRASES[lang];
  const punto = () => [r.x, r.y ?? 0, r.z].map(n => typeof n === "number" ? n.toLocaleString(lang) : "?").join(" · ");
  switch (r.accion) {
    case "explota": return `${t[r.sitio === "aire" ? "cadena.aire" : "cadena.suelo"]} · ${r.objeto || punto()}`;
    case "teletransporta": return punto();
    case "vuelve_a_seguro": return t["cadena.seguro"];
    case "mueve": return `${r.objeto ?? ""} · ${t[r.lado === "a" ? "opcion.lado.a" : r.lado === "b" ? "opcion.lado.b" : "opcion.lado.alterna"]}`;
    case "da_paso": return `${r.mision ?? ""} · ${t["cadena.paso"].replace("{n}", String(r.paso ?? 0))}`;
    default: return String(r.objeto ?? r.sonido ?? r.aspecto ?? r.enlace ?? "");
  }
}

export const ESTILO_PASOS = `/* i18n-ok: CSS */
#cable-panel .cable-pie input[type=checkbox]{flex:none}
#cable-panel .cable-voz{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
#cable-panel .cable-frase{container:cable / inline-size;font-variant-numeric:tabular-nums}
#cable-panel .cable-frase .cable-cuando{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
#cable-panel .cable-cuando input{min-width:110px}
#cable-panel .cable-cadena{position:relative;list-style:none;padding:0;margin:0}
#cable-panel .cable-cadena:before{content:"";position:absolute;top:-10px;bottom:24px;left:45px;width:2px;background:var(--n-texto3)}
#cable-panel .cable-cadena li{margin:0;padding:0;display:block;min-width:0;list-style:none}
#cable-panel .cable-tramo{display:block;color:var(--n-texto2);padding:5px 0 5px 64px;font-size:calc(13px * var(--escala-texto, 1))}
#cable-panel .cable-paso{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 12px;padding:8px 10px;border-radius:6px;background:var(--n-sup);color:var(--n-texto);scroll-margin-top:48px}
#cable-panel .cable-resumen{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:16px;font-weight:550}
#cable-panel .cable-resumen strong{display:block;color:var(--n-grana)}
#cable-panel .cable-resumen .cable-accion{min-height:var(--n-control);min-width:114px;padding:6px 8px}
#cable-panel .cable-mandos{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}
#cable-panel .cable-mandos :is([data-k^="bajar:"],[aria-expanded=true]) svg{transform:rotate(180deg)}
#cable-panel .cable-paso :is(.cable-campos,.cable-confirmar){grid-column:1/-1;border-top:var(--lm-borde);margin-top:4px;padding-top:10px;display:flex;gap:8px;align-items:end;flex-wrap:wrap}
#cable-panel .cable-campos label{display:grid;gap:4px;flex:1 1 155px;min-width:0;color:var(--n-texto2)}
#cable-panel .cable-campos label :is(input,select){width:100%;min-width:0;color:var(--n-texto)}
#cable-panel .cable-paso:has(.cable-confirmar) .cable-campos{display:none}
#cable-panel .cable-paso .cable-confirmar{align-items:center;justify-content:flex-end}
#cable-panel .cable-confirmar [role=alert]{margin-right:auto}
#cable-panel .cable-borrar-si{color:var(--n-grana);border-color:var(--n-grana)}
#cable-panel .cable-pie,#cable-panel .cable-pie label{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
#cable-panel .cable-pie{border-top:var(--lm-borde);margin-top:16px;padding-top:12px;color:var(--n-texto2)}
#cable-panel .cable-pie .cable-otra{margin-right:auto}
@container cable (max-width:620px){
 #cable-panel .cable-paso{grid-template-columns:minmax(0,1fr);padding:9px 8px 4px}
 #cable-panel .cable-resumen{gap:10px;grid-template-columns:fit-content(58%) minmax(0,1fr)}
 #cable-panel .cable-resumen .cable-accion{min-width:0}
 #cable-panel .cable-campos label,#cable-panel .cable-pie label{flex-basis:100%}
 #cable-panel .cable-pie select{margin-left:auto}
 #cable-panel .cable-paso :is(.cable-campos,.cable-confirmar){padding-bottom:8px}
}
`;
