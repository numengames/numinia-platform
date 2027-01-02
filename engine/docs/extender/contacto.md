# Contact shadows (0.135)

Every person and every placed model gets a soft dark patch where it touches the floor. Worlds change nothing: there is no key, no file and no
format for it. Rules: `packages/render/src/contacto-politica.ts` (pure). Scene: `packages/render/src/contacto.ts`.

- **Cost:** one instanced quad for all of them: one draw call, no texture, no extra pass, no shadow map.
- **With the live shadow map** (tier A by default): the patch only, to fill the gap under the feet. **Without it** (B, C, D): also a soft
  projection away from the light, as long as the light is low, 2.4 m at most.
- **At rest:** it never asks for a frame. A frame drawn for another reason uploads nothing if nothing moved.
- **Size:** the lowest slice of the model as drawn, measured once per model and scale. Breathing does not measure again.
- **No patch for:** anything wider than 4 m at its base, thinner than 8 cm, transparent, or more than 1.5 m over the floor; pictures, videos and
  sounds; things carried in a hand; a mesh with `userData.sinSombra`; a world that draws no floor there.
- **Caps** (`limits.json` `contact_shadows_max`): A 128 patches to 40 m, B and C 64 to 25 m, D 32 to 15 m. Near things go first.
- **Checks:** `view.contacto.estado()` → `{ manchas, escrituras }`; `test/contacto.test.ts`.

Known limits: the patch is a rounded rectangle, not the outline of the model; a thing standing on another thing without a solid box leaves its
patch on the floor below; GPU time on a phone or a headset has not been measured.
