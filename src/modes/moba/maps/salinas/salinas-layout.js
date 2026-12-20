import { tune } from '../../tune.js'
import { sharedCourtLayout, sharedCourtTune } from '../shared-court.js'

export function salinasLayout() {
	return sharedCourtLayout('salinas', salinasLayoutTune())
}

// Salinas's tune in metres, captured once per restart.
export function salinasLayoutTune() {
	return sharedCourtTune(tune.salinas)
}
