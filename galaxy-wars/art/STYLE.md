# Galaxy Wars — Art Style: "Hard Neon"

**One sentence:** faceted low-poly war machines in dark gunmetal, each lit by a single burning faction
color, flying through deep indigo space washed with painterly nebulae.

Every asset (free kit, AI-generated or commissioned) must follow these rules. The renderer's `--restyle`
flag enforces the palette automatically.

## Why this style

- **Cheap to fill with content.** Low-poly is what free CC0 kits (Kenney, Quaternius) and AI 3D
  generators produce most reliably. A hobby budget can still ship a consistent game.
- **Readable on a phone.** Flat faceted shading and one neon accent color stay clear at 60 px.
  Photoreal detail turns to mush at that size.
- **Timeless and easy to upgrade.** Later, a paid artist makes *better* Hard Neon ships, not a different
  game.
- **It fits what's already built:** the dark UI, the neon HUD and the glowing faction colors.

## Rules

### 1. Shape

- **Faceted low-poly.** Visible flat facets with no smooth subdivision. Use 1–8k triangles for ships and
  up to 20k for bosses.
- **Silhouette first.** One dominant shape plus 2–3 secondary shapes (wings, fins, pods). It must be
  recognizable as a solid black shape at 64 px.
- **Exaggerate proportions:** oversized engines, swept wings, chunky armor. No thin antennas or greebles
  that vanish when small.
- **Ships are angular and military.** Aliens are organic: curved, asymmetric, with spikes, shells and
  tendrils. They are still faceted.

### 2. Color: the palette is fixed

| Role | Material name | Color | Notes |
|---|---|---|---|
| Hull | anything else | `#3A4252` → `#6B778C` | Dark-to-mid gunmetal. Restyle picks a shade per part from the original brightness. |
| Panel / trim | `PANEL*` | `#9AA6BA` | The light metal, used sparingly. |
| **Faction accent** | `ACCENT*` | painted `#D0D0D0`, tinted in-game | Solari `#FFC94A`, Vex `#FF4FA3`, Nova `#4FF0FF`. **Max ~15% of the visible surface.** |
| Engine / lights | `ENGINE*` | emissive `#EFFFFF` | White-hot. The game adds faction-colored glow on top. |
| Cockpit / glass | `GLASS*` | `#59D6FF` → `#0B2A4A` | One per ship, small. |
| Alien body | anything else (NPCs) | dark tint of the alien's color | Mite green, Skarn orange, Reaver crimson, Wraith violet, Hydra magenta. |
| Alien glow | `GLOW*` | emissive alien color | Veins, eyes, cores. |

**Never use** pure black or pure white surfaces, brown, camouflage, rust, or realistic textures and
photos. Rainbow schemes are also out: one accent color per object.

### 3. Light (fixed in the renderer, don't fight it)

- Warm key light from the upper left, a cool blue rim light from behind, a soft fill.
- The camera is tilted 32° and orthographic. Every ship is rendered with the same light, so they belong
  together.

### 4. World and effects

- **Space:** deep indigo `#02030A` → `#0C1240`, with 2–3 star layers.
- **Nebulae:** each sector has 2 complementary hues, soft and painterly, no hard edges.
- **Effects are additive light:** glows, beams, rings and sparks. Lasers have a white core with a colored
  halo. Explosions go white → yellow → orange → smoke.
- **Stations:** big rings with segmented faction-color light strips that slowly rotate.

### 5. UI

- Dark glass panels `rgba(10,18,38,.86)`, thin cool-blue borders, neon highlights.
- **Fonts:** Orbitron for titles, Rajdhani for everything else.
- **Accent colors:** credits gold `#FFD34A`, aether violet `#C06BFF`, hull green `#3CFF7A`, shield blue
  `#4AA8FF`.

## Do / Don't

| ✅ Do | ❌ Don't |
|---|---|
| Bold, simple, faceted shapes | Photoreal textures, smooth glossy plastic |
| One faction accent per ship | Several bright colors fighting each other |
| Glowing engines and cores | Dark, unlit engines |
| Original designs | Anything resembling ships from existing games or films |

## AI prompt template (Meshy / Tripo / Rodin, text-to-3D)

> low poly faceted spaceship, top-down game asset, **[role: small arrowhead scout / swept-wing fighter /
> heavy cruiser with side pods]**, dark gunmetal hull, flat shading, chunky armor plates, large glowing
> engines at the back, small blue cockpit, light gray stripe panels on wings, clean silhouette, no
> texture noise, game-ready, symmetrical

For aliens:

> low poly faceted alien creature-ship, organic **[spiky orb / crab with claws / jagged blade / crescent
> ghost / three-headed serpent]**, dark **[green/orange/crimson/violet/magenta]** carapace, glowing veins
> and eyes, flat shading, clean silhouette, game asset

Then in Blender: point the nose along **+X**, name the stripe material `ACCENT` and the engine material
`ENGINE`, and render with `--restyle`.
