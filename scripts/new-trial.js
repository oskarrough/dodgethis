// bun run new:trial <name> — a new ?mode=jars&trial=<name> level that loads and can be won.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const campaign = join(import.meta.dir, '../src/modes/campaign')
const registry = join(campaign, 'playground-trials.js')
const featureMap = join(import.meta.dir, '../docs/feature-map.md')

const name = Bun.argv[2]
const fail = (message) => {
	console.error(`new:trial: ${message}`)
	process.exit(1)
}
if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name ?? ''))
	fail('usage: bun run new:trial <name>  (lowercase letters, digits and hyphens)')
const file = join(campaign, `playground-${name}.json`)
if (existsSync(file)) fail(`${name} already exists`)

const title = name[0].toUpperCase() + name.slice(1).replaceAll('-', ' ')
const variable = name.replace(/-(\w)/g, (_, c) => c.toUpperCase()) + 'Trial'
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

const source = readFileSync(registry, 'utf8')
const imports = [...source.matchAll(/^import .*$/gm)].map((m) => m[0])
imports.push(`import ${variable} from './playground-${name}.json'`)
const entries = [...source.matchAll(/^\t\[.*\],$/gm)].map((m) => m[0])
entries.push(`\t['${name}', ${variable}],`)
const from = (line) => line.split("from '")[1]
imports.sort((a, b) => from(a).localeCompare(from(b)))
entries.sort()
writeFileSync(
	registry,
	`${imports.join('\n')}\n\nexport const trials = new Map([\n${entries.join('\n')}\n])\n`,
)

writeFileSync(
	featureMap,
	`${readFileSync(featureMap, 'utf8').trimEnd()}\n- ${title} trial, \`?mode=jars&trial=${name}\`. \`src/modes/campaign/playground-${name}.json\`\n`,
)

console.log(`Wrote ${file}
Registered it and added a feature-map line.
  bun run play "?mode=jars&trial=${name}"
How to shape it: docs/verify.md, "A new level".`)
