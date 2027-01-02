// Both choosers use the source WebP at native device density. World thumbnails may not exist.
import { el } from "./dom.ts";
import { boton, ic } from "./piezas.ts";
import { pasoEnRejilla, type Tarjeta } from "./avatar-tarjetas.ts";

export function fotoAvatar(t: Tarjeta, px: number): HTMLElement {
  if (!t.miniatura) return ic("user", px);
  const foto = el("img", { alt: "", decoding: "async", width: px, height: px });
  foto.addEventListener("error", () => foto.replaceWith(ic("user", px)), { once: true });
  foto.src = t.miniatura;
  return foto;
}

export function tarjetasAvatar(lista: Tarjeta[], elegir: (t: Tarjeta) => void, alMover = false) {
  const caja = el("div", { className: "av-rejilla" });
  const botones = lista.map((t, i) => {
    const b = boton(t.nombre, { titulo: [t.nombre, t.licencia, t.credito].filter(Boolean).join(" · "), alPulsar: () => elegir(t) });
    b.classList.add("av-tarjeta"); b.dataset.clave = t.clave;
    b.setAttribute("aria-label", `${t.nombre}, ${t.licencia}`);
    b.lastElementChild?.classList.add("av-nombre");
    if (alMover) b.classList.add("ea-tarjeta");
    b.prepend(fotoAvatar(t, 56)); b.append(ic("check", 16, "av-marca"));
    b.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const columnas = botones.filter(x => x.offsetTop === botones[0].offsetTop).length;
      const j = pasoEnRejilla(e.key, i, botones.length, columnas);
      if (j === null) return;
      e.preventDefault(); botones[j].focus(); if (alMover) elegir(lista[j]);
    });
    caja.append(b); return b;
  });
  return { el: caja, marcar(clave: string | null) { for (const b of botones) b.setAttribute("aria-pressed", String(b.dataset.clave === clave)); } };
}
