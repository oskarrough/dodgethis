import floors from './playground-floors.json'
import gaban from './playground-gaban.json'
import gaban2 from './playground-gaban-2.json'
import borrowed from './playground-borrowed.json'
import king from './playground-king.json'
import lock from './playground-lock.json'
import wheel from './playground-wheel.json'

export const trials = new Map([
	['3', lock],
	['king', king],
	['gaban', gaban],
	['2-gaban', gaban2], // Level 2 with him in it: ?level=2&trial=gaban
	['wheel', wheel],
	['floors', floors],
	['borrowed', borrowed],
])
