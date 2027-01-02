import { bajadaLevel, spillwayLevel } from '../catalogue.js'
import { buildBajada } from './bajada.js'
import { buildSpillway } from './spillway.js'
import { buildStepBack } from './step-back.js'

// The fights with a court built for them alone. A direct link and the World both get it here.
export function ownCourt(level, encounter) {
	if (encounter?.balcony) return buildStepBack(encounter.balcony)
	if (level === bajadaLevel) return buildBajada()
	if (level === spillwayLevel) return buildSpillway()
	return null
}
