import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { worldViews } from '../src/modes/campaign/world-views.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)
const all = args.includes('--all')
const word = args
	.filter((arg) => arg !== '--all')
	.join(' ')
	.trim()
if (!word || word === '--help') {
	console.log(
		'Usage: bun run where <word or phrase | World location link> [--all]\nImplementation locations and feature-map entries; --all shows every match.\nA pasted World link (/play?at=x,y,z,yaw,pitch) names the island, level-local and editor-plan coordinates and build source.',
	)
	process.exit(word ? 0 : 1)
}
const link = word.match(/(?:^|[?&])at=([^&#\s]+)/)
if (link) {
	const name = decodeURIComponent(link[1])
	const at = (worldViews.get(name)?.at ?? name).split(',').map(Number)
	if (at.length < 3 || at.slice(0, 3).some((n) => !Number.isFinite(n))) {
		console.error('Link needs at=x,y,z,yaw,pitch with numeric x, y and z.')
		process.exit(1)
	}
	const [x, y, z] = at
	const { buildArchipelago, nearestIsland, placeName } = await import(
		`${root}/src/modes/campaign/courts/archipelago.js`
	)
	const world = buildArchipelago()
	const island = nearestIsland(world, { x, y, z })
	const f = (n) => Number(n.toFixed(2))
	console.log(`Island: ${placeName(island)} (${island?.name ?? 'none'})`)
	if (island) {
		const { x: ox, y: oy, z: oz } = island.offset
		console.log(
			`World ${f(x)}, ${f(y)}, ${f(z)}; level-local ${f(x - ox)}, ${f(y - oy)}, ${f(z - oz)} (offset ${ox}, ${oy}, ${oz})`,
		)
		const deck = world.editable.find(
			(e) =>
				Math.abs(x - e.x) <= e.halfX && Math.abs(z - e.z) <= e.halfZ && Math.abs(y - e.y) < 0.1,
		)
		console.log(
			deck
				? `Editor plan XZ (${deck.name}, draft world:${deck.key}): ${f(x - deck.x)}, ${f(z - deck.z)}`
				: 'Editor plan XZ: not on an editable deck',
		)
		const courts = `${root}/src/modes/campaign/courts`
		const found = (file, key) => {
			const line = readFileSync(`${courts}/${file}`, 'utf8')
				.split('\n')
				.findIndex((t) => t.includes(key))
			return line < 0 ? null : `src/modes/campaign/courts/${file}:${line + 1} (${key})`
		}
		const named = {
			mirrors: [
				['regions.js', 'function buildMirrors('],
				['mirror-pair.js', 'buildMirrorPair'],
			],
			altamesa: [
				['regions.js', 'function buildAltamesa('],
				['altamesa.js', 'export function cutAltamesa('],
			],
			drain: [
				['archipelago.js', "'drain',"],
				['chair-terrace.js', 'export function buildChairTerrace('],
			],
			water: [
				['archipelago.js', "['water', buildWaterLanding]"],
				['regions.js', 'function buildWaterStair('],
			],
		}
		const key = island.heltborg
			? ['archipelago.js', 'buildHeltborg()']
			: island.level === 1
				? ['archipelago.js', 'pottersYard(']
				: island.level === 2
					? ['archipelago.js', 'aqueduct(mirrorWorld']
					: island.level
						? ['archipelago.js', `level: ${island.level},`]
						: null
		const picks = named[island.name] ?? (key ? [key] : [])
		const lines = picks.map(([f, k]) => found(f, k)).filter(Boolean)
		console.log(
			`Build source: ${lines.length ? lines.join('; ') : 'src/modes/campaign/courts/archipelago.js (not located)'}`,
		)
	}
	process.exit(0)
}

const fold = (s) =>
	s
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
const clip = (s, max) => (s.length <= max ? s : `${s.slice(0, max - 1)}…`)
const query = fold(word)
const kebab = query.replace(/\s+/g, '-')
const joined = query.replace(/[\s-]+/g, '')

const titleOf = (text) => clip(text.slice(2).split(/:\s|\s\((?![^)]*\/)|\.\s/)[0], 72)
const rows = readFileSync(`${root}/docs/feature-map.md`, 'utf8')
	.split('\n')
	.map((text, index) => ({ text, line: index + 1 }))
	.filter(({ text }) => text.startsWith('- ') && fold(text).includes(query))
	.sort(
		(a, b) =>
			Number(fold(titleOf(b.text)).includes(query)) - Number(fold(titleOf(a.text)).includes(query)),
	)

const pathRank = (file) => {
	const base = file.slice(file.lastIndexOf('/') + 1, file.lastIndexOf('.'))
	const dir = file.split('/').at(-2) ?? ''
	if (base === kebab || base === joined) return 3
	if (dir === kebab || base.startsWith(`${kebab}-`)) return 2
	if (base.endsWith(`-${kebab}`) || base.includes(`-${kebab}-`)) return 1
	return 0
}

const rg = (rgArgs) => {
	const res = spawnSync('rg', rgArgs, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
	if (res.error || res.status > 1) {
		console.error(res.error?.message ?? res.stderr)
		process.exit(1)
	}
	return res.stdout.trim().split('\n').filter(Boolean)
}

const needles = new Set([query])
if (word.toLowerCase() !== query) needles.add(word)
if (word.includes(' ')) {
	needles.add(kebab)
	needles.add(joined)
}

const ownerPaths = [...(rows[0]?.text ?? '').matchAll(/`([^`]+\.js)`/g)].map(([, p]) => p)
const isOwner = (file) =>
	ownerPaths.some((p) => (p.startsWith('src/') ? file === p : file.endsWith(`/${p}`)))
const isDef = (line) =>
	!line.startsWith('import ') &&
	!line.startsWith('//') &&
	/^(?:export\b|(?:async\s+)?function\b|(?:const|let|class)\b|[\w$]+\s*[:(])/.test(line)

const seen = new Set()
const hits = []
const addHit = (file, line, text) => {
	const key = `${file}:${line}`
	if (seen.has(key)) return
	seen.add(key)
	hits.push({ file, line, text: text.trim() })
}

for (const file of rg(['--files', '--glob', '*.js', '--glob', '*.css', 'src'])) {
	if (!pathRank(file)) continue
	const lines = readFileSync(`${root}/${file}`, 'utf8').split('\n')
	const i = lines.findIndex((l) => /^export\b/.test(l.trim()))
	const at =
		i >= 0
			? i
			: Math.max(
					0,
					lines.findIndex((l) => isDef(l.trim())),
				)
	addHit(file, at + 1, lines[at] ?? '')
}

for (const raw of rg([
	'-n',
	'-i',
	'-F',
	...[...needles].flatMap((needle) => ['-e', needle]),
	'--glob',
	'*.js',
	'--glob',
	'*.css',
	'src',
])) {
	const [, file, line, text] = raw.match(/^([^:]+):(\d+):(.*)$/) ?? []
	if (file) addHit(file, Number(line), text)
}

hits.sort(
	(a, b) =>
		pathRank(b.file) - pathRank(a.file) ||
		Number(isOwner(b.file)) - Number(isOwner(a.file)) ||
		Number(isDef(b.text)) - Number(isDef(a.text)) ||
		a.file.localeCompare(b.file) ||
		a.line - b.line,
)

const pickedFiles = new Set()
const shownHits = all
	? hits
	: hits.filter((h) => !pickedFiles.has(h.file) && pickedFiles.size < 8 && pickedFiles.add(h.file))
for (const h of shownHits) console.log(`${h.file}:${h.line}: ${all ? h.text : clip(h.text, 120)}`)
if (!all && shownHits.length < hits.length)
	console.log(`${hits.length - shownHits.length} more source hits; add --all.`)

const compactRow = ({ text }) => {
	if (all || text.length <= 200) return text
	const refs = [...new Set([...text.matchAll(/`([^`]+(?:\.js|\.css|\/))`/g)].map(([, p]) => p))]
	return refs.length ? clip(`- ${titleOf(text)} — ${refs.join(', ')}`, 200) : clip(text, 200)
}
const shownRows = all ? rows : rows.slice(0, 5)
for (const row of shownRows) console.log(`docs/feature-map.md:${row.line}:${compactRow(row)}`)
if (!all && shownRows.length < rows.length)
	console.log(`${rows.length - shownRows.length} more feature entries; add --all.`)

if (!rows.length && !hits.length) {
	console.log(`No feature or source match for ${JSON.stringify(word)}.`)
	process.exitCode = 1
}
