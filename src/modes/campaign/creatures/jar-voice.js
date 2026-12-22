import * as THREE from 'three'
import { playSample } from '../../../core/audio.js'

// The noises a jar makes when it is not fighting, heard from where it stands.
export const GULP = '/sfx/kept/loose.hit--impact-wood-medium-001.ogg'
export const SPIT = '/sfx/kept/camp--popup-popup-002.ogg'

export function jarVoice(url, at, player, gain, rate) {
	const dx = at.x - player.x
	const dz = at.z - player.z
	const d = Math.hypot(dx, dz)
	const right = dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)
	const pan = THREE.MathUtils.clamp((1.15 * right) / Math.max(d, 1), -0.9, 0.9)
	if (d < 24)
		playSample(url, {
			rate,
			rateJitter: 0.04,
			spatial: { gain: gain / (1 + (d / 6) ** 2), pan },
		})
}
