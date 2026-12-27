# Look

Home and the campaign set the direction for all of Ekko. Judge a new screen against the light on the vase, the view through a courtyard arch and the marks on the paused court. [UI](ui.md) covers what the player can do and how they know it.

## Direction

A court can change from sandstone at dawn to a garden by moonlight. What holds the world together is the drawing: broad planes of painted colour, a little grain, one strong light and a great deal of sky. Use one navy ink, never black. Give a figure a heavier line than the wall behind it. Let light describe the turn of a glazed surface.

## Front end and match

On Home, a ball has just broken a celadon vase. The curve of the glaze, the shadow under the vase and a few bright edges of exposed clay tell you where every piece belongs. Look for that much information in as few marks.

A [courtyard](../src/modes/campaign/courts/courtyard.js) can be small enough to cross in a few strides and still belong to a monumental [city](../src/modes/campaign/courts/high-city.js). Build the clay wall as the foot of a building. Carry a gallery along its far side and let a tree stand on a landing. The little landing gives the measure of the great wall above it. Cut the arch right through so a distant belfry stands clear against the sky as you turn.

## Ground and maps

Keep the throwing lane clear. Give the floor soft joints in a darker shade of the stone, never ink. Spend the detail on the walls and let the distance lose colour and contrast in haze. Break a reflection with ripples before it can pass for a second fighter.

Check the view in grayscale at the camera the player uses. By day, a bright court stands over a cliff face at least 30% darker, with pale cloud below. By night, the court is a step lighter than its surround and the figures stand out against it. Either way, you must see at a glance where you can pass, where cover ends and where you can fall.

## Units

Give each creature a stance and one prop you can recognise in silhouette. From above you see the spread of Kappa's glove. At eye level you see a [heron](../src/modes/campaign/creatures/heron.js) draw its neck in before the bill strikes. Small eyes under a brow, a hard angle and wear on the edges give even a round creature weight.

Keep the strongest red and blue for the two sides, gold for the Ball and its ammo. A blue night can lean violet. A waterfall can be white in lilac shade. A [hero](heroes.md) keeps the same coat on either side. Give team colour to the foot disc and at most one small accent. If the side is hard to read, widen the disc, not the sash. A cream ring edged in ink marks you among your allies.

## Structures

A tower and a keep must be as easy to tell apart from above as from the ground. A round crown with a point and a faceted diamond do the job before the banners come into view. Where a wall hides a fighter, keep the silhouette visible in ink and the warning on the ground legible.

## Ability VFX, hits and deaths

Give an enemy attack at least 0.3 seconds of visible warning. The mark on the ground shows exactly what the blow will hit and outshines everything on that patch of floor. Distinguish your own cream fill and ink edge from the enemy's red outline even in a crowded fight.

A hit can flare at the instant it lands. The danger mark ends with the danger. A falling figure can finish its tumble, but no flourish may delay a throw or hold up the next input. See the [build rules](build-rules.md).

## UI skin

Think of a Japanese game manual of the 1990s laid out on a Swiss grid. Give Redaction room to breathe, with flush-left captions, large index numerals and an occasional firm rule. The eye should find its way by the alignment alone. Keep the wash behind the letters on a painted card and the ground smooth under a [readout](ui.md#cards-and-readouts).

A raised edge and an offset shadow promise a press. A level number can answer with a lift and a note instead. Keep a clock or a score at rest.

When play stops, leave the court in full colour. A player studying a throw needs the very light and shade they saw when it left the hand. Lay cream paper and navy marks over the scene, with clear air around the action. See [Time machine](ui.md#time-machine).

## Budget

Hold 60 fps on a midrange laptop in a crowded fight at 2560 × 1440. Cap the pixel ratio at 1.5. If the 95th percentile frame time exceeds 16.7 ms, lower the ratio to 1, then drop unit halftone, minion props and ambient effects in that order. Never sacrifice warnings or input response.

## References

Start with the [reference shelf](world.md#reference-shelf). Compare the depth of [floating pillars](../studio/reviews/vibes/oskar/floating-pillars-ref.webp) with the day and night studies in the [gallery](../studio/reviews/vibes/index.html) and their [prompts](../studio/reviews/vibes/prompts.json). Take the light and framing, not the ornament. Oskar's [Are.na board](https://www.are.na/don-leche/video-games-anhjn10fbwq) collects game references. `bun run refs` shows his private pictures, which stay out of the repo.

## Concept art

Use the [art skill](../.agents/skills/art/SKILL.md) for every image. [The prompt builder](../scripts/art-prompt.js) takes this block whole and adds the [world's keywords](world.md#keywords) and avoid list:

> Moebius ink line and big empty sky, Warhammer heft and wear, 90s Japanese PlayStation swagger: cute with an edge, never plush. Heroes are stylised low-poly primitives as built in the game, read from above by silhouette and one prop, each with a hard angle (horn, beak, blade, hooked claw), small eyes under a brow, worn hide, stone, cloth or enamel; no big glossy eyes, blush, rosy cheeks, chibi faces or mobile-card-game rendering. One navy ink, never black. Muted peach, sage, pale stone and violet; saturated colour only on team red and blue and Ball gold. Big shapes, little noise, one warm light, haze falling off with depth.

For a concept frame, use a real match screenshot as image 1. Keep the camera, layout, HUD, silhouettes and warnings intact. Name what to take from each reference and what may change. Judge the crowded fight as well as the establishing shot.

Keep the exact prompt and a list of references in submission order beside the image. A concept is a target for Oskar's review, not a shipping asset. Painted scenery may ship after review. Gameplay silhouettes, hit shapes and team marks stay exact in code.
