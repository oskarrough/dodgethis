// The last line of a passing `bun run check`: how many old faults each list still lets through.
// The checks themselves fail on a line that no longer applies, so the lists are the true counts.
import { readFileSync } from 'node:fs'

const count = (list) =>
	readFileSync(`${import.meta.dir}/${list}-faults.txt`, 'utf8')
		.split('\n')
		.filter(Boolean).length
console.log(`allowed faults: ${count('motion')} motion, ${count('sound')} sound`)
