// GES2: the wheel's «Sentarse» sits ON the floor, on every house avatar. No browser and no GPU: the real `createAvatares` (the code the page
// runs) dresses each real VRM with the real clips, frame by frame at 60 fps, and every vertex of the skinned mesh is read as the skeleton moves it
// (tools/medir-poses.ts). Once it has settled:
//   - the lowest vertex of the body is within 1 cm under the ground and 3 cm over it (nothing sunk, nothing floating: the acceptance of GES1);
//   - the lowest vertex the upper legs carry — the thigh and the underside of the buttock, what a seated body rests on — is within 1 cm under
//     the ground and 5 cm over it: the body sits on the floor, it does not hover on its toes (before GES2 the floor sit was the chair clip, which holds
//     the pelvis half a metre up, and only the feet's rule kept the body off the ground);
//   - on the way down nothing goes more than 4 cm under it (measured: 2.6 cm at most).
// A skeleton with no upper-leg bone reads NaN there and fails: say so, never pass.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AVATARES, medirPoses } from "../tools/medir-poses.ts";

for (const avatar of AVATARES) {
  test(`${avatar}: «Sentarse» rests the body on the floor (lowest vertex −1…+3 cm, the seat of the body −1…+5 cm, no more than 4 cm under on the way down)`, async () => {
    const [f] = await medirPoses(avatar, ["sentarse"]);
    assert.ok(f.sigue, `${f.avatar}: the sit is not held at the end`);
    assert.ok(f.final_cm >= -1 && f.final_cm <= 3, `${f.avatar}: the lowest vertex is ${f.final_cm} cm over the floor (allowed −1…+3)`);
    assert.ok(f.asiento_cm >= -1 && f.asiento_cm <= 5, `${f.avatar}: the seat of the body is ${f.asiento_cm} cm over the floor (allowed −1…+5): it hovers or it sinks`);
    assert.ok(f.peor_cm >= -4, `${f.avatar}: it goes ${-f.peor_cm} cm under the floor on the way down (allowed 4)`);
  });
}
