# Security headers of the world's page

`packages/server/src/cabeceras-pagina.ts` is the only source. The engine sends them with every HTML page (`pagina.ts`);
the installer writes the same lines into its Caddyfile (`node cabeceras-pagina.ts <index.html>`). Hashes of inline
scripts are computed from the built `index.html`: change a script and its hash follows. `tools/deploy-check.mjs` checks both.

A new inline script is covered by itself. An inline event handler (`onclick="…"`), `eval` or a script from another
origin is blocked: put it in a module.

## Left open, and why
| What | Why |
|---|---|
| `img-src`, `media-src`, `connect-src`, `frame-src`: any `http(s):` (and `ws(s):`) | a world owner picks addresses of pictures, sound, video, web screens and linked worlds, home networks included |
| `script-src 'wasm-unsafe-eval' blob:` | geometry and texture decoders are WebAssembly; their workers and the microphone worklet come from blobs |
| `style-src 'unsafe-inline'` | the page styles elements from code and the engine injects the loading-screen `<style>` |
| `fullscreen=*` | video players from other origins ask for full screen |
| no microphone / XR / screen rules in `permissions-policy` while embed mode is on | opaque origin: the host's iframe decides |
| no `frame-ancestors` while embed mode is on | the host app may have any scheme or port |

With embed mode off, another site can no longer frame the world page (a web screen of another world showing this one falls back to its card).
Caddy serves the page itself, so it cannot follow embed mode (it does not serve it anyway). The door's and the administration pages have their own headers.
