// H3 (helper of portero-http.ts): what the gatekeeper tells a person while a sleeping world wakes, and the memory of one wake attempt.
// No I/O, no clock besides the one it is given, no logging, nothing from the request is ever put in a page.

export type Estado = "despertando" | "listo" | "lleno" | "fallo";
export type Intento = { estado: Estado; puerto: number | null; fin: number; hecho: Promise<Intento> };

// One attempt at a time: every tab and WebSocket that arrives while it runs joins it (one wake, not N).
// A finished «full» or «failed» attempt is remembered for `memoriaMs`, so a page that reloads itself cannot turn into a loop that
// hammers the parent; after that, the person's next entry is a fresh try. A successful one is never reused: the live port is the truth.
export function intentos(despertar: () => Promise<number | null>, ahora: () => number = Date.now, memoriaMs = 5000, disponibilidad = () => 0) {
  let ultimo: Intento | null = null;
  let generacion = 0;
  const nuevo = (): Intento => {
    const it = { estado: "despertando", puerto: null, fin: 0 } as Intento;
    it.hecho = new Promise<number | null>((ok) => ok(despertar())).then(
      (p) => { it.estado = typeof p === "number" ? "listo" : "lleno"; it.puerto = typeof p === "number" ? p : null; it.fin = ahora(); return it; },
      () => { it.estado = "fallo"; it.fin = ahora(); return it; }, // the reason is dropped on purpose: it may carry paths or keys
    );
    return it;
  };
  return {
    obtener(): Intento {
      const u = ultimo;
      if (u && (u.estado === "despertando" || ((u.estado === "lleno" && generacion === disponibilidad() || u.estado === "fallo") && ahora() - u.fin < memoriaMs))) return u;
      generacion = disponibilidad();
      return (ultimo = nuevo());
    },
    ultimo: (): Intento | null => ultimo,
    memoriaMs,
  };
}

export type Idioma = "es" | "en";
// Accept-Language only chooses which language comes first; both are always on the page. No header → Spanish.
export function elegirIdioma(acceptLanguage: string | undefined): Idioma {
  let mejor: Idioma | null = null, q = -1;
  for (const parte of String(acceptLanguage ?? "").split(",")) {
    const [tag, ...ps] = parte.trim().toLowerCase().split(";");
    const base = tag.split("-")[0];
    if (base !== "es" && base !== "en") continue;
    const p = ps.map((s) => s.trim()).find((s) => s.startsWith("q="));
    const peso = p ? Number(p.slice(2)) : 1;
    if (Number.isFinite(peso) && peso > q) { q = peso; mejor = base; }
  }
  return mejor ?? "es";
}

export const TEXTO_LLENO = { es: "Lleno, vuelve en un rato", en: "Full, come back in a while" } as const;
export const TEXTO_FALLO = { es: "No se pudo despertar el mundo", en: "The world could not be woken" } as const;

const T = {
  es: {
    espera: ["Despertando el mundo…", "Este mundo estaba dormido. Se está despertando; esta página se actualizará sola."],
    lleno: [TEXTO_LLENO.es, "Ahora mismo no caben más mundos despiertos. Pulsa «Reintentar» dentro de un rato."],
    fallo: [TEXTO_FALLO.es, "Pulsa «Reintentar» para volver a intentarlo. No se reintenta solo."],
    lento: ["Está tardando más de lo normal", "El mundo aún no responde. Pulsa «Reintentar» para volver a intentarlo."],
    boton: "Reintentar",
  },
  en: {
    espera: ["Waking the world…", "This world was asleep. It is waking up; this page will refresh by itself."],
    lleno: [TEXTO_LLENO.en, "No more worlds can be awake right now. Press “Retry” in a little while."],
    fallo: [TEXTO_FALLO.en, "Press “Retry” to try again. It does not retry by itself."],
    lento: ["This is taking longer than usual", "The world is not answering yet. Press “Retry” to try again."],
    boton: "Retry",
  },
} as const;

export const ESTADO_URL = "/__portero/estado";

