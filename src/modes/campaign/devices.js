// A plate and a socket hold only while occupied. A target remembers each blow, a lever each pull.
// A door sinks while any wired input holds, and rises again once its slot is clear.

export const plateHalf = 0.75 // metres, a square slab
export const target = { r: 0.32, y: 1.2, post: 0.1 } // the bell's radius and centre height, the post's half width
export const lever = { y: 0.65, post: 0.17, length: 0.46, tilt: -0.52 }
export const socket = { r: 0.33, y: 1.15, post: 0.15, stem: 0.87 }
export const doorTravel = 0.15 // world seconds to sink or rise the whole way
const sink = 0.05 // an open door sits just under the paving

export const triggers = ['plate', 'target', 'lever', 'socket']

// State is indexed within each kind, in plan order, even when an island is rebuilt.
export function deviceGroups(list) {
	return Object.fromEntries(
		[...triggers, 'door'].map((kind) => [kind + 's', list.filter((d) => d.device === kind)]),
	)
}

// Live solids, moved in place, so every list that shares them sees the door where it is.
// A piece stands on the floor at its own `y` (0 on the mesa; the deck's height on a raised island).
export function createDevices(list = []) {
	const groups = deviceGroups(list)
	const doors = groups.doors.map((d) => ({
		id: d.id,
		solid: { x: d.x, z: d.z, halfX: d.halfX, halfZ: d.halfZ, height: d.height, bottom: 0 },
		base: d.y ?? 0,
		full: d.height,
		travel: d.travel ?? doorTravel, // a door may take its own time
		give: d.give ?? 0, // metres a body may lean on it from outside without holding it open
		lift: 0,
	}))
	const posts = []
	function mounted(pieces, spec, height) {
		return pieces.map(({ x, y = 0, z, to = [] }) => {
			posts.push({ x, z, halfX: spec.post, halfZ: spec.post, height: y + height, bottom: y })
			return { x, y: y + spec.y, z, to, on: false }
		})
	}
	const plates = groups.plates.map(({ x, y = 0, z, to = [] }) => ({ x, y, z, to, on: false }))
	// A bell may be bigger (`r`), hang lower (`centre`) or stay rung for good (`stays`).
	const targets = groups.targets.map(
		({ r = target.r, centre = target.y, stays = false, ...d }) => ({
			...mounted([d], { ...target, y: centre }, centre - r * 0.6)[0],
			r,
			stays,
			struckAt: -Infinity,
			litAt: -Infinity, // when it last came on; another blow to a bell that stays rung leaves this alone
			calledAt: -Infinity,
		}),
	)
	const levers = mounted(groups.levers, lever, lever.y)
	const sockets = mounted(groups.sockets, socket, socket.stem)
	const switches = { plates, targets, levers, sockets }
	const inputs = Object.values(switches).flat()
	// The two mouths share a wire. With no switch attached the way stands open.
	// Power follows the live switches, including immediately after a restore.
	const pairs = new Map()
	for (const d of list) {
		if (d.device !== 'portal') continue
		const end = { at: d, yaw: (-(d.turn ?? 0) * Math.PI) / 2 }
		const pair = pairs.get(d.id)
		if (pair) pair.b = end
		else {
			const wires = inputs.filter((t) => t.to.includes(d.id))
			pairs.set(d.id, { a: end, powered: () => !wires.length || wires.some((t) => t.on) })
		}
	}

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
			return dx * dx + dz * dz < (b.r - door.give) ** 2
		})
	}

	const presses = (plate, b) =>
		Math.abs((b.y ?? 0) - plate.y) < 0.1 &&
		Math.abs(b.x - plate.x) <= plateHalf &&
		Math.abs(b.z - plate.z) <= plateHalf

	// What stands open or lit, fit to carry into another sim whose clock starts afresh.
	function state() {
		const now = { doors: doors.map((d) => d.lift) }
		for (const kind in switches) now[kind] = switches[kind].map((t) => (t.on ? 1 : 0))
		return now
	}

	return {
		any: list.length > 0,
		portalPairs: [...pairs.values()].filter((pair) => pair.b),
		solids: [...doors.map((d) => d.solid), ...posts],
		// Bells for the ball's contact test, by index. The caller decides what is a fresh blow.
		bells: targets,
		levers,
		sockets,
		// Which door this solid is and how far it had sunk, so a mark on it can ride along.
		doorOf(solid) {
			const index = doors.findIndex((d) => d.solid === solid)
			if (index < 0) return undefined
			return { index, lift: doors[index].lift, travel: doors[index].full + sink }
		},
		doorNamed: (id) => doors.find((d) => d.id === id),
		pull(index, emit) {
			const l = levers[index]
			l.on = !l.on
			emit('lever', { lever: index, on: l.on, x: l.x, y: l.y, z: l.z })
		},
		seat(index, emit) {
			const s = sockets[index]
			if (s.on) return false
			s.on = true
			emit('socket', { socket: index, x: s.x, y: s.y, z: s.z })
			return true
		},
		occupied: () => sockets.some((s) => s.on),
		release() {
			for (const s of sockets) s.on = false
		},
		strike(index, now, emit, recoil) {
			const t = targets[index]
			if (!t) return
			if (!t.on) t.litAt = now
			t.on = t.stays || !t.on
			t.struckAt = now
			t.recoil = recoil
			emit('strike', { target: index, on: t.on, x: t.x, y: t.y, z: t.z })
		},
		// An unrung bell stirs by itself, to be noticed.
		call(index, now, emit) {
			const t = targets[index]
			t.calledAt = now
			emit('chime', { target: index, x: t.x, y: t.y, z: t.z })
		},
		// `weights` press plates; `bodies` are discs that hold a door open while they stand in it.
		step(dt, weights, bodies, emit) {
			plates.forEach((plate, index) => {
				const down = weights.some((b) => presses(plate, b))
				if (down !== plate.on) emit('plate', { plate: index, down, x: plate.x, z: plate.z })
				plate.on = down
			})
			const held = new Set()
			for (const t of inputs) if (t.on) for (const id of t.to) held.add(id)
			doors.forEach((door, index) => {
				const open = held.has(door.id)
				const before = door.lift
				if (open) door.lift = Math.min(1, door.lift + dt / door.travel)
				else if (door.lift > 0 && !blocked(door, bodies))
					door.lift = Math.max(0, door.lift - dt / door.travel)
				if (door.lift === before) return
				const starting = open ? before === 0 : before === 1
				if (starting) emit('door', { door: index, open, x: door.solid.x, z: door.solid.z })
				place(door)
			})
		},
		openWiredDoors() {
			for (const door of doors) {
				if (!inputs.some((t) => t.to.includes(door.id))) continue
				door.lift = 1
				place(door)
			}
		},
		state,
		// The view also needs to know when each bell was struck, by this sim's clock.
		frame: () => ({
			...state(),
			recoil: targets.map((t) => t.recoil),
			struckAt: targets.map((t) => t.struckAt),
			litAt: targets.map((t) => t.litAt),
			calledAt: targets.map((t) => t.calledAt),
		}),
		snapshot() {
			return this.frame()
		},
		restore(s) {
			for (const kind in switches) switches[kind].forEach((t, i) => (t.on = !!s[kind]?.[i]))
			targets.forEach((t, i) => {
				t.recoil = s.recoil?.[i]
				t.struckAt = s.struckAt?.[i] ?? -Infinity
				t.litAt = s.litAt?.[i] ?? -Infinity
				t.calledAt = s.calledAt?.[i] ?? -Infinity
			})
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
