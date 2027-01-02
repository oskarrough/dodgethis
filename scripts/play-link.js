// bun run play <link> [step…] — play a link in a real browser with real keys and mouse.
import { existsSync } from 'node:fs'
import { lstat, mkdir, symlink, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { guestOptions } from '../src/modes/campaign/world-views.js'
import { catalogue } from '../src/modes/campaign/catalogue.js'
import { savedGames } from '../src/modes/campaign/saved-games.js'
import { GPU_ARGS, runLocked, safeChromeArgs, UNCAPPED_ARGS } from './capture.js'
import { lanHost } from './dev-agent-lan.js'
import {
	buildPerfRun,
	formatComparison,
	formatRunTable,
	isSoftwareRenderer,
	loadPerfRun,
	resolvePerfPath,
	savePerfRun,
} from './play-perf.js'

const WORLD_SPOTS = [
	{ name: 'Start yard', link: '/play?at=0,-3.6,110,0,0.08' },
	{ name: 'Aqueduct', link: '/play?at=0,0.9,84,0,0.08' },
	{ name: 'The Baths', link: '/play?at=-48,1.8,32.4,-0.78,-0.04' },
	{ name: 'Altamesa', link: '/play?at=73,1.8,69,0.45,0.08' },
	{ name: 'Heltborg', link: '/play?at=0,0,38,0,0.15' },
	{ name: "Potter's workshop", link: '/play?at=-26.3,2.7,-21.2,0,0' },
	{ name: "Lasagna's tower", link: '/play?at=19.5,0.9,98.5,-2.5,0.25' },
]
const WORLD_CHALLENGE = {
	name: 'Challenge: L2 Gabán',
	link: '/play?at=-0.5,0.9,85.5,0,0.05',
}

const DEFAULT_TIME = 30
const MAX_TIME = 110
const CLEANUP_MS = 3000
const HELP = `bun run play [options] <link> [step…]
  link   "/play?level=1", a path, or a full URL (a localhost one is served from this checkout,
         but not with --wsl: use the relative form there)
  steps  wait:2            seconds
         until:<js>        wait until true, e.g. until:dt.screen()==='match'
         key:KeyW[:1.5]    press, or hold for seconds; KeyW+ShiftLeft together
         move:640,360  click:640,360  right:640,360  down:right  up:right
         down:KeyW  up:KeyW   hold a key across other steps, e.g. to jump while running
         touch:200,600>200,500[:1.5]   one finger: tap, or slide and hold for seconds
         reload            reload the page, keeping what the game has saved since
         shot[:name]       a JPEG in runs/screenshots/play/ (the default step)
         eval:<js>         print the result
  --save '<json>'  put a saved game into the fresh browser before the game loads, e.g.
                   --save '{"cleared":[1,2],"at":{"x":0,"y":0.9,"z":75,"yaw":0,"pitch":0}}'
                   (numbers in cleared are island levels); /play enters through Home’s first slot
  --wsl            draw on home-wsl: 60 fps, needs no slot
  --fps            measure frame/CPU cost, draw calls and triangles (defaults to wait:2 if no steps)
  --world-fps      tour fixed World spots (day, night and L2 Challenge) and print slow-frame costs and work counts
  --record <name>  save a valid local --fps/--world-fps run as runs/perf/<name>.json (no custom steps, --save, --shots or --wsl)
  --compare <name> compare a local --fps/--world-fps run against runs/perf/<name>.json, or <base>..<after> offline
  --shots          with --world-fps, save a still at each spot before looking around
  --cpu 4          throttle browser CPU by this factor through CDP
  --dpr 2          override devicePixelRatio through CDP (game caps at 1.5)
  --time ${DEFAULT_TIME}        seconds for the whole call, including slot wait, startup and cleanup
                   (${MAX_TIME} for --world-fps, at most ${MAX_TIME})
  --size 1280x720  viewport, under 2000 px a side
  --settle 2       seconds to wait after the page loads
Two or more shots also make one sheet, HHMMSS-sheet.jpg, at most 2000 px a side, each labelled with its name.
Prints pictures, script errors and frame times. Exit 200: no browser slot came free in time; nothing ran.`

const root = join(import.meta.dir, '..')

// One labelled grid of the run's shots, fitted under 2000 px a side with their proportions intact.
function makeSheet(entries, out) {
	const identify = (file) => {
		const p = Bun.spawnSync(['magick', 'identify', '-format', '%w %h', file], { stderr: 'pipe' })
		if (p.exitCode !== 0)
			throw new Error(p.stderr.toString().trim().split('\n')[0] || `could not read ${file}`)
		const [w, h] = p.stdout.toString().trim().split(/\s+/).map(Number)
		if (!(w > 0 && h > 0)) throw new Error(`could not read ${file}`)
		return [w, h]
	}
	const [firstW, firstH] = identify(entries[0].file)
	const aspect = firstW / firstH
	const gap = 4
	const limit = 2000
	let point = 14
	let cols = Math.ceil(Math.sqrt(entries.length * aspect))
	let cellW = 0
	let cellH = 0
	for (let attempt = 0; attempt < 4; attempt++) {
		const rows = Math.ceil(entries.length / cols)
		const label = Math.ceil(point * 2) + 2
		// montage puts +gap+gap around every tile, so each column and row carries two gaps.
		const across = Math.floor((limit - 2 * gap * cols) / cols)
		const down = Math.floor((limit - 2 * gap * rows) / rows) - label
		cellW = Math.max(1, Math.min(across, Math.floor(Math.max(1, down) * aspect)))
		cellH = Math.max(1, Math.floor(cellW / aspect))
		const args = [
			'montage',
			'-background',
			'#1a1a1a',
			'-fill',
			'white',
			'-pointsize',
			String(point),
			'-tile',
			`${cols}x`,
			'-geometry',
			`${cellW}x${cellH}+${gap}+${gap}`,
		]
		for (const { name, file } of entries) args.push('-label', name.replace(/[%@\\]/g, '_'), file)
		const made = Bun.spawnSync(['magick', ...args, out], { stderr: 'pipe' })
		if (made.exitCode !== 0)
			throw new Error(made.stderr.toString().trim().split('\n')[0] || 'magick montage failed')
		const [w, h] = identify(out)
		if (Math.max(w, h) <= limit) return
		// Labels can widen a tile; shrink the whole grid to fit and try again.
		const scale = limit / Math.max(w, h)
		cols = Math.max(1, Math.round(cols * Math.sqrt(scale)))
		point = Math.max(6, Math.floor(point * scale))
	}
	throw new Error('the sheet came out over 2000 px')
}

function warnIfPlayIsBehind() {
	const jj = Bun.which('jj')
	if (!jj) return
	const log = (revisions, template, ...options) =>
		Bun.spawnSync(
			[jj, 'log', '--quiet', '--no-graph', '-r', revisions, '-T', template, ...options],
			{
				cwd: root,
				stderr: 'ignore',
			},
		)
	const scripts = 'files(scripts/play-link.js | scripts/play-browser.js | scripts/play-perf.js)'
	const newer = log(`latest((@..main@origin) & ${scripts})`, 'commit_id', '--ignore-working-copy')
	if (newer.exitCode !== 0 || !newer.stdout.length) return

	// Look for local edits only if main has newer scripts; otherwise skip snapshotting the checkout.
	const local = `(main@origin..@) & ${scripts}`
	const state = `if(!revset("${local}"), if(revset("(main@origin..@) ~ empty()"), "rebase", "new"))`
	const { stdout, exitCode } = log('@', state)
	if (exitCode !== 0 || !stdout.length) return
	const update = stdout.toString() === 'new' ? 'jj new main' : 'jj rebase -d main'
	console.warn(
		`play: this checkout has older play scripts than main; run \`${update}\` to catch up.`,
	)
}

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		help: { type: 'boolean' },
		wsl: { type: 'boolean' },
		fps: { type: 'boolean' },
		'world-fps': { type: 'boolean' },
		record: { type: 'string' },
		compare: { type: 'string' },
		shots: { type: 'boolean' },
		cpu: { type: 'string' },
		dpr: { type: 'string' },
		time: { type: 'string' },
		size: { type: 'string', default: '1280x720' },
		settle: { type: 'string' },
		save: { type: 'string' },
	},
})
const worldFps = Boolean(values['world-fps'])
const uncapped = Boolean(values.fps || worldFps)
const [link, ...steps] = positionals
if (values.compare?.includes('..') && !link && !worldFps && !values.fps && !values.record) {
	const [baseArg, curArg] = values.compare.split('..', 2)
	try {
		const base = await loadPerfRun(resolvePerfPath(root, baseArg))
		const cur = await loadPerfRun(resolvePerfPath(root, curArg))
		const comparison = formatComparison(base, cur, { baseLabel: baseArg, curLabel: curArg })
		console.log(comparison.text)
		process.exit(comparison.ok ? 0 : 1)
	} catch (error) {
		console.error(`play: ${error.message}`)
		process.exit(1)
	}
}
if (values.help || (!link && !worldFps)) {
	console.log(HELP)
	process.exit(values.help ? 0 : 1)
}
if ((values.record || values.compare) && !uncapped) {
	console.error(
		'play: --record and --compare require --fps or --world-fps (or --compare base..after offline)',
	)
	process.exit(1)
}
let recordFile = null
if (values.record) {
	try {
		recordFile = resolvePerfPath(root, values.record)
	} catch (error) {
		console.error(`play: ${error.message}`)
		process.exit(1)
	}
}
const targetLink = link || WORLD_SPOTS[0].link
const external = /^(?:https?:)?\/\//i.test(link || '')
const given = /^(?:https?:)?\/\//i.test(targetLink)
	? new URL(targetLink.startsWith('//') ? `http:${targetLink}` : targetLink)
	: new URL(targetLink.startsWith('?') ? `/${targetLink}` : targetLink, 'http://127.0.0.1')
