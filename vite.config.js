import { defineConfig } from 'vite'
import { gameMode, roomCode } from './src/address.js'
import wasm from 'vite-plugin-wasm'
import { execFile, execFileSync } from 'node:child_process'
import {
	copyFileSync,
	cpSync,
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs'
import { availableParallelism, loadavg, tmpdir } from 'node:os'
import { join } from 'node:path'
import { syncCandidates } from './scripts/sound-candidates.js'

// Rapier (non-compat) ships its physics engine as a real .wasm file. vite-plugin-wasm
// rewrites Rapier's `import * as wasm from './…_bg.wasm'` into a generated module that
// instantiates the wasm at top level (`const m = await initWasm(…)`). build.target
// 'esnext' gives native top-level await, so vite-plugin-top-level-await isn't needed.
//
// The catch: Rapier's package.json marks almost everything side-effect-free, so
// Rollup's production tree-shaker deletes that `await initWasm(…)` as a pure, unused
// statement — the wasm exports then come back `undefined` and the game fails to boot
// (`Cannot read … 'rawintegrationparameters_new'`). Dev is unaffected (no shaking).
// Module-level `treeshake.moduleSideEffects` can't save a statement-level elimination,
// so tree-shaking is disabled. It costs little here (~12 kB gzip): the app imports
// `* as THREE` everywhere, which already limits what three.js shaking could remove.
//
// The payoff stands: the ~1.5 MB wasm is emitted as its own cacheable, streamable
// asset instead of base64-inlined into the JS — the initial JS bundle drops from
// ~906 kB gzip (the -compat build) to ~180 kB gzip.
// Match the Worker's game paths without turning missing pages into Home.
function servePages(server) {
	server.middlewares.use((req, res, next) => {
		const path = req.url.split('?')[0]
		const query = req.url.slice(path.length)
		if (path === '/drune') return next() // drune.html takes precedence over a five-letter room.
		if (gameMode(path) || roomCode(path)) req.url = '/index.html' + query
		else if (/^\/newspaper(\/\d{4}-\d\d-\d\d)?$/.test(path)) req.url = path + '.html' + query
		else if (
			path.startsWith('/studio/') &&
			!path.endsWith('/') &&
			existsSync(join(server.config.root, path, 'index.html'))
		) {
			res.writeHead(301, { Location: path + '/' + query })
			return res.end()
		}
		next()
	})
}
const pagesRouter = {
	name: 'pages-router',
	configureServer: servePages,
	configurePreviewServer: servePages,
}

const sameOrigin = (req) =>
	!req.headers.origin ||
	(URL.canParse(req.headers.origin) && new URL(req.headers.origin).host === req.headers.host)

const worldBenchmark = {
	name: 'world-benchmark',
	apply: 'serve',
	transformIndexHtml(_, { originalUrl }) {
		const url = new URL(originalUrl ?? '/', 'http://localhost')
		if (gameMode(url.pathname) === 'campaign' && url.searchParams.has('bench'))
			return [{ tag: 'script', attrs: { type: 'module', src: '/scripts/world-benchmark.js' } }]
	},
	configureServer(server) {
		server.middlewares.use('/__bench', async (req, res, next) => {
			if (req.method !== 'POST') return res.writeHead(405).end()
			if (!sameOrigin(req)) return res.writeHead(403).end()
			if (!req.headers['content-type']?.startsWith('application/json'))
				return res.writeHead(415).end()
			try {
				let body = ''
				req.setEncoding('utf8')
				for await (const chunk of req) {
					body += chunk
					if (body.length > 65536) return res.writeHead(413).end()
				}
				const report = JSON.parse(body)
				if (!report?.renderer || !report.location || !report.ms) return res.writeHead(400).end()
				const dir = join(server.config.root, 'runs/bench')
				mkdirSync(dir, { recursive: true })
				const [load1m] = loadavg()
				const cpus = availableParallelism()
				report.machine = { load1m, cpus, busy: load1m >= cpus }
				const stamp = new Date().toISOString().replaceAll(':', '-')
				const json = JSON.stringify(report, null, 2) + '\n'
				writeFileSync(join(dir, `${stamp}.json`), json)
				writeFileSync(join(dir, 'latest.json'), json)
				if (report.machine.busy) res.setHeader('X-Bench-Busy', '1')
				res.writeHead(204).end()
			} catch (error) {
				if (error instanceof SyntaxError) return res.writeHead(400).end()
				next(error)
			}
		})
	},
}

// The sound board's Keep button (studio/sound/): a picked file lands in public/sfx/kept/ as Ogg and its swap
// in src/core/sfx/kept.json, so it ships with the next commit. No file and no voice puts the use back on its
// built-in sound.
const soundKeep = {
	name: 'sound-keep',
	apply: 'serve',
	// A Keep must not reload the game mid-match; open pages mirror the change until their next reload.
	handleHotUpdate({ file }) {
		if (
			file.endsWith('src/core/sfx/kept.json') ||
			file.endsWith('studio/sound/approved.json') ||
			file.includes('/public/sfx/kept/')
		)
			return []
	},
	configureServer(server) {
		// Every audio file in Oskar's library (sounds/osk-sfx/) right now, with its folder path, so files dropped in
		// show up on the board's next load without re-measuring.
		server.middlewares.use('/__sound/library', (req, res) => {
			const root = join(server.config.root, 'sounds/osk-sfx')
			const files = existsSync(root)
				? readdirSync(root, { recursive: true })
						.map(String)
						.filter((path) => /\.(mp3|wav|ogg|m4a|flac|aiff?|webm)$/i.test(path))
						.sort()
				: []
			res.setHeader('content-type', 'application/json')
			res.end(JSON.stringify(files))
		})
		// Generate in the dev server only: the API key never reaches the board. Dropbox is the source of truth
		// for sound:sync's --delete mirror, so every candidate must land there as well as locally.
		server.middlewares.use('/__sound/generate', async (req, res) => {
			const reply = (status, body) => {
				res.writeHead(status, { 'content-type': 'application/json' })
				res.end(JSON.stringify(body))
			}
			if (req.method !== 'POST') return reply(405, { error: 'Use POST to generate sounds.' })
			if (!req.headers['content-type']?.startsWith('application/json'))
				return reply(415, { error: 'Send application/json.' })
			if (!sameOrigin(req))
				return reply(403, { error: 'Generate from the sound board on this server.' })
			let input
			try {
				const chunks = []
				let size = 0
				for await (const chunk of req) {
					size += chunk.length
					if (size > 16384) return reply(413, { error: 'Generation request is too large.' })
					chunks.push(chunk)
				}
				input = JSON.parse(Buffer.concat(chunks).toString())
			} catch {
				return reply(400, { error: 'Invalid JSON.' })
			}
			const { use, text, seconds, influence, count, loop = false } = input ?? {}
			if (
				typeof use !== 'string' ||
				!/^[a-zA-Z0-9][\w.-]{0,99}$/.test(use) ||
				typeof text !== 'string' ||
				!text.trim() ||
				text.length > 2500 ||
				!Number.isFinite(seconds) ||
				seconds < 0.5 ||
				seconds > 30 ||
				!Number.isFinite(influence) ||
				influence < 0 ||
				influence > 1 ||
				!Number.isInteger(count) ||
				count < 1 ||
				count > 4 ||
				typeof loop !== 'boolean'
			)
				return reply(400, {
					error:
						'Use a prompt (1–2500 characters), length 0.5–30 s, influence 0–1, count 1–4 and optional boolean loop.',
				})
			let key
			try {
				const { loadEnv } = await import('vite')
				key = loadEnv(server.config.mode, server.config.root, 'ELEVENLABS_').ELEVENLABS_API_KEY
				if (!key) return reply(503, { error: 'ELEVENLABS_API_KEY is missing in .env.local.' })
				// https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert
				const results = await Promise.allSettled(
					Array.from({ length: count }, async () => {
						const response = await fetch(
							'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128',
							{
								method: 'POST',
								headers: { 'xi-api-key': key, 'content-type': 'application/json' },
								body: JSON.stringify({
									text: text.trim(),
									duration_seconds: seconds,
									prompt_influence: influence,
									model_id: 'eleven_text_to_sound_v2',
									...(loop ? { loop: true } : {}),
								}),
								signal: AbortSignal.timeout(120000),
							},
						)
						if (!response.ok) {
							const body = await response.text()
							let message = body
							try {
								const detail = JSON.parse(body).detail
								message = detail?.message ?? (typeof detail === 'string' ? detail : body)
							} catch {
								/* An upstream error can be plain text. */
							}
							throw Object.assign(new Error(message), { status: response.status })
						}
						const bytes = Buffer.from(await response.arrayBuffer())
						if (!bytes.length) throw new Error('ElevenLabs returned an empty sound.')
						return bytes
					}),
				)
				const failed = results.find((result) => result.status === 'rejected')
				if (failed) throw failed.reason
				const { DROPBOX, LIBRARY } = await import('./scripts/sound-library.js')
				const folder = `generated/${use}`
				const dropbox = join(DROPBOX, folder)
				const mirror = join(server.config.root, LIBRARY, folder)
				mkdirSync(dropbox, { recursive: true })
				mkdirSync(mirror, { recursive: true })
				const stem =
					text
						.trim()
						.toLowerCase()
						.replace(/[^a-z0-9]+/g, '-')
						.slice(0, 40)
						.replace(/-$/, '') || 'sound'
				const files = []
				let counter = 1
				for (const result of results) {
					while (true) {
						const name = `${stem}-${String(counter++).padStart(3, '0')}.mp3`
						const original = join(dropbox, name)
						const local = join(mirror, name)
						if (existsSync(original) || existsSync(local)) continue
						try {
							writeFileSync(original, result.value, { flag: 'wx' })
						} catch (error) {
							if (error.code === 'EEXIST') continue
							throw error
						}
						try {
							writeFileSync(local, result.value, { flag: 'wx' })
						} catch (error) {
							rmSync(original, { force: true })
							if (error.code === 'EEXIST') continue
							throw error
						}
						files.push(`${folder}/${name}`)
						break
					}
				}
				return reply(200, { files })
			} catch (error) {
				const message = String(error.message ?? 'Sound generation failed.')
				return reply(error.status ?? 502, {
					error: key ? message.replaceAll(key, '[redacted]') : message,
				})
			}
		})
		// The board's Resync button: `bun run sound:sync` mirrors the library from Dropbox and rebuilds shortlists.
		server.middlewares.use('/__sound/sync', (req, res) => {
			if (!sameOrigin(req)) return res.writeHead(403).end()
			if (req.method !== 'POST') return res.writeHead(400).end()
			execFile(
				'bun',
				['run', 'sound:sync'],
				{ cwd: server.config.root },
				(error, stdout, stderr) => {
					res.writeHead(error ? 500 : 200, { 'content-type': 'text/plain' })
					res.end(error ? stderr || error.message : stdout)
				},
			)
		})
		// The board's K on a sound nobody swapped: Oskar heard the built-in sound and it stays. A list of use ids in
		// studio/sound/approved.json, which only the board reads; a Keep or a new swap takes the id back out.
		server.middlewares.use('/__sound/approve', (req, res) => {
			if (!sameOrigin(req)) return res.writeHead(403).end()
			const q = new URL(req.url, 'http://board').searchParams
			const id = q.get('use') ?? ''
			if (req.method !== 'POST' || !/^[\w.-]+$/.test(id)) return res.writeHead(400).end()
			const path = join(server.config.root, 'studio/sound/approved.json')
			const list = new Set(existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [])
			if (q.get('off')) list.delete(id)
			else list.add(id)
			writeFileSync(path, JSON.stringify([...list].sort(), null, '\t') + '\n')
			res.setHeader('content-type', 'application/json')
			res.end(JSON.stringify([...list]))
		})
		// Keeps run one at a time, each reading kept.json afresh, so two quick Keeps can't undo each other.
		let keeping = Promise.resolve()
		server.middlewares.use('/__sound/keep', async (req, res) => {
			if (!sameOrigin(req)) return res.writeHead(403).end()
			const q = new URL(req.url, 'http://board').searchParams
			const id = q.get('use') ?? ''
			if (req.method !== 'POST' || !/^[\w.-]+$/.test(id)) return res.writeHead(400).end()
			const chunks = []
			for await (const chunk of req) chunks.push(chunk)
			const turn = keeping.then(() => keep(q, id, Buffer.concat(chunks), res))
			keeping = turn.catch(() => {})
			await turn.catch((error) => res.writeHead(500).end(String(error)))
		})
		const keep = (q, id, body, res) => {
			const root = server.config.root
			const listPath = join(root, 'src/core/sfx/kept.json')
			const dir = join(root, 'public/sfx/kept')
			const list = JSON.parse(readFileSync(listPath, 'utf8'))
			const names = (entry) => (entry?.shuffle ?? [entry]).map((s) => s?.kept).filter(Boolean)
			const old = names(list[id])
			const gain = Number(q.get('gain') ?? 0.5)
			if (q.get('name')) {
				// Named from the whole library path, so two files both called hit.ogg stay two files; a kept file
				// shipped again keeps its name.
				const source = q.get('name')
				const ext = source.match(/\.[^./]+$/)?.[0] ?? ''
				let base = ext ? source.slice(0, -ext.length) : source
				if (base.startsWith(`${id}--`)) base = base.slice(id.length + 2)
				const raw = `${base.replace(/[^\w.-]+/g, '-')}${ext}`
				const stem = `${id}--${base.replace(/[^\w.-]+/g, '-')}`
				const temp = join(tmpdir(), `sound-keep-${Date.now()}-${raw}`)
				mkdirSync(dir, { recursive: true })
				writeFileSync(temp, body)
				// Ogg ships as it is; anything else becomes Ogg Vorbis, or ships untouched without ffmpeg.
				let file = `${stem}.ogg`
				try {
					if (/\.ogg$/i.test(raw)) writeFileSync(join(dir, file), readFileSync(temp))
					else
						execFileSync('ffmpeg', [
							'-v',
							'error',
							'-y',
							'-i',
							temp,
							'-codec:a',
							'libvorbis',
							'-q:a',
							'4',
							join(dir, file),
						])
				} catch {
					file = `${stem}${raw.match(/\.[^.]+$/)?.[0] ?? ''}`
					writeFileSync(join(dir, file), readFileSync(temp))
				}
				rmSync(temp, { force: true })
				// append=1 adds the file to the use's shuffle instead of replacing its sound.
				const before = q.get('append')
					? (list[id]?.shuffle ?? (list[id]?.kept ? [list[id]] : []))
					: []
				list[id] = before.length
					? { shuffle: [...before, { kept: file, gain }] }
					: { kept: file, gain }
			} else if (q.get('voice')) list[id] = { voice: q.get('voice') }
			else delete list[id]
			const used = new Set(Object.values(list).flatMap(names))
			for (const name of old) if (!used.has(name)) rmSync(join(dir, name), { force: true })
			// Sorted, one use after another, so two threads' Keeps rarely touch the same lines.
			const sorted = Object.fromEntries(
				Object.keys(list)
					.sort()
					.map((use) => [use, list[use]]),
			)
			writeFileSync(listPath, JSON.stringify(sorted, null, '\t') + '\n')
			res.setHeader('content-type', 'application/json')
			res.end(JSON.stringify(list[id] ?? null))
		}
	},
}

// Production sound board is read-only: swap the live board for the committed candidates.
const soundCandidates = {
	name: 'sound-candidates',
	apply: 'build',
	buildStart() {
		syncCandidates()
	},
	transformIndexHtml: {
		order: 'pre',
		handler(html, context) {
			return context.filename.endsWith('/studio/sound/index.html')
				? html.replace('src="./board.js"', 'src="./candidates.js"')
				: html
		},
	},
}

// Sibling files Vite leaves behind (items.json, <a href> images, classic viewer.js)
// and /studio/reviews/page.css so that path still works next to the hashed stylesheet.
// Cloudflare refuses a deploy holding any asset over 25 MiB, so a larger clip is left
// out of the build (and named here) instead of failing it; shrink it to have it live.
const MAX_ASSET = 24 * 1024 * 1024
const pages = {
	name: 'pages',
	apply: 'build',
	closeBundle() {
		cpSync('studio', 'dist/studio', {
			recursive: true,
			filter: (src) => {
				const stat = statSync(src)
				if (stat.isDirectory()) return true
				if (src.endsWith('.html')) return false
				if (stat.size > MAX_ASSET) {
					console.warn(
						`pages: skipped ${src}, ${(stat.size / 1048576).toFixed(1)} MiB is over the 24 MiB deploy limit`,
					)
					return false
				}
				return true
			},
		})
	},
}

// drune.html is a self-contained toy next to the game (plain ES modules, no imports), so it ships
// verbatim: copying it beats teaching the bundler about a page that has no build step.
const drune = {
	name: 'drune',
	apply: 'build',
	closeBundle() {
		copyFileSync('drune.html', join('dist', 'drune.html'))
		cpSync('drune', join('dist', 'drune'), { recursive: true })
	},
}

// Agent checkouts outlive their threads, and so did their dev servers, until the machine ran out of memory.
// One quits after two hours without a request or an open connection; `bun run dev:agent` starts it again.
// The shared checkout, where .git is a folder and not a worktree's file, keeps its server.
const idleQuit = {
	name: 'idle-quit',
	apply: 'serve',
	configureServer(server) {
		if (!process.env.DEV_AGENT || !statSync('.git', { throwIfNoEntry: false })?.isFile()) return
		const limit = 2 * 60 * 60 * 1000
		let last = Date.now()
		server.middlewares.use((req, res, next) => {
			last = Date.now()
			next()
		})
		setInterval(() => {
			server.httpServer?.getConnections((error, open) => {
				if (error || open) last = Date.now()
				else if (Date.now() - last > limit) {
					console.log('idle-quit: two hours without a visitor, stopping')
					process.exit(0)
				}
			})
		}, 60 * 1000).unref()
	},
}

// Only Workers Builds has the upload token. A failed upload may cost us a stack
// trace, never a deploy. A failed cleanup, on the other hand, must stop the build.
const commit = process.env.WORKERS_CI_COMMIT_SHA
const upload = commit && process.env.SENTRY_AUTH_TOKEN
const privateMaps = {
	name: 'private-source-maps',
	apply: 'build',
	writeBundle({ dir }) {
		if (!commit) return
		try {
			if (upload)
				execFileSync(
					'bunx',
					[
						'sentry@4.9.0',
						'sourcemap',
						'upload',
						'oskarrough/dodgethis',
						join(dir, 'assets'),
						'--url-prefix',
						'~/assets',
						'--release',
						commit,
						'--no-wait',
					],
					{ stdio: 'inherit', timeout: 60000 },
				)
		} catch {
			console.warn('Sentry could not read the source maps for', commit)
		} finally {
			for (const path of readdirSync(dir, { recursive: true }))
				if (path.endsWith('.map')) rmSync(join(dir, path))
		}
	},
}

export default defineConfig({
	appType: 'mpa',
	// Vite allows one dev server per cache folder. Agent servers take a folder per port, so that
	// `bun dev` still starts beside them.
	cacheDir: process.env.DEV_AGENT ? `node_modules/.vite-agent-${process.env.DEV_AGENT}` : undefined,
	plugins: [
		idleQuit,
		wasm(),
		pagesRouter,
		worldBenchmark,
		soundKeep,
		soundCandidates,
		pages,
		drune,
		privateMaps,
	],
	// The build's id, its time: online rooms only seat guests from the same build (online/net.js `BUILD`).
	define: {
		__BUILD__: String(Date.now()),
		// The commit Workers Builds deploys, so player feedback names the version it came from.
		__COMMIT__: JSON.stringify(commit || 'dev'),
	},
	// The jukebox finds its worklet and songs next to its own files, which pre-bundling would move.
	optimizeDeps: { exclude: ['jukebox'] },
	server: {
		// Vite rejects Host headers it does not recognise. Two dev setups need
		// naming: portless gives each app a stable https://<name>.localhost URL,
		// and `portless run --tailscale` also publishes it on the tailnet so other
		// machines can play a build without a deploy. A leading dot allows the
		// domain and its subdomains. Dev server only — this is not a build setting.
		allowedHosts: ['.localhost', '.ts.net'],
		proxy: { '/api': 'http://127.0.0.1:8787' },
		// The shared agent server (`bun run dev:agent`) never pushes reloads: parallel
		// threads edit one checkout, and a reload mid-proof wipes the page under them.
		// Edits still invalidate modules, so a manual reload serves fresh code.
		hmr: process.env.DEV_AGENT ? false : undefined,
	},
	build: {
		target: 'esnext',
		sourcemap: upload ? 'hidden' : false,
		rollupOptions: {
			treeshake: false,
			// All Studio pages, including Reviews.
			input: [
				'index.html',
				...readdirSync('studio', { recursive: true })
					.filter((name) => String(name).endsWith('.html'))
					.map((name) => join('studio', name)),
			],
		},
	},
})
