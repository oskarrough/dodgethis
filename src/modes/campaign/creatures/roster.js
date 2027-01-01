// Every creature that isn't a pot, declared once. The name is the one `keep` gives its state in sim.js.
// `view(root, own, jewel)` is built the first time a frame holds that state, `voice` is the fact kind
// whose `act` plays the sound `<voice>.<act>` (sound-uses.js), `distant` lets it fade out with distance.
import { createAlfilsView } from './alfil-view.js'
import { createKingView } from './king-view.js'

export const roster = {
	king: { view: createKingView, voice: 'king', how: { rateJitter: 0.04 } },
	flyer: { voice: 'guacharo', distant: true },
	// No creature: how far the ball from the kiln has burned (sim.js). The glove draws it (scorch.js).
	heat: {},
	// Pocket Puffer riding in the player's glove (sim.js / pocket-puffer.js).
	puffer: {},
	// Alfil: upright ceramic fencer opponent (creatures/alfil.js).
	alfils: { view: createAlfilsView },
	// He lives in a pot's coat, so he keeps no state of his own.
	gaban: { voice: 'gaban' },
}
