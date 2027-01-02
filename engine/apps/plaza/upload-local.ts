// Local files only. Keep the picker, drop queue and existing-asset XR path in soltar.ts.
import type { OpcionesSoltar, Destino } from "./soltar.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { comprobarFichero, motivo, sha256Hex, topeBytes, TOPES_MB, TIPOS } from "../../packages/net/src/ficheros.ts";
import { sePuedeReproducir } from "../../packages/render/src/medios-reproducir.ts";
import { HUECO_PX_PAGINA } from "../../features/objetos/feature.ts";
import { fondoAceptable } from "./entorno-fino-logica.ts";
import type { CampoFondo } from "./entorno-fino-logica.ts";

/** U10: what each file becomes in the world (features/objetos `tipo`). */
const CLASE: Record<string, "modelo" | "imagen" | "video" | "sonido"> = { glb: "modelo", png: "imagen", jpg: "imagen", webp: "imagen", mp4: "video", webm: "video", mp3: "sonido", ogg: "sonido" };
const QUE = (clase: string): string => ({ modelo: tx("the model", "el modelo"), imagen: tx("the image", "la imagen"), video: tx("the video screen", "la pantalla de vídeo"), sonido: tx("the sound zone", "la zona de sonido") } as Record<string, string>)[clase] ?? clase;
const extensionDe = (fichero: string) => { const e = fichero.split(".").pop()?.toLowerCase() ?? ""; return e === "jpeg" ? "jpg" : e; };

/** U12: a picture for a hole, ready to go up: at most HUECO_PX_PAGINA px on its longest side, and a JPEG always
 * redrawn — standing as it was taken (an <img> applies the EXIF orientation) and without its EXIF (no GPS of a phone
 * photo reaches a public world). A PNG or WebP that fits goes as it is. When the page cannot draw it, the file goes as
 * it came (the server measures it and refuses more than 4096 px with a reason). */
export async function prepararImagen(file: File, max = HUECO_PX_PAGINA): Promise<File> {
  const ext = extensionDe(file.name), url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight, lado = Math.max(w, h);
    if (!w || !h || (ext !== "jpg" && lado <= max)) return file;
    const k = Math.min(1, max / lado), lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(w * k)); lienzo.height = Math.max(1, Math.round(h * k));
    const g = lienzo.getContext("2d");
    if (!g) return file;
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const quiere = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
    const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, quiere, 0.92));
    if (!blob) return file;
    const sale = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg"; // a browser that cannot write WebP gives PNG
    return new File([blob], `${file.name.replace(/\.[^.]*$/, "")}.${sale}`, { type: blob.type });
  } catch { return file; } finally { URL.revokeObjectURL(url); }
}

const POR_ESTADO = (estado: number): string | undefined => ({
  0: tx("can't reach the server (did the connection drop?)", "no llego al servidor (¿se cortó la conexión?)"),
  401: tx("the server doesn't know who you are: reload the page", "el servidor no sabe quién eres: recarga la página"),
  403: tx("you can't build here", "no puedes construir aquí"),
  413: tx("it is too big", "es demasiado grande"),
  415: tx("that kind of file can't be uploaded", "ese tipo de fichero no se puede subir"),
  422: tx("the file isn't valid", "el fichero no vale"),
  503: tx("other uploads are in progress; try again in a few seconds", "hay otras subidas en marcha; prueba en unos segundos"),
  507: tx("the server has no room for more uploads", "el servidor no tiene sitio para más subidas"),
} as Record<number, string>)[estado];

type UploadContext = {
  cuenta: { subidas: number; yaEstaban: number; colocadas: number; huecos: number };
  decir(text: string, persist?: boolean): void;
  no(file: string, reason: string): void;
  respuesta(from: number, action?: string, receipt?: { id: string; op: number }): Promise<{ ok: boolean; texto: string }>;
  nombreDeFichero(file: string): string;
};

