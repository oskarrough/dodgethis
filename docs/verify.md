# Verify

Pick the cheapest proof that answers the question.

- Logic, sim, bots, balance: `bun test <file>`, `bun run play:headless --help`, `bun run simulate --summary`. No browser.
- Sound: `bun run sound:check [words]` prints each sound's numbers and rule flags (docs/sound.md, Tooling). Never claim a sound is better by ear.
- For a live test with Oskar, use the URL printed by `bun run dev:agent --lan` and name one thing to judge.
- Otherwise use one browser session, one device, one width; expand only the axis that input or layout work changed. A local visual fix goes straight to its screen. Prove the full route once at a checkpoint, only when navigation or transitions changed. Don't repeat a passing proof unless a new edit or failure calls for it.
- Route and wiring on a prod build (`bun run verify:browser <preview URL> <shots directory>`) and frozen builds (`bunx vite build --outDir /tmp/<slug>`) are orchestrator checkpoint smokes, not builder work.

## Check and headless tools

`bun run check` from the repository root runs the fast checks: mod collection, unit and leftover lints, oxlint and oxfmt. Run it often. `bun run test` runs the test suite in parallel, printing only failures, including `tests/map-smoke.test.js` (every map's layout is finite and its bots move); run it before pushing. The `.githooks/pre-push` hook runs it on `git push` (`bun install` sets `core.hooksPath`); jj does not run git hooks. Iterate with `bun test <file>`; tests cover logic and contracts, not tuning, timing budgets or visuals. `bun run test:slow` adds the long agent-session proof. `bun run build` runs the fast check, not the tests. Gameplay and replica tests use real Rapier worlds; transport failure tests use fake PeerJS connections and clocks.

`bun run profile:dodgeball [preset] [seed]` measures physics and AI tick time (defaults: 20v20, seed 42). For a speed comparison, alternate the two revisions on the same seeds and check their gameplay outcomes. Collect operation counts in a separate run so the instrumentation stays out of the timings.

`bun run simulate --summary` plays headless bot matches through `createAgentMatch`, printing tables without logs. Use simulations for bot behavior and balance, before writing a probe script, a `git archive` baseline or an env-var hack. Name the question first; a short play proof is cheaper for a local mechanic or human interaction. Bot-only samples cannot prove human winnability or how bots treat a human seat; an idle seat is no human.

- Start small: `bun run simulate --base --cross-only --matches 2 --max-seconds 30 --jobs 2 --report`. Summaries default to 4 matches, logs to 20. `--quick` means `--summary --cross-only --matches 4`. Use enough complete matches for balance comparisons; `bun run simulate --help` lists seed, duration and output options.
- `--heroes ibis,kappa` gives each team three of one hero; `mixed` is practice's `kappa,ibis,random`. Repeatable `--lineup kappa,ibis,kappa` seats that lineup on both teams; `random` draws a seeded playable hero, identically across revisions and variants. `--cross-only` skips mirrors. `--idle A1` leaves a seat standing still; scripted seats aren't supported. `--practice` gives idle A1, normal allies and enemies on `--difficulty`.
- `--player A1:north` gives A1 its own bot outside the team's deal, in that lane. With `--report` on a two-lane map, it reports each seat's time per lane, yard and home, and structures lost per team and lane. `--map flagfall` uses that map's walls (`overthrow` or `flagfall`; default: the game's default map), including with `--summary`, `--base` and `--report`.
- Counts round up to whole matchup rotations. Every pairing and side swap share a rotation's seed; every variant and revision uses the same seeds. `--set path=v[,v…]` overrides a `tune` number; paths under `tune.heroes` may drop that prefix. Comma values sweep; several flags make a grid.
- Logic experiments use `tune.bots.exp.<flag>` (truthy or numeric), not patches: `--set bots.exp.dive=0,1` plays both. The flag needn't exist in `tune.js`. Land the winning variant as plain code and delete the flag; `exp` stays empty on main.
- `--base [rev]` unpacks another revision once into `/tmp/dodgethis-rev-<commit>` with this checkout's `node_modules`. Default: `@-` in jj, `HEAD` in a dirty git worktree, otherwise `origin/main`; revisions resolve through jj when it owns the checkout, otherwise git. Each side uses its own sim, bots, tune and per-match reporter, so renamed facts retain their baseline counts; summary formatting comes from the working copy. In a shared checkout, this also measures other threads' edits: use `--set <switch>=0,1` to isolate yours.
- `--same <rev>` replays seeds 2,3 with mixed rosters for 120 seconds on both revisions, compares logs byte for byte except tune_hash provenance, and prints identical or the first differing row/tick per seed; any difference exits non-zero. `--seeds 2,3,6` widens the probe explicitly (or use `--seed` and `--matches` for consecutive seeds); one coverage line lists cast and uncast roster abilities on each revision, and `--out` keeps both logs. Unlike `--base`, this is an exact replay check, not a balance comparison.
- Win rates have 95% Wilson intervals; `--base` deltas have approximate Newcombe intervals and a verdict. Reused seeds are treated as independent, so deltas are descriptive, not calibrated paired intervals. Twenty-four matches give roughly ±20 points: read the interval. Edge is the win rate of the team fielding more of a hero, one sample per match; for one-hero teams it equals plain win rate.
- `--until N` adds `--matches` rounds until headline intervals (cross matchups' A win % and heroes' edge, or their `--base` deltas) exclude 50% or 0, or N matches are played. Optional stopping invalidates fixed-sample confidence bounds; stopped verdicts are exploratory. `--base`, `--until` and `--report` imply `--summary`.
- `--report` adds ability casts/hits/damage, summons destroyed per match by killer kind, deaths by killer kind, damage taken by source, bot brain-state shares, siege states split by tower distance (two friendly minions at a vulnerable enemy tower), and structure falls by kind with falls/match, median fall minute and seconds from first hit. Default tables show matchups and hero edge, seat win %, damage, hero damage, deaths, structure hits and catches.
- `--count flagTaken,campCleared` counts fact kinds per team and match, implies `--summary`, and works with `--base`. Richer questions need saved logs: each line's `.fact` has `kind`, `source`, `target`, `effective_damage`; `death` has `source`/`target`, `cast` has `ability_id`.
- Simulations share a per-machine worker budget (`FARM_CORES`, default cores − 2) in `/tmp/dodgethis-farm-cores`, capped by matches and free budget. `--jobs` caps the request; below a quarter of the budget they wait, then take what's free. Workers initialize Rapier and load each revision once, reusing them across matches and rounds. Fresh bb worktrees need `bun install`.

