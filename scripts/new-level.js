// bun run new:level <name> — a new /play?level=<number> level that loads and can be won.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { catalogue } from '../src/modes/campaign/catalogue.js'

const campaign = join(import.meta.dir, '../src/modes/campaign')
const registry = join(campaign, 'catalogue.js')
const featureMap = join(import.meta.dir, '../docs/feature-map.md')

const name = Bun.argv[2]
const fail = (message) => {
	console.error(`new:level: ${message}`)
	process.exit(1)
}
if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name ?? ''))
	fail('usage: bun run new:level <name>  (lowercase letters, digits and hyphens)')
const file = join(campaign, `level-${name}.json`)
if (existsSync(file) || existsSync(join(campaign, `playground-${name}.json`)))
	fail(`${name} already exists`)

const title = name[0].toUpperCase() + name.slice(1).replaceAll('-', ' ')
const level = Math.max(...catalogue.keys()) + 1
const variable = `level${level}`
const source = readFileSync(registry, 'utf8')
const insertion = source.indexOf('\n])', source.indexOf('export const catalogue = new Map(['))
if (insertion < 0) fail('cannot find the level catalogue')
const seed = Number(Bun.hash(name) % 9000n) + 1000
// Level 1's shape: one big jar ahead. Catch what it throws and throw it back.
writeFileSync(
	file,
	`{
	"title": "${title}",
	"seed": ${seed},
	"spawn": { "x": -6, "z": 8 },
	"jars": [{ "preset": "big", "x": -6, "z": 0.5, "fireAt": 0.5 }],
	"boxes": [{ "x": -9, "z": 3, "halfX": 1, "halfZ": 0.3, "height": 1.2 }]
}
`,
)

writeFileSync(
	registry,
	`import ${variable} from './level-${name}.json'\n${source.slice(0, insertion)}\n\t[${level}, { encounter: ${variable} }],${source.slice(insertion)}`,
)

writeFileSync(
	featureMap,
	`${readFileSync(featureMap, 'utf8').trimEnd()}\n- Level ${level}, ${title}, \`/play?level=${level}\`. \`src/modes/campaign/level-${name}.json\`\n`,
)

console.log(`Wrote ${file}
Registered it in Studio → Levels and added a feature-map line.
  bun run play "/play?level=${level}"
How to shape it: docs/verify.md, "A new level".`)
