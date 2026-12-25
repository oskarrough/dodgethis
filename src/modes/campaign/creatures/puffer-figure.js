import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import T from '../tune.js'

const turn = Math.PI * 2
const sides = [-1, 1]
const { max } = Math

// Puffers come in four yellows, straw to amber. Each keeps the one that goes with his place on his level,
// so he is the same fish at rest, in the fight and in the replay, and never the shade of his neighbour.
export const SHADES = ['pufferStraw', 'ammo', 'pufferHoney', 'pufferAmber']
export function pufferShade({ x, z }) {
	const place = Math.floor(x) + 3 * Math.floor(z) // no two that stand together on a level come out alike
	return SHADES[((place % SHADES.length) + SHADES.length) % SHADES.length]
}

// A polka-dot cap. Keep the centre clear below the forehead; a few fat
// freckles and a crown of blunt prickles are all you see over a low wall.
function cap() {
	const gold = [new THREE.SphereGeometry(1, 32, 14, 0, turn, 0, 1.7)]
	const spots = []
	const thorn = new THREE.LatheGeometry(
		[
			[0.13, 0.966],
			[0.09, 1.01],
			[0.038, 1.133],
			[0, 1.15],
		].map(([r, y]) => new THREE.Vector2(r, y)),
		8,
	)
	for (const [height, count, offset] of [
		[0.08, 14, 0.5],
		[0.48, 12, 0],
		[0.81, 8, 0.5],
		[0.997, 1, 0],
	]) {
		const tilt = Math.acos(height)
		for (let i = 0; i < count; i++) {
			const a = (turn * (i + offset)) / count
			if (height > 0.7 || Math.cos(a) < 0.48) gold.push(thorn.clone().rotateX(tilt).rotateY(a))
		}
	}
	function spot(angle, y, size) {
		spots.push(
			new THREE.CircleGeometry(size, 12)
				.scale(1, 0.85, 1)
				.translate(0, 0, 1.002)
				.rotateX(-Math.asin(y))
				.rotateY(angle),
		)
	}
	for (const side of sides) {
		spot(side * 1.02, 0.15, 0.065)
		spot(side * 1.26, 0.32, 0.1)
		for (let i = 0; i < 4; i++) {
			spot(side * (1.42 + i * 0.48), 0.62, i % 2 ? 0.061 : 0.11)
			spot(side * (1.55 + i * 0.45), 0.24, i % 2 ? 0.126 : 0.08)
		}
	}
	spot(-0.15, 0.856, 0.106)
	spot(0.19, 0.774, 0.057)
	spot(0.14, 0.92, 0.038)
	return { back: mergeGeometries(gold), dots: mergeGeometries(spots) }
}

// Both eyes share a print on their raised gold sockets. The straight heavy
// lid cuts right across the pupil, until the instant the ball comes out.
function stare() {
	return new THREE.ShaderMaterial({
		uniforms: {
			surprise: { value: 0 },
			blink: { value: 0 },
			daze: { value: 0 },
			look: { value: new THREE.Vector2() },
			cross: { value: 0 },
		},
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetUnits: -1,
		vertexShader: /* glsl */ `
			varying vec3 eye;
			void main() {
				float side = sign(position.x);
				eye = vec3((abs(position.x)-.425)/.33, (position.y-.46)/.325, side);
				vec4 mvPosition = modelViewMatrix * vec4(position,1.);
				gl_Position = projectionMatrix * mvPosition;
			}`,
		fragmentShader: /* glsl */ `
			uniform float surprise, blink, daze, cross;
			uniform vec2 look;
			varying vec3 eye;
			void main() {
				vec2 p = eye.xy;
				float aa = clamp(fwidth(p.x)*.5,.008,.12);
				vec3 ink = vec3(.009,.021,.047);
				float woozy = daze * (1.-surprise);
				float lid = .023 - .105*p.x + .065*eye.z + surprise - blink*.78 + woozy*(.15+.42*eye.z);
				float edge = max(length(p)-.88, p.y-lid);
				vec2 q = p - vec2(-.155 - .2*cross + look.x*eye.z, -.135 + .08*surprise + .22*eye.z*woozy + look.y);
				float iris = length(q) - (.39 - .23*surprise - .08*woozy);
				vec3 white = mix(vec3(.78,.70,.54),vec3(1.,.98,.88),smoothstep(.06,.27,lid-p.y));
				vec3 color = mix(ink,white,smoothstep(-aa,aa,iris));
				float glint = length(q + vec2(.135*eye.z,.135));
				color = mix(color,vec3(1.),(1.-surprise)*(1.-smoothstep(.057,.104,glint)));
				color = mix(color,ink,smoothstep(-.16-aa,-.16+aa,edge));
				gl_FragColor = vec4(color,1.-smoothstep(-aa,aa,edge));
			}`,
	})
}