const usesCheckoutServer = !external && given.origin === 'http://127.0.0.1'

if (values.record || values.compare) {
	if (steps.length) {
		console.error('play: --record and --compare use the fixed sample window; omit custom steps')
		process.exit(1)
	}
	if (values.save !== undefined) {
		console.error('play: --record and --compare do not accept --save')
		process.exit(1)
	}
	if (values.shots) {
		console.error('play: --record and --compare do not accept --shots')
		process.exit(1)
	}
	if (values.settle !== undefined) {
		console.error('play: --record and --compare use the fixed settle delay; omit --settle')
		process.exit(1)
	}
	if (values.wsl) {
		console.error('play: --record and --compare are for local GPU runs; omit --wsl')
		process.exit(1)
	}
	if (!usesCheckoutServer) {
		console.error(
			'play: --record and --compare require a local checkout route served by this checkout',
		)
		process.exit(1)
	}
}
let baselineRun = null
if (values.compare) {
	try {
		baselineRun = await loadPerfRun(resolvePerfPath(root, values.compare))
	} catch (error) {
		console.error(`play: ${error.message}`)
		process.exit(1)
	}
}
const seconds = Math.min(Number(values.time ?? (worldFps ? MAX_TIME : DEFAULT_TIME)), MAX_TIME)
if (!(seconds > 0)) {
	console.error('play: --time must be a positive number of seconds')
	process.exit(1)
}
const deadline =
	Number(process.env.DT_PLAY_DEADLINE) || Math.floor(performance.timeOrigin + seconds * 1000)
