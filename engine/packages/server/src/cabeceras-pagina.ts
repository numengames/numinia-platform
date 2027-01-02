// cabeceras-pagina: the security headers of the world's page, in ONE place (A05-M10). The engine sends them with every HTML
// page (pagina.ts); where Caddy serves the page itself the installer writes the same ones into the Caddyfile by running
// this file: node cabeceras-pagina.ts <index.html>. The hashes of the inline scripts come from the BUILT file on disk, so
// a changed script gets its new hash by itself. Never hash a page after world text has been written into it.
// What stays open, and why (docs/extender/cabeceras-pagina.md):
//   img/media/connect/frame: a world shows pictures, sound, video and web screens from addresses its owner picks, and
//   links to other worlds (wss://, ws:// on a home network): no list can be known here.
//   script 'wasm-unsafe-eval': the geometry and texture decoders are WebAssembly. blob: the texture decoder's worker and
//   the microphone's audio worklet are made from blobs. style 'unsafe-inline': the page styles elements from code.
//   frame-ancestors with embed mode ON: left out — the host app that frames the world may have any scheme or port.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const TROZOS = /<!--[\s\S]*?-->|<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi;

/** `'sha256-…'` of every inline script of `html`, as a browser computes it (line ends as LF). */
export function hashesDeGuiones(html: string): string[] {
  const salida: string[] = [];
  for (const [, atributos, texto] of html.matchAll(TROZOS)) {
    if (atributos === undefined || /\ssrc\s*=/i.test(atributos)) continue;
    salida.push(`'sha256-${createHash("sha256").update(texto.replace(/\r\n?/g, "\n")).digest("base64")}'`);
  }
  return salida;
}

export function cabecerasPagina(html: string, o: { embed?: boolean } = {}): Record<string, string> {
  return {
    "content-security-policy": [
      "default-src 'self'",
      ["script-src 'self' 'wasm-unsafe-eval' blob:", ...hashesDeGuiones(html)].join(" "),
      "worker-src 'self' blob:",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https: http:",
      "media-src 'self' data: blob: https: http:",
      "font-src 'self' data:",
      "connect-src 'self' data: blob: https: http: wss: ws:",
      "frame-src 'self' https: http:",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      ...(o.embed ? [] : ["frame-ancestors 'self'"]),
    ].join("; "),
    "referrer-policy": "strict-origin-when-cross-origin",
    // fullscreen stays open: the video players inside the world ask for it from their own origin. Embed mode: the page has
    // an opaque origin and «self» may not match it, so the host's iframe alone decides what it hands down.
    "permissions-policy": `${o.embed ? "" : "microphone=(self), display-capture=(self), xr-spatial-tracking=(self), geolocation=(self), fullscreen=*, "}camera=(), payment=(), usb=(), serial=()`,
  };
}

/** The lines the installer puts inside its Caddy `handle` for the page (no proxy can serve the embed mode: never `embed`). */
export function cabecerasCaddy(html: string): string {
  const todas = { ...cabecerasPagina(html), "x-content-type-options": "nosniff" };
  return ["\t\t@pagina path / *.html", ...Object.entries(todas).map(([n, v]) => `\t\theader @pagina ${n} "${v}"`)].join("\n");
}

if (import.meta.main) process.stdout.write(cabecerasCaddy(readFileSync(process.argv[2], "utf8")) + "\n");
