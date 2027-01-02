---
name: sound
description: Make a sound effect for a campaign creature, or change what one sounds like, so that you know by ear who is about to do what. Use whenever a task says to improve somebody's sounds, touches src/modes/campaign/sound-uses.js or sounds.js, gives a creature a voice, or bun run check complains about a warning or a blow. Not for music, which is made in Jukebox.
---

# Sound

Time almost stops when you stand still, and half of what is coming at you is behind you. A creature's sounds must tell you who it is, what it is about to do and where, before you turn to look. The general rules are in [Sound](../../../docs/sound.md).

You can't hear. The numbers tell you that a sound can be heard, comes in time and isn't somebody else's. Only Oskar can say that it is good, so your work ends with a link he can listen to.

1. **Know the creature.** Read its line in [feature-map.md](../../../docs/feature-map.md) and play its attack in Studio (`/studio?unit=…`). Then read its voice in the table below. If you have a better idea for it, change the line and say so.
2. **List what it says now**: `bun run sound:check <name>`. A creature that attacks also gets a verdict on its warning and its blow. A full id (`snapper.bump`) draws that sound, 25 ms to a column, low notes at the bottom. Which moment in the game plays which sound is in `play` in [sounds.js](../../../src/modes/campaign/sounds.js); look there for moments that borrow a sound from another.
3. **Work in this order**: the warning, the blow, the miss, being hit, being beaten, then its sounds at rest. Stop when the next one is already good. Three sounds that belong together beat eight new ones.
4. **Make it.** Every sound is one line in [sound-uses.js](../../../src/modes/campaign/sound-uses.js), called `<creature>.<what happens>`. There are three ways, best first:
   - A real recording, layered in the recipe with `playSample`, which can pitch it, delay it and set its level. It always plays to the end, so choose a short one. The library is in `sounds/osk-sfx/` on Oskar's machine, and about 200 of its files are in `public/sfx/candidates/library/` everywhere. Copy the ones you use to `public/sfx/kept/` as Ogg.
   - A new one from ElevenLabs, if `ELEVENLABS_API_KEY` is set (Generate on the board). Describe one real thing making one noise, close and dry: "a thick wet rope creaks as it is pulled tight, close, dry". Without the key, write the prompt in your handoff.
   - `blip` and `noise`. They suit air, whistles and small bodies. For wood, clay and skin, put a recording under them.

   Multiply every pitch by `rate` and every level by `gain`, and pass `spatial` on: that is how a creature behind you sounds lower and one on your left comes from the left.

5. **Put it on trial.** Wrap the line in `trial(sound(…), was)`, where `was` is the old recipe or the id of the sound it borrowed. The board then has Old and New side by side.
6. **Run `bun run sound:check <name>` again**, then answer in a sentence each. If an answer is no, mend it first.
   - Does the warning tighten, and does the blow let it go?
   - Is the blow the loudest thing the creature does, and the warning plain under a ball bouncing?
   - Can you tell from the sound alone whether it hit you, missed you or hit a wall?
   - Does it sound made of one thing throughout, and is that what the creature looks made of?
   - Is it the same creature at rest as in a fight?
   - Would you mind it after losing ten times in a row?
   - Is it free of boings, squeaks and jokes?
7. **Push your branch and hand Oskar the link** to the board, on the warning: `https://<branch with - for />-ekko.0skar.workers.dev/studio/sound/#u=<creature>.windup`. Q plays the old attack and W the new one, both as long as they last in a fight. Name the answer you are least sure of. If you can't push, say so and give the branch. Keep it off `main` until he has listened. Then take the `trial` off, keeping the one he chose.

Sounds with a pick in `src/core/sfx/kept.json` were chosen by Oskar. Leave them alone unless he asked about that very sound. A picked file also wins over your recipe, so your new sound would never play.

## The voices

Oskar has heard Tinaja, Botijo, Gabán, the Heron and the Snapper warn and strike, and loves them: that is the measure. The rest are proposals until he has heard them. Where a creature has none of its own yet, `sound-faults.txt` says so.

| Creature | Made of                              | Warning                                                   | Blow                                             | How it takes a miss or a hit                                       |
| -------- | ------------------------------------ | --------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------ |
| Tinaja   | A fat clay jar, half full of water   | Water gulps up her belly, higher each time                | A deep, round pop from a wide mouth              | A slosh as it settles, and she sighs                               |
| Botijo   | A small hard jar with a thin spout   | Air whistles over the spout, two notes going up           | A dry cork pop, half as long as hers             | The spout splutters                                                |
| Puffer   | Air in a tight skin                  | A long sip of air through small lips, tighter and tighter | A wet burst                                      | Air leaks out in flaps                                             |
| Gabán    | A big chest under wool               | A hum with his mouth shut, climbing                       | A grunt and a heavy flap of cloth                | He holds his breath, then groans                                   |
| Heron    | Dry reed and bone                    | Two clacks of the bill, then a breath through reed        | The bill knocks into stone and goes on quivering | A squawk: he is insulted                                           |
| Snapper  | A juicy stalk and hard teeth         | The stalk creaks like wet rope as he leans back           | Two rows of teeth clap shut, clean               | On air, nothing more. On stone, a knock and a tooth rattling loose |
| King     | A great soft belly and a glass crown | A smug hoot that wobbles as he does                       | Air rushing past, falling                        | A thump, and the crown rings                                       |

## The faults we live with

`scripts/check-creature-sounds.js` runs in `bun run check` and listens to everyone in `attacks`. `scripts/sound-faults.txt` lists what was wrong when it was made. If you work on one of those creatures, mend its lines while you are there; the check asks you to delete a line once it is mended. Never add one to get past the check. A new creature that attacks goes in `attacks`, and each file it sounds from goes through `playSound`, or the board can't show it.
