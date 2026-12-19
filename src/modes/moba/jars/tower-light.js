import * as THREE from 'three'

export const clayColors = {
	porcelain: '#fffbed',
	biscuit: '#efa565',
	oxide: '#c66948',
	umber: '#97504a',
	sand: '#ffd69a',
	slate: '#a5b6b5',
}
const sun = new THREE.Vector3(-0.78, 1, 0.29)
export const towerPalette = {
	courtShade: '#654358',
	light: { dir: sun.toArray(), sun: '#ffead2', shade: '#271c37', bandMix: [0.23, 0.48] },
}

// Print one sun plate at construction. Project each triangle down the light onto
// the paving, keeping the height of the highest clay above each dot. No render loop.
function sunPlate(geometry) {
	const n = 1536,
		scale = n / 80
	const heights = new Float32Array(n * n).fill(-40)
	const p = geometry.attributes.position
	const corner = (i) => {
		const y = p.getY(i)
		return [
			(p.getX(i) - y * sun.x + 32) * scale - 0.5,
			(p.getZ(i) - y * sun.z + 40) * scale - 0.5,
			y,
		]
	}
	for (let i = 0; i < p.count; i += 3) {
		const [ax, az, a] = corner(i),
			[bx, bz, b] = corner(i + 1),
			[cx, cz, c] = corner(i + 2)
		const det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
		if (Math.abs(det) < 1e-6) continue
		const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
			x1 = Math.min(n - 1, Math.max(ax, bx, cx))
		const z0 = Math.max(0, Math.ceil(Math.min(az, bz, cz))),
			z1 = Math.min(n - 1, Math.max(az, bz, cz))
		for (let z = z0; z <= z1; z++) {
			for (let x = x0; x <= x1; x++) {
				const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / det
				const v = ((z - az) * (bx - ax) - (x - ax) * (bz - az)) / det
				if (u < 0 || v < 0 || u + v > 1) continue
				const k = z * n + x
				heights[k] = Math.max(heights[k], a + (b - a) * u + (c - a) * v)
			}
		}
	}
	const plate = new THREE.DataTexture(heights, n, n, THREE.RedFormat, THREE.FloatType)
	plate.needsUpdate = true
	return plate
}

export function glaze(geometry) {
	const plate = sunPlate(geometry)
	const material = new THREE.ShaderMaterial({
		uniforms: { plate: { value: plate }, sun: { value: sun } },
		vertexColors: true,
		transparent: true,
		depthWrite: false,
		vertexShader: /* glsl */ `
			varying vec3 clay, p, n;
			void main() {
				clay = color;
				p = position;
				n = normal;
				vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
				gl_Position = projectionMatrix * mvPosition;
			}`,
		fragmentShader: /* glsl */ `
			uniform vec3 sun;
			uniform sampler2D plate;
			varying vec3 clay, p, n;
			float exposure(vec3 point) {
				vec2 uv = (point.xz - sun.xz * point.y + vec2(32.,40.)) / 80.;
				vec2 xy = uv * 1536. - 0.5;
				vec2 cell = (floor(xy) + 0.5) / 1536.;
				vec2 d = vec2(1./1536., 0.);
				vec4 heights = vec4(texture2D(plate, cell).r, texture2D(plate, cell+d.xy).r,
					texture2D(plate, cell+d.yx).r, texture2D(plate, cell+d.xx).r);
				vec4 lit = step(heights, vec4(point.y + 0.045));
				vec2 f = fract(xy);
				return mix(mix(lit.x,lit.y,f.x), mix(lit.z,lit.w,f.x), f.y);
			}
			float grit(vec3 q) {
				q = fract(floor(q) * vec3(0.1031,0.1030,0.0973));
				q += dot(q, q.yxz + 33.33);
				return fract((q.x + q.y) * q.z) - 0.5;
			}
			void main() {
				vec3 N = normalize(n);
				float distanceToEye = length(cameraPosition - p);
				float light = max(0., dot(N, normalize(sun)));
				float direct = exposure(p + N * 0.072);
				float sky = 0.37 + 0.31 * N.y + 0.29 * smoothstep(0., 15., p.y);
				vec3 shadow = clay * vec3(.38,.29,.45) * sky + vec3(.01,.012,.034);
				vec3 honey = clay * vec3(1.34,1.14,.93) + vec3(.11,.055,.03);
				vec3 col = mix(shadow, honey, pow(light,.55) * direct);
				// Fine grog in the slip. Keep it on the object, let it disappear with distance.
				col *= 1. + grit(p * 4.) * .026 + grit(p * 92.) * .10 * (1.-smoothstep(3.,11.,distanceToEye));
				float haze = smoothstep(24.,72.,distanceToEye) * .43;
				col = mix(col, vec3(.83,.59,.52), haze);
				gl_FragColor = vec4(col, mix(.88,.76,direct * light));
			}`,
	})
	material.addEventListener('dispose', () => plate.dispose())
	return material
}