const playUntil = deadline - CLEANUP_MS
const size = values.size
	.split('x')
	.map((n) => Math.min(Math.max(Math.round(Number(n)) || 720, 200), 1999))

// The game ignores a save on a preview link (archipelago-walk.js), so a run that asked for one
// would quietly test the wrong thing.
const PREVIEW = ['level', 'playground', 'editor', ...guestOptions]

// Use the game's own shelf so the key and record it writes can't drift from saved-games.js.
function savedGame(text) {
	let game
	try {
		game = JSON.parse(text)
	} catch (error) {
		return { error: `--save is not valid JSON: ${error.message}` }
	}
	if (!game || typeof game !== 'object' || Array.isArray(game))
		return { error: '--save must be a JSON object' }
	const changes = { ...game, turn: game.turn ?? 1 }
	if (Array.isArray(game.cleared))
		changes.cleared = game.cleared.flatMap((level) => {
			if (typeof level !== 'number') return [level]
			const entry = catalogue.get(level)
			if (!entry) return []
			if (!entry.flag) return [entry.island]
			changes[entry.flag] = true
			return []
		})
	const previous = globalThis.localStorage
	const store = new Map()
	globalThis.localStorage = {
		getItem: (key) => (store.has(key) ? store.get(key) : null),
		setItem: (key, value) => store.set(key, String(value)),
		removeItem: (key) => store.delete(key),
	}
	let shelf
	let failure
	try {
		shelf = savedGames()
		failure = shelf ? shelf.remember(changes) : 'blocked'
	} catch {
		failure = 'blocked'
	} finally {
		if (previous === undefined) delete globalThis.localStorage
		else globalThis.localStorage = previous
	}
	if (failure || !store.size) return { error: 'could not build the saved game' }
	const [[key, value]] = store
	return { key, value }
}