// The mouth: a short lopsided frown that can melt into a round gape.
// Everything here is in metres on a 0.44 m square.
function scowling() {
	const u = {}
	for (const name of ['w', 'bend', 'tilt', 'squig', 'phase', 'open', 'r', 'wrink', 'tall'])
		u[name] = { value: 0 }
	return new THREE.ShaderMaterial({
		uniforms: u,
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetFactor: -2,
		polygonOffsetUnits: -4,
		vertexShader: /* glsl */ `
			varying vec2 p;
			void main() {
				p = (uv - .5) * .44;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
			}`,
		fragmentShader: /* glsl */ `
			uniform float w, bend, tilt, squig, phase, open, r, wrink, tall;
			varying vec2 p;
			void main() {
				// The frown: corners down, one lower than the other, maybe a wobble.
				float x = clamp(p.x, -w, w), xn = x / w;
				float k = 95.;
				float y = bend*(.5 - xn*xn) + tilt*x + squig*sin(x*k + phase);
				float slope = -2.*bend*xn/w + tilt + squig*k*cos(x*k + phase);
				float across = abs(p.x) < w ? inversesqrt(1. + slope*slope) : 1.;
				float line = length(vec2(p.x - x, (p.y - y)*across)) - .0125*(1. - .4*xn*xn);
				// The gape, a touch taller than wide.
				float o = (length(vec2(p.x, p.y/tall)) - r) * mix(1., 1./tall, .5);
				float d = mix(line, o, open);
				// Pucker creases around a pursed "o".
				float rr = length(p);
				float spoke = 6.2832/7.;
				float a = atan(p.y, p.x) + .2;
				float dash = abs(mod(a, spoke) - .5*spoke) * rr - .0032;
				float crease = max(abs(rr - r - .03) - .011, dash);
				d = min(d, crease + (1. - wrink) * .03);
				float aa = max(fwidth(d), 1e-4);
				vec3 ink = vec3(.009,.021,.047);
				// Inside a wide gape: darker throat and a sliver of tongue.
				float inside = open * smoothstep(.06, .12, r) * smoothstep(.01, .03, -o);
				float tongue = length(vec2(p.x*.8, p.y + r*.62)) - r*.5;
				vec3 throat = mix(vec3(.003,.002,.006), vec3(.42,.08,.07), 1. - smoothstep(-aa, aa, tongue));
				vec3 color = mix(ink, throat, inside);
				gl_FragColor = vec4(color, 1. - smoothstep(-aa, aa, d));
			}`,
	})
}

// Three scallops and a pair of folds, fanned out from a narrow joint at x=0.
function paddle() {
	const fan = new THREE.Shape()
	fan
		.moveTo(0, -0.05)
		.lineTo(0.36, -0.22)
		.bezierCurveTo(0.49, -0.28, 0.6, -0.19, 0.55, -0.094)
		.bezierCurveTo(0.7, -0.08, 0.7, 0.08, 0.55, 0.094)
		.bezierCurveTo(0.6, 0.19, 0.49, 0.28, 0.36, 0.22)
		.lineTo(0, 0.05)
		.closePath()
	const blade = new THREE.ExtrudeGeometry(fan, {
		depth: 0.032,
		bevelSize: 0.018,
		bevelThickness: 0.018,
		bevelSegments: 2,
		curveSegments: 4,
	}).translate(0, 0, -0.016)
	const folds = sides.map((side) =>
		new THREE.ConeGeometry(0.019, 0.37, 5)
			.rotateZ(Math.PI / 2)
			.translate(0.365, 0, 0.033)
			.rotateZ(side * 0.174),
	)
	return { blade, rays: mergeGeometries(folds) }
}