`bun run simulate` without `--summary` plays 20 hard bot matches and prints each finished match's fingerprint and replay path (`hash=… tape=runs/…tape.json`). `--summary` writes no replay and skips the final snapshot/fingerprint. Simulations skip external agent-observation history; bots retain ordinary perception history. Replay regenerates seeded bots and checks the final snapshot fingerprint. Copy the replay into `public/replays/` and open `?mode=moba&replay=/replays/<match>.tape.json` on the same tuning/build; browser download UI isn't wired yet.

`bun run simulate --logs runs` analyses completed `.jsonl` logs in gitignored `runs/<date>/` with the DuckDB CLI. `--logs` accepts a recursive directory, single file or quoted glob. Facts include effective damage (HP removed, excluding overkill), actor seat/kit, ability and position, retaining the original fact. Match rows record roster, result, simulation id, commit and tuning fingerprint; timeouts have no winner and don't enter win rates, but count in match length. `createAgentMatch` exposes `logRows` or streams through `onLog` without retaining rows. [DuckDB queries](../scripts/balance.sql) separate results by simulation, commit, tuning fingerprint, difficulty and map, without pooling; legacy logs lacking provenance stay separate. Kill participation includes the killer or a damaging hit in the victim's preceding ten seconds.

For a one-off, use `bun -e 'const { bootMoba } = await import("./tests/moba-harness.js"); const h = bootMoba(); try { h.step(60); console.log(h.sim.snapshot()); } finally { h.dispose(); }'`, not a new harness. `bootMoba` boots the sim, `shot()` fires a test shot, `sim.launchShot(hero, dir, stats, origin)` a real one. Floor changes need movement, wall contact and dashes in lobby and match; short bot timings measure simulation cost, not displayed FPS or balance. Record and replay on the same build.

### Headless play

Commands and actions: `bun run play:headless --help`. Protocol: [agents.js](../src/modes/moba/agents.js).

Use a fresh session name per match. Detached sessions stay frozen between calls; invalid JSON/actions can be retried without advancing time. With several agents, reply to each `act <seat>` before time advances.

Replay uses the CLI's WASM build and validates its final state.

## Cast previews

`bun run cast <hero> --clip --out pages/<proof>` stages a kit through real pointer and key input and writes asserted facts plus authored-speed video. Read `.agents/skills/ability-feel/SKILL.md` for exercised options and limits. `cast` and `shot` take the shared capture lock; wrap other browser work with `bun run capture -- <command>` and inspect its owner with `bun run capture --status`. Cast clips have no HUD and do not measure hardware FPS or latency. Support prerequisites and Mandador's dead cutout use the existing scripts in their proof folders.

## Browser proofs

### Screenshot a state

Put the state in the URL, wait for its element, shoot, crop. The time machine, for example:

