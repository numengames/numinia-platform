# Flowing data and electricity on a material

Mark a material of a model (`.glb` thing or `.vrm` avatar) with a custom property `flujo`; in Blender: Material → Custom
Properties, and export with «Custom Properties» on. Only that material changes; nothing travels on the wire or in the world files.

```json
"materials": [{ "name": "cable", "extras": { "flujo": { "tipo": "electricidad", "color": "#b8a0ff" } } }]
```

`"flujo": "datos"` is enough. Fields (the object, or its JSON text):

| Field | Values | Default |
|---|---|---|
| `tipo` | `datos` (packets in lanes), `electricidad` (thin jagged arcs) | required |
| `color` | `#rrggbb` | cyan / violet |
| `intensidad` | 0 … 2; zero keeps the original material and does not use a slot | 1 |
| `velocidad` | 0 … 4 m/s (capped so a point pulses at most 2 times a second) | 0.6 |
| `paso` | 0.1 … 4 m between pulses | 1 |
| `eje` | `x`, `y`, `z`: local mesh axis | `y` |
| `sentido` | `1` along the axis, `-1` against it; the same pulse limit applies both ways | `1` |
| `pausa` | `true` draws a still pattern at the chosen brightness without a clock input | `false` |

For example, `{"tipo":"datos","eje":"x","sentido":-1,"intensidad":0.4,"pausa":false}` moves towards negative X on either a surface or a garment. These settings are read at model load, not polled each frame. Each view supplies its own tier and reduced-motion preference for both objects and avatars.

Metres are mesh units before the thing's scale (a thing scaled ×2 has pulses 2 m apart); a quantised mesh has its own units,
so set `paso` by eye there. Lit materials only (standard, physical, Lambert, Phong; avatars always qualify). The pattern is
emission: it does not light the surroundings.

**Loading:** `packages/render/src/flujo.ts` is fetched with the first marked model; other worlds only run the check.

**Degradation and limits**

| Tier | Flowing materials per model file | Motion |
|---|---|---|
| A (desktop) | 8 | animated, finer arcs |
| B (headset) | 4 | animated |
| C (phone) | 4 | animated |
| D (old phone) | 2 | still pattern |

«Reduce motion» and tier D freeze the last rendered phase; motion resumes there without catching up. The slot cap and arc detail are selected at load time. Over the cap, or after a failed download the plain material is drawn. A thing dressed in a fabric
(`tela`) keeps flowing over the fabric: one extra material per flowing material and fabric, freed with either; the shared fabric
material is not changed, and that mesh is drawn on its own. On a grouped mesh with a flow, the fabric keeps the original
draw groups so the pattern cannot spread to plain faces. A zero-speed pattern needs no clock. Far copies baked to flat colours lose the pattern. It asks for no redraw:
it moves at the frame rate the page already draws at. The cap is per file, not per scene; GPU cost is not measured.