// Measure without starting playback, and release the file even on a stalled decoder.
function videoAspect(file: File): Promise<number> {
  return new Promise(resolve => {
    const v = document.createElement("video"), url = URL.createObjectURL(file);
    const done = (aspect: number) => {
      clearTimeout(timer); v.onloadedmetadata = v.onerror = null;
      v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); resolve(aspect);
    };
    const timer = setTimeout(() => done(0), 8000);
    v.preload = "metadata"; v.muted = true;
    v.onloadedmetadata = () => done(v.videoHeight ? v.videoWidth / v.videoHeight : 0);
    v.onerror = () => done(0); v.src = url;
  });
}

export function createUploader(o: OpcionesSoltar, { cuenta, decir, no, respuesta, nombreDeFichero }: UploadContext) {
  const huella = async (b: Uint8Array<ArrayBuffer>): Promise<string> => {
    const sutil = (globalThis.crypto as Crypto | undefined)?.subtle; // only in secure contexts (https, localhost)
    if (!sutil) return sha256Hex(b);
    const d = new Uint8Array(await sutil.digest("SHA-256", b));
    return Array.from(d, (x) => x.toString(16).padStart(2, "0")).join("");
  };
  const put = (url: string, b: Uint8Array<ArrayBuffer>, billete: string, fichero: string, tipo: string, avance: (f: number) => void) =>
    new Promise<{ status: number; error: string; aviso: string }>((ok) => {
      const x = new XMLHttpRequest(); // fetch() has no upload progress
      x.open("PUT", url);
      x.setRequestHeader("authorization", `Bearer ${billete}`);
      x.setRequestHeader("content-type", tipo);
      x.setRequestHeader("x-nombre-fichero", encodeURIComponent(fichero));
      x.upload.onprogress = (e) => { if (e.lengthComputable) avance(e.loaded / e.total); };
      x.onload = () => { // A4: a model over its budget comes with its own words in both languages (`porIdioma` refused, `aviso` stored)
        let error = "", aviso = "";
        try { const j = JSON.parse(x.responseText); error = j.porIdioma ? tx(j.porIdioma.en, j.porIdioma.es) : String(j.error ?? ""); if (j.aviso) aviso = tx(j.aviso.en, j.aviso.es); } catch { /* not JSON */ }
        ok({ status: x.status, error, aviso });
      };
      x.onerror = () => ok({ status: 0, error: "", aviso: "" });
      x.send(b);
    });
  // Operation number of each `colocar` (as the builder's own): a resend by the transport places nothing twice.
  let op = 0;
  const delante = () => { const p = o.session.selfPosition(0); return { x: p.x, z: p.z - 3 }; }; // the camera looks along -z

  /** One file, from the drop or the buttons (or a hole, U12): check, hash, ask, upload, place (or fill the hole). */
  async function subir(original: File, destino: Destino): Promise<string | void> {
    const hueco = "hueco" in destino ? destino.hueco : null;
    const fichero = original.name, clase0 = CLASE[extensionDe(fichero)];
    if (!o.puede()) return no(fichero, tx("you can't build here", "no puedes construir aquí"));
    if (hueco && clase0 !== "imagen") return no(fichero, tx("a hole takes a .png, .jpg or .webp image", "en un hueco va una imagen .png, .jpg o .webp"));
    if (hueco) decir(tx(`Preparing "${fichero}" for the hole…`, `Preparando «${fichero}» para el hueco…`), true);
    const file = hueco ? await prepararImagen(original) : original;
    const tipo = extensionDe(file.name), clase = CLASE[tipo];
    if (!clase) return no(fichero, tx("you can place .glb models, .png .jpg .webp images, .mp4 .webm videos and .mp3 .ogg sounds", "se colocan modelos .glb, imágenes .png .jpg .webp, vídeos .mp4 .webm y sonidos .mp3 .ogg"));
    if ((clase === "video" || clase === "sonido") && !sePuedeReproducir(tipo)) return no(fichero, tx(`this browser can't play .${tipo}; try ${clase === "sonido" ? ".mp3" : ".mp4"}`, `este navegador no sabe reproducir .${tipo}; prueba con ${clase === "sonido" ? ".mp3" : ".mp4"}`));
    if (file.size > topeBytes(tipo)) return no(fichero, tx(`over ${TOPES_MB[tipo]} MB, the cap for .${tipo}`, `pasa de ${TOPES_MB[tipo]} MB, el tope para .${tipo}`));
    const billete = o.billete();
    if (!billete) return no(fichero, tx("I don't know who you are yet; wait a second and try again", "aún no sé quién eres; espera un segundo y vuelve a probar"));
    decir(tx(`Reading "${fichero}"…`, `Leyendo «${fichero}»…`), true);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const valido = comprobarFichero(tipo, bytes);
    if (!valido.ok) return no(fichero, motivo(valido.issues).replace(/\.$/, ""));
    const screen = "pantalla" in destino ? destino : null;
    const changed = () => no(fichero, tx("check the chosen screen and try again", "compruebe la pantalla elegida y vuelva a intentarlo"));
    let proporcion = 0;
    if (screen) {
      if (clase !== "video" || !screen.vigente()) return changed();
      const aspect = await videoAspect(file);
      if (!aspect) return no(fichero, tx("cannot read the video dimensions", "no se pueden leer las dimensiones del vídeo"));
      proporcion = Math.round(1e6 * screen.aspecto / aspect);
    }
    const sha = await huella(bytes), url = `${o.origen}/a/${sha}.${tipo}`;
    decir(tx(`Checking whether "${fichero}" is already on the server…`, `Comprobando si «${fichero}» ya está en el servidor…`), true);
    const ya = await fetch(url, { method: "HEAD", cache: "no-store" }).then((r) => r.status === 200, () => false);
    if (screen && !screen.vigente()) return changed();
    let pesado = "";
    if (ya) cuenta.yaEstaban++;
    else {
      const r = await put(url, bytes, billete, fichero, TIPOS[tipo], (f) => decir(tx(`Uploading "${fichero}"… ${Math.round(f * 100)} %`, `Subiendo «${fichero}»… ${Math.round(f * 100)} %`), true));
      if (r.status !== 200 && r.status !== 201) return no(fichero, r.error.replace(/\.$/, "") || POR_ESTADO(r.status) || tx(`the server said ${r.status}`, `el servidor dijo ${r.status}`));
      cuenta.subidas++; pesado = r.aviso;
    }
    const nombre = nombreDeFichero(fichero);
    const desde = o.session.features.stats.events;
    if (screen) {
      if (!o.puede() || !screen.vigente()) return changed();
      const receipt = { id: screen.pantalla, op: (op = op % 65535 + 1) };
      const s = o.session.features.send("objetos", "sustituirVideo", { ...receipt, anterior: screen.anterior, modelo: sha, ext: tipo, proporcion });
      if (!s.ok) return no(fichero, s.why);
      const result = await respuesta(desde, "ajustar", receipt);
      if (!result.ok) return decir(result.texto);
      decir(tx("Video replaced. Use Undo in the editor to restore it.", "Vídeo sustituido. Para recuperarlo, pulse Deshacer en el editor."));
      return receipt.id;
    }
    if (hueco) { // U12: the server measures the picture and fits it into the frame
      decir(tx(`${ya ? "Already on the server. " : "Uploaded. "}Fitting "${nombre}" into the hole…`, `${ya ? "Ya estaba en el servidor. " : "Subida. "}Encajando «${nombre}» en el hueco…`), true);
      const s = o.session.features.send("objetos", "rellenar", { id: hueco, modelo: sha, ext: tipo, nombre });
      if (!s.ok) return no(fichero, s.why);
      const r = await respuesta(desde, "rellenar");
      if (!r.ok) return no(fichero, r.texto.replace(/\.$/, ""));
      cuenta.huecos++;
      return decir(tx(`Hung in the hole: "${nombre}".`, `Colgada en el hueco: «${nombre}».`));
    }
    const sitio = ("donde" in destino ? destino.donde : null) ?? delante();
    const acota = (v: number) => Math.max(-2000, Math.min(2000, v));
    decir(tx(`${ya ? "Already on the server: no need to upload it. " : "Uploaded. "}Placing ${QUE(clase)} "${nombre}"…`, `${ya ? "Ya estaba en el servidor: no hace falta subirlo. " : "Subido. "}Colocando ${QUE(clase)} «${nombre}»…`), true);
    const alto = clase === "imagen" || clase === "video" ? 1.2 : 0; // pictures and screens stand at eye height
    const s = o.session.features.send("objetos", "colocar", { modelo: sha, x: acota(sitio.x), y: alto, z: acota(sitio.z), ry: ("ry" in destino ? destino.ry : 0) ?? 0, nombre, decorado: false, tipo: clase, ext: tipo, op: (op = op % 65535 + 1) });
    if (!s.ok) return no(fichero, s.why);
    const r = await respuesta(desde);
    if (!r.ok) return no(fichero, r.texto.replace(/\.$/, ""));
    cuenta.colocadas++;
    decir(tx(`${ya ? "Already on the server: not uploaded again. " : ""}Placed: "${nombre}".`, `${ya ? "Ya estaba en el servidor: no se volvió a subir. " : ""}Colocado: «${nombre}».`) + (pesado && ` ${pesado}`), !!pesado);
    return r.texto; // the new thing's id
  }
  /** H4b: a sky picture or an HDR light for the environment panel. The same checks and the same /a/ door as a model (kind, cap,
   * the file reads, sha256, no second upload), but nothing is placed: resolves with «<sha256>.<ext>» for the panel to write
   * into the environment (the server still validates it). */
  async function subirFondo(file: File, campo: CampoFondo): Promise<{ ok: true; nombre: string } | { ok: false; why: string }> {
    const fichero = file.name, ac = fondoAceptable(campo, fichero);
    if (!ac.ok) return { ok: false, why: ac.why };
    const tipo = ac.ext;
    if (!o.puede()) return { ok: false, why: tx("you can't build here", "no puedes construir aquí") };
    if (file.size > topeBytes(tipo)) return { ok: false, why: tx(`over ${TOPES_MB[tipo]} MB, the cap for .${tipo}`, `pasa de ${TOPES_MB[tipo]} MB, el tope para .${tipo}`) };
    const billete = o.billete();
    if (!billete) return { ok: false, why: tx("I don't know who you are yet; wait a second and try again", "aún no sé quién eres; espera un segundo y vuelve a probar") };
    decir(tx(`Reading "${fichero}"…`, `Leyendo «${fichero}»…`), true);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const valido = comprobarFichero(tipo, bytes);
    if (!valido.ok) { decir(""); return { ok: false, why: motivo(valido.issues).replace(/\.$/, "") }; }
    const sha = await huella(bytes), url = `${o.origen}/a/${sha}.${tipo}`;
    const ya = await fetch(url, { method: "HEAD", cache: "no-store" }).then((r) => r.status === 200, () => false);
    if (!ya) {
      const r = await put(url, bytes, billete, fichero, TIPOS[tipo], (f) => decir(tx(`Uploading "${fichero}"… ${Math.round(f * 100)} %`, `Subiendo «${fichero}»… ${Math.round(f * 100)} %`), true));
      if (r.status !== 200 && r.status !== 201) { decir(""); return { ok: false, why: r.error.replace(/\.$/, "") || POR_ESTADO(r.status) || tx(`the server said ${r.status}`, `el servidor dijo ${r.status}`) }; }
      cuenta.subidas++;
    } else cuenta.yaEstaban++;
    decir(ya ? tx(`"${fichero}" was already on the server.`, `«${fichero}» ya estaba en el servidor.`) : tx(`"${fichero}" uploaded.`, `«${fichero}» subido.`));
    return { ok: true, nombre: `${sha}.${tipo}` };
  }
  return { subir, subirFondo };
}
