// The wardrobe and entry share the same catalogue. A wardrobe choice goes to the server immediately;
// the optional first-visit chooser (elegir-avatar.ts) waits for confirmation.
import { el } from "./dom.ts";
import { comprobarFichero, sha256Hex } from "../../packages/net/src/ficheros.ts";
import { crearNucleoAvatar } from "./avatar-nucleo.ts";
import type { Eleccion, NucleoAvatar, OpcionesAvatar } from "./avatar-nucleo.ts";
import { elegirAvatar } from "../../packages/render/src/avatares-politica.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { crearDialogo, type Dialogo } from "./paneles.ts";
import { boton, cabeza, dosPaginas, fila, ic, ilustracion, leer, nota, tecla, titulo, volverALista } from "./piezas.ts";
import { teclas, teclaLibre } from "./teclas.ts";
import { capa, RANGO } from "./capas.ts";
import { ventanas } from "./ventanas.ts";
import { actual as claveActual, autoresDeCasa, tarjetasDe, type Tarjeta } from "./avatar-tarjetas.ts";
import { tarjetasAvatar, fotoAvatar } from "./avatar-lista.ts";

void import("./avatar-estilo.ts").catch(() => null);
const huella = async (b: Uint8Array<ArrayBuffer>): Promise<string> => {
  const sutil = (globalThis.crypto as Crypto | undefined)?.subtle;
  if (!sutil) return sha256Hex(b);
  const d = new Uint8Array(await sutil.digest("SHA-256", b));
  return Array.from(d, (x) => x.toString(16).padStart(2, "0")).join("");
};

