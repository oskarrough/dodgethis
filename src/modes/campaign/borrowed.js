// The borrowed shot: you have no ball, and the way out is shut by bells you can't ring. Tinaja throws at
// you, so stand where her ball will fly past you into one. Catch it and throw it yourself, and that counts
// too. She can't be broken here: a ball thrown at her is a ball swallowed.
//
// Which throw is coming you can read from where she stands. She has two posts: out in the open she throws
// flat, and behind her own low wall she lobs. The side bell can only be rung from the first. The one behind
// the wall is far easier with a lob, though a flat throw will do it if you stand close to the bell.
//
// With the last bell she sees what she has been doing. She throws no more, nothing already in the air can
// hurt you, and you walk out past her. `encounter.borrowed.z` is the line beyond the gates that wins it.

// One hop after every throw, between posts `stride` metres either side of the middle. She starts in the open.
export const step = { stride: -1.5, lift: 0.24, time: 0.88, afterSpit: 0.5 }
const loft = { flat: 0.28, lob: 1.5 } // gravity on each throw as a share of normal

export const createBorrowed = () => ({ realisedAt: null })

export function createBorrowedRules(state, { player, jars, devices, z, emit, win }) {
	const bells = devices.bells
	return {
		loft: (jar) => (jar.x > jar.home ? loft.flat : loft.lob),
		gulp(jar, ball) {
			ball.gone = true
			emit('gulp', { jar: jar.index, ball: ball.id })
		},
		// After the devices have moved: `t` is this step's time.
		step(t) {
			if (state.realisedAt === null) {
				if (!bells.every((bell) => bell.on)) return
				state.realisedAt = t
				const last = bells.reduce((a, b) => (b.struckAt > a.struckAt ? b : a))
				const { solid } = devices.doorNamed(last.to[0])
				for (const jar of jars) {
					jar.windup = 0
					jar.next = Infinity
					if (jar.hop && t < jar.hop.at) jar.hop = null
				}
				const at = ({ x, y, z }) => ({ x, y, z })
				const gate = { x: solid.x, y: 1, z: solid.z }
				emit('realise', { jar: jars[0].index, ...at(last), gate })
			}
			if (player.z < z) win()
		},
	}
}
