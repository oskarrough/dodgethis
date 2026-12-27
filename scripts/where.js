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
		'Usage: bun run where <word or phrase | World location link> [--all]\nFeature-map entries and source locations; --all shows every match.\nA pasted World link (/play?at=x,y,z,yaw,pitch) names the island, level-local and editor-plan coordinates and build source.',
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
const rows = readFileSync(`${root}/docs/feature-map.md`, 'utf8')
	.split('\n')
	.map((text, index) => ({ text, line: index + 1 }))
	.filter(({ text }) => text.startsWith('- ') && text.toLowerCase().includes(word.toLowerCase()))
const shown = all ? rows : rows.slice(0, 6)
for (const row of shown) console.log(`docs/feature-map.md:${row.line}:${row.text}`)
if (shown.length < rows.length)
	console.log(`${rows.length - shown.length} more feature entries; add --all.`)
const needles = new Set([word])
if (word.includes(' '))
	for (const [, symbol] of (shown[0]?.text ?? '').matchAll(/`([A-Za-z_$][\w$]*)`/g))
		needles.add(symbol)
const search = spawnSync(
	'rg',
	[
		'-n',
		'-i',
		'-F',
		...[...needles].flatMap((needle) => ['-e', needle]),
		'--glob',
		'*.js',
		'--glob',
		'*.css',
		'src',
	],
	{ cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
)
if (search.error || search.status > 1) {
	console.error(search.error?.message ?? search.stderr)
	process.exit(1)
}
const owners = new Set()
for (const [, path] of (shown[0]?.text ?? '').matchAll(/`([^`]+\.js)`/g))
	owners.add(path.startsWith('src/') ? path : `src/modes/moba/${path}`)
const hits = search.stdout.trim().split('\n').filter(Boolean)
// Mapped files first, then definitions; preserve rg's order within each group.
hits.sort(
	(a, b) =>
		Number(owners.has(b.split(':')[0])) - Number(owners.has(a.split(':')[0])) ||
		Number(/:\d+:\s*(?:export\b|(?:const|function|class)\b|[\w$]+:)/.test(b)) -
			Number(/:\d+:\s*(?:export\b|(?:const|function|class)\b|[\w$]+:)/.test(a)),
)
for (const hit of all ? hits : hits.slice(0, 8)) console.log(hit)
if (!all && hits.length > 8)
	console.log(`${hits.length - 8} more source hits; add --all or search an entry symbol.`)
if (!rows.length && !hits.length) {
	console.log(`No feature or source match for ${JSON.stringify(word)}.`)
	process.exitCode = 1
}
