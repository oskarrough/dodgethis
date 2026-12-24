// The borrowed shot: you have no ball, and the way out is shut by bells you can't ring. Tinaja throws at
// you, so stand where her ball will fly past you into one. Catch it and throw it yourself, and that counts
// too. She can't be broken here: a ball thrown at her is a ball swallowed.
//
// Which throw is coming you can read from where she stands. She has two posts: out in the open she throws
// flat, and behind her own low wall she lobs. The side bell can only be rung from the first. The one behind
// the wall is far easier with a lob, though a flat throw will do it if you stand close to the bell.
//
// The next bell calls for you, since nothing here is written down: it sways and chimes a moment after the
// last one rang, and again whenever she lands on the post whose throw suits it.
//
// The first bell stands in plain sight between the two of you, and until it has rung she throws at it rather
// than at you, wherever you have wandered. Only out by the side bell does she throw at you from the start.
//
// With the last bell she sees what she has been doing. She throws no more, nothing already in the air can
// hurt you, and you walk out past her. `encounter.borrowed.z` is the line beyond the gates that wins it.

// One hop after every throw, between posts `stride` metres either side of the middle. She starts in the open.
export const step = { stride: -1.5, lift: 0.24, time: 0.88, afterSpit: 0.5 }
const loft = { flat: 0.28, lob: 1.5 } // gravity on each throw as a share of normal

const callAfter = 0.5 // seconds from one bell ringing to the next one calling
const suits = ['any', 'flat', 'lob'] // the throw for each bell, in the order they call

export const createBorrowed = () => ({ realisedAt: null, post: 'flat', callAt: Infinity, rung: 0 })

export function createBorrowedRules(state, { player, jars, devices, z, emit, win }) {
	const bells = devices.bells
	const postOf = (jar) => (jar.x > jar.home ? 'flat' : 'lob')
	function call(t) {
		const next = bells.findIndex((bell) => !bell.on)
		const rung = bells.filter((bell) => bell.on).length
		if (rung > state.rung) state.callAt = t + callAfter
		state.rung = rung
		const [jar] = jars
		const hopping = jar.hop && t >= jar.hop.at
		if (!hopping && postOf(jar) !== state.post) {
			state.post = postOf(jar)
			if (suits[next] === 'any' || suits[next] === state.post)
				state.callAt = Math.min(state.callAt, t)
		}
		if (t < state.callAt) return
		state.callAt = Infinity
		devices.call(next, t, emit)
	}
	const bySideBell = () => player.x < -8 && player.z < 2.5
	return {
		// Time doesn't wait for your feet until the first bell has rung, so standing and watching shows you the trick.
		hurried: () => !bells[0].on,
		aim: () => (bells[0].on || bySideBell() ? null : bells[0]),
		loft: (jar) => loft[postOf(jar)],
		// Always for the other post, even if you stood in her way and she never left this one.
		stride: (jar) => (postOf(jar) === 'flat' ? -1 : 1) * Math.abs(jar.stride),
		gulp(jar, ball) {
			ball.gone = true
			emit('gulp', { jar: jar.index, ball: ball.id })
		},
		// After the devices have moved: `t` is this step's time.
		step(t) {
			if (state.realisedAt === null) {
				if (!bells.every((bell) => bell.on)) return call(t)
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
