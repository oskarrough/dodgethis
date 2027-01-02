# Roadmap

Ekko is a first-person playground high above the clouds. A ball hangs a hand’s breadth from your nose. You have all afternoon to decide what to do about it. One step spends a little of that time.

Read [Game design](../game-design.md) before laying out a level and [World](world.md) before giving the place a name or a face. Home and the campaign set the [look](look.md). Dodgeball and the MOBA are game modes of Ekko, with their own doors under Other games. The campaign is where the work goes now.

What we would like to try next is in [Ideas](ideas.md), sorted by Oskar's vote. Cut in is ready to try on Level 5. Leave a Maybe until Oskar says so.

## What stands in the World

> the game feels alive, in sackboy the menu IS the game. i love that.

From the Aqueduct you can set off for Water, Mirrors, Altamesa or Heltborg. Explore freely. A win opens the next Challenge in that land, not the road to it. You can go back for a rematch or take another road whenever you like. Arcade puts the same Challenges side by side and shares your wins. See the [order in each land](../src/modes/campaign/districts.js) and the [feature map](feature-map.md).

On the walk, time passes freely. You carry one ball and can call it back with an empty hand. A spent or lost ball returns on its own. In most fights you begin empty-handed, movement spends time and you have to catch your next ball.

Keep addresses, names and breadcrumbs out of Sentry. Count each [World milestone](../src/modes/campaign/progress.js) only once per new save.

After a first win, the creature you beat can point the way to a Challenge you haven’t won yet. At the Baths, a lone Heron studies his reflection in the pool.

You can earn ferry passage without a fight. Open the bell stair, make the rescue at the Sluice and wake the doorkeeper’s three little ones. Each counts as much as a new Challenge win.

## Where the walk goes

Leave discoveries out of the catalogue.

The neighbourhood changes as you go, so returning to the Aqueduct should feel like coming home. There's no checklist to tick off. Each region owes us a new verb.

## Where the fights go

> combination of ranged and melee chasers is best, ala superhot i have to admit. it just feels like your every move makes a difference.

Keep Levels 12 to 15 much more competitive than the rest, as Oskar asked. They’re on Altamesa’s red terrace. Send somebody running at you while somebody else throws, so that every step you take changes what both of them do. See [The pursuit](../game-design.md#the-pursuit).

On Bajada, where you fight your way down from one landing to the next, Oskar said:

> super nice!! it has a very clear idea

Aim for that clarity and for the surprise of The step back, where the way to catch a ball is to leap backwards off the balcony.

Most fights are halfway puzzles with delicate timings. Try a new floor in one fight and see whether it gives the player a new decision before laying it anywhere else.

## Open questions

Let Oskar judge these in play:

- Does Peaje work as someone’s very first fight? It opens Altamesa.
- In The step back, how soon should the jars below the balcony throw?
- In the glazier’s yard, do you aim for the sand to slow down, then want the ice again?
- Should the walk keep its single ball? When should it come back on its own?
- What can you see from the Aqueduct without being told where to look?
- What has changed when you return to the quay?
- Where did Oskar actually look?

## The inhabitants

Some levels need no enemies. Give each thing in them a rule we can use again somewhere else.

The editor already lets you wire plates, levers, targets and sockets to doors and portals. In Peaje a Snapper can hold a plate down for you. In The borrowed shot you can make Tinaja ring the bells for you. Try moving platforms, deflectors and launchers when a puzzle calls for them.

Stand on a plate to open a portal. Can you throw a ball through it to hit the switch that keeps it open when you step off?

Build such encounters from pieces we can move about in the editor. If a throw we never planned for solves the puzzle, watch the replay before deciding it’s a bug.

## Later

- Try balls that fly straight and fast, ricochet or float when we find a puzzle the ordinary ball cannot give us.
- In co-op, a friend could call a pass, then step onto a plate while the ball flies to the spot they just left. Or strike the ball in flight to send it on faster. Give two players a trick neither can do alone. Explore the existing multiplayer work first. Whose footsteps advance time?
- Let players share a level they’ve beaten, with their own replay tucked away as a hint.
