# Model textures by device tier (`packages/server/src/texturas-nivel.ts`)

The upload queue keeps, for each `.glb` (and its levels of detail), copies whose pictures are at most 1024 and 512 px on the
longest side. A page on tier B, C or D asks `/a/<sha256>.glb?px=N` (`urlDeNivel`, `render/calidad.ts`); tier A asks as before.
No copy (still queued, nothing bigger than N, or a picture that cannot be shrunk) = the usual file. Only pictures change.
PNG stays PNG, lossless WebP stays lossless, JPEG is re-encoded at quality 90. KTX2 and pictures outside the file are left
as they are; `optimizados/informe.jsonl` says why (`nivelesMotivo`). The manifest lists each copy's bytes and sha256.
