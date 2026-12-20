export { scenery } from './flagfall-scenery.js'
export { cover, kerbs, corePlinth } from './flagfall-stone.js'
import { sharedCourtGround } from '../shared-court-view.js'

// Flagfall's ground, drawn by map.js in place of the lane's (see ../shared-court-view.js).
export const ground = (scope) => sharedCourtGround(scope, 'flagfall')
