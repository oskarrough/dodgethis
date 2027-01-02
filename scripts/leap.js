// bun run leap — one leap on Level 30 with real keys and a fixed hand, read back in the player's seconds.
// It shows what is possible. It does not win the fight, search for a better leap or judge the feel.
import { join } from 'node:path'
import { parseArgs } from 'node:util'

const { values } = parseArgs({
	options: {
		high: { type: 'string' },
		wait: { type: 'string', default: '0' },
		lip: { type: 'string', default: '0.35' },
		turn: { type: 'string', default: '450' },
		idle: { type: 'boolean', default: false },
		shot: { type: 'boolean', default: false },
		help: { type: 'boolean' },
	},
})
if (values.help) {
	console.log(`bun run leap [--high 4.4] [--wait 300] [--lip 0.9] [--turn 600] [--idle] [--shot]
  --high  balcony, metres (default: the level's own)
  --wait  ms from her first breath to the first step back
  --lip   metres before the edge where Space goes down
  --turn  ms for the half turn between the catch and the throw
  --idle  never click: how long was the ball there to take?
  --shot  a picture at the catch and one after the landing`)
	process.exit(0)
}
const hand = {
	wait: Number(values.wait),
	lip: Number(values.lip),
	turn: Number(values.turn),
	idle: values.idle,
}

// Runs in the page.
async function leap({ wait, lip, turn, idle }, part) {
	const { jars } = window.dt.game
	const { sim } = jars
	const p = sim.player
	const frame = () => new Promise(requestAnimationFrame)
	const until = async (done) => {
		const end = performance.now() + 5000
		while (!done() && performance.now() < end) await frame()
	}
	const key = (code, down) =>
		document.body.dispatchEvent(
			new KeyboardEvent(down ? 'keydown' : 'keyup', {
				code,
				key: code === 'Space' ? ' ' : code[3].toLowerCase(),
				bubbles: true,
			}),
		)
	const over = () => p.grounded || sim.over
	if (part === 'catch') {
		// Time crawls until you move, so sway until she draws breath.
		key('KeyA', true)
		await until(() => p.x < -0.6)
		key('KeyA', false)
		key('KeyD', true)
		await until(() => sim.jars[0].windup > 0)
		key('KeyD', false)
		await new Promise((done) => setTimeout(done, wait))
		key('KeyS', true)
		await until(() => p.z > -lip)
		key('Space', true)
		await until(() => !p.grounded)
		await until(() => {
			const ball = sim.balls.find((b) => b.owner === 'jar' && b.from === 0)
			if (ball) jars.aimAt(ball.x, ball.y, ball.z)
			return (sim.catchable() && !idle) || over()
		})
		if (!idle) jars.click()
		key('KeyS', false)
		return
	}
	if (p.held !== null) {
		const pot = sim.jars[1]
		const from = performance.now()
		let walking = false
		await until(() => {
			const k = Math.min(1, (performance.now() - from) / turn)
			const a = Math.PI * k
			if (k > 0.6 && !walking) key('KeyW', (walking = true))
			if (k < 1) jars.aimAt(p.x - Math.sin(a) * 10, p.y + 1 - k * 3, p.z - Math.cos(a) * 10)
			else jars.aimAt(pot.x, pot.y + pot.mouth, pot.z)
			return k === 1 || over()
		})
		// The eye reaches the fight a frame after it is aimed.
		await frame()
		await frame()
		if (!p.grounded) jars.click()
	}
	await until(over)
	key('Space', false)
	setTimeout(() => key('KeyW', false), 250)
}

const call = (part) => `eval:(${leap})(${JSON.stringify(hand)}, '${part}')`
const link = `/play?level=30&trial=leap&debug${values.high ? `&high=${Number(values.high)}` : ''}`
const play = Bun.spawnSync(
	[
		process.execPath,
		join(import.meta.dir, 'play-link.js'),
		link,
		'--time',
		'30',
		'--settle',
		'1',
		call('catch'),
		...(values.shot ? ['shot:leap-catch'] : []),
		call('throw'),
		'until:dt.game.jars.leaps.length',
		...(values.shot ? ['shot:leap-after'] : []),
		'eval:dt.game.jars.leaps[0]',
	],
	{ stderr: 'pipe' },
)
const out = play.stdout.toString()
const found = out.match(/^dt\.game\.jars\.leaps\[0\] → (.*)$/m)
if (!found) {
	console.error(`${out}${play.stderr}leap: no leap to read`)
	process.exit(play.exitCode || 1)
}
const { air, sight, beats, says } = JSON.parse(found[1])
const s = (n) => n.toFixed(2)
console.log(says.replace(/<.*?>/g, ''))
console.log(`in the air ${s(air.real)} s for you, ${s(air.game)} s for them`)
if (values.idle && sight) console.log(`there to take from ${s(sight[0])} to ${s(sight[1])} s`)
console.log(beats.map((b) => `${b.kind} ${s(b.real)}`).join(' · '))
console.log(out.match(/^(frames .*|drawn in software.*|.*\.jpg)$/gm)?.join('\n') ?? '')
if (/script errors:/.test(out)) console.error(out)
