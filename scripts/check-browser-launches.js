// A new launcher can lose both safety flags on a restart. Keep launches in the shared drivers.
import { execSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const drivers = new Set([
	'scripts/capture.js',
	'scripts/play-browser.js',
	'scripts/verify-moba.mjs',
])
const files = execSync('git ls-files -z --cached --others --exclude-standard', { encoding: 'utf8' })
const executable =
	/(?:^|['"`/\s])agent-browser(?=['"`\s]|$)|(?:^|['"`/\s])(?:google-chrome(?:-stable)?|chromium(?:-browser)?|chrome(?:-headless-shell)?)(?:\.exe)?(?=['"`]|\s+-)/
const launch =
	/\b(?:chromium|puppeteer)\.launch(?:PersistentContext)?\s*\(|--remote-debugging-(?:port|pipe)\b/
for (const path of files.split('\0')) {
	if (
		!/\.(?:[cm]?[jt]sx?|sh|bash|py|ya?ml)$|(?:^|\/)package\.json$/.test(path) ||
		!existsSync(path)
	)
		continue
	if (drivers.has(path) || path === 'scripts/check-browser-launches.js') continue
	const lines = readFileSync(path, 'utf8').split('\n')
	for (const [i, line] of lines.entries()) {
		if (/^\s*(?:\/\/|#|\*)/.test(line)) continue
		if (!executable.test(line) && !launch.test(line)) continue
		console.error(
			`${path}:${i + 1}: use browserSession from scripts/capture.js so Chrome restarts stay muted and off the desktop keyring`,
		)
		process.exitCode = 1
	}
}
