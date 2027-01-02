// Label placement only. The block on the real screen never moves to make room for a neighbour's label.
export type FichaPlano = { boton: HTMLElement; caja: DOMRect };

/** Keep the selected handle under the pointer. Other labels take the nearest free space next to a placed edge. */
export function colocarFichas(plano: HTMLElement, fichas: FichaPlano[], paneles?: HTMLElement[]): void {
  const ancho = plano.clientWidth, alto = plano.clientHeight, margen = 6;
  if (!ancho || !alto) return;
  const medidas = fichas.map(({ boton, caja }) => ({ boton, caja, w: boton.offsetWidth, h: boton.offsetHeight }));
  const reservadas = paneles ? [...paneles.map((p) => p.getBoundingClientRect()), ...fichas.map((f) => f.caja)] : [];
  const ocupadas = reservadas.map((r) => ({ x: Math.floor(r.left), y: Math.floor(r.top), w: Math.ceil(r.width), h: Math.ceil(r.height) }));
  const inicio = ocupadas.length;
  for (const { w, h, caja } of medidas) {
    // The full-size editor needs the handles free: put the labels outside the blocks.
    const x0 = paneles ? caja.left : (caja.left + caja.width / 2) * ancho / innerWidth - w / 2;
    const y0 = paneles ? (caja.top >= h + margen * 2 ? caja.top - h - margen : caja.bottom + margen)
      : (caja.top + caja.height / 2) * alto / innerHeight - h / 2;
    const limiteX = ancho - w - margen, limiteY = alto - h - margen;
    const px = Math.max(margen, Math.min(limiteX, Math.round(x0)));
    const py = Math.max(margen, Math.min(limiteY, Math.round(y0)));
    const libre = (x: number, y: number) => !ocupadas.some((r) => x < r.x + r.w + margen && x + w + margen > r.x && y < r.y + r.h + margen && y + h + margen > r.y);
    if (libre(px, py)) { ocupadas.push({ x: px, y: py, w, h }); continue; }
    const xs = [px, margen, limiteX], ys = [py, margen, limiteY];
    for (const r of ocupadas) { xs.push(r.x - w - margen, r.x + r.w + margen); ys.push(r.y - h - margen, r.y + r.h + margen); }
    let mejor = Infinity, punto = { x: px, y: py, w, h };
    for (const x of xs) for (const y of ys) {
      const distancia = (px - x) ** 2 + (py - y) ** 2;
      if (distancia >= mejor || x < margen || y < margen || x > limiteX || y > limiteY) continue;
      if (!libre(x, y)) continue;
      mejor = distancia; punto = { x, y, w, h };
    }
    ocupadas.push(punto);
  }
  medidas.forEach(({ boton }, i) => { boton.style.left = `${ocupadas[inicio + i].x}px`; boton.style.top = `${ocupadas[inicio + i].y}px`; });
}