let save
if (values.save !== undefined) {
	const preview = PREVIEW.find((key) => given.searchParams.has(key))
	const from = given.searchParams.get('from')
	if (preview || from === 'studio') {
		console.error(
			`play: --save does nothing on a preview link (${preview ? `?${preview}` : 'from=studio'})`,
		)
		process.exit(1)
	}
	save = savedGame(values.save)
	if (save.error) {
		console.error(`play: ${save.error}`)
		process.exit(1)
	}
}

let url = given.href
let origin = given.origin
let server
const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(
	given.hostname.toLowerCase().replace(/\.$/, ''),
)
if (values.wsl && external && loopback) {
	// Another machine's localhost is not this checkout; the relative form serves this one.
	const rel = `${given.pathname}${given.search}${given.hash}`
	const relative = given.pathname === '/' && given.search ? rel.slice(1) : rel
	console.error(
		`play: --wsl draws on home-wsl, where ${given.origin} is not this checkout; use "${relative}" instead`,
	)
	process.exit(1)
}

// One backstop for the entire process group, including blocking setup and image tools.
// Both the slot holder and the browser inherit the original deadline, never a fresh budget.
const commandLine = [process.execPath, import.meta.path, ...Bun.argv.slice(2)]
if (!process.env.DT_PLAY_DEADLINE) {
	const limit = Math.max(1, deadline - Date.now() - 250)
	const run = Bun.spawnSync(['timeout', '-k', '0.2', String(limit / 1000), ...commandLine], {
		stdio: ['inherit', 'inherit', 'inherit'],
		env: { ...process.env, DT_PLAY_DEADLINE: String(deadline) },
	})
	if (run.exitCode === 124 || run.signalCode === 'SIGKILL')
		console.error(`play: the whole run exceeded --time ${seconds}`)
	process.exit(run.exitCode ?? 1)
}
if (!values.wsl && process.env.DT_CAPTURE_LOCKED !== '1') {
	// A still takes about five seconds. Don't queue longer than two such runs.
	const wait = Math.max(0, Math.min(10, Math.floor((playUntil - Date.now()) / 1000) - 5))
	process.exit(runLocked(commandLine, {}, { wait, retry: false }))
}

