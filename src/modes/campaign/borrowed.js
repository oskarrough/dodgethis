// The borrowed shot. Tinaja aims at you. Put a bell in her way or catch her ball and throw it at
// one yourself. From her open post she throws flat; from behind the low wall she lobs over it.
// A ball that strikes stone bursts. A ball thrown at her she swallows.
//
// Each bell holds up one gate. Once all three have rung she stops throwing and you can walk past.
// In the World you win at the mouth of the gateway; in the level you must pass through it.

// One hop after every throw, between posts `stride` metres either side of the middle. She starts in the open.
export const step = { stride: -1.5, lift: 0.24, time: 0.88, afterSpit: 0.5 }
export const wayOut = { x: -9.3, z: 31.75, half: 1 } // the World's, in the back wall (bell-gable.js)
const loft = { flat: 0.06, lob: 0.53 } // gravity on each throw as a share of normal

const again = 2.6 // seconds between calls while you hold a ball
const cross = 3.2 // seconds to cross the room and line up another throw after a bell rings
const greet = { from: 0.5, apart: 0.45 } // seconds: all three chime in turn as you come in, the one beside you too
const callAfter = 0.5 // seconds from one bell ringing to the next one calling
const suits = ['any', 'any', 'lob'] // the throw for each bell, in the order they call

export const createBorrowed = ({ first = false }) => ({
	...(first && { first }),
	realisedAt: null,
	post: 'flat',
	callAt: Infinity,
	rung: 0,
	greeted: 0,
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
		const [jar] = jars
		const next = bells.findIndex((bell) => !bell.on)
		const rung = bells.filter((bell) => bell.on).length
		if (rung > state.rung) {
			state.callAt = t + callAfter
			if (next >= 0) {
				const { x, y, z } = bells.reduce((a, b) => (b.litAt > a.litAt ? b : a))
				jar.next = Math.max(jar.next, t + cross)
				emit('vexed', { jar: jar.index, x, y, z })
			}
		}
		state.rung = rung
		const hopping = jar.hop && t >= jar.hop.at
		if (!hopping && postOf(jar) !== state.post) {
			state.post = postOf(jar)
			if (suits[next] === 'any' || suits[next] === state.post)
				state.callAt = Math.min(state.callAt, t)
		}
		if (state.greeted < bells.length && t >= greet.from + greet.apart * state.greeted)
			devices.call(state.greeted++, t, emit)
		if (player.held !== null && t - bells[next].calledAt > again) state.callAt = t
		if (t < state.callAt) return
		state.callAt = Infinity
		devices.call(next, t, emit)
	}
	return {
		// Slow down for a catch, but not while you wait for her to throw or the gates to sink.
		hurried: () =>
			state.realisedAt !== null
				? gates.some((gate) => gate.lift < 1)
				: player.held !== null ||
					(balls.every((ball) => ball.bounced) && jars.every((jar) => !jar.windup)),
		strayed,
		homes: posts.map((x) => ({ x, z: homeZ })),
		// She may come looking for you, but never into the gateway, nor on top of a bell, nor before the way out.
		welcome: (to, r) =>
			to.z >= homeZ &&
			Math.hypot(to.x - wayOut.x, to.z - wayOut.z) > r + 1.6 &&
			bells.every((bell) => Math.hypot(to.x - bell.x, to.z - bell.z) > r + 0.7),
		// Even over the near side of the wall her lob needs time to rise and fall.
		aloft: (jar) => (state.first && strayed(jar) ? 0.95 : postOf(jar) === 'lob' ? 0.74 : undefined),
		// She holds her fire while you have a ball, and until the one you threw has landed.
		waits: () => player.held !== null || balls.some(yours),
		// She aims at your knees so the bells can stand low enough to see her over the top.
		height: 0.48,
		loft: (jar) => loft[state.first && strayed(jar) ? 'flat' : postOf(jar)],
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
			const clear = (gate) => gate.lift === 1 || player.z < gate.solid.z
			const { x, halfX } = gates[0].solid
			if (player.z < z && Math.abs(player.x - x) < halfX && gates.every(clear)) win()
		},
	}
}
