// Path lint: every file and folder is lowercase and hyphenated, so a name never depends on
// shift being held. The tooling's own names (AGENTS.md, SKILL.md, GitHub's ISSUE_TEMPLATE) stay.
import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const ALLOWED = new Set(['AGENTS.md', 'SKILL.md', 'ISSUE_TEMPLATE'])
const paths = execSync('git ls-files -z --cached --others --exclude-standard', {
	encoding: 'utf8',
})
	.split('\0')
	.filter((path) => path && existsSync(path))
const errors = paths.filter((path) =>
	path.split('/').some((part) => /[A-Z]/.test(part) && !ALLOWED.has(part)),
)
if (errors.length) {
	console.error(`Uppercase in paths (use lowercase, hyphenated names):\n${errors.join('\n')}`)
	process.exitCode = 1
}