// The script reads only the door's own state endpoint. «listo» → reload the SAME address, which keeps the query and the #fragment
// (the pass) in the browser and never sends them anywhere. It reloads at most 3 times a minute, then stops and asks the person.
const SCRIPT = `(function(){var m=document.getElementById("m"),n=0,f=0,K="portero:recargas";
function ver(e){m.setAttribute("data-e",e);}
Array.prototype.forEach.call(document.querySelectorAll(".r"),function(b){b.addEventListener("click",function(){location.reload();});});
function tope(){try{var t=Date.now(),a=JSON.parse(sessionStorage.getItem(K)||"[]").filter(function(x){return t-x<60000});if(a.length>=3)return true;a.push(t);sessionStorage.setItem(K,JSON.stringify(a));}catch(e){}return false;}
function sondeo(){fetch("${ESTADO_URL}",{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"}).then(function(r){return r.json();}).then(function(j){f=0;
if(j.estado==="listo"){if(tope()){ver("fallo");return;}location.reload();return;}
if(j.estado==="lleno"){ver("lleno");return;}
if(j.estado==="fallo"||j.estado==="dormido"){ver("fallo");return;}
if(++n>80){ver("lento");return;}setTimeout(sondeo,1500);
}).catch(function(){if(++f>=3){ver("fallo");return;}setTimeout(sondeo,1500);});}
if(m.getAttribute("data-e")==="espera")setTimeout(sondeo,700);})();`;

const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// The accessible screen. `estado` is the initial state; the script can move it to lleno / fallo / lento. A live region announces each change.
// Both languages are always present (lang attributes set per block), the chosen one first. The «Retry» link works without scripts.
export function pagina(estado: "espera" | "lleno" | "fallo", idioma: Idioma): string {
  const orden: Idioma[] = idioma === "es" ? ["es", "en"] : ["en", "es"];
  const bloque = (l: Idioma) => {
    const t = T[l];
    const msg = (e: "espera" | "lleno" | "fallo" | "lento") => `<div class="m m-${e}"><h1>${escapar(t[e][0])}</h1><p>${escapar(t[e][1])}</p></div>`;
    return `<section lang="${l}">${msg("espera")}${msg("lleno")}${msg("fallo")}${msg("lento")}<p class="b"><button type="button" class="r">${escapar(t.boton)}</button></p></section>`;
  };
  const secciones = orden.map(bloque).join("");
  const sinScript = `<noscript><p><a href="">${T.es.boton} / ${T.en.boton}</a></p></noscript>`;
  return `<!doctype html>
<html lang="${idioma}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex">
<title>${escapar(T[idioma][estado][0])}</title>
${estado === "espera" ? '<noscript><meta http-equiv="refresh" content="3"></noscript>\n' : ""}<style>
body{margin:0;font:1.125rem/1.5 system-ui,sans-serif;background:#10141c;color:#f2f4f8;display:grid;min-height:100vh;place-items:center}
main{max-width:34rem;padding:1.5rem}section+section{margin-top:1.5rem;padding-top:1.5rem;border-top:1px solid #3a4352}
h1{font-size:1.4rem;margin:0 0 .5rem}p{margin:.25rem 0}
.m,.b{display:none}main[data-e=espera] .m-espera,main[data-e=lleno] .m-lleno,main[data-e=fallo] .m-fallo,main[data-e=lento] .m-lento{display:block}
main:not([data-e=espera]) .b{display:block}
button{font:inherit;padding:.6rem 1.2rem;border-radius:.5rem;border:2px solid #f2f4f8;background:#f2f4f8;color:#10141c;cursor:pointer}
button:focus-visible,a:focus-visible{outline:3px solid #ffd54a;outline-offset:3px}a{color:#9fd0ff}
@media (prefers-reduced-motion:no-preference){main[data-e=espera] h1::after{content:"";display:inline-block;width:.5em;height:.5em;margin-left:.4em;border-radius:50%;background:#9fd0ff;animation:p 1.2s ease-in-out infinite}}
@keyframes p{50%{opacity:.25}}
</style>
</head>
<body>
<main id="m" data-e="${estado}" role="status" aria-live="polite">
${secciones}
${sinScript}
</main>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
