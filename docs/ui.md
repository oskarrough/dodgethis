# UI

Home and the campaign set the example for every screen in Ekko. See [Look](look.md#ui-skin) for the paper, ink and light.

## Oskar's rules

1. Avoid labels or explanation text that wasn't explicitly asked for.
2. Be consistent. If you're designing a control, look for similar controls.
3. Be consistent in style, layout and general experience.
4. To be consistent, reuse components/view code when you can.
5. Keep things together that belong together.
6. Avoid language as much as possible. Most of our worldwide audience are not native English speakers.
7. Show, don't tell.
8. Give instant (sub 50ms) response to user interactions. If you can't do the thing that fast, present an indicator that their request has been received.

## What a screen says

Give the player one primary action. On [Home](../src/home/index.js), Play opens the World and has focus when you arrive. Once you have a saved game, Continue takes its place, with the sign and name of your game underneath. Levels are reached from inside the World, never from a row of numbers.

Make the same choice easy by touch, pointer, keyboard and pad. Give each control a visible focus mark and a generous hit area that stops short of its neighbour.

Back undoes one thing at a time. Escape cancels a drag or closes a panel before it takes you away. The press that pauses a fight must never also leave the court.

## Buttons

In the campaign, Play, Resume, Retry and Play again stand centred under the title in cream lettering, with no arrow (`.hud-text`). In the menus of the other games Play and Resume wear the same lettering behind a gold arrow (`.court-action`), and result actions drop the arrow. Say Retry for another attempt at something you failed, and Play again for another full match or a level or run you already cleared. Next round, Replay round and Back to lobby stay as they are; call the same action by the same name everywhere. On paper, print the other choices in navy and brush a wash under the selection (`.ink-action`). The brush is `--action-wash`, and it is the only sign of a chosen item in a menu, in the game and in Studio alike: never an underline, a filled tab or a drawing of your own. A menu keeps its place when you choose in it. The ability keys and the corner tools share one cut-paper tile. The ink edge stays put while the cooldown sweeps across the face. The [guide](../studio/interface/index.html) shows the same controls the player gets, with no second set of styles to choose from.

Show a shortcut in a small [keycap](../src/core/keycap.js) beside the label. Never pick out a letter in the word.

## Time machine

Group controls by what they act on. Preview belongs with the recording. Resume belongs over the paused court, because it returns you to the instant you paused, wherever the needle happens to be.

Give the [instrument](../src/modes/campaign/replay/scrubber.js) room where the hand needs precision. A wider screen buys more space between events. On a phone the graph can take a row of its own rather than shrink the keys. Dock it to the bottom edge as one plain casing, its keys in a single bank under the clock, and keep every key the same size whatever it says, so nothing shifts when the preview runs or the return arrow appears.

## Cards and readouts

Print both scores on a strip of torn paper (`--score-paper`). In Dodgeball a filled dot marks a round won, and the short strokes under each name show who is still standing. In the MOBA, the clock sits on a wash between the two scores and the objective hangs beneath it.

A [HUD card](../src/modes/moba/tooltip.js) opens beside its source and answers one question. The clock's card tells you when the next wave comes. It never prints the clock. A creature on the court needs neither a hover card nor a second nameplate.

Lead with a plain sentence carrying the numbers that matter. Give any remaining stat a label. A dotted underline marks a term you can hover, focus or tap for its [definition](../src/modes/moba/glossary.js).

Keep values in one column and labels dark enough to read on the way down. Reserve space for changing digits so the clock stands still as it ticks. Let long names wrap rather than shrink or disappear. The same table must read from phone width to 2560 px.

## Type

A bare `h1` is already a title, with its face, size and spacing. Change its size only where the title is the picture itself, as on Home, the MOBA result and the name in the sky. Words lettered over the scene go in `.hud-text`: an `h1` for what stands, a `button` for what to do next and a `p` for a quiet line of facts. The screen that shows them only says where they stand.

Use sentence case and let size and weight do the work. Choose a Redaction role, not a cut: title, subtitle, action, body, key or number. The roles and shared shapes live in [the page styles](../index.html). Use the same [fonts on canvas](../src/core/fonts.js) and the same [keycaps](../src/core/keycap.js) throughout.