export function montarAvatar(o: OpcionesAvatar, nucleo: NucleoAvatar = crearNucleoAvatar(o)) {
  const { casas, nCasa, delMundo, defectoMundo, indiceDe } = nucleo;
  const tarjetas = () => tarjetasDe(casas, nCasa, [...delMundo.values()]);
  let dlg: Dialogo | null = null, ultima: string | null = null;
  let estado: HTMLElement | null = null, refrescar = (): void => {};
  const decir = (t: string, tipo: "info" | "ok" | "error" = "info"): void => {
    if (!estado) return;
    estado.textContent = t; estado.title = t; estado.dataset.tipo = tipo;
    if (tipo === "error" && dlg?.abierto) estado.scrollIntoView({ block: "nearest" });
  };
  function claveActualDeMi(): string | null {
    if (ultima) return ultima;
    const v = o.session.features.stateOf("avatar").get(String(o.session.entity)) as Eleccion | undefined;
    if (!v && defectoMundo) return `subido:${defectoMundo.sha256}`;
    return claveActual(v, nCasa, (n) => elegirAvatar(Math.max(0, o.session.entity), n));
  }
  function elegir(t: Tarjeta): boolean {
    if (t.elegir.tipo === "subido") indiceDe(t.elegir.sha, "vrm");
    const msg = t.elegir.tipo === "casa" ? { tipo: "casa", modelo: t.elegir.modelo, sha: "", ext: "" } : { tipo: "subido", modelo: 0, sha: t.elegir.sha, ext: "vrm" };
    const r = o.session.features.send("avatar", "elegir", msg);
    if (r.ok) { ultima = t.clave; refrescar(); decir(tx(`Avatar: ${t.nombre}.`, `Avatar: ${t.nombre}.`), "ok"); } else decir(tx(`Could not: ${r.why}`, `No se pudo: ${r.why}`), "error");
    return r.ok;
  }
  async function subirVrm(file: File): Promise<void> {
    const billete = o.billete();
    if (!billete) return decir(tx("I don't know who you are yet: wait a second and try again.", "Aún no sé quién eres: espera un segundo y vuelve a probar."), "error");
    decir(tx(`Reading "${file.name}"…`, `Leyendo «${file.name}»…`));
    const bytes = new Uint8Array(await file.arrayBuffer());
    const valido = comprobarFichero("vrm", bytes);
    if (!valido.ok) return decir(tx("Cannot open this avatar. Choose another .vrm file.", "No se puede abrir este avatar. Elige otro archivo .vrm."), "error");
    const { infoVrm, motivoAvatarPropio, MOTIVO_CC_BY_PROPIO, MOTIVO_CC_BY_PROPIO_EN } = await import("../../packages/schema/src/vrm.ts");
    const info = infoVrm(bytes);
    if (!info.ok) return decir(tx("This model is not a VRM avatar. Choose another .vrm file.", "Este modelo no es un avatar VRM. Elige otro archivo .vrm."), "error");
    const sha = await huella(bytes), url = `${o.origen}/a/${sha}.vrm`;
    // The same licensing check as the server, before any upload.
    const motivo = motivoAvatarPropio(info, delMundo.has(`${sha}.vrm`));
    if (motivo) return decir(motivo === MOTIVO_CC_BY_PROPIO ? tx(MOTIVO_CC_BY_PROPIO_EN, MOTIVO_CC_BY_PROPIO) : motivo, "error");
    decir(tx("Checking whether it is already on the server…", "Comprobando si ya está en el servidor…"));
    const ya = await fetch(url, { method: "HEAD", cache: "no-store" }).then((r) => r.status === 200, () => false);
    if (!ya) {
      decir(tx(`Uploading "${file.name}"…`, `Subiendo «${file.name}»…`));
      const r = await fetch(url, { method: "PUT", headers: { authorization: `Bearer ${billete}`, "content-type": "model/gltf-binary" }, body: bytes });
      if (r.status !== 200 && r.status !== 201) {
        if (r.status === 401 || r.status === 403) return decir(tx("You cannot upload avatars here. Choose one from the list.", "Aquí no puedes subir avatares. Elige uno de la lista."), "error");
        let m = ""; try { m = String((await r.json()).error ?? ""); } catch { /* not JSON */ }
        return decir(tx(`Could not upload: ${m || `the server said ${r.status}`}.`, `No se pudo subir: ${m || `el servidor dijo ${r.status}`}.`), "error");
      }
    }
    indiceDe(sha, "vrm");
    const r = o.session.features.send("avatar", "elegir", { tipo: "subido", modelo: 0, sha, ext: "vrm" });
    if (r.ok) { ultima = `subido:${sha}`; refrescar(); decir(tx(`Avatar: your .vrm (${info.value.triangulos} triangles).`, `Avatar: tu .vrm (${info.value.triangulos} triángulos).`), "ok"); }
    else decir(tx(`Could not: ${r.why}`, `No se pudo: ${r.why}`), "error");
  }

  function construir(): Dialogo {
    if (dlg) return dlg;
    const todas = tarjetas(), nombre = () => tx("Choose avatar", "Elegir avatar");
    const d = crearDialogo({ id: "avatar-panel", titulo: nombre, tecla: "", accion: "avatar", boton: el("button", { type: "button" }), alAbrir() {
      ultima = null; decir(""); raiz.classList.remove("lb-leyendo"); rotular();
      const k = claveActualDeMi();
      mostrar(todas.find(t => t.clave === k)?.seccion ?? (k?.startsWith("subido:") || !nCasa ? "subido" : "casa"));
      const actual = d.dialog.querySelector<HTMLElement>('.av-tarjeta[aria-pressed="true"]');
      (actual?.getClientRects().length ? actual : izq.querySelector<HTMLElement>('[aria-current="true"]'))?.focus();
    } });
    const volver = () => {
      const ficha = o.ficha?.();
      if (ficha) d.dialog.addEventListener("close", () => {
        ficha.abrir("personaje");
        document.querySelector<HTMLElement>("#ficha[open] .tu-cambiar")?.focus(); // i18n-ok: CSS selector
      }, { once: true });
      d.cerrar();
    };
    if (o.ficha) {
      capa({ id: "avatar-volver", rango: RANGO.panel + 1, abierta: () => d.abierto && ventanas.frente() === d.dialog.id, cerrar: volver, el: () => d.dialog });
      d.dialog.addEventListener("keydown", e => {
        if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || !teclas.es(e, "ficha") || !teclaLibre(e)) return;
        e.preventDefault(); e.stopPropagation(); volver();
      });
    }
    const atras = boton("", { icono: "arrow-u-up-left", titulo: tx("Back to character", "Volver al personaje"), alPulsar: volver });
    atras.classList.add("mc-boton", "av-volver"); atras.setAttribute("aria-label", atras.title);
    if (o.ficha) d.dialog.querySelector("header")?.prepend(atras);
    const { raiz, izq, pag } = dosPaginas(d.cuerpo, "av");
    const marca = tecla(""), acceso = nota("");
    function rotular(): void {
      const k = document.documentElement?.dataset.aparato?.startsWith("movil") ? "" : teclas.etiqueta("ficha");
      marca.textContent = k; marca.hidden = !k;
      acceso.textContent = [tx("Character sheet", "Hoja del personaje"), k].filter(Boolean).join(" · ");
    }
    teclas.alCambiar(rotular);
    izq.append(...cabeza(tx("Character", "Personaje"), nombre()));
    type Grupo = "casa" | "mundo" | "subido";
    const grupos = new Map<Grupo, HTMLButtonElement>(), contenido = el("div");
    const opcion = (id: Grupo, nombre: string) => {
      const b = fila({ nombre, va: true, datos: { grupo: id }, alPulsar: () => { decir(""); mostrar(id); leer(raiz); pag.querySelector("h2")?.focus({ preventScroll: true }); } });
      grupos.set(id, b); izq.append(b);
    };
    if (nCasa) opcion("casa", tx("Built-in", "De la casa"));
    if (delMundo.size) opcion("mundo", tx("From this world", "De este mundo"));
    opcion("subido", tx("Uploaded", "Subido"));
    if (o.ficha) izq.append(fila({ nombre: tx("Character", "Personaje"), icono: "user", marca, alPulsar: volver }));
    const entrada = el("input", { type: "file", accept: ".vrm", hidden: true });
    const subir = boton(tx("Upload your .vrm", "Subir tu .vrm"), { icono: "upload-simple", tipo: "primario", alPulsar: () => entrada.click() });
    subir.classList.add("av-subir");
    const aviso = nota(tx("Your own avatar has to be CC0. A CC BY one only works if this world lists it.", "Tu avatar propio tiene que ser CC0. Uno CC BY solo vale si este mundo lo incluye."));
    aviso.id = "avatar-aviso-licencia"; subir.setAttribute("aria-describedby", aviso.id);
    entrada.addEventListener("change", () => {
      const file = entrada.files?.[0]; entrada.value = ""; if (!file) return;
      subir.disabled = true;
      void subirVrm(file).catch(() => decir(tx("Could not read or upload the file. Try again.", "No se pudo leer o subir el archivo. Vuelve a intentarlo."), "error")).finally(() => { subir.disabled = false; });
    });
    estado = nota(""); estado.id = "avatar-estado"; estado.setAttribute("role", "status"); estado.setAttribute("aria-live", "polite");
    const lista = volverALista(raiz, tx("Avatar groups", "Grupos de avatares"));
    lista.addEventListener("click", () => izq.querySelector<HTMLElement>('[aria-current="true"]')?.focus());
    pag.append(lista, contenido, estado, entrada);
    const pie = el("footer", { className: "mc-pie" }, acceso, nota(tx("Esc · Back", "Esc · Volver")));
    d.dialog.append(pie);
    o.alConstruir?.(d.dialog, pag, decir);
    function mostrar(id: Grupo): void {
      for (const [k, b] of grupos) b.setAttribute("aria-current", String(id === k));
      const arte = ilustracion(), t = titulo(id === "casa" ? tx("Built-in avatar", "Avatar de la casa") : id === "mundo" ? tx("World avatar", "Avatar del mundo") : tx("Uploaded avatar", "Avatar subido"));
      t.tabIndex = -1; pag.scrollTop = 0;
      const entrar = boton(tx("Enter", "Entrar"), { tipo: "primario", icono: "check", alPulsar: d.cerrar });
      if (id === "subido") {
        arte.append(ic("user", 72));
        const ayuda = nota("");
        refrescar = () => {
          const k = claveActualDeMi(), propio = !!k?.startsWith("subido:") && !todas.some(x => x.clave === k);
          ayuda.textContent = propio ? tx("You wear your own .vrm", "Llevas tu propio .vrm") : tx("Up to 10,000 triangles.", "Hasta 10.000 triángulos.");
        };
        contenido.replaceChildren(arte, t, ayuda, aviso, subir);
      } else {
        const lista = todas.filter(x => x.seccion === id);
        const opciones = tarjetasAvatar(lista, elegir);
        refrescar = () => {
          const k = claveActualDeMi(), actual = lista.find(x => x.clave === k);
          opciones.marcar(k); arte.replaceChildren(actual ? fotoAvatar(actual, 72) : ic("user", 72));
          entrar.hidden = !actual;
        };
        contenido.replaceChildren(arte, t, entrar, opciones.el);
        if (id === "casa") {
          const autores = autoresDeCasa(lista);
          contenido.append(nota(["CC0", autores.join(tx(" and ", " y "))].filter(Boolean).join(" · ")));
        } else for (const a of lista) {
          const credito = nota([a.nombre, a.credito].filter(Boolean).join(" · "));
          credito.append(" · ", a.creditoUrl ? el("a", { textContent: a.licencia, href: a.creditoUrl, target: "_blank", rel: "noopener noreferrer" }) : a.licencia);
          contenido.append(credito);
        }
      }
      refrescar();
    }
    dlg = d; return d;
  }
  return {
    abrirSelector(): void { construir().abrir(); }, cerrarSelector(): void { dlg?.cerrar(); },
    alternarSelector(): boolean { const d = construir(); d.alternar(); return d.abierto; },
    selectorAbierto: (): boolean => !!dlg?.abierto,
    get panel(): HTMLDialogElement { return construir().dialog; },
    tarjetas, llevas: claveActualDeMi,
    elegirClave(clave: string): boolean { const t = tarjetas().find((x) => x.clave === clave); return t ? elegir(t) : false; },
    abrir(): void { construir().abrir(); },
    eleccion: nucleo.eleccion, cuerpoPropio: nucleo.cuerpoPropio, deQuien: nucleo.deQuien,
  };
}
