// Every setting a level is written with must survive Studio's copy and reload.
import { json, readDraft } from '../src/modes/campaign/editor/index.js'
import { buildArchitecture, levelEncounter, simulationLayout } from '../src/modes/campaign/level.js'
import { previewEncounter } from '../src/modes/campaign/sim.js'
import { trials } from '../src/modes/campaign/playground-trials.js'
import { levelIds } from '../src/modes/campaign/progress.js'

// The mesa's own stone is left out: this is about settings, not about finding room.
const bounds = { halfX: 1000, halfZ: 1000 }
const lost = (written, back, path) => {
	if (written === null || typeof written !== 'object') return written === back ? [] : [path]
	return Object.entries(written).flatMap(([key, value]) =>
		value === undefined ? [] : lost(value, back?.[key], `${path}.${key}`),
	)
}
function check(name, authored, architecture) {
	try {
		const back = readDraft(json(authored), [], architecture, bounds, () => architecture, false, {
			...authored,
			architecture,
		})
		for (const path of lost(authored, back, name)) fail(`${path} is dropped or changed`)
	} catch (error) {
		fail(`${name} is refused: ${error.message}`)
	}
}
// The editor previews every draft it opens, so each authored level must preview without failing.
// Where a piece may stand is Studio's business, not the preview's, so nothing sweeps here.
const anywhere = { sweepObstacles: () => null }
function preview(name, draft, architecture) {
	try {
		previewEncounter(
			simulationLayout(draft, architecture, false),
			architecture?.stonework ?? [],
			() => 0,
			anywhere,
		)
	} catch (error) {
		fail(`${name} fails in the editor preview: ${error.constructor.name}: ${error.message}`)
	}
}
function fail(what) {
	console.error(`Studio copy and reload: ${what} (src/modes/campaign/editor/index.js)`)
	process.exitCode = 1
}

for (const level of levelIds) {
	const architecture = buildArchitecture(level)
	const encounter = levelEncounter(level, architecture)
	check(`level ${level}`, encounter, architecture)
	preview(`level ${level}`, encounter, architecture)
}
for (const [id, trial] of trials) {
	check(`trial ${id}`, trial)
	preview(`trial ${id}`, trial)
}
