# Writing on a plane reads right from both sides (`packages/render/src/dorso.ts`)

A sign, a picture or a screen's card in the world is a flat plane with a texture. Two ways it used to go wrong:

- `side: DoubleSide`: from behind the GPU draws the same texture through the plane, **mirrored** (the writing reads backwards).
- `FrontSide`: from behind the plane is gone.

`conDorso(mesh, separacion = 0)` fixes both in one place: the plane becomes `FrontSide` and gets ONE child mesh that shares
its geometry and material, turned half a turn about the plane's vertical axis. Seen from behind, you see the child's front
face: the texture the right way round. At any angle only one of the two faces is drawn (the other is culled), so there is no
overlap and no shader; cost = one extra draw call per sign.

- `separacion` (metres): how far behind the front the back is drawn. 0 for a free-standing plane; the board's thickness when
  the plane is stuck on a board's front (otherwise the board hides the back).
- Only for planes centred on their own origin (`PlaneGeometry` as it comes). A plane whose geometry was translated would
  turn about the wrong point.
- Do NOT use it on sprites or plates that turn to face the camera: they are always seen from the front.
- A material swapped later (a video's live stream sets `material.map`) works: the child shares the same material object.
  A material that is *replaced* on the front mesh does not reach the child: change `map`/properties, not the object.

Where it is applied today: pictures and videos of the world (`medios.ts` `plano`, what a «sign» of a world is), the card of a
web screen (`web.ts`), the hall panels of the ancestors (`ancestros.ts`), the «Pesca» board (`pesca.ts`, behind the board)
and the scoreboard over a darts board in the plaza (`dardos-duelo-plaza-3d.ts`).

Tests: `test/dorso.test.ts` (real rays: the texture's U runs left to right from either side); browser leg
`tools/e2e-piernas/cartel-dorso.mjs` (a picture red on the left, blue on the right, photographed from the front and from behind).
