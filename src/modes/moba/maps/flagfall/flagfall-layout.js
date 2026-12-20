import { tune } from '../../tune.js'
import { sharedCourtLayout, sharedCourtTune } from '../shared-court.js'

export function flagfallLayout() {
	return sharedCourtLayout('flagfall', flagfallLayoutTune())
}

// Flagfall's tune in metres, captured once per restart.
export function flagfallLayoutTune() {
	return sharedCourtTune(tune.flagfall)
}
