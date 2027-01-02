// leer-mundo: how the bridge reads a page of the world it connects to (/status, /leeme-ia). The bridge runs on the machine of
// whoever brings the AI and the world may belong to a stranger, so the answer never leads the bridge anywhere else: a redirect is
// followed only inside the world's own origin, and at most LECTURA_MAX bytes are read (the rest is cancelled, never kept).
// NO `node:` here (the bundle runs in a Worker).
export const LECTURA_MAX = 64 * 1024;
const SALTOS_MAX = 3; // redirects inside the same origin

/** The first LECTURA_MAX bytes of an answer as text; what comes after is cancelled without being read. */
export async function textoHasta(r: Response, max = LECTURA_MAX): Promise<string> {
  if (!r.body) return "";
  const lector = r.body.getReader(), dec = new TextDecoder();
  let quedan = max, texto = "";
  while (quedan > 0) {
    const { done, value } = await lector.read();
    if (done) return texto + dec.decode();
    texto += dec.decode(value.subarray(0, quedan), { stream: true });
    quedan -= value.length;
  }
  void lector.cancel().catch(() => {}); // cut: a character split by the cut is dropped
  return texto;
}

/** GET `ruta` of the world at `url` (ws/wss). A redirect to another origin is not followed: it comes back as its 3xx, with no text. */
export async function leerDelMundo(url: string, ruta: string, ms: number): Promise<{ status: number; texto: string }> {
  let u = new URL(url); u.protocol = u.protocol === "wss:" ? "https:" : "http:"; u.pathname = ruta; u.search = "";
  const signal = AbortSignal.timeout(ms);
  for (let salto = 0; ; salto++) {
    const r = await fetch(u, { redirect: "manual", signal });
    const a = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
    if (a === null) return { status: r.status, texto: await textoHasta(r) };
    void r.body?.cancel().catch(() => {});
    const otra = new URL(a, u);
    if (otra.origin !== u.origin || salto >= SALTOS_MAX) return { status: r.status, texto: "" };
    u = otra;
  }
}
