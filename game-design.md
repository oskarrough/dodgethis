# Game design

In the first-person campaign, each level should give the player one good idea. Before laying the first stone, say what you hope they'll discover, in their words: “If I step aside at the last moment, he'll bite the wall.” Keep that line out of the game. It belongs to the player.

The questions below are for the designer. Pick the one that makes you doubt your first idea. Imagine two very different ways the next few seconds could go, then decide which one you'd most like to put in someone's hands.

## Mischief

_What would I do twice just to see it happen again?_

Leave the player room to fool about, even while choosing a level or waiting for a friend. Give the world a good answer to something nobody asked the player to do.

## The first encounter

_If I came here straight from the last level, what would I try out of habit? What would surprise me enough to try something else?_

Give each new creature a level where it gets the first move. Let the player see it approach, commit to an attack and suffer the consequences of a miss. Start it alone, or put enough stone between the player and the rest of the company to watch a whole exchange. A new way to move or a first fight on the stairs deserves the same courtesy.

Give the player another chance to enjoy the trick before you put a twist on it. A Snapper might first charge you with a wall at your back. A sidestep finishes him. Round the bend there's another, but this time the wall is on your left. Now you choose where to stand.

In the free World the player may come at a creature from any side, so teach the lesson from every direction it can be met. A creature that is merely at rest invites a Challenge when the player beckons it; a trigger in the floor does not.

A long level can carry several such turns. When a fight feels like a sudden leap, look for the lesson we skipped before shortening the fight. By the time the flock comes down Heltborg's causeway under fire from the balcony, the player should know what happens when one Heron misses.

## The family resemblance

_If I put Tinaja in Botijo’s place, would the player have to change a single step?_

Try the exchange in your head. A different whistle may tell me which jar spat at me, but if the same sidestep saves me from both, I need never listen. Give me a reason to be glad I recognised the whistle.

The same goes for the inhabitants that are not enemies. If the stone statue presses a plate, then a Snapper, a chair or the player may press it too, and the door need never ask who it was.

## The price of a glance

_What would I like to know so badly that I’d let that ball come a little closer?_

A ball hangs just beyond the reach of your glove. Somewhere behind you a Snapper rattles. You can turn to look, but [while you turn](src/modes/campaign/index.js) the ball travels. Try putting the Snapper at the edge of the player’s sight instead. A few paces along the parapet can change the price of a glance.

Leave your only ball in a socket and the gate stays open. What waits on the far side that makes you wish you had it back? If the answer is a long walk to fetch it, spare us the walk.

## The creature and the level

_What can this creature do for me that I can't do for myself? Which of its habits have we mistaken for a law of nature?_

Design the two together. Every new creature should give the player something new to do, not merely something new to shoot. Read how the creature actually [moves and aims](src/modes/campaign/sim.js) before choosing its perch. Compare the [distances in metres](src/modes/campaign/levels.json) with [speeds and timings](src/modes/campaign/tune.js) in world time. Standing still gives the player time to think. Turning to face a second threat spends some of it.

Suppose we want the player to catch one Puffer's shot and throw it into the next as it swells. Work out when the ball comes within reach, how far the player must turn and when the return reaches the second fish. If the moment slips by unseen, try moving the fish closer together, staggering their breaths or letting them stay fat a little longer. Their habits are ours to change. Check what a change to the species does to the other levels where it lives.

## The view from the paving

_Where will I be looking when the wonderful thing happens? If I take away this wall, what decision disappears with it?_

If a Heron has just driven its bill into the paving, the player is probably looking down. Put Tinaja on a balcony directly overhead and her first throw may come as a nasty surprise. Could the arch behind the bird frame her instead, so that as the Heron draws itself upright, your eye travels up with it and finds her there?

## The second attempt

_What would I do differently if I could go back just one second? What did the level show me that gave me that idea?_

On most levels, a first death is welcome if the player is already eager to try something specific. The replay can show you what hit you. The warning must be visible or audible while you can still do something about it. A player who spots it on the first attempt deserves the win.

## The winning replay

_Where would I pause my own replay and say, “Hang on. I could have done both at once”?_

Leave a quicker way through. A cautious player can wait behind a pier for each throw. A bold one might catch the first ball on the run and break the next jar before it spits. Watch for stretches where even a perfect run must wait for the next arrival. The best invitation to beat your time is spotting a chance you missed in your own winning replay.

Watch the run once for the player who planned it and once for the friend who missed the planning. Can the friend see that you meant to make the Snapper hit the wall, or does it look as though you got away with it?

## The return journey

_What tells me I’ve been here before?_

Show what the player has done in the place itself. A secret stair stays open, and the creature still takes rematches.

## The playtest

_If the player wins without discovering our trick, did we hide it too well, or have they found a better one?_

For a [playtest](docs/verify.md#routes), send Oskar straight into the level without giving away the trick. Find out what he tried after the first death and what he'd do faster after the first win. An unexpected solution worth doing twice is worth keeping.
