import * as THREE from 'three'

// As with the crayon sky, keep the drawing off the walk's thread. The carved
// clay stands on its own until the strokes arrive, or if they never do.
export function drawnSun(own) {
	if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') return
	const fallback = ({ message }) => console.warn('Altamesa’s sun was not drawn:', message)
	let hand
	try {
		hand = new Worker(new URL('./altamesa-sun-worker.js', import.meta.url), { type: 'module' })
	} catch (error) {
		fallback(error)
		return
	}
	hand.onerror = fallback
	const wax = own(new THREE.Texture())
	const painted = { value: false }
	hand.onmessage = ({ data }) => {
		wax.image = data
		wax.needsUpdate = true
		painted.value = true
	}
	wax.addEventListener('dispose', () => {
		hand.terminate()
		wax.image?.close()
	})
	wax.colorSpace = THREE.SRGBColorSpace
	wax.anisotropy = 4
	return {
		uniforms: { painted, wax: { value: wax } },
		declarations: 'uniform bool painted; uniform sampler2D wax;\n',
		// Include the relief up to 15 cm proud of the east wall. Stop short of the
		// plaster on the north wall so the Living mural takes only its own paint.
		paint: /* glsl */ `
			bool east = p.x >= 78.84 && p.x <= 79.01 && p.z >= 61. && p.z < 72.3 && N.x < -.9;
			bool north = p.z >= 60.99 && p.z < 61.02 && p.x >= 74.8 && p.x <= 79. && N.z > .9;
			if (painted && (east || north) && p.y >= 1.8 && p.y < 6.87) {
				vec2 sheet = vec2(east ? p.z - 56.75 : p.x - 74.75, 7.18 - p.y) / vec2(15.5, 5.5);
				vec3 stick = texture2D(wax, sheet + vec2(.0012,.003) * vec2(fleck - .5, pore - .5)).rgb;
				vec3 shade = stick * vec3(.23,.2,.24) + vec3(.009,.009,.027);
				vec3 honey = stick * vec3(1.34,1.08,.8);
				col = mix(shade, honey, direct) * (1. + .24 * (pore - .5));
			}
		`,
	}
}
