// mundo-pagina: the /mundo page, written in Spanish; an en world gets it through the pairs below, applied in order.
const EN: ReadonlyArray<readonly [string, string]> = [
  ["<html lang=\"es\">", "<html lang=\"en\">"],
  ["<title>El mundo · copia</title>", "<title>The world · copy</title>"],
  ["El mundo de este servidor", "This server's world"],
  ["Motor ", "Engine "],
  ["Este servidor no tiene código de administración: no se puede bajar ni subir el mundo.", "This server has no administration code: the world cannot be downloaded or uploaded."],
  ["Código de administración", "Administration code"],
  ["Dónde está: ", "Where it is: "],
  ["lo pone quien arranca este servidor", "whoever runs this server sets it"],
  [", en MOTOR_ADMIN", ", in MOTOR_ADMIN"],
  [", en ADMIN_CODE", ", in ADMIN_CODE"],
  [": pídeselo a quien lo instaló o lo aloja", ": ask whoever installed or hosts it"],
  ["en un servidor instalado con instalar-motor.sh:", "on a server installed with instalar-motor.sh:"],
  ["<label>Descargar el mundo</label>", "<label>Download the world</label>"],
  ["Un zip con todo: lo construido, lo que guardan las funciones, los modelos subidos, la aventura, el entorno y las apps, y las indicaciones de arranque en LEEME.txt.", "A zip with everything: what was built, what the features save, the uploaded models, the adventure, the environment and the apps, and startup instructions in LEEME.txt."],
  [" Copia / Backup</label><small>Todo, también quién hizo qué, roles y progreso: para guardarlo o moverlo.<br><span lang=\"en\">Everything, including who did what, roles and progress: to keep it or move it.</span></small>", " Backup</label><small>Everything, including who did what, roles and progress: to keep it or move it.</small>"],
  [" Plantilla / Template</label><small>Solo el mundo construido, sin datos de personas: para compartirlo.<br><span lang=\"en\">Only the built world, no data about people: to share it.</span></small>", " Template</label><small>Only the built world, no data about people: to share it.</small>"],
  ["Descargar el mundo (.zip)", "Download the world (.zip)"],
  ["Subir un mundo", "Upload a world"],
  ["Sustituye el mundo de ahora por el del zip. El de ahora se guarda en el servidor por si hay que volver.", "Replaces the current world with the one in the zip. The current one is kept on the server in case you need to go back."],
  ["Subir y cambiar", "Upload and replace"],
  ["Escribe el código.", "Type the code."],
  ["La descarga empieza en un momento. OJO:", "The download starts in a moment. NOTE:"],
  ["La descarga empieza en un momento…", "The download starts in a moment…"],
  ["¿Cambiar el mundo de este servidor por «\"+f.name+\"»? Quien esté dentro se reconecta en unos segundos.", "Replace this server's world with «\"+f.name+\"»? Whoever is inside reconnects in a few seconds."],
  ["Subiendo…", "Uploading…"],
  [" de \"+(e.total", " of \"+(e.total"],
  ["Comprobando el zip…", "Checking the zip…"],
  ["Se cortó la conexión. Vuelve a subirlo.", "The connection was cut. Upload it again."],
  ["OJO: ", "NOTE: "],
  ["Mundo comprobado.", "World checked."],
  ["Listo: el mundo nuevo está en marcha. Ya puedes entrar.", "Done: the new world is running. You can go in."],
  ["<title>Código equivocado</title>", "<title>Wrong code</title>"],
  ["Ese no es el código de administración.", "That is not the administration code."],
  [">Volver</a>", ">Back</a>"],
];

