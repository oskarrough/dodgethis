// Direct `bun test <file>` skips package.json's pretest hook.
import { existsSync } from 'node:fs'

if (!existsSync(new URL('../node_modules', import.meta.url))) {
	const { exitCode } = Bun.spawnSync(['bun', 'install', '--frozen-lockfile'], {
		cwd: `${import.meta.dir}/..`,
		stdout: 'inherit',
		stderr: 'inherit',
	})
	if (exitCode !== 0) process.exit(1)
}
