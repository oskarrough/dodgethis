# Build rules

## Everyone

- One concept, one spelling across code, docs and output. Use searchable names: `listedHeroes`, not `list`. Name helpers after their subject, not `utils.js`. In a [mod folder](extending.md#drop-a-folder-in) include the id in every filename.
- Keep fact names, bot goals, tune keys and `--ui-*` tokens whole. Start errors with a unique literal so a log line leads back to its source.
- Move definitions rather than copying them. Before removing an API, search the whole checkout for its factory and callers, including inline scripts in `studio/reviews/`.
- Register new MOBA facts in `FACTS` in [index.js](../src/modes/moba/index.js). Use plain keyed objects, not arrays. An unknown type or invalid payload costs guests the whole packet.
- App and run debug keys share a namespace. Check both registrations, scope names by action or mode, keep duplicate protection and check re-entry after unregistering.
- Update the docs line your change contradicts. For navigation changes update [routes](verify.md#routes) and the matching steps in the [browser smoke](../scripts/verify-moba.mjs).

## Tuning

- Put all tuning numbers in `tune.js` or `<id>-tune.js`, with [units](extending.md#drop-a-folder-in). Read HUD text from tune and write it only when it changes.
- Name debug folders for their tune keys. Sliders apply live or say “applies on restart”. Keep fractions within 0–1 and times at least one step. No slider may produce NaN, reverse movement or break walking bounds.
- Restart-only terrain controls rebuild visible and depth geometry together. Tunes can inherit values (`cameraTune` does). Override with `Object.assign(Object.create(t), { … })`; `{ ...t }` drops inherited keys.

## Sim, bots and net

- Give every enemy attack or cast at least 0.3 s of visible warning and every action its own pose. A zone can spend part of its warning in flight.
- Stop and cancel interrupt cast points and basic windups. Cancelled casts refund to the cancellation lockout. Movement queues behind a cast point but can cancel a basic windup. A new order cancels the backswing. Holding RMB resends every step; repeated attacks preserve the windup.
- Every outcome emits a fact, including blocks, repeated orders and denied casts. Flash a deny when a buffered press can't become legal. Report HP actually removed. Keep event types stable: aim points and target units have separate fields.
- Resolve ties explicitly, never by list order. Keep sim state out of module globals so two matches can run at once. Bots see their own body live and all threats, including the Ball, through the lagged view.
- Plan paths once per event, not every tick. Keep planning and tick queries well inside a 16.7 ms frame; measure medians or work counts under load.
- Check death and respawn during timed actions and flight. Drive dodges through intents, not teleports. Aim where a cursor lands, not only at exact centres. Check the whole population. A match must end in headless play without injected kills. For floor changes, check movement, wall contact and dashes in lobby and match.
- `sim.find` returns living combat targets only. Dead minions leave the lane on the next step; recaps must retain names from pack and encounter rosters.
- Find the local hero by participant id, not `heroes[0]`. Send host-only actions as intents or deny them. Drop stale facts after a hidden tab resumes.
- Validate handoffs against the host's map, not the guest's solo map. Reject Ready intents for stale roster revisions, even those already on the wire. Rate limits use a token bucket so a reliable channel can drain a backlog after a stall.

## View, UI and screens

- Interpolate telegraphs, fills and timers with `alpha`, just like bodies. Key effects by ability id, not slot, and size them from its stats.
- Give keyboard, mouse and pad equal aim cues, cursors and help. Pass keyup and pointerup through even on suspended screens.
- Each action gets its own sound and effect. Never double a cue on one tick. Passive ticks get no popup or sound. Show feedback for the local team only; say “Enemy” or “Your fort”, never team letters.
- Style materials write opaque IDs. Put translucent trails and fills in the forward layer with `depthWrite=false` or use opaque stipple. Ground and effects use `{ flat: true }`; unlit shading greys them out.
- Keep flashes and damage tones per object or instance. Never mutate a shared material or palette role. Give each ground print its own height. Size rasters and canvases in device pixels and scale scenery uniformly.
- Clamp cameras, pans and projected points to the map. A fixed camera shows every walkable place. Stage previews across the frame. Judge crowded fights as well as establishing shots.
- Pass live resources between screens rather than rebuilding while the old copy still listens. Handle shared sessions or refuse them with a notice.

## Shared checkout

- `bun test`, `bun run oxfmt`, `bun run check` and `bun run land` install dependencies in fresh workspaces. For standalone `oxlint`, run `bun install --frozen-lockfile` first. Only if already assigned a standalone bb worktree for a long solo job, use git there instead of jj. Delete its branch locally and on origin once it lands on `main`.
- Check isolated releases in a clean standalone clone outside `.jj`, since Oxlint skips every file under `.jj/run`.
- The leftovers lint reads `git ls-files`. If new tune keys look unread, run `jj st` to snapshot new files and check again. `autobot.toml` takes one space before a trailing comment or CI blocks deployment.
- If another thread moves `@`, find your edits with `jj log -r 'files("<path>") & ~::main'` before committing. A commit on paths no longer in `@` comes out empty. The git pre-push hook runs the suite; jj skips hooks.
