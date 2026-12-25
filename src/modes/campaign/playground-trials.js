import borrowed from './playground-borrowed.json'
import chase2Trial from './playground-chase-2.json'
import chaseTrial from './playground-chase.json'
import floors from './playground-floors.json'
import gaban from './playground-gaban.json'
import keepawayTrial from './playground-keepaway.json'
import king from './playground-king.json'
import lock from './playground-lock.json'
import nidoTrial from './playground-nido.json'
import wheel from './playground-wheel.json'

export const trials = new Map([
	['3', lock],
	['borrowed', borrowed],
	['chase', chaseTrial],
	['chase-2', chase2Trial],
	['floors', floors],
	['gaban', gaban],
	['keepaway', keepawayTrial],
	['king', king],
	['nido', nidoTrial],
	['wheel', wheel],
])
