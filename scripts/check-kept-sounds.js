// Every sound the game names must ship, and kept.json stays sorted so two Keeps rarely collide.
import { existsSync, readFileSync } from 'node:fs'

const list = JSON.parse(readFileSync('src/core/sfx/kept.json', 'utf8'))
const errors = Object.entries(list).flatMap(([use, entry]) =>
	(entry.shuffle ?? [entry])
		.filter(({ kept }) => kept && !existsSync(`public/sfx/kept/${kept}`))
		.map(({ kept }) => `${use}: public/sfx/kept/${kept} is missing`),
)
for (const [, url] of readFileSync('src/core/audio.js', 'utf8').matchAll(/'(\/sfx\/[^']+\.\w+)'/g))
	if (!existsSync(`public${url}`)) errors.push(`src/core/audio.js: public${url} is missing`)
const keys = Object.keys(list)
if (String(keys) !== String(keys.toSorted()))
	errors.push('src/core/sfx/kept.json is not sorted by use')
if (errors.length) {
	console.error(errors.join('\n'))
	process.exitCode = 1
}
