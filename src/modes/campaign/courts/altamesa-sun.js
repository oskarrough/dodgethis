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
			bool wall = (east || north) && p.y >= 1.8 && p.y < 6.87;
			bool stair = p.x >= 67. && p.x <= 72.4 && abs(p.z - 70.) < 1.2 && p.y >= 4.5 && (N.y > .1 || N.x > .9);
			if (painted && (wall || stair)) {
				// Distance along the stone includes both the run and the drop.
				vec2 sheet = stair ? vec2(p.x - 67. + 7.2 - p.y, p.z - 70. + 6.75)
				                   : vec2(east ? p.z - 56.75 : p.x - 74.75, 7.18 - p.y);
				${waxColour}
			}
		`,
	}
}

const waxColour = /* glsl */ `
	vec2 grain = vec2(.0012,.00206) * vec2(fleck - .5, pore - .5);
	vec4 pigment = texture2D(wax, sheet / vec2(15.5, 8.) + grain);
	vec3 shade = pigment.rgb * vec3(.23,.2,.24) + vec3(.009,.009,.027);
	vec3 honey = pigment.rgb * vec3(1.34,1.08,.8);
	col = mix(col, mix(shade, honey, direct) * (1. + .24 * (pore - .5)), pigment.a);
`

// The rays over the bars keep their wax. Inside, use the same drawing as a
// shallow cut in the stone, with just the lower edge catching the light.
const cutSun = /* glsl */ `
	vec2 uv = sheet / vec2(15.5, 8.);
	vec2 nick = vec2(.003, .007);
	float cut = smoothstep(.1, .34, texture2D(wax, uv).g);
	float lip = smoothstep(.1, .34, texture2D(wax, uv - nick).g);
	col *= 1. - .15 * cut + .22 * (lip - cut);
`

// Read the cuts as one length of cliff, including where a pier turns a corner.
// Leave the pavement, the flowers of the Bastion and the pale window frames alone.
export const strata = {
	paint: /* glsl */ `
		if (abs(N.y) < .6 && clay.r > clay.g * 2. && lipHeight > -1.5) {
			float fault = p.y + .22 * bed + .07 * drip + .015 * tuft;
			float course = mod(fault, 1.86);
			float seam = 1. - smoothstep(.016,.052,abs(course - .78));
			float ochreBand = smoothstep(.83,.88,course) - smoothstep(1.02,1.12,course);
			col *= 1. - .22 * seam + vec3(.24,.32,.14) * ochreBand;
		}
	`,
}

export function crossfireSun(sun, outside = false) {
	if (!sun) return
	const stone = outside
		? `abs(p.x - 44.) < 2.5 && p.z > 85. && p.z < 85.35 && N.z < -.5 && p.y > 6.`
		: `p.z < -6.9 && p.z > -7.5 && N.z > .5 && p.y > 0.`
	const sheet = outside
		? 'vec2(10.25 - (p.x - 44.) * 2.15, 5.5 - (p.y - 6.8) * 2.15)'
		: 'vec2(10.25 + (p.x + 6.) * 1.8, 5.5 - p.y * 1.8)'
	return {
		...sun,
		paint: /* glsl */ `
			if (painted && ${stone}) {
				vec2 sheet = ${sheet};
				vec3 rock = col;
				${outside ? waxColour : cutSun}
				float edge = length(sheet - vec2(10.25, 5.5));
				col = mix(rock, col, .84 * (1. - smoothstep(4.66, 5.18, edge)));
			}
		`,
	}
}
