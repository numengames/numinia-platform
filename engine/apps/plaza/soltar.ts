// soltar (H9): drop your own .glb on the page and it appears where you dropped it, for everyone, and stays. Only for
// whoever may build (the server says so on entering: objetos.permiso); visitors never see the overlay nor the button.
// The same path without a mouse: «Subir» in the builder's «Añadir» drawer (ux2-dock) puts it 3 m in front of you.
// Steps: check the file here (kind, cap, a GLB that reads: packages/net/src/ficheros.ts, the same check as the server)
// → its sha256 → HEAD /a/<sha256>.glb (already there? no upload) → PUT with the guest token (I1) and visible progress
// → colocar (features/objetos) named after the file, so screen readers and agents hear it. Every step is said in a
// role=status line; a refusal says why in Spanish. main.ts mounts it with one line; it touches no shared file.
// U12: the same path fills a hole (huecos.ts): `rellenar(id, file)` takes only a picture, makes a big one
// HUECO_PX_PAGINA on its longest side and redraws a JPEG (standing as the camera saw it, without its EXIF: a phone
// photo's GPS stays home), uploads it, and asks objetos.rellenar: the server measures it and fits it into the frame.
import type { CampoFondo } from "./entorno-fino-logica.ts";
import { tx, ligar } from "../../packages/feature/src/idioma.ts";

/** The file picker's filter: every kind it can place (the kind is read from the extension, as on a drop). */
const ACEPTA = ".glb,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mp3,.ogg";

type Res = { ok: true } | { ok: false; why: string };
type Msg = Record<string, unknown>;
/** What this needs from the page's session (packages/client ClientSession) and view (packages/render). */
export type OpcionesSoltar = {
  session: {
    entity: number;
    selfPosition(alpha: number): { x: number; z: number };
    features: { send(feature: string, intent: string, msg: Msg): Res; readonly log: readonly { feature: string; event: string; msg: Msg }[]; readonly stats: { events: number } };
  };
  view: { sueloBajo(clientX: number, clientY: number): { x: number; z: number } | null };
  puede(): boolean;          // may this player build? (features/objetos client: estado.puede)
  origen: string;            // the instance's server, where /a/ lives (http://host:port)
  billete(): string | null;  // the guest token the page keeps (localStorage numinia.invitado)
};

const CSS = `/* // i18n-ok: CSS, not text (a CSS comment: a JS one inside the literal swallowed the first rule) */
#soltar { position: fixed; inset: 0; display: none; align-items: center; justify-content: center; z-index: 10; pointer-events: none;
  background: color-mix(in srgb, var(--n-texto) 17%, transparent); border: 4px dashed var(--n-texto2); color: var(--n-fondo); font-size: calc(22px * var(--escala-texto, 1)); font-weight: 600; }
#soltar.activo { display: flex; }
#soltar span { padding: 10px 16px; border-radius: 10px; background: color-mix(in srgb, var(--n-texto) 54%, transparent); }
#subida-estado { position: fixed; left: 50%; bottom: 34px; transform: translateX(-50%); max-width: 90vw; margin: 0; border-radius: 8px;
  color: var(--n-texto); pointer-events: none; z-index: 11; }
#subida-estado.con-texto { padding: 6px 10px; background: var(--n-sup); }
`;

/** The name a thing gets from its file: no extension, underscores as spaces, at most 60 bytes (objetos' NOMBRE). */
export function nombreDeFichero(fichero: string): string {
  const base = fichero.replace(/\.[^.]*$/, "").replace(/_+/g, " ").replace(/\s+/g, " ").trim();
  const enc = new TextEncoder();
  let out = "";
  for (const ch of base) { if (enc.encode(out + ch).length > 60) break; out += ch; }
  return out.trim() || tx("Uploaded model", "Modelo subido");
}

/** Where a file goes once it is on the server: a point of the ground (null = 3 m in front of you) or a hole (U12). */
export type ScreenFile = { pantalla: string; anterior: string; aspecto: number; vigente(): boolean };
export type Destino = { donde: { x: number; z: number } | null; ry?: number } | { hueco: string } | ScreenFile;

export async function prepararImagen(file: File, max?: number): Promise<File> {
  return (await import("./upload-local.ts")).prepararImagen(file, max);
}

