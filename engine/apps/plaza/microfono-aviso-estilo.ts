// microfono-aviso-estilo: how the microphone button and its notice look in each state. Presentation only: voz.ts owns the
// elements and decides what shows. On a computer the frame table (densidad.ts, `hud.microfono*`) places both: the button bottom
// left, the notice top right under the compass. Red (`--n-grana`) means capture is live, never a refusal.

const ABIERTO = `:is([data-mic="abierto"], [data-mic="oyendo"], [data-mic="grabando"])`;
const FALLO = `:is([data-mic="bloqueado"], [data-mic="sin-micro"])`; // i18n-ok: CSS selector, not screen text

export const CSS_MICROFONO = `
#microfono { position: fixed; right: 10px; top: 10px; box-sizing: border-box; min-width: var(--n-control); min-height: var(--n-control); padding: 0; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--n-contorno); border-radius: var(--n-r-control); background: var(--n-sup); color: var(--n-texto); font: inherit; cursor: pointer; }
#microfono[hidden] { display: none; }
#microfono:focus-visible { outline: 3px solid var(--n-ambar); outline-offset: 2px; }
#microfono[data-mic="pidiendo"] { border: 2px dashed var(--n-texto); }
#microfono${FALLO}::after { content: "!"; position: absolute; right: 2px; top: 2px; width: 1.35em; height: 1.35em; border-radius: 50%; background: var(--n-accion); color: var(--n-accion-tinta); font: 700 calc(12px * var(--escala-texto, 1))/1.35 var(--n-sans); text-align: center; }
html body #microfono${ABIERTO} { background: var(--n-grana) !important; color: var(--n-accion-tinta) !important; border-color: var(--n-grana) !important; }
#microfono .nivel { position: absolute; left: 8px; bottom: 4px; display: block; width: 0; max-width: 32px; height: 3px; border-radius: 2px; background: currentColor; }

#microfono-aviso { position: fixed; left: 50%; top: 8px; transform: translateX(-50%); z-index: 2147483000; box-sizing: border-box; width: 226px; max-width: calc(100vw - 16px); display: flex; align-items: flex-start; gap: 8px; padding: 8px 12px; border: 1px solid var(--n-contorno); border-radius: var(--n-r-marco); background: var(--n-sup); color: var(--n-texto); box-shadow: var(--n-sombra); font: calc(12px * var(--escala-texto, 1))/1.35 var(--n-sans); pointer-events: none; }
#microfono-aviso[hidden] { display: none; }
body { --ancho-aviso-micro: clamp(226px, calc(226px * var(--escala-texto, 1)), min(32vw, 380px)); }
@media (min-width: 900px) { html:not([data-aparato^="movil"]) #microfono-aviso { min-width: var(--ancho-aviso-micro); } }
html[data-aparato="movil-vertical"] #microfono-aviso { left: auto; right: calc(var(--sr) + var(--m)); top: calc(var(--st) + 80px); width: calc(100vw - var(--sr) - var(--sl) - 2 * var(--m)); transform: none; }
html[data-aparato="movil-vertical"] body:has(#microfono-aviso:not([hidden])) #mision-seguida { margin-top: var(--sitio-hud-microfono-aviso, 0px); }
html[data-aparato="movil-horizontal"] #microfono-aviso { top: calc(var(--st) + 8px); width: min(320px, 38vw); padding: 4px 8px; }
#microfono-aviso strong { display: block; font-size: calc(13px * var(--escala-texto, 1)); }
#microfono-aviso .punto { flex: none; display: inline-flex; margin-top: 1px; }
#microfono-aviso[data-mic="pidiendo"] { border: 2px dashed var(--n-texto); }
#microfono-aviso${ABIERTO} { background: var(--n-grana); border-color: var(--n-grana); color: var(--n-accion-tinta); }
/* with a window open the notice shrinks to its red mark in the corner, clear of the window's header (the words stay for screen readers) */
html body:has(#libro:not([hidden]), dialog[open], .ventana-lectura) #microfono-aviso { min-width: 0; width: 40px !important; height: 40px; top: calc(12px + var(--sitio-hud-minimapa, 0px)) !important; right: var(--n-e4) !important; left: auto !important; transform: none !important; padding: 0; align-items: center; justify-content: center; }
body:has(#libro:not([hidden]), dialog[open], .ventana-lectura) #microfono-aviso > div { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
`;
