---
name: orchestrate
description: Coordinate several DodgeThis threads when a job spans areas or Oskar leaves you in charge.
---

# Orchestrate

While Oskar playtests, name one [live editor](../../../AGENTS.md#coordinating). Keep immediate tweaks with that editor.

## The brief

Give each outcome one owner. Split work only when files are disjoint and neither outcome depends on unlanded edits. Otherwise keep it together or wait. Send corrections to the same builder.

“[Outcome for the player]. You own [files]. Pass when [observable result]. [Name] integrates.”

Name the skill, visual target where relevant and cheapest [check](../../../docs/verify.md). Live builders use static checks only. Use the machine serving Oskar's playtest for live work. Compare timings on the same machine.

## Handoff

1. Start parallel writers with Arbe `checkout: "own"` on the editor's runner in the same jj repository. Each stays in its assigned workspace.
2. When ready, the builder runs `jj st`, sends the snapshot commit ID and paths, then pauses until the editor confirms pickup.
3. The editor checks the diff against pending edits for overlap, resolves conflicts with the owner and brings only ready paths into shared `main` locally. Verify the combined result and play through any changed route before sharing it.

The coordinator owns `AGENTS.md` and arranges [independent review](../../../AGENTS.md#coordinating) when needed. Follow [Proving](../../../AGENTS.md#proving) for screenshots, clips and pages. Give `reviews/items.json` one owner.
