// The borrowed shot: you have no ball, and the way out is shut by bells you can't ring. Tinaja throws at
// you, so stand where her ball will fly past you into one. Catch it and throw it yourself, and that counts
// too. She can't be broken here: a ball thrown at her is a ball swallowed. Until you first win in the World
// it glances off her instead, in an arc, and rings the next bell for you.
//
// Which throw is coming you can read from where she stands. She has two posts: out in the open she throws
// flat, and behind her own low wall she lobs. Hide behind the side bell and she throws at it from either.
// The one behind the wall is the puzzle: you must stand close to the wall beside it, or she throws past it.
// Until you first win in the World (`encounter.borrowed.first`) it forgives you too: be anywhere near it on
// its side of the low wall and she throws at the bell. Her ball bursts on whatever it hits, so none lies
// about looking like yours.
//
// The next bell calls for you, since nothing here is written down: it sways and chimes a moment after the
// last one rang, and again whenever she lands on the post whose throw suits it.
//
// And until that first win you see where her next ball is going (`sim.sight`): red dots run
// over the paving to your feet, or gold ones to the bell you have put in the way, which stirs. She holds her fire while
// you have a ball, and the bell you could throw it at keeps calling. Nor does she throw at someone who can't
// see her: look away for long enough and she hops round into view, throws from there and goes home again.
//
// The first bell stands in plain sight between the two of you, and until it has rung she throws at it rather
// than at you, wherever you have wandered, unless you are already hiding behind the side bell.
//
// With the last bell she sees what she has been doing. She throws no more, nothing already in the air can
// hurt you, and you walk out past her. `encounter.borrowed.z` is the line that wins it. In the World that is
// the gateway's mouth, so whoever stops there has won once the gates are down; the trial link's lies beyond them.

// One hop after every throw, between posts `stride` metres either side of the middle. She starts in the open.
export const step = { stride: -1.5, lift: 0.24, time: 0.88, afterSpit: 0.5 }
const wayOut = { x: -9.3, z: 9.5 } // the World's, in the back wall (bell-gable.js)
const loft = { flat: 0.28, lob: 1.5 } // gravity on each throw as a share of normal

const corner = { x: -5.4, z: 3 } // the last bell's, behind the low wall
const again = 2.6 // seconds between calls while you hold a ball
const fume = 0.9 // seconds she stays where you can see how she likes that
const greet = { from: 0.5, apart: 0.45 } // seconds: all three chime in turn as you come in, the one beside you too
const callAfter = 0.5 // seconds from one bell ringing to the next one calling
const suits = ['any', 'any', 'lob'] // the throw for each bell, in the order they call

export const createBorrowed = ({ first = false }) => ({
	...(first && { first }),
	realisedAt: null,
	post: 'flat',
	callAt: Infinity,
	rung: 0,
	...(first && { aimed: -1, greeted: 0 }), // the bell her dots stop at, and how many have said hello
})