// What his face does while he keeps a ball in his mouth: lips clamped, eyes wide, and both cheeks out to
// here, heaving as he shifts it from one to the other. `k` is how far it has gone in, 0 to 1.
export function holdingBall(t, k) {
	const side = 0.22 * Math.sin(t * 5)
	return {
		press: k,
		shake: 0.5 * k,
		wide: 0.35 * k,
		cheeks: [k * (0.9 + side), k * (0.9 - side)],
		full: k,
		brace: 0.5 * k,
	}
}

export function pufferFigure(index, shot, shade = 'ammo') {
	const root = new THREE.Group()
	const body = new THREE.Group()
	root.add(body)
	const owned = new Set()
	function add(geometry, material, parent = body) {
		owned.add(geometry)
		owned.add(material)
		const mesh = new THREE.Mesh(geometry, material)
		parent.add(mesh)
		return mesh
	}
	const gold = makeStyleMaterial(shade)
	const cream = makeStyleMaterial('cream')
	const { back, dots } = cap()
	add(back, gold)
	add(dots, makeStyleMaterial('driftwood', { flat: true }))
	add(new THREE.SphereGeometry(1, 32, 10, 0, turn, 1.7, Math.PI - 1.7), cream)
	const sockets = mergeGeometries(
		sides.map((side) =>
			new THREE.SphereGeometry(1, 24, 16)
				.scale(0.33, 0.325, 0.247)
				.translate(side * 0.425, 0.46, 0.78),
		),
	)
	const eyes = stare()
	const goggles = [add(sockets, gold), add(sockets, eyes)]
	goggles[1].layers.set(FORWARD_LAYER)
	// Only a resting Puffer who is holding his breath has these.
	const cheeks = sides.map((side) => {
		const cheek = add(new THREE.SphereGeometry(1, 18, 12), makeStyleMaterial('portalChaos'))
		cheek.position.set(side * 0.5, 0.0, 0.76)
		cheek.rotation.y = side * 0.58
		cheek.visible = false
		return cheek
	})
	// A small ink mouth on the face, in metres, so it stays the same size as the
	// fish swells. Only for the spit do amber lips push out to the sim's target.
	const mouth = new THREE.Group()
	root.add(mouth)
	if (shot) mouth.add(shot)
	const snout = add(
		new THREE.LatheGeometry(
			[
				[0.001, 1],
				[0.55, 0.98],
				[0.8, 0.85],
				[0.95, 0.5],
				[1, 0],
			].map(([r, y]) => new THREE.Vector2(r, y)),
			20,
		).rotateX(Math.PI / 2),
		makeStyleMaterial('portalSpicy'),
		mouth,
	)
	const scowl = scowling()
	const print = add(new THREE.PlaneGeometry(0.44, 0.44), scowl, mouth)
	print.layers.set(FORWARD_LAYER)
	const lean = index % 2 ? 1 : -1
	const scuff = add(
		mergeGeometries(
			[-1, 0, 1].map((i) =>
				new THREE.SphereGeometry(1, 8, 6)
					.scale(0.028, i ? 0.081 : 0.13, 0.012)
					.rotateZ(-0.5)
					.translate(0, 0, 1)
					.rotateX(0.31)
					.rotateY(0.57 + i * 0.1),
			),
		),
		makeStyleMaterial('ink', { flat: true }),
	)

	const { blade, rays } = paddle()
	const amber = makeStyleMaterial('portalSpicy')
	function fin() {
		const mesh = add(blade, amber)
		add(rays, cream, mesh)
		return mesh
	}
	const fins = sides.map((side) => {
		const mesh = fin()
		mesh.position.set(side * 0.91, -0.085, 0.16)
		mesh.scale.x = side
		return mesh
	})
	const tail = fin()
	tail.position.set(0, 0.01, -0.83)
	tail.scale.set(1.86, 2.1, 1.6)
	const offset = index * 2.4
	const ease = THREE.MathUtils.smoothstep
	const mix = THREE.MathUtils.lerp
	// One pose from world time and the windup channel alone, so replays match.
	function pout(t, windup, y0, lipZ, radius, scuffed, flight, face) {
		let w = 0.074,
			bend = 0.021 + 0.005 * Math.sin(t * 2.3 + offset * 1.3),
			tilt = lean * (0.16 + 0.07 * Math.sin(t * 1.7 + offset)),
			squig = 0,
			open = 0,
			r = 0.03,
			wrink = 0,
			pucker = 0,
			tall = 1.12
		// Now and then a sulky "pff" through pursed lips.
		const pff = Math.max(0, Math.sin(t * 0.55 + offset)) ** 14
		open = 0.6 * pff
		r = 0.022
		pucker = 0.3 * pff
		if (windup > 0) {
			const k = 1 - windup / T.windup
			// Hold the breath: lips pressed into a tight, trembling scowl...
			const press = ease(k, 0, 0.45)
			w = mix(w, 0.046, press)
			bend = mix(bend, 0.034, press)
			squig = 0.004 * press * (1 - ease(k, 0.5, 0.7))
			// ...then purse forward into a wrinkled little "o"...
			pucker = Math.max(pucker, ease(k, 0.42, 0.7))
			open = Math.max(open, ease(k, 0.42, 0.7))
			wrink = ease(k, 0.5, 0.72) * (1 - ease(k, 0.67, 0.81))
			r = 0.024 + 0.003 * Math.sin(t * 70) * (1 - ease(k, 0.8, 0.9))
			// ...and gape just wide enough for the ball.
			r = mix(r, 0.18, ease(k, 0.67, 0.97))
		} else if (windup < 0) {
			const a = -windup
			// Ptoo: the gape snaps shut with a double smack, then a smug smirk
			// that sours back into the usual scowl as the fish deflates.
			const x = Math.max(0, a - 0.05)
			const smack = Math.exp(-x * 16) * Math.abs(Math.cos(x * 28))
			r = 0.024 + 0.156 * smack
			open = 1 - ease(a, 0.2, 0.38)
			pucker = 1 - ease(a, 0.14, 0.4)
			const smug = Math.sin(Math.PI * ease(a, 0.24, 0.57))
			bend = mix(bend, -0.026, smug)
			tilt = mix(tilt, lean * 0.3, smug)
			w = mix(w, 0.068, smug)
		}
		if (scuffed && !flight) {
			squig = 0.009
			open = Math.max(open, 0.18)
			tilt += 0.12 * Math.sin(t * 13)
		}
		if (flight) {
			open = 1
			r = 0.085
			tall = 1.35
			pucker = 0.35
		}
		if (face) {
			const { press = 0, smug = 0, shake = 0, purse = 0, hole = r } = face
			w = mix(w, 0.05 + 0.06 * shake, press)
			bend = mix(mix(bend, 0.036, press), -0.03, smug)
			squig = 0.011 * shake
			if (face.open > 0.01) {
				r = hole
				open = Math.min(1, face.open)
				tall = 1.2
			} else if (press > 0) open = 0
			pucker = max(pucker * (1 - press), purse)
		}
		// Rest just under the eyes, on the skin and square to it. Pursing lifts the
		// lips to the sim's mouth, so the ball leaves exactly where they meet.
		const y = y0 - 0.07 * (1 - pucker)
		const skin = Math.sqrt(Math.max(0, radius * radius - y * y))
		const depth = Math.max(0, lipZ - skin) * pucker
		const roll = body.rotation.z * (1 - pucker)
		mouth.position.set(-Math.sin(roll) * y, Math.cos(roll) * y, skin)
		mouth.rotation.set(-Math.asin(y / radius) * (1 - pucker), 0, roll)
		snout.visible = depth > 0.004
		const lips = mix(0.1, 0.2, ease(r, 0.03, 0.15)) * Math.min(1, pucker * 4)
		snout.position.z = -0.03
		snout.scale.set(lips, lips, depth + 0.03)
		print.position.z = depth + 0.004
		// Let the ball swell up behind the lip plane. At release the live
		// shot takes over at this exact centre and radius.
		if (shot) {
			shot.visible = !flight && windup > 0 && windup < 0.11
			if (shot.visible) {
				const emerge = 1 - ease(windup, 0, 0.11)
				shot.scale.setScalar(emerge)
				shot.position.z = depth - 0.035 * (1 - emerge)
			}
		}
		const u = scowl.uniforms
		u.w.value = w
		u.bend.value = bend
		u.tilt.value = tilt
		u.squig.value = squig
		u.phase.value = t * 13
		u.open.value = open
		u.r.value = r
		u.wrink.value = wrink
		u.tall.value = tall
	}
	return {
		root,
		// `face` is what a resting Puffer does with his (puffer-breath.js). The fight never passes one.
		draw(t, windup, { radius, center, lipY, lipZ, puff }, scuffed, flight, face = null) {
			root.visible = flight < 0.6
			if (!root.visible) return
			// Pinch the eyes shut, then fling them open a beat behind the ball.
			const age = Math.max(0, -windup)
			const squeeze = windup > 0 ? 1 - ease(windup, 0.09, 0.2) : 0
			const shock = windup === 0 ? 0 : ease(-windup, -0.085, 0.045) * (1 - ease(age, 0.2, 0.34))
			const surprise = flight ? 1 : max(shock, face?.wide ?? 0)
			const blink = ease(Math.sin(2.7 * t + offset), 0.989, 1)
			eyes.uniforms.surprise.value = surprise
			eyes.uniforms.daze.value = face?.daze ?? Number(scuffed)
			eyes.uniforms.look.value.set(face?.lookX ?? 0, face?.lookY ?? 0)
			eyes.uniforms.cross.value = face?.cross ?? 0
			const big = 0.3 * (face?.big ?? 0)
			for (const eye of goggles) {
				eye.scale.setScalar(1 + big)
				eye.position.set(0, -0.4 * big, -0.62 * big)
			}
			cheeks.forEach((cheek, i) => {
				const full = face?.cheeks?.[i] ?? 0
				cheek.visible = full > 0.02
				if (!cheek.visible) return
				// With your ball in his mouth they stand out past the sides of his face.
				const ball = face.full ?? 0
				cheek.scale
					.set(0.31, 0.25, 0.19)
					.multiplyScalar(0.55 + 0.45 * full)
					.multiplyScalar(1 + 0.55 * ball)
				cheek.position.set(sides[i] * (0.5 + 0.16 * ball), -0.04 * ball, 0.76 - 0.06 * ball)
			})
			eyes.uniforms.blink.value =
				(1 - surprise) *
				max(blink, squeeze * (1 - ease(-windup, -0.09, -0.025)), 1.5 * (face?.shut ?? 0))
			// The face pulls back from the lips, then settles before deflation.
			const recoil = flight ? 0 : ease(age, 0, 0.055) * (1 - ease(age, 0.055, 0.21))
			body.scale.set(radius * (1 + 0.045 * recoil), radius, radius * (1 - 0.08 * recoil))
			scuff.visible = !!scuffed
			const sway = Math.sin(t * 4.5 + offset)
			body.rotation.z = 0.065 * sway + (scuffed ? 0.15 + 0.07 * Math.sin(t * 13) : 0)
			pout(t, windup, lipY - center, lipZ, body.scale.z, scuffed, flight, face)
			// Ramp up to a frantic paddle, then stop dead in mid-stroke at the spit.
			const inhale = windup > 0 ? 1 - windup / T.windup : 0
			const held = max(shock, face?.brace ?? 0)
			const beat = t * 31 + offset + turn * 2 * inhale ** 2
			for (let i = 0; i < 2; i++) {
				const stroke = beat + 0.45 * i
				const sweep = (1 - held) * Math.cos(stroke)
				fins[i].rotation.set(
					0.38 * sweep,
					-0.35 * sides[i] * sweep,
					sides[i] * ((0.6 + 0.38 * puff) * Math.sin(stroke) * (1 - held) + 0.68 * held - 0.14),
				)
			}
			tail.rotation.set(
				0.18 * sway,
				Math.PI / 2 + 0.98 * Math.sin(t * 7 + offset),
				0.19 + 0.19 * sway,
			)
			// The pad and dying pose stay fixed. Squeeze the whole fish flat as it
			// squirts away from the player, with two diminishing loops in silhouette.
			const u = flight / 0.6
			const spin = u * 14
			const loop = 0.95 * (1 - u)
			root.position.set(
				loop * Math.sin(spin),
				center + 3.8 * u + loop * (1 - Math.cos(spin)),
				-4 * u - 0.09 * recoil,
			)
			root.rotation.set(spin * 0.4, 0, -spin)
			const limp = 1 - 0.63 * THREE.MathUtils.smoothstep(u, 0, 0.28)
			root.scale.set(1 - u, (1 - u) * limp, (1 - u) * (0.5 + 0.5 * limp))
		},
		dispose() {
			shot?.clear()
			root.removeFromParent()
			for (const thing of owned) thing.dispose()
		},
	}
}
