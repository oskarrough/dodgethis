// How loud running water is at a distance: full level at the source, falling smoothly to true silence at
// twice its reach, with nothing left over beyond. Quadratic, so half the way out is a quarter of the level.
export function earshot(distance, reach, level) {
	return level * (1 - Math.min(1, distance / (2 * reach))) ** 2
}
