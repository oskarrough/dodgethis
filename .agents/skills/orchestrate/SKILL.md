---
name: orchestrate
description: Coordinate several DodgeThis threads when a job spans areas or Oskar leaves you in charge.
---

# Orchestrate

## The brief

Give each outcome one owner. Split work only when files are disjoint and neither outcome depends on unlanded edits. Otherwise keep it together or wait. Send corrections to the same builder.

“[Outcome for the player]. You own [files]. Pass when [observable result].”

Name the skill, visual target where relevant and cheapest [check](../../../docs/verify.md). Builders play their own work in a browser before they push. Compare timings on the same machine.

## Handoff

1. Start parallel writers with Arbe `checkout: "own"`. Each stays in its assigned workspace.
2. The builder [pushes its own playable work](../../../AGENTS.md#coordinating) and reports the commit, a link, a picture and what nobody has checked. The coordinator confirms it on the live site before telling Oskar.
3. Land the original change with `jj rebase`. Never copy its files into a new commit or use `jj duplicate`: the original stays behind and nobody can tell whether it landed.
4. When the builder is done, check the workspace holds no other work, abandon its empty change, run `jj workspace forget <name>` and delete its folder.

The coordinator owns `AGENTS.md` and arranges [independent review](../../../AGENTS.md#coordinating) when needed. Follow [Proving](../../../AGENTS.md#proving) for screenshots, clips and pages. Give `reviews/items.json` one owner.
