// Every sound on the board, in one list. Each mode keeps its own table, since modes never import each other, and
// the board joins them: sounds with the same source share a group, whichever mode plays them.
import * as moba from '../../src/modes/moba/sounds.js'
import { uses as table, facts, silentByChoice } from '../../src/modes/moba/sound-table.js'
import {
	attacks,
	playBuiltIn,
	playOld,
	playSound,
	sounds,
} from '../../src/modes/campaign/sound-uses.js'

const twice = Object.keys(sounds).filter((id) => table[id])
if (twice.length) throw new Error(`Two sounds share an id: ${twice.join(', ')}`)
export const uses = { ...table, ...sounds }
export { facts, silentByChoice }

// What the game plays for a use now, on its bus.
const play =
	(tablePlay) =>
	(audio, id, point = null, gain = 1, ...extra) =>
		sounds[id]
			? audio.onBus(sounds[id].bus, () => playSound(id, { gain }))
			: tablePlay(audio, id, point, gain, ...extra)
export const playUse = play(moba.playUse)
export const playOwn = play(moba.playOwn)

// Past a picked file, or, for a sound on trial, as it was before.
const how = (id, act) => (audio) => audio.onBus(sounds[id].bus, () => act(id))
export const builtInUse = (id) => sounds[id] && how(id, playBuiltIn)
export const oldUse = (id) => sounds[id]?.was && how(id, playOld)
// The warning and the blow it belongs to, for a creature that attacks.
export const attackOf = (id) =>
	Object.values(attacks).find(({ warning, blow }) => warning === id || blow === id)