const settle = Number(values.settle ?? 2)
function checkStart() {
	if (playUntil - Date.now() < 1000 + (worldFps ? 0 : settle * 1000)) {
		console.error(
			`play: not enough time left in --time ${seconds} to start and close the browser; no browser opened`,
		)
		process.exit(1)
	}
}
checkStart()
warnIfPlayIsBehind()

if (!existsSync(join(root, 'node_modules')))
	Bun.spawnSync(['bun', 'install', '--silent'], {
		cwd: root,
		stdio: ['ignore', 'inherit', 'inherit'],
	})

if (usesCheckoutServer) {
	// A server of our own, inside this process: it cannot outlive the run or be anyone else's.
	Bun.spawnSync(['bun', 'run', 'collect-mods'], {
		cwd: root,
		stdio: ['ignore', 'ignore', 'inherit'],
	})
	process.env.DEV_AGENT = '1'
	const { createServer } = await import('vite')
	server = await createServer({
		root,
		cacheDir: join(root, 'node_modules/.vite-play'),
		logLevel: 'error',
		server: {
			host: values.wsl ? '0.0.0.0' : '127.0.0.1',
			port: 5900 + (process.pid % 90),
		},
	})
	await server.listen()
	const host = values.wsl ? lanHost() : '127.0.0.1'
	origin = `http://${host}:${server.httpServer.address().port}`
	url = `${origin}${given.pathname}${given.search}`
}

checkStart()
const WSL_ARGS =
	'--enable-gpu,--use-angle=gl,--ignore-gpu-blocklist,--disable-gpu-sandbox,--disable-gpu-watchdog,--disable-gpu-compositing'
const sampling = {
	warmupFrames: 12,
	sampleSeconds: 2,
	challengeSeconds: 4.5,
}
const job = {
	url,
	origin,
	save: save ?? null,
	seconds,
	playUntil,
	size,
	cpu: Number(values.cpu) || 0,
	dpr: Number(values.dpr) || 0,
	settle,
	fps: Boolean(values.fps && !worldFps),
	sampling,
	steps: steps.length ? steps : values.fps && !worldFps ? ['wait:2'] : ['shot'],
	tour: worldFps
		? {
				spots: WORLD_SPOTS,
				challenge: WORLD_CHALLENGE,
				shots: Boolean(values.shots),
				warmupFrames: sampling.warmupFrames,
				sampleSeconds: sampling.sampleSeconds,
				challengeSeconds: sampling.challengeSeconds,
			}
		: null,
	args: safeChromeArgs(
		values.wsl
			? uncapped
				? `${WSL_ARGS},--disable-gpu-vsync,--disable-frame-rate-limit`
				: WSL_ARGS
			: uncapped
				? UNCAPPED_ARGS
				: GPU_ARGS,
	),
}
const encoded = Buffer.from(JSON.stringify(job)).toString('base64')
const driver = join(import.meta.dir, 'play-browser.js')
const command = values.wsl
	? [
			'ssh',
			'-o',
			'BatchMode=yes',
			'-o',
			'ConnectTimeout=5',
			'home-wsl',
			// SSH has no desktop session, and without WSLg's display Chrome draws in software.
			`sh -c 'PATH="$HOME/.bun/bin:$PATH" DISPLAY=:0 WAYLAND_DISPLAY=wayland-0 XDG_RUNTIME_DIR=/run/user/$(id -u) exec bun - ${encoded}'`,
		]
	: [process.execPath, driver, encoded]
const child = Bun.spawn(command, {
	stdin: values.wsl ? Bun.file(driver) : 'ignore',
	stdout: 'pipe',
	stderr: 'inherit',
	// Leave time to write completed shots, even if the SSH link stalls.
	timeout: Math.max(1, deadline - Date.now() - 500),
})
const out = (await new Response(child.stdout).text()).trim()
await child.exited
const closing = server?.close()

