import * as THREE from 'three'
import { pigment } from './architecture-view.js'
import { clayColors, clayPalette } from './light.js'

// A hint of Gnomon on the floor of Altamesa's hollow: one cut pillar on a dial of twelve marks,
// and the hollow's own static sun lays its shadow across the hour. No tick and no fight. It sits
// west of the second flight, so you pass it on your left all the way down the stair.

const DIAL = { count: 12, inner: 1.12, outer: 1.42, hourInner: 1.02, hourOuter: 1.5 }
const MARK = { width: 0.075, thick: 0.014, lift: 0.012 }
const PIN = { width: 0.46, height: 2.35, sink: 0.6, bevel: 0.05 }

export function buildGnomonHint(world, parts, at) {
	const { x, y, z } = at
	// The pillar is the one solid piece. Its clay, collider and cast shadow come from the island.
	world.block('slate', x, z, PIN.width, PIN.width, y - PIN.sink, y + PIN.height, PIN.bevel)

	// The sun casts a point at height h to (x, z) + (-sun.x, -sun.z) * h, so the shadow's line on
	// the floor points along the sun's opposite. Set one mark on that line, and the rest follow.
	const sun = clayPalette.light.dir
	const reach = Math.hypot(sun[0], sun[2])
	const hour = Math.atan2(-sun[0] / reach, -sun[2] / reach)
	for (let i = 0; i < DIAL.count; i++) {
		const angle = hour + (i * Math.PI * 2) / DIAL.count
		const [near, far] = i === 0 ? [DIAL.hourInner, DIAL.hourOuter] : [DIAL.inner, DIAL.outer]
		const mid = (near + far) / 2
		const dx = Math.sin(angle)
		const dz = Math.cos(angle)
		const mark = new THREE.BoxGeometry(MARK.width, MARK.thick, far - near).toNonIndexed()
		// Parts merge with the island's clay, which is unindexed as well.
		mark.rotateY(angle)
		mark.translate(x + dx * mid, y + MARK.lift + MARK.thick / 2, z + dz * mid)
		parts.push(pigment(mark, clayColors.umber))
	}
}
