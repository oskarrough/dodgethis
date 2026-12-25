---
name: orchestrate
description: Coordinate several DodgeThis threads when a job spans areas or Oskar leaves you in charge.
---

# Orchestrate

## The brief

Give one builder the player's complaint, what to keep, the files and the smallest [check](../../../docs/verify.md) that could change the decision. If the rival lets you win, keep the race. Try the lazy way first: a hundred losses tell you little if standing still and clicking wins.

Play the changed route locally. To check what happens after a win, use `&debug` and `dt.game.jars.win()` rather than writing a solver.

## Handoff

Split only independent work in disjoint files. Send corrections to the same builder. The builder [lands the original change](../../../AGENTS.md#coordinating). The coordinator checks the deployed version with `bun run live <commit>` and repeats play only for a risk peculiar to the live site.

The coordinator owns `AGENTS.md`. Before retiring a workspace, check it holds no other work, abandon its empty change, run `jj workspace forget <name>` and delete its folder.
