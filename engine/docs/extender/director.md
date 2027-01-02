# Game director (`features/director/`): scenes, narration and summons

What it is: whoever may direct puts a scene (sky, light and fog in one go, optionally an ambient sound, a map picture and
a line of narration), narrates one line to everyone, or summons people to where they stand; each person answers «go» or
«not now». Nobody moves without saying yes. Directing is not a new role: it is the action `dirigir`, which a world's roles
map to the organisation permission «manage rituals». The scene-file side (`escena@1`) is in
[escenas-y-el-director-de-juego.md](escenas-y-el-director-de-juego.md); the staff item that hands directing over is
[baculo.md](baculo.md).

## Verbs
`escena` («poner una escena», a file id of `aventura/escenas/<id>.json` or a house look such as day, night, fog),
`narrar` («narrar», up to 280 bytes, one every 2 s), `convocar` («convocar», up to 120 bytes, one every 5 s),
`acudir` («responder a la convocatoria», `id` + `si`). The first three need the permission to direct.
At most 40 scenes per adventure.

## Events
`puesta` («Escena: {nombre}»), `narracion` (importance 2), `convocatoria` («{de} te convoca: {texto}», with a bell),
`rechazado` (reason). Silent, for the director only: `permiso`, `escenaDisponible`, `respuestas`. Server-only:
`aplicar` (the environment applies the look), `mapa` (the objects feature fills a picture hole), `aviso` (chat answer).

## State
One entry, `actual`: scene id, name, who put it, its ambient bed (`""` = the world's own, `"-"` = silence) and volume.
It is saved, so a restart keeps the scene.

## How a world enables it
Always on; a world only needs scenes. Example, `plantillas/art-gallery/aventura/escenas/1-visita.json`:
```json
{ "schema": "numinia-engine/escena@1", "nombre": "Visit", "preset": "día", "entorno": { "tono": { "exposicion": 1.05 } } }
```
Chat commands `/escena`, `/escenas`, `/narrar`, `/convocar` do the same from the text box.

## Accessible path
Every verb has a spoken name, a chat command and the «Dirigir» panel button. The scene, the narration and the summons
are announced as text (the narration also read aloud); the summons has an answer verb, not only a button.

## Limits
Each scene change is one small event to each director. Applying a scene never moves anyone and never touches the ground.
