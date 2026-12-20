// Plates, targets and doors: pieces that feel a weight or a blow and open a door.
// A plate or a target names the doors it opens; nothing else connects them.
// A plate holds while something stands on it. A target flips between on and off with each fresh
// blow and keeps its state until the court starts over.
// A door sinks into its slot while anything wired to it holds, and rises again once its slot is clear.

export const plateHalf = 0.75 // metres, a square slab
export const target = { r: 0.32, y: 1.2, post: 0.1 } // the bell's radius and centre height, the post's half width
export const doorTravel = 0.15 // world seconds to sink or rise the whole way
const sink = 0.05 // an open door sits just under the paving

export const triggers = ['plate', 'target']

// Live solids, moved in place, so every list that shares them sees the door where it is.
// A piece stands on the floor at its own `y` (0 on the mesa; the deck's height on a raised island).
export function createDevices(list = []) {
	const doors = list
		.filter((d) => d.device === 'door')
		.map((d) => ({
			id: d.id,
			solid: { x: d.x, z: d.z, halfX: d.halfX, halfZ: d.halfZ, height: d.height, bottom: 0 },
			base: d.y ?? 0,
			full: d.height,
			lift: 0,
		}))
	const plates = list
		.filter((d) => d.device === 'plate')
		.map((d) => ({ x: d.x, y: d.y ?? 0, z: d.z, to: d.to ?? [], down: false }))
	const targets = list
		.filter((d) => d.device === 'target')
		.map((d) => ({ x: d.x, y: (d.y ?? 0) + target.y, z: d.z, to: d.to ?? [], on: false }))
	const posts = list
		.filter((d) => d.device === 'target')
		.map((d) => ({
			x: d.x,
			z: d.z,
			halfX: target.post,
			halfZ: target.post,
			height: (d.y ?? 0) + target.y - target.r * 0.6,
			bottom: d.y ?? 0,
		}))

	function place(door) {
		const travel = door.full + sink
		door.solid.bottom = door.base - door.lift * travel
		door.solid.height = door.base + door.full - door.lift * travel
	}
	for (const door of doors) place(door)

	// Anything whose body reaches into the door's full height keeps it from rising.
	function blocked(door, bodies) {
		const o = door.solid
		return bodies.some((b) => {
			const rise = (b.y ?? 0) - door.base
			if (rise >= door.full || rise < -2) return false
			const dx = Math.max(0, Math.abs(b.x - o.x) - o.halfX)
			const dz = Math.max(0, Math.abs(b.z - o.z) - o.halfZ)
			return dx * dx + dz * dz < b.r * b.r
		})
	}

	const on = (plate, b) =>
		Math.abs((b.y ?? 0) - plate.y) < 0.1 &&
		Math.abs(b.x - plate.x) <= plateHalf &&
		Math.abs(b.z - plate.z) <= plateHalf

	return {
		any: list.length > 0,
		solids: [...doors.map((d) => d.solid), ...posts],
		// Bells for the ball's contact test, by index. The caller decides what is a fresh blow.
		bells: targets,
		strike(index, emit) {
			const t = targets[index]
			if (!t) return
			t.on = !t.on
			emit('strike', { target: index, on: t.on, x: t.x, y: t.y, z: t.z })
		},
		// `weights` press plates; `bodies` are discs that hold a door open while they stand in it.
		step(dt, weights, bodies, emit) {
			plates.forEach((plate, index) => {
				const down = weights.some((b) => on(plate, b))
				if (down !== plate.down) emit('plate', { plate: index, down, x: plate.x, z: plate.z })
				plate.down = down
			})
			const held = new Set()
			for (const t of [...plates.filter((p) => p.down), ...targets.filter((t) => t.on)])
				for (const id of t.to) held.add(id)
			doors.forEach((door, index) => {
				const open = held.has(door.id)
				const before = door.lift
				if (open) door.lift = Math.min(1, door.lift + dt / doorTravel)
				else if (door.lift > 0 && !blocked(door, bodies))
					door.lift = Math.max(0, door.lift - dt / doorTravel)
				if (door.lift === before) return
				const starting = open ? before === 0 : before === 1
				if (starting) emit('door', { door: index, open, x: door.solid.x, z: door.solid.z })
				place(door)
			})
		},
		frame() {
			return {
				plates: plates.map((p) => (p.down ? 1 : 0)),
				targets: targets.map((t) => (t.on ? 1 : 0)),
				doors: doors.map((d) => d.lift),
			}
		},
		snapshot() {
			return this.frame()
		},
		restore(s) {
			plates.forEach((p, i) => (p.down = !!s.plates[i]))
			targets.forEach((t, i) => (t.on = !!s.targets[i]))
			doors.forEach((d, i) => {
				d.lift = s.doors[i]
				place(d)
			})
		},
	}
}

// Between two recorded frames a door is part way; the switches keep the earlier state.
export function devicesBetween(a, b, k) {
	if (!a) return undefined
	if (!b || !k) return a
	return { ...a, doors: a.doors.map((lift, i) => lift + ((b.doors[i] ?? lift) - lift) * k) }
}
