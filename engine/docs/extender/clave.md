# clave — a question with a written answer

Generic piece (`features/clave/`, base). The person types; the server compares with salted hashes kept in the world. Never in clear in files, `state`, cards or messages.

## Turn it on
`entorno/claves.json`:
`{ "schema": "numinia-engine/claves@1", "claves": [{ "id": "guide", "pregunta": { "es": "…", "en": "…" }, "hash": ["s1$2000$<salt>$<hash>"] }] }`
Make the hashes with `node tools/clave-hash.mjs --id guide --es "…" --en "…" --respuestas answers.txt --en-fichero entorno/claves.json` (one accepted answer per line, any number up to 16). A clear answer in `hash` is refused with the fix. No file = nothing is asked.
Hashes in a zip are anti-snooping, not strong security (few accepted words can be guessed offline).

## Check
Accents, case, spaces, punctuation and emoji are ignored (`normalizar.ts`). A wrong try never reveals the solution or its length. 5 wrong in a row → 10 s wait for that person (memory only). Questions es + en; accepted answers may be in both.

## Two doors
- Dialogue option (pnj@1): `{ "texto": "…", "responde": "<id>", "accion": …, "ir": "<node>", "ir_fallo": "<node>" }`. Right → its action and `ir`; wrong → `ir_fallo`.
- Lock method `palabra`: `poner { metodo: "palabra", clave: "<id>" }`; a right answer opens it for everyone (`abierta`).

## Cable
A right answer emits server-only `senal` (`clave-<id>`, `quien`), listed in `FUENTES_SENAL`; triggers hear it.

## Typing (page, VR)
`apps/plaza/clave-logica.ts`: flat → text box; immersive with `XRSession.isSystemKeyboardSupported` → system keyboard on the same box; else the in-world keyboard (`packages/render/src/menu-teclado.ts`, drawn by the VR panel as `ContenidoTeclado`). No multiple-choice fallback. Dictation: a later piece. Typed text is untrusted: never put it in an agent's instructions (STD-050).

## Not wired yet
The page opens the text box or the system keyboard (`apps/plaza/main.ts`); xr-menu.ts still has to hand `clavePagina.vistaVR()` to the VR panel as `ContenidoTeclado`, and the in-world keyboard is untested in a headset.