// The same for the zip's extras (mundo-extras.ts) and the note of what did not travel.
const EN_EXTRAS: ReadonlyArray<readonly [string, string]> = [
  ["Esto es un mundo del motor de Numinia", "This is a Numinia engine world"],
  ["), entero: lo construido y lo subido (datos/),", "), complete: what was built and uploaded (datos/),"],
  ["las aventuras y su gente (aventura/) y el entorno (entorno/). Para arrancarlo en tu PC, descomprímelo en una", "the adventures and their people (aventura/) and the environment (entorno/). To start it on your PC, unzip it into a"],
  ["carpeta tuya y, dentro de ella, una de estas dos órdenes; luego abre", "folder of yours and, inside it, run one of these two commands; then open"],
  ["carpeta tuya. Usa la misma versión local del motor.", "folder of yours. Use the same local engine version."],
  ["  docker compose up      (o podman compose up; baja la imagen exacta de este motor)", "  docker compose up      (or podman compose up; it pulls this engine's exact image)"],
  ["  (este motor no tiene imagen publicada: solo se puede arrancar desde su código)", "  (this engine has no published image: it can only be started from its code)"],
  ["(sin Docker; hace falta Node 24 o más y curl)", "(without Docker; it takes Node 24 or newer and curl)"],
  ["La primera vez, el motor hace sus claves en claves.env: ahí está tu código de administración. Entra en el", "The first time, the engine makes its keys in claves.env: your administration code is there. Go into the"],
  ["mundo y escribe en el chat /dueño <código> para ser su dueño. Con ese código,", "world and type /dueño <code> in the chat to own it. With that code,"],
  ["/mundo baja", "/mundo downloads"],
  ["la copia del mundo (un zip como este) para llevarlo a otra máquina o subirlo a la sala de Mundos de numinia.com.", "a copy of the world (a zip like this one) to move it to another machine or upload it to numinia.com's Worlds room."],
  ["Nunca van en el zip: las claves (claves.env), quién entró (sesiones/) ni quién subió qué. mundo.json dice qué es", "Never in the zip: the keys (claves.env), who came in (sesiones/) nor who uploaded what. mundo.json says what"],
  ["cada fichero y su sha256.", "each file is, and its sha256."],
  [" Motor: ", " Engine: "],
  [" · versión motor-", " · version motor-"],
  ["OJO, esta copia no lo lleva todo:", "NOTE, this copy does not carry everything:"],
  ["# Este mundo con su motor, en tu PC: «docker compose up» (o «podman compose up») dentro de esta carpeta y abre", "# This world with its engine, on your PC: «docker compose up» (or «podman compose up») inside this folder and open"],
  [", imagen fijada por su commit.", ", image pinned by its commit."],
  ["# La primera vez el motor hace las claves en claves.env (ahí está tu código de administración); no viajan en el zip.", "# The first time the engine makes the keys in claves.env (your administration code is there); they do not travel in the zip."],
  ["# Empieza como root SOLO para tomar el usuario dueño de esta carpeta (tú) y deja de serlo al momento: lo que", "# It starts as root ONLY to take the user who owns this folder (you) and stops being root at once: what it"],
  ["# escribe aquí es tuyo. Con podman o docker sin root, «root» del contenedor ya eres tú.", "# writes here is yours. With rootless podman or docker, the container's «root» is already you."],
  ["# Solo en este ordenador (127.0.0.1): así /metrics y /sesiones no se ven desde la red de casa. Por eso se abren", "# Only on this computer (127.0.0.1): /metrics and /sesiones are not seen from your home network. That is why they are open"],
  ["# aquí: al contenedor tu PC le llega como otra máquina. Si publicas el puerto fuera, quita MOTOR_METRICAS.", "# here: to the container your PC is another machine. If you publish the port outside, remove MOTOR_METRICAS."],
  ["# al subir otro mundo en", "# when another world is uploaded at"],
  [", el motor lo cambia y sale (75) para volver con él", ", the engine swaps it and exits (75) to come back with it"],
  ["# arrancar.sh — arranca este mundo SIN Docker, con tu Node (24 o más). Baja el motor", "# arrancar.sh — starts this world WITHOUT Docker, with your Node (24 or newer). It downloads engine"],
  ["(versión\n", "(version\n"],
  ["de GitHub), comprueba su sha256 contra SHA256SUMS, lo desempaqueta en .motor/ (dentro de esta carpeta)", "on GitHub), checks its sha256 against SHA256SUMS, unpacks it in .motor/ (inside this folder)"],
  ["# y lo arranca sobre esta carpeta: abre", "# and starts it on this folder: open"],
  ["otro puerto", "another port"],
  ["que entren otros aparatos de tu red (por defecto, solo este ordenador)", "let other devices of your network in (by default, only this computer)"],
  ["<url o file:///carpeta>  de dónde bajar instalar-motor.sh y SHA256SUMS (un espejo, una prueba)", "<url or file:///folder>  where to get instalar-motor.sh and SHA256SUMS (a mirror, a test)"],
  ["hace falta Node 24 o más (https://nodejs.org), o Docker: docker compose up", "Node 24 or newer is needed (https://nodejs.org), or Docker: docker compose up"],
  ["tu Node es $(node --version): hace falta el 24 o más", "your Node is $(node --version): 24 or newer is needed"],
  ["hace falta curl para bajar el motor", "curl is needed to download the engine"],
  ["arrancar: bajo el motor $CORTO de $BASE", "arrancar: downloading engine $CORTO from $BASE"],
  ["no pude bajar instalar-motor.sh de $BASE", "could not download instalar-motor.sh from $BASE"],
  ["no pude bajar SHA256SUMS de $BASE", "could not download SHA256SUMS from $BASE"],
  ["instalar-motor.sh no coincide con SHA256SUMS: no lo uso", "instalar-motor.sh does not match SHA256SUMS: not using it"],
  ["ese instalador es otro motor ($version), no $CORTO", "that installer is another engine ($version), not $CORTO"],
  ["ese motor no es el commit $COMMIT", "that engine is not commit $COMMIT"],
  ["arrancar: comprobado (sha256 $suma) y guardado en", "arrancar: checked (sha256 $suma) and kept in"],
  ["arrancar: motor $CORTO sobre $MUNDO", "arrancar: engine $CORTO on $MUNDO"],
  ["(Ctrl+C para pararlo)", "(Ctrl+C to stop it)"],
  [" motor ", " engine "],
];