// 255 is ssh's own failure, not the browser's.
if (values.wsl && child.exitCode === 255) {
	console.error('play: home-wsl is out of reach (asleep or off); run it here without --wsl')
	process.exit(1)
}

let report
try {
	report = JSON.parse(out.split('\n').at(-1))
} catch {
	console.error(`play: the browser side died or timed out\n${out}`)
	process.exit(1)
}
const shots = join(root, 'runs/screenshots/play')
await mkdir(shots, { recursive: true })
const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '')
const taken = []
for (const { name, data } of report.shots) {
	const safe = name.replace(/[^\w-]/g, '-')
	const stamped = `${stamp}-${safe}.jpg`
	const file = join(shots, stamped)
	await writeFile(file, Buffer.from(data, 'base64'))
	const alias = join(shots, `${safe}.jpg`)
	let blocked = false
	try {
		const existing = await lstat(alias)
		// Only replace our own link; a regular file under that name is someone else's.
		if (existing.isSymbolicLink()) await unlink(alias)
		else blocked = true
	} catch (error) {
		if (error.code !== 'ENOENT') throw error
	}
	if (!blocked) await symlink(stamped, alias)
	taken.push({ name, file })
	console.log(file)
}
if (taken.length >= 2 && deadline - Date.now() > 1000) {
	let sheet = join(shots, `${stamp}-sheet.jpg`)
	for (let n = 2; existsSync(sheet); n++) sheet = join(shots, `${stamp}-sheet-${n}.jpg`)
	try {
		makeSheet(taken, sheet)
		console.log(sheet)
	} catch (error) {
		await unlink(sheet).catch(() => {})
		console.error(`play: no contact sheet: ${error.message.split('\n')[0]}`)
	}
}
for (const [js, result] of report.evals)
	console.log(`${js.split('\n')[0].slice(0, 60)} → ${JSON.stringify(result)}`)
console.log(
	report.errors.length ? `script errors:\n${report.errors.join('\n')}` : 'no script errors',
)
if (report.renderer) console.log(`renderer: ${report.renderer}`)
let perfFailed = false
if (uncapped) {
	const places = worldFps
		? (report.tour ?? [])
		: report.perfPlace
			? [{ name: `${given.pathname}${given.search}`, ...report.perfPlace }]
			: []
	const perfRun = buildPerfRun({
		root,
		kind: worldFps ? 'world-fps' : 'fps',
		report,
		options: {
			cpu: Number(values.cpu) || 0,
			link: worldFps ? null : `${given.pathname}${given.search}`,
		},
		sampling,
		places,
	})
	console.log(formatRunTable(perfRun))
	if (recordFile) {
		if (!perfRun.valid) {
			console.error(
				`play: refusing to save invalid baseline (${perfRun.invalidReasons.join('; ')})`,
			)
			perfFailed = true
		} else {
			await savePerfRun(recordFile, perfRun)
			console.log(`saved baseline: ${recordFile}`)
		}
	}
	if (baselineRun) {
		const comparison = formatComparison(baselineRun, perfRun, {
			baseLabel: values.compare,
			curLabel: values.record || 'current',
		})
		console.log(comparison.text)
		if (!comparison.ok) perfFailed = true
	}
	if (!perfRun.valid) perfFailed = true
} else {
	const f = report.frames
	if (f) {
		const extra = report.render
			? `, calls ${report.render.calls}, tris ${report.render.triangles.toLocaleString('en-US')}`
			: ''
		console.log(
			`frames ${f.count}: median ${f.median} ms, p95 ${f.p95} ms, worst ${f.max} ms${extra}`,
		)
	}
	if (isSoftwareRenderer(report.renderer))
		console.log('drawn in software: frame times mean nothing')
}
if (report.failed) console.error(`play: ${report.failed}`)
await closing
process.exit(report.failed || perfFailed ? 1 : 0)
