// What the hand that draws the crayon sky (crayon-sky-worker.js) and the dome that hangs it
// (crayon-sky.js) must agree on.
export const TILE = 512 // px a side of each piece handed over
export const SHEET = TILE * 6 // px across the round sheet
export const REACH = 95 // degrees from the zenith to the sheet's rim, a little past the horizon
export const SUNSET = {
	heading: Math.atan2(-0.78, 0.29), // where night.js sets the sun
	up: 6, // degrees
	halo: 5, // sun radii from the sun's middle to the edge of its halo
}
