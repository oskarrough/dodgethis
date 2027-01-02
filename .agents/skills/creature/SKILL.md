---
name: creature
description: Make a campaign creature, or change how one looks, moves, attacks, turns or rests, so that it reads and feels alive. Use whenever a task touches a file in src/modes/campaign/creatures/ or src/core/creatures/, adds an enemy or an inhabitant, says a creature is stiff, or bun run check complains about how one moves.
---

# Creature

"The character" in [game-design.md](../../../game-design.md) says what a creature should make you feel. This is how to get there, and it holds for the old ones as much as the new. The Heron is our measure.

1. **Let it inherit its weight.** The rules may turn a creature in a single step. Nobody should see that. Wrap its step in `stood` and `settle`, and draw it at `facing(it)` ([weight.js](../../../src/modes/campaign/creatures/weight.js)). It then comes round on a spring, and its lean and its stops are there for the figure to use. Only the drawing changes. The rules, the blow and the target stay put, so a warning on the floor must be turned back to the true `yaw` (`path` in `heron-view.js`).
2. **Give it a place in Studio**, at rest, attacking and beaten. Add `src/studio-units/subjects/<id>.js` exporting `const subjects = [yourSubject()]`. Studio collects these files in filename order. Put `warns` on the attack, from the start of the wind-up to the blow. If it walks, add it to `hunters` in `hunts.js`.
3. **Run `bun run motion <id>`.** It names what a machine can see: a body that jumps between two frames, one that holds a pose for more than a second and a half, a wind-up that leaves the outline as it was. It also draws the movement as a strip of black shapes in `runs/motion/`. `bun run check` runs the same over everybody.
4. **Look at the strip, then at Studio, and answer in a sentence each.** If an answer is no, mend it before you hand it over.
   - From the black shapes alone, which one is the moment before the blow?
   - Does the wind-up go the opposite way from the blow, and is it still wound up when the blow comes?
   - What does the body do in the half second after a hit, and after a miss? Are they different?
   - When it stops, where are its feet, and what is it doing while it waits?
   - Does any part pass through another at the far end of a pose?
   - Could you swap this movement with another creature's without anybody noticing?
5. **Hand Oskar a Studio link** with `takes` for before and after: name both on the subject, and `draw(t, action, take)` gets the chosen one. The last is what the game will use. Name the answer you are least sure of.

Format with `bunx oxfmt <files>`: `oxfmt` is the repo's formatter, and Prettier isn't used here.

The jars and Barquero live in `src/core/creatures/`, because the MOBA's Altamesa shows the same bodies. Look at `/studio?unit=warden-tinaja`, `warden-botijo` or `warden-barquero` too when you change one.

## The faults we live with

`scripts/motion-faults.txt` lists what was wrong when the check was made. If your work takes you into one of those creatures, mend its lines while you are there. The check asks you to delete a line once it is mended. If one can only be mended by moving what a ball hits, or by a longer warning, leave the line and put that choice to Oskar. Never add one to get past the check: a pose held on purpose gets `poses: true` on its clip in Studio, with a comment that says why.