export function montarSoltar(o: OpcionesSoltar) {
  const estilo = document.createElement("style"); estilo.textContent = CSS; document.head.appendChild(estilo);
  const capa = document.createElement("div"); capa.id = "soltar"; capa.setAttribute("aria-hidden", "true");
  const rotulo = document.createElement("span"); capa.append(rotulo); ligar(rotulo, "textContent", "Drop to upload your model, image, video or sound", "Suelta para subir tu modelo, imagen, vídeo o sonido");
  const linea = document.createElement("p"); linea.id = "subida-estado"; linea.setAttribute("role", "status"); linea.setAttribute("aria-live", "polite");
  document.body.append(capa, linea);
  const cuenta = { subidas: 0, yaEstaban: 0, colocadas: 0, rechazadas: 0, huecos: 0 };
  let borrar: ReturnType<typeof setTimeout> | undefined;
  const decir = (texto: string, quedarse = false) => {
    linea.textContent = texto; linea.classList.toggle("con-texto", !!texto);
    clearTimeout(borrar);
    if (!quedarse && texto) borrar = setTimeout(() => decir(""), 8000);
  };
  const no = (fichero: string, por: string) => { cuenta.rechazadas++; decir(tx(`Could not upload "${fichero}": ${por}.`, `No se pudo subir «${fichero}»: ${por}.`)); };

  /** Wait for the server's answer to colocar (or rellenar): objetos.hecho (with the id) or objetos.rechazado (with why). */
  const respuesta = (desde: number, accion = "colocar", receipt?: { id: string; op: number }) => new Promise<{ ok: boolean; texto: string }>((ok) => {
    const t0 = performance.now();
    const mirar = () => {
      const f = o.session.features, nuevos = f.stats.events - desde;
      const e = nuevos > 0 ? f.log.slice(-Math.min(nuevos, f.log.length)).find((x) => x.feature === "objetos" && (x.event === "rechazado" || (x.event === "hecho" && x.msg.accion === accion &&
        (!receipt || (x.msg.id === receipt.id && x.msg.op === receipt.op))))) : undefined;
      if (e) return ok({ ok: e.event === "hecho", texto: String(e.msg.motivo ?? e.msg.id ?? "") });
      if (performance.now() - t0 > 8000) return ok({ ok: false, texto: tx("the server did not answer", "el servidor no contestó") });
      setTimeout(mirar, 100);
    };
    mirar();
  });

  // Share one operation counter across all uploads. A failed import can be retried.
  type Uploader = ReturnType<typeof import("./upload-local.ts").createUploader>;
  let pending: Promise<Uploader | null> | undefined;
  const loadError = () => tx("Could not load the uploader. Try again", "No se pudo cargar el módulo de subida. Vuelve a intentarlo");
  function uploader() {
    if (!pending) {
      const loading = tx("Loading uploader…", "Cargando módulo de subida…");
      decir(loading, true);
      pending = import("./upload-local.ts")
        .then(({ createUploader }) => {
          if (linea.textContent === loading) decir("");
          return createUploader(o, { cuenta, decir, no, respuesta, nombreDeFichero });
        })
        .catch(() => { pending = undefined; return null; });
    }
    return pending;
  }
  async function subir(file: File, destination: Destino) {
    const local = await uploader();
    return local ? local.subir(file, destination) : no(file.name, loadError());
  }
  async function subirFondo(file: File, field: CampoFondo) {
    const local = await uploader();
    if (local) return local.subirFondo(file, field);
    const why = loadError();
    decir(why);
    return { ok: false as const, why };
  }
  let cola = Promise.resolve();
  const varios = (files: File[], donde: { x: number; z: number } | null) => {
    files.forEach((f, i) => { cola = cola.then(() => subir(f, { donde: donde && { x: donde.x + 1.5 * i, z: donde.z } })).then(() => undefined).catch((e) => no(f.name, String((e as Error)?.message ?? e))); });
    return cola;
  };
  /** One file placed at a chosen point and turn (the «Screen» panel): after whatever is already going up; its id, or null. */
  const enqueue = (file: File, destination: Destino): Promise<string | null> => {
    const hecho = cola.then(() => subir(file, destination)).catch((e) => no(file.name, String((e as Error)?.message ?? e))).then((id) => id || null);
    cola = hecho.then(() => undefined);
    return hecho;
  };
  const colocarEn = (file: File, donde: { x: number; z: number }, ry: number) => enqueue(file, { donde, ry });
  const sustituirVideo = (file: File, screen: ScreenFile) => enqueue(file, screen);
  /** U12: one picture into a hole (huecos.ts), after whatever is already going up. */
  const rellenar = (id: string, file: File) => {
    cola = cola.then(() => subir(file, { hueco: id })).then(() => undefined).catch((e) => no(file.name, String((e as Error)?.message ?? e)));
    return cola;
  };

  /** MIS-222: an image ALREADY on the server (its sha256 + extension) into a hole, with nothing to upload — the headset's way, where
   * there is no file picker (apps/plaza/obra-vr.ts). The server still checks the file is there, measures it and fits it. */
  const rellenarYa = (id: string, sha: string, ext: string, nombre: string): Promise<{ ok: boolean; texto: string }> => {
    const hecho = cola.then(async () => {
      if (!o.puede()) { decir(tx("You can't build here.", "No puedes construir aquí.")); return { ok: false, texto: tx("you can't build here", "no puedes construir aquí") }; }
      decir(tx(`Fitting "${nombre}" into the hole…`, `Encajando «${nombre}» en el hueco…`), true);
      const desde = o.session.features.stats.events;
      const s = o.session.features.send("objetos", "rellenar", { id, modelo: sha, ext, nombre });
      if (!s.ok) { decir(tx(`Could not: ${s.why}.`, `No se pudo: ${s.why}.`)); return { ok: false, texto: s.why }; }
      const r = await respuesta(desde, "rellenar");
      if (!r.ok) { decir(tx(`Could not put "${nombre}": ${r.texto.replace(/\.$/, "")}.`, `No se pudo poner «${nombre}»: ${r.texto.replace(/\.$/, "")}.`)); return { ok: false, texto: r.texto }; }
      cuenta.huecos++; decir(tx(`Hung in the hole: "${nombre}".`, `Colgada en el hueco: «${nombre}».`));
      return { ok: true, texto: "" };
    });
    cola = hecho.then(() => undefined, () => undefined);
    return hecho;
  };

  // ---- drag and drop over the whole page ----
  const conFicheros = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
  let esconder: ReturnType<typeof setTimeout> | undefined;
  const capaVisible = (si: boolean) => capa.classList.toggle("activo", si);
  addEventListener("dragover", (e) => {
    if (!conFicheros(e)) return;
    e.preventDefault(); // a file dropped here must never open in place of the world
    if (!o.puede()) { e.dataTransfer!.dropEffect = "none"; return; }
    e.dataTransfer!.dropEffect = "copy";
    capaVisible(true);
    clearTimeout(esconder); esconder = setTimeout(() => capaVisible(false), 700); // dragover repeats (≤ 550 ms apart) while over the page
  });
  addEventListener("drop", (e) => {
    if (!conFicheros(e)) return;
    e.preventDefault();
    capaVisible(false);
    if (!o.puede()) return;
    void varios(Array.from(e.dataTransfer?.files ?? []), o.view.sueloBajo(e.clientX, e.clientY));
  });

  // ---- the same without a mouse: «Subir» in the builder's «Añadir» drawer (constructor.ts) opens this picker ----
  const entrada = document.createElement("input");
  entrada.type = "file"; entrada.accept = ACEPTA; entrada.multiple = true; entrada.hidden = true; entrada.id = "subir-fichero";
  entrada.addEventListener("change", () => { const fs = Array.from(entrada.files ?? []); entrada.value = ""; void varios(fs, null); });
  document.body.append(entrada);
  /** Open the file picker (call it inside a click or a key press: browsers refuse a picker otherwise). */
  const elegir = () => { if (o.puede()) entrada.click(); };
  /** MIS-265: a picture uploaded to the world and nothing placed (the photo mode's «Usar de portada»): the same checks and
   * path as a background; resolves with «<sha256>.<ext>». */
  const subirImagen = (file: File) => subirFondo(file, "imagen");
  return { cuenta, subir: varios, colocarEn, sustituirVideo, rellenar, rellenarYa, decir, elegir, subirFondo, subirImagen };
}
