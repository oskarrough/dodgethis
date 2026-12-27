---
name: map
description: 'Make a new map for dodgethis or improve how one looks: its target frame, light, stone, rim, sky, floor and decals, checked fast against the target. Use whenever a task says new map, polish a map, make it look like the references, or dress a court.'
---

# Map

A map is a folder in `src/modes/moba/maps/<id>/` (docs/extending.md): `<id>.js` (the manifest), `<id>-layout.js` (walls, pillars, spawns: colliders, so they are gameplay), `<id>-tune.js` (every number and colour) and `<id>-view.js` (what is drawn). Run `bun run collect-mods` after you add the folder. Read docs/look.md (Direction, Ground and maps) and docs/world.md before you choose a colour.

## The loop

0. **New map bootstrap.** Create the manifest, independent tune and layout, and a plain ground view first. Copy the nearest layout, not its biome. Run `bun run collect-mods`, `jj status` (snapshot new files), `bun run check`, and `bun test tests/map-smoke.test.js --test-name-pattern <id>` before painting. A smaller layout does not shrink heroes or tower/fort colliders: preserve navigable lane widths around those circles. Salinas needed 7.5 m lanes after shortening Flagfall to 80%.
1. **Target.** One paintover of a real screenshot (`bun run shot <map> --spots start`) in the ink direction, through the art skill's target-frame recipe. Two takes; pick one and go. Oskar steers later; "go" means no pick is needed. Keep it in `studio/reviews/art/<map>-targets/`.
2. **Build, step by step:** light and haze, then stone (walls, pillars, plinths), then the rim, then the sky and far scenery, then the floor and decals. One fast check after each step; a judge may explicitly allow paired steps.
3. **Fast check.** `bun run shot <map> --compare studio/reviews/art/<map>-targets/<take>.webp --gray`, about 10 seconds. Look once: does it read like the target, is the court the lightest plate in grey, do telegraphs stay loudest, triangles under 300k, no browser errors. Fix what is clearly wrong and move on; a later polish round is cheaper than perfect now. At most three tries per step.
4. **Handoff or push, as briefed.** `bun run check` and `bun run test` green. If the brief asks for push-ready work or a judge owns the commit, leave your files uncommitted and report them; otherwise commit your files with a user-facing message and push. Generated registries from collect-mods belong with the new map.

## New-map details

- Read the hook call site before implementing it. `kerbs` receives `{ boxes, m, print, material, layout }`, not a height; derive height from the map tune and layout scale.
- After adding a source file, `jj status` snapshots it before the leftovers check: that check reads tracked files and can otherwise report a real new reader as missing.
- A visible sun needs placement at the shipped match camera, in the void it actually sees. Project the centre to check it. An opaque sun must write depth so the later cloud plane cannot paint over it.
- A pale mapped tile can vanish: `floor.vary` controls its remapped contrast, not only random variation. Check joints at match distance before repainting the asset.
- Shared kit extensions must be opt-in. Re-run start shots on Altamesa, Flagfall and Overthrow after a shared change.

## The kit: reuse it before writing geometry

- `carve.js`: carved flower blocks and panels, chipped blocks, carved walls and pillars, broken columns, ruin stairs and arches, bones, dead trees, lichen. Plain functions returning geometry, seeded.
- `rim-dress.js`: dresses the outside of the rim from the tune's `rim` block (ruins, trees, bones, lichen, or grass-capped pillars).
- View hooks: `cover`, `kerbs` and `pillars` (map.js) and `corePlinth` (lane-view.js) swap in carved versions inside the same colliders. `scenery` (isle.js) gets the rim outline, the cliff rings and a seeded random.
- `glows(mesh, color)` (core/stylepass.js) for light sources: crystals, bell throats, lit windows, the moon. Never the court, never a team hue on scenery.
- `floor-print.js` prints the court from a drawn tile, `floor-decals.js` scatters a decal sheet over it, and `map-art.js` lays painted inlays, such as Gnomon's sundial.
- Live light: sun direction, tints, haze and shadows follow the Tuner (backtick in a match), so expose numbers as tune values bound through `restyle.js`, never baked constants.
- A moving sun must leave more than 80 ms between `restyle()` calls: `bindShadowLight` debounces its redraw, so per-frame changes postpone the shadows until the sun stops; Altamesa samples at 8 Hz from simulation ticks.

## The tune blocks every map has

`palette` and `light` (dir, sun, shade, bandMix, shadow, shadowStrength, shadowLength), `haze`, `clouds`, `spires` or `sky`, `rim`, `floor`, `decals`, `look`, and the named exports `shots` (spots for the shot script: `{ name: [x, z] }`) and optionally `photos`. A map's own values never change another map's: shared defaults live in `tune.overthrowTerrain`, so override and don't edit them.

## Decals

The art skill paints a 4×4 sheet on magenta; `bun run decal-sheet <in.png> public/art/<map>-decals.webp` keys it. In the tune, `decals: { image, grid: 4, count, size, strength, mute, seed, clear, skip }`. Skip any cell that reads as a telegraph: rings of dots, arrows, footprint tracks.

## The judge's checklist: mistakes we made more than once

- Haze swallows the cliff. Keep a clear cliff band under the rim, at least 30% darker than the court; mist starts well below and past it.
- Far scenery too big, too near, too dark. Far things are small, many, hazed and lower than the rim.
- Waterfalls as thin white pinstripes. Broad soft curtains, a bright lip and a mist puff at the foot.
- Moss as grey cobble piles. Fewer, bigger, rounder lobes in a fresh green, hugging edges.
- Lichen stuck in the middle of slabs like stickers. Put it at edges and corners.
- Stripes that flicker as you turn in the World: check both the tread and the outside face. Stop the drawn post beneath its cap and use `seatKerbs` for flush rims. A buried kerb shares the slab’s vertical face, and two full-length runs share a corner. Leave the walking and shot boxes intact.
- Pale on pale: court, walls and plinth in one value. Walls a step darker, tops lit, court lightest.
- Repeating patterns: the same moss on every block. Randomize and skip most.
- Decals or inlays that read as telegraphs or outshine a red ring.
- A triangle blowout from hidden detail (Flagfall's kerb was 195k, Altamesa's rim moss 92k). Cut what the match camera can't see.
- Fog of war or another overlay greying the surround. If the surround looks washed out, check overlays before retuning the haze.
- A second light that's only a tint of the first. A new time of day changes sun angle, shadow length, the shade band and the sky; check it with `--light` and `--compare` against its own target.
- Scenery near team red, blue or Ball gold (brine pans, flowers, glows). Pull it toward coral, apricot, sage or cream.

## Seeing it

Use `bun run shot` (`--help` lists every flag), never a hand-written browser script; it exits non-zero with a `✗` line on any page error. `--at x,z` looks anywhere and `--crop x,y,w,h` keeps a detail. `--tune path=value` tries a value without editing the tune, and `--eval file.js` stages anything else in the page first. `--save before`, then after your change `--vs before`, gives a colour and grayscale pair. `bun run heat <map>` shows where bots stand, fight and die.

## Working with other agents

Own a map folder; ask before you touch a shared file (the kit, floor files, stylepass.js, lane-view.js). Reply to whoever briefed you after each step with the shot path, so they can steer early.