```sh
export AGENT_BROWSER_SESSION=$BB_THREAD_ID
agent-browser set viewport 1600 900   # 390 844 for a phone
agent-browser open "<url>/?mode=jars&level=1&pause=3"
agent-browser wait --fn "document.querySelector('.jars-scrubber:not([hidden])')"
agent-browser screenshot /tmp/shot.png
magick /tmp/shot.png -crop 1160x150+220+755 +repage /tmp/crop.png
```

Wait on a selector that only exists in that state: `!el?.hidden` passes when the element is missing. A state no URL reaches gets a parameter or a `game.<mode>` verb next to its peers, so the next agent can reach it in one line too.

Back-to-back headless screenshots alternate between a frame with the forward layer (floor hints, the hero's ring) at full ink and one where it is pale; take two and keep the one with more contrast before judging a floor print.

1. `uptime`: load past 12 makes timing failures random; go headless or wait.
2. `bun run dev:agent` prints the URL for this checkout. Threads in the same checkout share that server. Leave it running. It doesn't live-reload: reload for fresh code.
3. First `export AGENT_BROWSER_SESSION=$BB_THREAD_ID`, or threads drive the same tab. `agent-browser open <url>/?mode=moba&play&hero=ibis&bots=easy&seed=2` jumps into `match`; `<url>/` starts the route.
4. Before blaming your code, check `agent-browser errors` is empty and `agent-browser eval "dt.screen()"` answers. A boot error after reload may be another thread's half-done edit.

Find the feature in `docs/feature-map.md`. agent-browser key presses don't reach the game: use `window.dt` (`src/core/proof.js`), `dt.key(code, { hold, until })`, `dt.pad.press(name)`, `dt.pad.stick(x, y)`, `dt.device()`, `dt.screen()` (splash, lobby, match, paused, result; descent is a transition). A prod build exposes `dt` after Backquote. Match state is `dt.game.moba`: `sim.heroes[i].body.position`, `.body.place(x, y, z)` (direct play: `heroes[0]` is you), `snapshot()`, `focus({ x, z })`, `fastForward({ ticks })` (at most 3600/call; set long timers on live state instead). The MOBA lobby sim is `dt.game.portalParty.sim`. Poke what you need with `eval`; don't dump `Object.keys`.

- For fresh-entry proof, wait for both the onboarding root and the absence of `.moba-front`: the match and its HUD are already mounted during loading.
- Route from `<url>/`: click `.front-tile[data-mode=moba]` → `wait --fn "dt.screen()==='lobby'"`. The lobby has no menu keys: lobby state is `dt.game.portalParty` (`sim`, `readySeats`, `setup`); pick a hero by clicking your seat card (`.lobby-hero-strip[data-team=A] .portal-seat:first-child button`), then `.portal-picker [data-hero=kappa]`; pick a difficulty by standing on its stone (`[data-picked=true]` names it; `tune.lobby.gallery`); go by walking into the tear (`tune.lobby.portal`) → `wait --timeout 60000 --fn "dt.screen()==='match'"`. Walk with `dt.pad.stick(x, y)` (+y is +z); under the default mouse controls `dt.key('KeyW')` doesn't move a MOBA hero. The Backquote that exposes `dt` also opens the tuner, which covers the seat cards: press it twice.
- From the dodgeball lobby spawn, `await dt.key('KeyW', { until: () => dt.game.phase === 'playing' })` walks through the middle portal.
- Scoreboard: `dt.key('Tab')` or `dt.pad.press('back')` (pad Select); `.moba-scoreboard` loses `hidden`, then gains it when pressed again. Pause: `dt.key('Escape')`, assert `dt.screen()==='paused'` and `.overlay[data-theme=moba-pause]`; press again to resume.
- Result: open `?mode=moba&play&debug&bots-only&seed=2`, repeat `eval "dt.game.moba.fastForward({ ticks: 3600 }).winner"` until non-null (about eight calls), assert `dt.screen()==='result'` and VICTORY or DEFEAT in `.overlay`. This proves wiring, not human winnability.
- Anywhere: `bun run shot <map> --at x,z`; stage anything else with `--eval file.js` and try a value with `--tune path=value` (`bun run shot --help`). Flagfall coordinates are scaled: read `sim.obstacles` for real positions.
- Under heavy load each agent-browser call can take seconds, so a clip driven call by call crawls: drive the walk from one `eval` that dispatches `pointermove` and right-button `mousedown` on the canvas and calls `dt.key`, end the script with a plain value so `eval` doesn't await it, then `wait --fn` for a done flag.
- Wait on conditions with `wait --fn "<js>"` or `wait <selector>`, never `sleep`; `wait --fn "false"` is also a sleep. For a pause, use `wait <ms>` or await a promise in `eval`. Many `fastForward` batches in one `eval` time out the connection; one batch per call. Fast-forwarding a whole Altamesa run in the browser wedges the tab (an hour lost on 2026-11-01); for a death or a clear there, play in real time and lower a hero's `hp` once `sim.dungeon.engaged()`, or set `sim.dungeon.run.endedTick` and `sim.lane.match.winner = 'A'`.
- Esc first drops held aim or armed attack-move, then pauses. Tab is ignored under overlays. Try Mode reset keeps pause state; resume before waiting for a cast, move or death.
- Corner buttons are `.corner-nav .back-button` and `.corner-nav .online-entry` (`src/core/corner-nav.js`); query after the screen lands, not on the splash.

For online checks, keep both pages visible in independent browser sessions/windows; a hidden tab can stop requestAnimationFrame and cause host timeout even with background-throttling flags. In the lobby `dt.game.online.host(false)` returns the code; `dt.key('KeyH'); dt.key('Enter')` starts the lane. Guest opens `<url>/CODE`; wait for `dt.screen()` with `--timeout 60000`. A bot-only lane ends in about seven minutes, after which links are turned away.

Use the same build on both devices, preferably home Wi-Fi versus mobile data. Host, join by code, complete a human-only match, then allied humans versus bots and mixed teams. Compare scores, deaths, pickups and bow/bowl ownership; test leave/rejoin and host departure. Record device/browser versions, network types, scores, relay use and visible delay/disconnects. Failure to connect needs [signaling and TURN checks](network.md); one-machine success doesn't prove independent-NAT connectivity. Report viewport alongside software-rendered FPS.

To time join by link (target: tap to moving under 10 s), use a frozen build with `bunx wrangler dev --assets /tmp/<slug> --port 8799`, a host mid-lane and a fresh guest at `/CODE?debug`. Pass `agent-browser --init-script` a rAF loop stamping `performance.now()` once `dt.screen()==='match'`, the guest holds a seat in `dt.game.online.state.humans`, and `dt.game.link.stats.received > 0`. `set device "iPhone 14"` emulates a phone, not real hardware or network time.

Frame stats are `dt.game.perf`; `dt.game.benchmark()` is dodgeball-only and crashes in moba. Time one system with a temporary `performance.now()` wrapper, removed before commit. `bun run shot <map> --fps` measures frame time on this box's GPU with vsync off; plain agent-browser renders in software, so make no frame-rate claims from it. Trust CPU spans compared under the same load in the same session.

The prod `verify:browser` smoke walks the lobby as a player does (seat-card hero pick, standing on the Hard stone, walking into the tear), then checks loading into a six-hero match with that hero and difficulty, mouse movement, keyboard/mouse/mocked-pad pause/resume, Leave to the splash, picks kept on returning to the lobby, Esc home, the Dodgeball lobby and walking into its portal, and lobby bounds at four viewports. A separate seed-2 direct-play match with six normal bots checks result, frozen ended snapshot, Again and Leave to the splash, not human winnability, balance or FPS. Require no browser errors. Use focused proofs for independent device entry routes or visuals outside the smoke. It saves screenshots and `report.json` (timings, command count, seed, roster, result, failure stage), has a 90-second budget (about 65 s on 2026-11-18), and closes its own browser/socket directory on success or failure, removing the directory after successful close. Synthetic Space events must bubble through the camera capture listener; wait for actual mouse displacement, not a fixed delay.

## Evidence and cleanup

Save evidence to `$BB_THREAD_STORAGE/proof/`. Look at most one screenshot yourself per proof, resized to ≤800 px; send the rest straight to `bun run review -- --title … --ask … --thread $BB_THREAD_ID <files>` without reading them back. Shrink them first, since they are committed and ship with the site: webp stills at most 1440 px wide (`magick in.png -resize '1440x>' out.webp`), clips VP9 at most 1440 wide (`ffmpeg -i in.webm -vf "scale='min(1440,iw)':-2" -c:v libvpx-vp9 -crf 40 -b:v 0 out.webm`), a few hundred kB per proof. Publish every visual proof, clip or variant and report its live page, https://dodgethis.0sk.ar/pages/<folder>/ (live once the push to main has deployed; `bun run review` prints the link), never a storage path or a dev-server address.

`agent-browser set viewport <w> <h>` (no `resize`), `agent-browser mouse move 0 0`, assert the claimed state with `eval`, then `agent-browser screenshot <path>`. Use a screenshot for layout, a short clip for motion; a screenshot doesn't prove feel. On a loaded box `agent-browser record` can quit with "encoder fell more than 500 ms behind"; record at about 1120 × 630 (`bootMatch(s, url, { width, height })`) and cut the moment out with ffmpeg. Report the action, asserted state and how the proof was made.

`agent-browser close` closes only your session. Leave the shared server running; never `pkill`. If setup stalls, stop and report the exact proof gap and a manual-review URL rather than burning the build on automation.
