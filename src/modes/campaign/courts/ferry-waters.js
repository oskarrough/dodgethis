import { catalogue } from '../catalogue.js'
import { districts } from '../districts.js'

// Four lands, four mouths over the dry dock. A land's water runs once you have done a deed there.
// Any three deeds float the ferry, wherever you did them.
const lands = [
	{ name: 'water', clay: 'lagoon', x: -15, south: false },
	{ name: 'heltborg', clay: 'jade', x: -12.95, south: false },
	{ name: 'mirrors', clay: 'indigo', x: -15.05, south: true },
	{ name: 'altamesa', clay: 'sienna', x: -12.95, south: true },
]
const landOf = new Map(
	districts.flatMap(({ name, levels }) =>
		levels.map((level) => [catalogue.get(level).island, name.toLowerCase()]),
	),
)

// One entry for every deed, naming the land whose water it lets go.
export function ferryDeeds(cleared, { bell, rescue, little }) {
	const deeds = [...cleared].map((island) => landOf.get(island) ?? 'water')
	if (bell) deeds.push('heltborg')
	if (rescue) deeds.push('mirrors')
	if (little) deeds.push('water') // the doorkeeper's three are up, and their lamp burns
	return deeds
}

const north = 83.15
const south = 87.35
const lip = 1.83
const low = 1.3 // on the south bank, under Barquero's feet

export function buildMouths({ block }) {
	for (const { clay, x, south: far } of lands) {
		// The first comes off the high channel, the second out of the orange tree's terrace.
		if (!far) {
			block(clay, x, north - 0.84, 1.04, 1.7, lip - 0.22, lip, 0.05)
			continue
		}
		block('biscuit', x, south + 1.72, 1, 0.84, -9, low + 0.06)
		block(clay, x, south + 1.72, 1.12, 0.96, low + 0.02, low + 0.2, 0.05)
		block(clay, x, south + 0.84, 0.9, 1.7, low - 0.22, low, 0.05)
	}
}

export function pourMouths(flow) {
	const mouths = lands.map(({ name, x, south: far }) => ({
		name,
		water: flow.spill({
			cx: x,
			width: 0.8,
			footWidth: 1.25,
			lipY: far ? low : lip,
			lipR: 0.22,
			lipZ: far ? south : north,
			throwZ: 0.42,
			dirZ: far ? -1 : 1,
		}),
	}))
	return {
		run(deeds) {
			for (const { name, water } of mouths) water.visible = deeds.includes(name)
		},
		remove: () => mouths.forEach(({ water }) => water.removeFromParent()),
	}
}
