# Galaxy Wars — Art Pipeline

Ships and aliens are **modeled in 3D, then pre-rendered into rotation sprite sheets**. Players see real 3D
lighting and detail, while the phone only draws flat images. That's the cheapest possible GPU work, which
keeps phones cool. Until real art exists, the game uses its procedural vector art automatically.

```
3D model (.glb)  ──►  art/render_sprites.py (Blender)  ──►  client/public/sprites/*.png + manifest.json  ──►  game
```

Read **[STYLE.md](STYLE.md)** first. It's the binding art direction ("Hard Neon").

## 1. Get a model

### Option 0: Free CC0 kits (recommended while this is a hobby project)

- **Quaternius**: https://quaternius.com. Search "Ultimate Spaceships" or "Spaceships Pack". It's CC0
  low-poly, which fits Hard Neon perfectly.
- **Kenney Space Kit**: https://kenney.nl/assets/space-kit (CC0).
- **Poly Pizza**: https://poly.pizza. Search "spaceship" and filter for CC0 or CC-BY. CC-BY needs a
  credit line in the app.

Download the `.glb` (or `.fbx`/`.obj`), put it in `art/models/`, and render with `--restyle`. The kits'
colors get replaced by the Hard Neon palette, so everything matches.


### Option A: Freelance 3D artist (best quality)

Send this brief:

> **Galaxy Wars, top-down sci-fi spaceship for a mobile game (original IP)**
> - **Style:** clean, stylized sci-fi. Readable silhouettes at small size (~60–120 px on screen). Bold
>   shapes, chunky panels, glowing engines. Not photoreal. Avoid thin details that vanish when small.
> - **Deliverable:** one `.glb` per ship. Low/mid poly (3–15k triangles) with PBR textures (1024² is
>   enough).
> - **Orientation:** nose points along **+X**, top faces **+Z**, origin at the center of the ship.
> - **Faction color:** parts that should change color per faction (wing stripes, fins, trim) use a
>   separate material named `ACCENT` and are painted light gray. Engine nozzles use an emissive material
>   named `ENGINE`.
> - **Ships needed** (role → look):
>   - **Sparrow:** small starter scout, an arrowhead.
>   - **Falcon:** balanced fighter with swept wings.
>   - **Phantom:** fast striker with twin forward prongs.
>   - **Warden:** heavy cruiser with side pods.
>   - **Aliens** (organic/biomech, no `ACCENT` needed):
>     - Mite: small spiky orb.
>     - Skarn: crab-like with claws.
>     - Reaver: jagged blade.
>     - Wraith: crescent ghost.
>     - Hydra: three-headed boss.
> - **Must be original designs.** No likeness to ships from existing games, films or franchises.

Budget guide: a few hundred € per ship from mid-level freelancers (ArtStation, Fiverr Pro, Upwork). Order
**one ship first (the Falcon)** and judge it in-game before ordering the rest.

### Option B: AI 3D generation (fast, cheaper, less consistent)

Tools: Meshy, Tripo or Rodin. Generate from a text prompt or a concept image, export `.glb`, then in
Blender:
1. Rotate the model so the nose points along +X.
2. Assign an `ACCENT` material to the stripe and trim faces.
3. Decimate it if it's over ~20k triangles.

Check each tool's license allows commercial use, and that outputs don't resemble existing IP.

## 2. Render sprite sheets

Requires [Blender 4.x](https://www.blender.org/download/), which is free.

```bash
cd galaxy-wars
# ships: 64 rotation frames, 256 px, with faction-color accent mask
blender -b -P art/render_sprites.py -- --model art/models/falcon.glb --name falcon --kind ships
# aliens: 32 frames is enough
blender -b -P art/render_sprites.py -- --model art/models/mite.glb --name mite --kind npcs --frames 32
```

| Option | Default | Meaning |
|---|---|---|
| `--frames` | 64 | Number of rotation steps. More is smoother but a bigger file. |
| `--size` | 256 | Frame size in pixels. Use 384 for the Warden or bosses. |
| `--tilt` | 32 | Camera tilt in degrees. 0 is flat top-down; around 30 looks more 3D. |

This writes `client/public/sprites/<name>.png`, `<name>_accent.png` and updates `manifest.json`. Rebuild
or refresh the client and the new art is live. Ships and NPCs without an entry keep the procedural art,
so you can swap them in one at a time.

**Fine-tuning:** to adjust a ship's on-screen size, change `"scale"` for that entry in `manifest.json`.

**File size:** a 64-frame, 256 px sheet is 2048×2048. Before release, convert the sheets to WebP or
compress them with `pngquant` to keep the app small.

## 3. Animations (next)

These are planned on top of the sheets:
- Pre-rendered explosion flipbooks (render a Blender simulation to a 4×4 sheet).
- Engine flame flicker.
- Hull damage smoke below 30% HP.
- A warp-in/out shader.
- Animated station lights.
