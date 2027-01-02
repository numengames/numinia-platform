// The bubble is a non-modal card, not a dialog: walking and the action bar remain available.
export const CSS_BURBUJA = `/* i18n-ok: stylesheet, no player-facing text */
#consola-ia, #consola-ia-entrar { position: fixed; z-index: 30; pointer-events: auto; overflow-wrap: anywhere; box-sizing: border-box; }
#consola-ia { left: var(--n-e4); bottom: 96px; width: min(394px, 100vw - 32px); font: 400 calc(14px * var(--escala-texto, 1))/1.4 var(--n-sans); }
#consola-ia.marco-casa:not([hidden]) { display: flex; flex-direction: column; max-height: calc(100dvh - 244px); }
#consola-ia-entrar { left: 50%; bottom: 144px; transform: translateX(-50%); max-width: calc(100vw - 32px); }
#consola-ia-entrar[hidden], #consola-ia [hidden], html.ui-oculta body #consola-ia, html.ui-oculta #consola-ia-entrar { display: none; }
#consola-ia > .cuerpo { padding: 20px var(--n-e4); overflow-wrap: anywhere; }
#consola-ia ol { list-style: none; margin: 0 0 var(--n-e5); padding: 0; max-height: min(210px, 25dvh); overflow: auto; scrollbar-width: thin; }
#consola-ia li:not(.vacia) { padding: var(--n-e2) var(--n-e3); background: var(--n-elev); }
#consola-ia li + li { margin-top: var(--n-e2); }
#consola-ia li.tu { margin-left: var(--n-e5); }
#consola-ia li b { display: block; }
#consola-ia .lb-vacio { padding: var(--n-e2); margin: 0; }
#consola-ia .lb-botonera > button { padding: var(--n-e2); font-size: calc(13px * var(--escala-texto, 1)); }
#consola-ia-botonera { margin-bottom: 0; }
#consola-ia .detalle, #consola-ia form:not([hidden]) { display: flex; align-items: center; gap: var(--n-e2); }
#consola-ia .detalle { min-height: 38px; }
#consola-ia.marco-casa > .mc-cab h2 { white-space: normal; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
#consola-ia .modelo:not([hidden])::before { content: " · "; }
#consola-ia .detalle .lb-nota { margin: 0; font-size: calc(12px * var(--escala-texto, 1)); }
#consola-ia #consola-ia-mas { padding: 0; gap: 0; min-width: var(--n-control); }
#consola-ia-extra, #consola-ia-extra + .lb-botonera { margin-top: 0; }
#consola-ia form { flex-wrap: wrap; }
#consola-ia .lb-campo { flex: 1 1 4em; min-width: 0; box-sizing: border-box; }
#consola-ia ol:has(~ form:not([hidden])) { margin-bottom: var(--n-e2); }
#consola-ia .lb-cuenta { margin-left: auto; }
#consola-ia .grabacion, #consola-ia .pasado { color: var(--n-grana); font-weight: 600; }
#consola-ia .nota { margin-bottom: var(--n-e2); }
#consola-ia .aviso-voz p { margin: var(--n-e2) 0; }
/* While the card owns this corner, keep the chat button but not a second copy of the reply underneath. */
body:has(#consola-ia:not([hidden])) #chat .comunicacion:not(.panel-j5) #chat-lista { display: none; }
html:not([data-aparato^="movil"]) body:has(#chat-form:not([hidden])) #consola-ia { left: clamp(16px, 100vw - 410px, 484px); }
html[data-aparato^="movil"] body #consola-ia.marco-casa { max-height: none; }
html[data-aparato^="movil"] #consola-ia-entrar { top: 42%; bottom: auto; width: max-content; max-width: min(60vw, 394px); }
html[data-aparato^="movil"] #consola-ia > .cuerpo { padding: var(--n-e2); }
html[data-aparato^="movil"] #consola-ia ol { margin-bottom: var(--n-e2); }
html[data-aparato^="movil"] #consola-ia button { min-width: var(--n-control); touch-action: manipulation; }
`;