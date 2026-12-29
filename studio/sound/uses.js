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
// A sound on trial (`trial` in sound-uses.js) keeps its old version until Oskar has chosen.
export const onTrial = (id) => !!sounds[id]?.was
export const playOldUse = (audio, id) =>
	onTrial(id) ? how(id, playOld)(audio) : playUse(audio, id)

// What both boards offer to compare: old and new, alone and as the whole attack, the blow as long after its warning
// as in a fight.
export function comparisons(audio, id) {
	const attack = Object.values(attacks).find(({ warning, blow }) => warning === id || blow === id)
	const whole = (one) => () => {
		one(audio, attack.warning)
		setTimeout(() => one(audio, attack.blow), attack.after * 1000)
	}
	const changed = attack && (onTrial(attack.warning) || onTrial(attack.blow))
	return [
		...(onTrial(id)
			? [
					{ key: 'O', text: 'old', play: () => playOldUse(audio, id) },
					{ key: '␣', text: 'new', play: () => playUse(audio, id) },
				]
			: []),
		...(changed ? [{ key: 'Q', text: 'old attack', play: whole(playOldUse) }] : []),
		...(attack
			? [{ key: 'W', text: changed ? 'new attack' : 'whole attack', play: whole(playUse) }]
			: []),
	]
}