export function createBorrowedRules(state, { player, jars, balls, devices, z, emit, win }) {
	const homeZ = jars[0].z
	const posts = [-step.stride, step.stride].map((stride) => jars[0].home + stride)
	// Out of the two places she throws from, because she came to find you.
	const strayed = (jar) =>
		Math.abs(jar.z - homeZ) > 0.05 || posts.every((x) => Math.abs(jar.x - x) > 0.3)
	const yours = (ball) => ball.owner === 'you' && !ball.bounced && !ball.gone
	const bells = devices.bells
	const gates = bells.map((bell) => devices.doorNamed(bell.to[0]))
	const postOf = (jar) => (jar.x > jar.home ? 'flat' : 'lob')
	function call(t) {
		const next = bells.findIndex((bell) => !bell.on)
		const rung = bells.filter((bell) => bell.on).length
		if (rung > state.rung) {
			state.callAt = t + callAfter
			if (state.first && next >= 0) {
				const { x, y, z } = bells.reduce((a, b) => (b.litAt > a.litAt ? b : a))
				const [jar] = jars
				if (jar.hop?.at > t) jar.hop.at = Math.max(jar.hop.at, t + fume)
				emit('vexed', { jar: jars[0].index, x, y, z })
			}
		}
		state.rung = rung
		const [jar] = jars
		const hopping = jar.hop && t >= jar.hop.at
		if (!hopping && postOf(jar) !== state.post) {
			state.post = postOf(jar)
			if (suits[next] === 'any' || suits[next] === state.post)
				state.callAt = Math.min(state.callAt, t)
		}
		if (
			state.first &&
			state.greeted < bells.length &&
			t >= greet.from + greet.apart * state.greeted
		)
			devices.call(state.greeted++, t, emit)
		if (state.first) {
			const aimed = hopping || player.held !== null ? -1 : bells.indexOf(aim())
			const stirred = aimed >= 0 && aimed !== state.aimed && t - bells[aimed].calledAt > callAfter
			state.aimed = aimed
			if (stirred) return devices.call(aimed, t, emit)
			if (player.held !== null && t - bells[next].calledAt > again) state.callAt = t
		}
		if (t < state.callAt) return
		state.callAt = Infinity
		devices.call(next, t, emit)
	}
	// Behind a bell as she sees it, in a wedge that widens the further back you stand.
	function behind(bell) {
		const [jar] = jars
		if (bell.on) return false
		const dx = bell.x - jar.x,
			dz = bell.z - jar.z
		const l = Math.hypot(dx, dz)
		const x = player.x - bell.x,
			z = player.z - bell.z
		const back = (x * dx + z * dz) / l
		return back > 0 && Math.abs(x * dz - z * dx) / l < 1.2 + 0.35 * back
	}
	// The bell you are hiding behind, if it is one she will throw at for your sake.
	function shelter() {
		const [, side, last] = bells
		if (behind(side)) return side
		if (state.first && !last.on && player.x > corner.x && player.z > corner.z) return last
		return null
	}
	// A bell to throw at in your stead: the first until it rings, or the one you hide behind.
	const aim = () => shelter() ?? (bells[0].on ? null : bells[0])
	return {
		// Waiting always brings her next throw. Time slows for your feet only once she draws breath, and not even
		// then while she is throwing at a bell instead of you.
		// Once every bell has rung, the gates sink at full speed even if you stand and watch.
		hurried: () =>
			state.realisedAt !== null
				? gates.some((gate) => gate.lift < 1)
				: !bells[0].on ||
					!!shelter() ||
					(state.first && (player.held !== null || balls.some((ball) => ball.glanced))) ||
					(balls.every((ball) => ball.bounced) && jars.every((jar) => !jar.windup)),
		aim,
		strayed,
		homes: posts.map((x) => ({ x, z: homeZ })),
		// She may come looking for you, but never into the gateway, nor on top of a bell, nor before the way out.
		welcome: (to, r) =>
			to.z >= homeZ &&
			Math.hypot(to.x - wayOut.x, to.z - wayOut.z) > r + 1.6 &&
			bells.every((bell) => Math.hypot(to.x - bell.x, to.z - bell.z) > r + 0.7),
		// From close by, her ball hangs in the air as long as it does from her post.
		aloft: (jar) => (state.first && strayed(jar) ? 0.95 : undefined),
		// She holds her fire while you have a ball, and until the one you threw has landed.
		waits: () => !!state.first && (player.held !== null || balls.some(yours)),
		// Thrown at the last bell for your sake, it clears the low wall from either post.
		loft: (jar) =>
			state.first && shelter() === bells[2]
				? loft.lob
				: loft[state.first && strayed(jar) ? 'flat' : postOf(jar)],
		// Jump as she throws at a bell and she still throws at the bell, the first time you meet.
		height: (bell) => (state.first ? bell?.y : undefined),
		// Always for the other post, even if you stood in her way and she never left this one.
		stride: (jar) => (postOf(jar) === 'flat' ? -1 : 1) * Math.abs(jar.stride),
		// The next bell, for a ball that hits her to glance off into. Until you first win, that is.
		next: () => (state.first && bells.find((bell) => !bell.on)) || null,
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
			const clear = (gate) => gate.lift === 1 || player.z < gate.solid.z
			const { x, halfX } = gates[0].solid
			if (player.z < z && Math.abs(player.x - x) < halfX && gates.every(clear)) win()
		},
	}
}
