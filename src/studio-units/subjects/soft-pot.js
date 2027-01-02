import * as THREE from 'three'
import { softPot } from '../../modes/campaign/creatures/soft-pot.js'
import { potSize } from '../../modes/campaign/courts/cracked-kiln.js'
import T from '../../modes/campaign/tune.js'

const { belly } = potSize
const clay = (x, y) => [x, belly.y + y, Math.sqrt(belly.r ** 2 - x ** 2 - y ** 2)]
const dents = [clay(-0.15, 0.12), clay(0.15, 0.12)]
const [x, y, z] = clay(0.21, -0.16)
const normal = new THREE.Vector3(x, y - belly.y, z).normalize()
const hit = 0.3

export const subjects = [
	{
		id: 'soft-pot',
		name: 'Soft Pot',
		group: 'world',
		takes: [
			{ id: 'before', name: 'Before' },
			{ id: 'now', name: 'Now' },
		],
		actions: [
			{ id: 'dent', name: 'The third dent', end: 1.95, markers: [{ t: hit, kind: 'hit' }] },
		],
		build(holder) {
			const spot = { id: 'soft-pot', x: 0, y: 0, z: 0, yaw: 0 }
			const eye = new THREE.Vector3(0, 1.5, 2)
			let leaving, pot, last, version
			return {
				draw(t, action, take) {
					if (!pot || t < last || version !== take) {
						leaving?.abort()
						leaving = new AbortController()
						pot = softPot(holder, spot, leaving.signal, { dents })
						last = 0
						version = take
					}
					if (last <= hit && t > hit) {
						const ball = {}
						pot.tell({ kind: 'throw', ball })
						pot.tell({
							kind: 'pot',
							pot: spot.id,
							ball,
							part: 'belly',
							x,
							y,
							z,
							normal,
							speed: T.throwSpeed,
						})
					}
					if (t > hit) pot.draw(t - Math.max(last, hit), eye, take)
					last = t
				},
				dispose() {
					leaving?.abort()
				},
			}
		},
	},
]
