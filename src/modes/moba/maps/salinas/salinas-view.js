import * as THREE from 'three'
export { scenery } from './salinas-scenery.js'
export { cover, kerbs, corePlinth } from './salinas-stone.js'
import { bind } from '../../restyle.js'
import { sharedCourtGround } from '../shared-court-view.js'

// Salinas's ground, drawn by map.js in place of the lane's (see ../shared-court-view.js),
// with a warm salt glaze on the floor toward the sun.
export const ground = (scope) => sharedCourtGround(scope, 'salinas', salinasFloor)

function salinasFloor(floor, s) {
	const compile = floor.material.onBeforeCompile
	floor.material.customProgramCacheKey = () => 'salinas-floor'
	floor.material.onBeforeCompile = (shader) => {
		compile(shader)
		bind(shader.uniforms.floorBase.value, (c) => c.set(s.floor.base))
		bind(shader.uniforms.floorJoint.value, (c) => c.set(s.floor.joint))
		bind(shader.uniforms.floorAccent.value, (c) => c.set(s.floor.accent))
		shader.uniforms.saltSun = {
			value: bind(new THREE.Vector2(), (v) => v.set(s.light.dir[0], s.light.dir[2]).normalize()),
		}
		shader.uniforms.saltWarm = { value: bind(new THREE.Color(), (c) => c.set(s.floor.warm)) }
		shader.uniforms.saltWarmStrength = bind({}, (u) => {
			u.value = s.floor.warmStrength
		})
		shader.fragmentShader =
			'uniform vec2 saltSun; uniform vec3 saltWarm; uniform float saltWarmStrength;\n' +
			shader.fragmentShader.replace(
				'fShade(floorColour, floorPoint);',
				'floorColour = mix(floorColour, saltWarm, smoothstep(-35., 42., dot(floorPoint, saltSun)) * saltWarmStrength);\nfShade(floorColour, floorPoint);',
			)
	}
}
