import afterYouTrial from './playground-after-you.json'
import borrowed from './playground-borrowed.json'
import chase2Trial from './playground-chase-2.json'
import chase3Trial from './playground-chase-3.json'
import chase4Trial from './playground-chase-4.json'
import chaseTrial from './playground-chase.json'
import floors from './playground-floors.json'
import gaban from './playground-gaban.json'
import king from './playground-king.json'
import lock from './playground-lock.json'
import nidoTrial from './playground-nido.json'
import wheel from './playground-wheel.json'

export const trials = new Map([
	['3', lock],
	['after-you', afterYouTrial],
	['borrowed', borrowed],
	['chase', chaseTrial],
	['chase-2', chase2Trial],
	['chase-3', chase3Trial],
	['chase-4', chase4Trial],
	['floors', floors],
	['gaban', gaban],
	['king', king],
	['nido', nidoTrial],
	['wheel', wheel],
])