export function extraEnIdioma(texto: string, idioma: string | undefined): string {
  return idioma === "es" || idioma === undefined ? texto : EN_EXTRAS.reduce((s, [es, en]) => s.replaceAll(es, () => en), texto);
}

export function paginaEnIdioma(html: string, idioma: string | undefined): string {
  return idioma === "es" || idioma === undefined ? html : EN.reduce((s, [es, en]) => s.replaceAll(es, () => en), html);
}

export const SIN_CODIGO = "Este servidor no tiene código de administración: no se puede bajar ni subir el mundo.";
export const MAL_CODIGO = "Ese no es el código de administración.";
const escapar = (s: string) => s.replace(/[<&"]/g, "");

export const PAGINA = (version: string, activa: boolean, donde: string) => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>El mundo · copia</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;max-width:34rem;margin:2rem auto;padding:0 1rem;color:#1d1d1f;background:#fafafa}
h1{font-size:1.4rem;margin:0 0 .25rem}p.sub{margin:0 0 1.5rem;color:#666;font-size:.9rem}
section{background:#fff;border:1px solid #ddd;border-radius:8px;padding:1rem;margin:0 0 1rem}
label{display:block;font-weight:600;margin:0 0 .25rem}input[type=password]{width:100%;box-sizing:border-box;padding:.5rem;font:inherit;border:1px solid #bbb;border-radius:6px}
button{font:inherit;padding:.5rem 1rem;border-radius:6px;border:1px solid #333;background:#333;color:#fff;cursor:pointer}button:disabled{opacity:.5;cursor:default}
.barra{height:4px;background:#eee;border-radius:2px;margin:.75rem 0 .25rem;overflow:hidden}.barra i{display:block;height:100%;width:0;background:#333}
.msg{min-height:1.5em;font-size:.95rem;white-space:pre-line}.mal{color:#b3261e}.bien{color:#1e6b34}small{color:#666}
</style></head><body>
<h1>El mundo de este servidor</h1><p class="sub">Motor ${escapar(version)}</p>
${activa ? "" : `<section class="mal">${SIN_CODIGO}</section>`}
<section><label for="codigo">Código de administración</label>
<input id="codigo" type="password" autocomplete="off" spellcheck="false">
<small>Dónde está: ${escapar(donde)}</small></section>
<section><label>Descargar el mundo</label><p>Un zip con todo: lo construido, lo que guardan las funciones, los modelos subidos, la aventura, el entorno y las apps, y las indicaciones de arranque en LEEME.txt.</p>
<form id="bajar" method="post" action="/mundo/zip"><input type="hidden" name="codigo">
<p><label><input type="radio" name="modo" value="copia" checked> Copia / Backup</label><small>Todo, también quién hizo qué, roles y progreso: para guardarlo o moverlo.<br><span lang="en">Everything, including who did what, roles and progress: to keep it or move it.</span></small></p>
<p><label><input type="radio" name="modo" value="plantilla"> Plantilla / Template</label><small>Solo el mundo construido, sin datos de personas: para compartirlo.<br><span lang="en">Only the built world, no data about people: to share it.</span></small></p>
<button>Descargar el mundo (.zip)</button></form></section>
<section><label for="zip">Subir un mundo</label><p>Sustituye el mundo de ahora por el del zip. El de ahora se guarda en el servidor por si hay que volver.</p>
<input id="zip" type="file" accept=".zip,application/zip"> <button id="subir" disabled>Subir y cambiar</button>
<div class="barra"><i id="barra"></i></div><div id="msg" class="msg"></div></section>
<script>
const $=(i)=>document.getElementById(i),codigo=$("codigo"),msg=$("msg"),barra=$("barra"),zip=$("zip"),subir=$("subir");
const decir=(t,c)=>{msg.textContent=t;msg.className="msg "+(c||"")};
$("bajar").addEventListener("submit",(e)=>{if(!codigo.value){e.preventDefault();decir("Escribe el código.","mal");return}e.target.codigo.value=codigo.value;decir("La descarga empieza en un momento…");
 fetch("/mundo/estado",{headers:{authorization:"Bearer "+codigo.value},cache:"no-store"}).then((r)=>r.ok?r.json():null).then((r)=>{if(r&&r.avisos&&r.avisos.length)decir("La descarga empieza en un momento. OJO:\\n"+r.avisos.join("\\n"),"mal")}).catch(()=>{})});
zip.addEventListener("change",()=>{subir.disabled=!zip.files.length});
subir.addEventListener("click",()=>{
 const f=zip.files[0];if(!f)return;if(!codigo.value){decir("Escribe el código.","mal");return}
 if(!confirm("¿Cambiar el mundo de este servidor por «"+f.name+"»? Quien esté dentro se reconecta en unos segundos."))return;
 const x=new XMLHttpRequest();x.open("PUT","/mundo/zip");x.setRequestHeader("authorization","Bearer "+codigo.value);
 subir.disabled=true;decir("Subiendo…");
 x.upload.onprogress=(e)=>{if(e.lengthComputable){const p=Math.round(100*e.loaded/e.total);barra.style.width=p+"%";decir("Subiendo… "+p+" % ("+(e.loaded/1048576).toFixed(1)+" de "+(e.total/1048576).toFixed(1)+" MB)")}};
 x.upload.onload=()=>decir("Comprobando el zip…");
 x.onerror=()=>{subir.disabled=false;decir("Se cortó la conexión. Vuelve a subirlo.","mal")};
 x.onload=()=>{let r={};try{r=JSON.parse(x.responseText)}catch{}
  if(x.status!==200){subir.disabled=false;barra.style.width="0";decir(r.error||("Error "+x.status),"mal");return}
  const ojo=(r.avisos||[]).map((a)=>"\\nOJO: "+a).join("");decir((r.mensaje||"Mundo comprobado.")+ojo,"bien");esperar(Date.now(),false,ojo)};
 x.send(f);
});
// the server stops (health fails) and comes back with the new world; after 10 s of answering, take it as back
function esperar(t0,cayo,ojo){setTimeout(()=>fetch("/health",{cache:"no-store"}).then((r)=>r.ok?r.json():null).catch(()=>null).then((h)=>{
 const vivo=!!(h&&h.ok);if(vivo&&(cayo||Date.now()-t0>10000)){decir("Listo: el mundo nuevo está en marcha. Ya puedes entrar."+ojo,"bien");subir.disabled=false}else esperar(t0,cayo||!vivo,ojo)}),1000)}
</script></body></html>
`;
