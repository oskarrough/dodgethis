// The low rim where the bridge from Level 7 meets Level 2's yard. The way in is a slot not much wider than
// you are, and walking straight at Level 6 used to stop you against the stone beside it. Coming off the
// bridge you now step over it. From the yard it is still a fence, since beyond most of it is the drop.
//
// Hook: wrap the World's own walk, `overTheRim(walk, stonework)`. Fights and balls keep the stone as it is.

const RIM = { z: 70, from: -6.5, to: 0.6, top: 1.32 } // metres in the World
const TREAD = 0.255 // metres you step up on foot, the walk's own step

export function overTheRim(walk, stonework) {
	const rim = new Set(
		stonework.filter(
			(o) =>
				o.halfZ < 0.3 &&
				Math.abs(o.z - RIM.z) < 0.01 &&
				Math.abs(o.height - RIM.top) < 0.01 &&
				o.x - o.halfX < RIM.to &&
				o.x + o.halfX > RIM.from,
		),
	)
	return (p, wasY, slide) => {
		const rise = RIM.top - wasY
		const off = p.z > RIM.z || p.z < RIM.z - 1.5 || p.x < RIM.from || p.x > RIM.to
		if (off || p.vz <= 0 || !p.grounded || rise <= 0 || rise > 0.7) return walk(p, wasY, slide)
		return walk(p, Math.max(wasY, RIM.top - TREAD + 0.01), (at, o) => {
			if (!rim.has(o)) slide(at, o)
		})
	}
}
