# Verify

Go straight to the state you changed. Start from `/` when the route itself matters. For layout, look at the screen; for motion, watch the action. A bot match can tell you whether the lane ends, not whether a human can win it.

## Routes

Reuse the Vite server already serving the shared checkout. On Oskar’s machine it listens on port 5173. Check `readlink /proc/<vite pid>/cwd` to confirm which checkout it serves. Reload after edits.

If this checkout has no server, `bun run dev:agent` starts one and prints its URL. In an agent checkout the server goes home after two hours without a visitor; run the command again to call it back. For a live test, `bun run dev:agent --lan [pagepath]` checks the page and its media and prints the tailnet URL. Give Oskar the shortest route and one thing to judge.

- `/` opens Home. Choose a plus to start a game or a sign to return to its World. In a disposable browser profile, fill all three places and choose the bin below Moon. Enter or Escape should keep all three. Delete should leave a plus between Sun and Star, even after reloading. If storage is unavailable, Play without saving opens `/play`, which keeps away from your games even on reload.
- `/play?level=1` opens the campaign. Level 11 is Heltborg; add `&range` for practice. `/play?playground` opens the Playground (plate, target and door, the ceramic room to try things in; level 0), `/play?playground&editor` its Editor. `/play` walks the archipelago. Approach a resting creature and press Enter to challenge it, or right-click with the ball in hand; an empty hand's right-click calls the ball. R retries, Esc pauses and Return to World leaves the fight. After a loss in the World a click on the scene also retries, while a drag turns the camera. At Heltborg, Retry after a loss takes you back to the first safe footing beyond the causeway or, farther up, beyond the bridge over the gate. Press R while still alive to start from the beginning. Dodge back across the forecourt, onto its kerb or onto the flat foot of either side bridge and the fight continues. Climb the first raised tread or land on a Glass Step beyond the kerb to leave the Challenge unfinished. A fall into the clouds still loses. A win returns you to the World after the replay. A click, Space, a walking key pressed afresh or a push of the thumb on the left leaves the replay early; walking counts only after its first moment. While walking the World, press `~` to try the Studio controls without saving. Press it again to return to your bookmark. On a guest walk you keep walking from where you land. On the live site the key above Tab works with or without Shift, unless the Tuner is enabled. Where Backquote opens the Tuner, use Shift+Backquote. Studio → Levels opens the World with these controls already on (`&from=studio`). E on an island’s main deck opens the editor, F flies and R starts the walk over. `/play?editor` opens the editor at once. In the Playground or with the Studio controls on, F lifts the camera free of the player (WASD and Shift to fly, as in the time machine) and F again lands the player below it. Add `&pause=2` to play two seconds into the time machine. `game.jars` exposes `play()`, `aimAt(x, y, z)`, `click()`, `pause()` and `restart()` without pointer lock.
- A new game and a guest walk start on the Aqueduct stair. Take the west stairs for Mirrors, north for Heltborg, east for Altamesa and south for Water. H returns to the landing. Each land has its own sequence of Challenges. Esc opens the menu. The map shows the next Challenge in each land. Arcade lets you play any Challenge you have reached and return to the same spot in the World. Wins count in both places.
- After winning at the shutters on the red terrace, you should be [looking along the arches](/play?at=75,3.6,82.5,1.57,0&lands&friends=23,14,12,24,9,13,15). Walk past the Snapper to Verónica’s ring before the two Herons. From [the glazier’s yard](/play?at=-108.6,1.8,63.45,-1.57,0&lands&friends=1,3,16,4,5,27,17), cross the glaze into the Baths, turn right by the Puffer and follow the road down to Bajada’s ring at the bend.
- `/play` starts a guest walk. A game chosen on Home also shows `/play`, but only that history entry carries the save through Reload and Forward. Send the link to a friend and they start as a guest. Copy link in the pause menu includes your position and view (`/play?at=x,y,z,yaw,pitch&lands`). Older location links without `lands` retain the layout they were copied from.
- [The newspaper](/newspaper) takes you straight to the places in its stories. At `/play?at=momo` you arrive with the first eleven Challenges won. The [named views](../src/modes/campaign/world-views.js) have defaults you can change, as in `/play?at=momo&friends=1,2`.
- Share `/play?level=1` through `/play?level=32`. The fight leaves your saved games alone. Studio → Levels adds `&from=studio` for workshop controls and a way back to Levels.
- At [the Baths](/play?at=-48,1.8,32.4,-.78,-.04), the waves in the glaze and the shell-shaped paving should stay in place when the Challenge begins.
- `/play?level=5&cutin` is Cut in, on trial. Lose, and during the replay F puts you back at the moment on screen; once the film is over, three seconds before the end (half the fight, if it was a short one). Time waits until you step, leap or click. This is practice: no best, no portal. R begins a real attempt, which counts as usual.
- Add `&lantern` to a direct fight such as [the Baths](/play?level=5&lantern) to light the place by the balls in flight and in your hand. The World, the range, Nido and Lantern shot keep their own light. Like other variants, this one sets no best.
- [Lantern shot](/play?level=24) is in the [westernmost arch beyond the Sluice](/play?at=34,3.6,81,3.14,0). Walk in under the guácharo. Escape and Return to World bring you back to the terrace, as does a win.
- [The Colonnade](/play?level=26) sits inside [Heltborg's courtyard under the north arch](/play?at=0,0,2.5,0,0), guarded by a porcelain fencer. Inside, Pocket Puffer rides in your open palm with three freely aimed shots and refills only while you move; six Alfils step out from behind the pillars along three bays. Escape and Return to World bring you back to Heltborg's courtyard, as does a win.
- Barquero waits in the southwest corner of the Aqueduct. The basin rises when you come back after winning a new Challenge, opening the bell stair, freeing the little bell at the Sluice or waking the doorkeeper's three little ones. Any three such deeds float the ferry. Step aboard and face the straw hat on the bow for [Remanso](/play?at=-51,0.9,104,1.57,0.05), which no road reaches, or the little spout beside it for Water, where the north stair leads to the gate to Level 4. Press Enter, or right-click with the ball in hand, to sail. Board again to come home. Through the west arch, a lever drains the pool above the Drowned Stair. A [visit to the dry dock](/play?at=-10.25,0.9,84.22,1.91,-0.3) starts a separate walk without your bookmark.
- [Studio → Levels](/studio/levels/) plays the level you choose. Edit opens its plan instead. Each level keeps its own draft. By lantern plays the same fight in the dark.
- `/play?playground=lock` opens a Playground room with levers, sockets and one ball. Right-click to beckon. Its draft stays separate from the Playground’s.
- Studio → Levels → Portals (`/play?deck=4&from=studio`) starts beside the lock on island 6. E opens the World Map editor. Choose Portal and place both mouths, then select a switch and wire it to either mouth. R starts it over without changing the World bookmark.
- Choose Other games → Developer tools on Home or open `/studio`. At `/studio?unit=heron&action=strike` you can turn the heron and scrub through its strike. Copy link opens the same movement paused at `t` seconds, with `view` giving the yaw, pitch and zoom. A creature whose movement is on trial has a switch between its versions, which C or `&take=now` works without moving the clock or the camera. Under Hunting (`/studio?unit=snapper-hunt&action=turn`) the Snapper and the Heron run by their fighting rules on open ground, and the ring is you. Every pushed branch has a site of its own, `https://<branch, with - for />-ekko.0skar.workers.dev`, so hand Oskar a Studio link there to judge a movement, not a video.
- `/studio/interface/` and `/studio/type/` read the cards and map outlines prepared by `bun run collect-mods`. Run it again and reload after changing a map, a hero, the text or numbers on a card, or the default keys. Starting a new dev server, checking and building all do this for you.
- `/other-games` shows the map cards and Dodgeball. `/?mode=dodgeball` opens the hub. From spawn, `await dt.key('KeyW', { until: () => dt.game.phase === 'playing' })` walks through the middle portal.
- `/?mode=moba` opens the lobby. `/?mode=moba&play&map=overthrow&hero=ibis&bots=easy&seed=2` skips it. Try `flagfall` or `altamesa`, `&bots=normal` or `hard`, `&bots-only` or `&fog=0`. Before profiling a four-bot fight in Altamesa, check `sim.bots.brains.length` and add the requested party. Direct play starts with one bot.
- `/CODE` joins an online room. See [network configuration](network.md) for signaling and TURN.

## A new level

`bun run new:level <name>` writes `src/modes/campaign/level-<name>.json`, registers it and adds a feature-map line. Until it joins a land in `districts.js` it stands first in Studio → Levels, under Latest, and the World doesn't count it. List it under a land's `arcade` there, and as `arcadeOnly` in `catalogue.js`, for a door in the Arcade alone. It opens at `/play?level=N` with one jar ahead: catch what it throws and throw it back to win.

In the layout, `x` and `z` are metres on the Playground floor and `-z` is ahead of the spawn. A jar takes `preset` (`big`, `tall`, `small` and the rest in `T.shooters`, `tune.js`) and `fireAt` in seconds; for Gabán, `every` sets the seconds from one throw to his next. For the other pots `every` is the pause from a throw to the next breath, in place of the usual 2.6 to 3.6 s (Level 31). A box takes `halfX`, `halfZ` and `height`. A level's `aloft` is the least time in seconds a thrown ball spends in the air, so that one thrown from close by can still be caught (Level 6 uses 0.8, Level 8 uses 0.5). `"hot": { "steps": 3, "stride": 1.6 }` has a caught ball burn by the metres you carry it until the glove drops it (Level 25). With no enemies you are handed a ball; `"oneBall": true` makes it the only one. For `devices` see `playground-lock.json`. `"crossfire": true` lets a pot's ball strike a Snapper or Heron that walks into it (`playground-chase.json` uses both). A zone (`zones`, as in `levels.json`) brings a Snapper, a Heron or a pot to a place in the fight. `clear` keeps an arrival from appearing within so many metres of you unless you are looking that way. On a Heron's zone, `pace` is how fast he comes after you in m/s, and `hunter` (`pace`, and the seconds his bill stays `pinned`) makes him one whose miss hands you no ball while a pot still throws. On the level, `"crossfire": true` lets a pot's ball strike a Snapper or Heron that walks into it, and `{ "stops": true }` has him let go his attack and turn on her, and `"bites": true` beside it lets a pot standing between you and a Snapper take the bite and break; `haste` is the share by which each fallen chaser shortens the pots' pause; `shadows` sends a shadow ahead of every bite and strike. See `playground-chase.json` and `playground-chase-2.json`. Breaking the last enemy wins. Level time crawls while you stand still, so a scripted play has to keep moving.

A new creature is its own files (`creatures/king.js` is the pattern), a line in `creatures/roster.js`, its sounds in `sound-uses.js`, and its rules called from `sim.js`, where `keep` hands its state to the view, replay and rewind.

How a creature should move, and how to see whether it does, is in the [creature skill](../.agents/skills/creature/SKILL.md). How it should sound is in the [sound skill](../.agents/skills/sound/SKILL.md); one that attacks also needs a line in `attacks`.

## Hopping along

Add `&hop` to a fight or a walk, or `&hop=2` for a livelier one, and a jump taken as you land keeps your stride and adds a little to it. Without it nothing changes, and with it no fight sets a best. The numbers are `T.hop` in `tune.js`, the rules in `hop.js`.

## Time in a leap

Add `&trial=leap` to a direct fight and every leap is read back in the player's own seconds: how long the ball was there to take, what was left after the throw, or what a miss was short of. It keeps the last six on the page, and sends and stores nothing. `dt.game.jars.leaps` has the numbers.

On [The step back](/play?level=30&trial=leap), `bun run leap` makes one leap with a fixed hand and prints that reading in about ten seconds. Change one thing and run it again: `--high 4.4` (balcony, metres), `--wait 300` (ms after she draws breath), `--lip 0.9` (metres before the edge where Space goes down), `--turn 600` (ms for the half turn) or `--idle` (never clicks, so you see how long the ball was there). The hand follows the ball without error, so it shows what is possible. Whether a person can do it, or enjoys it, takes a person.

The held jump stretches the top of a leap and not the fall after it. A higher balcony therefore buys very little time; an earlier or quicker throw buys a lot.

`balcony.high` in a level's JSON builds that court, and `waits` on a Heron's `hunter` keeps him where he is until you come down to him.

## Screenshot a state

`bun run shot <map> --at x,z` uses the match camera. Try `--gray`, `--compare <target>`, `--photo`, `--light <name>`, `--tune path=value` or `--eval file.js` (`bun run shot --help`). Check Flagfall coordinates against `sim.obstacles`. For a floor print, compare adjacent frames: the forward layer can alternate between pale and full ink.

`bun run cast <hero> --clip` uses real pointer and key input and writes asserted facts, frame sheets and authored-speed video without the HUD. See [ability feel](../.agents/skills/ability-feel/SKILL.md) for staged casts and limits.

To try a change with real input, use `bun run play`. It starts a server of its own, plays your steps, saves JPEGs under `runs/screenshots/play/` (`name.jpg` links the picture until the next run starts; timestamped files stay), prints script errors and frame times and closes everything within `--time` seconds, including the wait for a slot. The default is 30 seconds, or 110 for `--world-fps`, the maximum for any run:

```sh
bun run play "/play?level=1" wait:1 key:KeyW:1 shot:walked right:640,200 shot:threw
bun run play "/play" --wsl "until:dt.screen()==='jars'" key:KeyW:2 shot
bun run play --world-fps --record before
bun run play --world-fps --compare before
```

`--world-fps` tours fixed World spots (day, night and the L2 Challenge) and `--fps` measures a single route (defaulting to `wait:2` when no steps are given). `--record <name>` saves a valid local run as `runs/perf/<name>.json` (no custom steps, `--save`, `--shots`, `--wsl` or external URLs); `--compare <name>` compares the live local run against it, or `--compare a..b` compares two saved runs offline. Both refuse invalid samples, incomplete CPU coverage, software renderers and mismatched runs (machine, renderer, rAF pacing, viewport, DPR, CPU throttle or sampling). Headless Chromium here (`--headless=new --ozone-platform=headless`) still paces rAF at 60 Hz (~16.7 ms) even when `--disable-gpu-vsync` and `--disable-frame-rate-limit` reach Chrome: this is a 60 Hz regression check (`cpu p95`, `ren p95`, `frm max`, `calls`, `tris`), not a 144 Hz rendering proof, and CPU time must not be extrapolated into FPS.

With `&debug`, `dt.game.jars.win()` forces a win or returns `false` outside a fight. In the World, face a nearby resting creature and wait for the fight to start:

```sh
key:Enter "until:dt.game.jars?.phase==='play'" eval:dt.game.jars.win()
```

Report the win as forced. It checks the tally, save, replay and return, not whether you can beat the fight.

For a rematch, `/play?at=-0.5,0.9,88,0,0&lands&friends=1,2` stands you before Level 2's beaten Gabán. `friends` marks levels won, `lands` keeps the current map, and `dt.game.jars.resting` lists where every creature waits. Level 2's first meeting needs Nido won: `--save '{"cleared":[1],"nido":true,"at":{"x":-0.5,"y":0.9,"z":88,"yaw":0,"pitch":0,"lands":true}}'`.

To walk through a World door, hold the key until the fight starts. At a low frame rate a fixed hold stops short. Don't wait for `dt.game.jars.win`, which the World walk has too:

```sh
down:KeyW "until:dt.game.jars?.phase==='play'" up:KeyW
```

`bun run play --help` lists the steps. Browsers opened from the checkout close after ten idle minutes. `shot`, `cast` and a local `play` share three browser slots. `shot` and `cast` wait up to a minute. `play` waits at most ten seconds for a slot, then exits 200 and names the holders. Nothing ran. `--wsl` draws on the `home-wsl` machine, which needs no slot. Wrap other browser work in `bun run capture -- <command>`, which draws on the GPU, waits a minute at most for a slot and stops the command after three; `bun run capture --status` shows the owners.

When scripting, check `play`'s exit status before using its pictures; a later shell command can mask a failure. Show the result by attaching it in your reply as `![](<absolute path under runs/screenshots/>)`, never as a bare path.

Wait for the visible state, not elapsed time. `!el?.hidden` passes for a missing element. Leave diagnostics off for ordinary play on the live site. Add `?debug` (or `&debug`) for steps that need [window.dt](../src/core/proof.js); local play exposes it without the flag. Backquote also exposes it where the Tuner is allowed. Press Backquote again to hide the Tuner. Use `agent-browser errors` to inspect script errors. When driving it by hand, give it a `--session` name of your own and close it after; `agent-browser skills get core` prints the guide for the installed version.

## Match controls

Use `dt.key(code, { hold, until })`, `dt.pad.press(name)` and `dt.pad.stick(x, y)` in `eval`. The stick stays put until `stick(0, 0)`. Trace the interaction, including reversals mid-transition.

- From Home choose Other games, then `.front-tile[data-mode=moba]`. Wait for `dt.screen()==='lobby'`. Click your seat card, then `.portal-picker [data-hero=kappa]`. Walk onto a difficulty stone (`[data-picked=true]`) and into the tear with the stick (+y is +z). Under mouse controls W casts rather than walks. Positions live in `tune.lobby.gallery` and `tune.lobby.portal`.
- Wait for `dt.screen()==='match'` and the absence of `.moba-front`; the HUD mounts during loading. The lobby sim is `dt.game.portalParty.sim`, the match sim `dt.game.moba.sim`. Use `body.position`, `body.place(x, y, z)` and `dt.game.moba.focus({ x, z })` to stage a view.
- `dt.key('Tab')` or `dt.pad.press('back')` toggles `.moba-scoreboard` outside overlays. Escape drops held aim or attack-move before pausing. Try Mode reset keeps pause state.
- For a seeded bot result, call `dt.game.moba.fastForward({ ticks: 3600 }).winner` once per `eval` until non-null, then check `dt.screen()==='result'`. Don't fast-forward a whole Altamesa run in the browser; it wedges the tab. For a death, lower a hero's `hp` after `sim.dungeon.engaged()`.

The [browser smoke](../scripts/verify-moba.mjs) (`bun run verify:moba <preview URL> <shots directory>`) starts at Home and opens Other games to reach the map tiles.

## Check and headless tools

- `bun run timeline 14` prints enemy attacks on the actual level with no browser. Times are game seconds with the player idle, up to the end of the fight or ten seconds. Add `left`, `right`, `forward` or `back` for a player who holds that key, or `click` for one who stands at the spawn, faces whoever is in front and keeps clicking for up to a minute. `bun run timeline 18 probe` runs them all and prints one line each: look for a first attack that comes late in one direction, and for a `click` that wins ([the lazy plan](../game-design.md#the-second-attempt)). Nobody dodges or plans, so a loss here doesn't prove the level is safe from a lazy player. Before editing, run `bun run timeline 14 > /tmp/level14.txt`; afterwards run `bun run timeline 14 | diff -u /tmp/level14.txt -`.

- Before tuning the World or chasing a live error, run `bun run how-it-plays` for the last seven days of [How it plays](https://oskarrough.sentry.io/dashboard/11160787/). The tables count players only; a frame sample covers at least 60 frames in one place, not one person.

- `bun test <file>` runs an existing test. `bun run test:slow` includes the long agent session. `bun run build` runs the fast checks, not the tests.
- `bun run play:headless --help` drives one match ([protocol](../src/modes/moba/agents.js)). Use a fresh session name. Detached sessions freeze between calls; reply to every `act <seat>` before time advances. For a one-off, use `bootMoba()` from [the harness](../tests/moba-harness.js), step with `h.step(60)` and call `h.dispose()` in `finally`.
- `bun run refs [--new N]` prints contact sheets of Oskar’s private references. Read the sheets, not the originals.
- `bun run sound:check [words]` prints numbers and [rule flags](sound.md#tooling), not an opinion by ear.
- `bun run profile:dodgeball [preset] [seed]` measures physics and AI tick time. Alternate revisions on the same seeds and check outcomes. Collect work counts separately. `bun run play --world-fps` and `bun run shot <map> --fps` measure on this GPU and print the rAF pacing (headless stays at 60 Hz, so neither proves a higher frame rate); do not measure with plain agent-browser, whose renderer depends on the machine's config. See [performance](../debugging.md#measure-a-regression).

### Bot matches

`bun run simulate --summary` prints tables without logs. `bun run simulate --help` covers teams, lanes, party size, seeds, sampling and the shared worker budget. For a quick comparison:

```sh
bun run simulate --base --cross-only --matches 2 --max-seconds 30 --jobs 2 --report
```

Use complete matches for balance. Timeouts have no winner. Pairings and side swaps share a seed per rotation; counts round up to whole rotations. Hero edge is the win rate of the team fielding more of that hero. Read the 95% Wilson intervals: 24 matches give roughly ±20 points. `--base` deltas treat reused seeds as independent, so the intervals are descriptive. Stopping early with `--until N` makes verdicts exploratory.

- `--base [rev]` compares the same seeds on two revisions (default `@-` in jj). Each revision uses its own sim and reporter. Other threads' edits count too. Isolate a tune change with `--set path=v1,v2`; multiple flags make a grid. For logic experiments use `--set bots.exp.dive=0,1` and read `tune.bots.exp.dive`. Land the winner as plain code; `exp` stays empty on main.
- `--same <rev>` compares logs byte for byte except tuning provenance, reports cast coverage and exits non-zero at the first difference. `--seeds 2,3,6` widens the sample; `--out` keeps the logs.
- `--count flagTaken,campCleared` counts facts by team and match. For deeper questions, `bun run simulate` saves logs and tapes under `runs/`. `bun run simulate --logs runs` uses [DuckDB queries](../scripts/balance.sql) that separate builds, maps, difficulty and tuning. Effective damage excludes overkill; kill participation includes damage in the preceding ten seconds.
- To replay, copy a tape into `public/replays/` and open `/?mode=moba&replay=/replays/<match>.tape.json` on the same build and tuning. Replay checks the final snapshot fingerprint.

### Online

`bun run online:check` passes snapshots through JSON between host and guest. For browser play, keep both sessions visible: a hidden tab can stall long enough to lose its host. In the lobby `dt.game.online.host(false)` creates a room; join by code in the other window.

One machine cannot test two networks. Use the same build on Wi-Fi and mobile data. Check human and mixed teams, scores, deaths, pickup ownership, rejoin and host departure. Note browser, device, network, relay use and visible delay. For join time, measure from opening `/CODE?debug` to a moving guest: wait for `dt.screen()==='match'`, a seat in `dt.game.online.state.humans` and `dt.game.link.stats.received > 0`.

## Review pages

[Studio → Reviews](/studio/reviews/) is optional. Use it for a real choice still waiting on Oskar; playing or judging feel does not require an item. Give both views the same starting point and angle. For a single view, `--link /play?level=10` gives you a Play button.

```sh
bun run review -- --title 'Workshop' --ask 'Can you see the tools by lamplight?' \
  --link 'Night=/play?at=workshop' \
  --link 'Day=/play?at=-25.3,2.7,-20.6,-1.6,0.12'
```

The question and links are public. Whoever hears the verdict runs `bun run review -- --close workshop` to remove the item, its generated page and the copies of its media. Commit the changes under `studio/reviews/` with `studio/reviews/items.json`.

For a separate page to share while the review is open, pass `--pair before.webp after.webp`, a clip or `--body notes.md`. Use WebP stills and VP9 clips at most 1440 pixels wide. Commit the page and media too. Once `main` deploys, share the printed `https://ekko.0sk.ar/studio/reviews/…` link.
