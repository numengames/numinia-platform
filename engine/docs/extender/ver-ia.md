# `ver`: a picture of what an AI has around it

The MCP tool `ver {radio?}` answers a text block and a 512×512 PNG: the world seen from above, centred on the AI's body, north fixed
(right = +x, down = +z). Black arrow = the AI and where it faces; green squares = placed objects (1…), orange diamonds = world things
(101…), blue discs = people (201…). Grid labelled with world coordinates, scale bar. Drawn on the CPU with `node:zlib`.

- **What it can show:** only the data `mirar` returns to that AI (`packages/agent/src/ver-mcp.ts`, `verPlano`). Never read world state
  for the drawing: to show something new, put it in `mirar` first. Looking at the map does not change what `mirar {cambios: true}` tells.
- **Names** are untrusted text: they go only in the legend, inside `<material>`. The image carries numbers.
- **Limits:** `VER_MIN_MS`, `VER_PNG_MAX_BYTES` (rows `ver_*` of `limits.json`). Same scene, same bytes.
- **Accessible path:** the text block says everything the picture shows.
- **Where it runs:** the Node bridge (`tools/mcp-mundo.ts`, `numinia-mundo`). The neutral bundle for Workers does not carry it.
- **Another tool with a picture:** give it `conImagen` (`mcp.ts`), which answers `{texto, png}` (base64).
