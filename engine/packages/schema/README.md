# schema

One description per component/message: defaults, validation with error paths, bits per field.

- **Also here:** two readers the server and the page both use: `vrm.ts` (`infoVrm`, `revisarAvatar`: what a VRM file says and whether it may be used) and `mapa-lector.ts` (`leerMapa`: a world's map data). Also `f1.ts`: one decimal, as distances are told in words.

- **Does not:** Storage or networking; validation never throws, it returns `Result`.
- **Depends on:** core (rule: `tools/layers.json`)
- **Tested by:** `test/engine.test.ts`
- **Main API:** `defineSchema`, `defaults`, `validate`, `fieldBits`, `schemaBits`
