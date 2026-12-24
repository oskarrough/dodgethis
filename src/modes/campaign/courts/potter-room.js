import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { playSample } from '../../../core/audio.js'
import { FORWARD_LAYER, glows } from '../../../core/stylepass.js'
import { addLampMoths } from './lamp-moths.js'

// Coming through the north door you see the turning pot just to the left of the
// deep sill. The walk back past the lamp is the wider way round.
const wheel = { x: -0.64, z: -10.66, height: 0.768, radius: 0.415, depth: 0.088 }
const ledge = { width: 0.48, depth: 1.08, z: -10.82, height: 0.69 }

export function buildPotterRoom(block, { floor, x0 }) {
	const { x, z, height } = wheel
	block('biscuit', x, z, 0.72, 0.72, floor, floor + 0.32, 0.08)
	block('umber', x, z, 0.54, 0.54, floor + 0.3, floor + height - 0.008, 0.07)
	const centre = x0 + ledge.width / 2
	const top = floor + ledge.height
	block('oxide', centre, ledge.z, ledge.width - 0.09, ledge.depth - 0.1, floor, top - 0.09, 0.05)
	block('sand', centre, ledge.z, ledge.width, ledge.depth, top - 0.11, top, 0.025)
}

// Only the wheel head turns. Give it round sides for feet and shots and keep the
// bounds for the World's floor and sight queries. The second cylinder sweeps out
// the belly and the high side of the crooked lip over one complete turn.
export function addWheelCollision({ stonework }, offset, floor) {
	const x = offset.x + wheel.x
	const z = offset.z + wheel.z
	const top = offset.y + floor + wheel.height
	const cylinder = (r, bottom, height) =>
		stonework.push({ x, z, r, halfX: r, halfZ: r, bottom, height })
	cylinder(wheel.radius, top - wheel.depth, top)
	cylinder(0.18, top, top + 0.268)
}

// The little profiles below are in millimetres. Fold the clay back into the mouth
// rather than capping it: a traveller leaning over the wheel can see right inside.
function turn(profile, sides = 24) {
	const body = new THREE.LatheGeometry(
		profile.map(([r, y]) => new THREE.Vector2(r / 1000, y / 1000)),
		sides,
	)
	// Carry the last colour up to the next change of slip.
	const color = new THREE.Color()
	const stripe = []
	for (const [, , tint] of profile) {
		if (tint) color.set(tint)
		stripe.push(color.r, color.g, color.b)
	}
	return paint(body, stripe)
}

function paint(geometry, tint) {
	const stripe = Array.isArray(tint) ? tint : new THREE.Color(tint).toArray()
	const colors = new Float32Array(geometry.attributes.position.count * 3)
	for (let i = 0; i < colors.length; i += stripe.length) colors.set(stripe, i)
	geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
	return geometry
}

function wheelHead() {
	const clay = turn([
		[130, 0, '#e87d53'],
		[104, 15],
		[98, 34],
		[130, 57],
		[152, 101],
		[151, 132],
		[140, 154],
		[114, 184],
		[108, 211],
		[121, 235],
		[114, 246],
		[93, 240],
		[83, 202],
		[91, 174, '#6b343e'],
		[122, 132],
		[120, 90],
		[64, 39],
		[0, 39],
	])
	// The heel is nearly centred. The rim still follows the thumb that pulled it up.
	const p = clay.attributes.position
	for (let i = 0; i < p.count; i++) {
		const u = p.getY(i) / 0.24
		p.setY(i, p.getY(i) + 0.17 * p.getX(i) * u ** 4)
		p.setX(i, p.getX(i) + 0.018 + 0.032 * u ** 2)
	}
	clay.computeVertexNormals()

	// A broad fingerful of slip, swept round once and left in a little hooked tail.
	const sweep = []
	for (let i = 0; i <= 24; i++) {
		const t = i / 24,
			angle = t * 5.2,
			r = 0.11 + 0.21 * t
		sweep.push(new THREE.Vector3(Math.sin(angle) * r, 0, Math.cos(angle) * r))
	}
	sweep.push(
		new THREE.Vector3(-0.234, 0, 0.215),
		new THREE.Vector3(-0.178, 0, 0.189),
		new THREE.Vector3(-0.179, -0.05, 0.147),
	)
	const slip = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sweep), 48, 0.031, 8).scale(
		1,
		0.42,
		1,
	)
	const disc = turn(
		[
			[0, -wheel.depth * 1000, '#955248'],
			[380, -wheel.depth * 1000],
			[410, -69],
			[413, -50],
			[414, -44, '#f8bf7b'],
			[wheel.radius * 1000, -33],
			[wheel.radius * 1000, -26, '#955248'],
			[399, -2],
			[389, 0],
			[383, 0],
			[381, 0, '#e8a465'],
			[374, 0],
			[372, 0, '#955248'],
			[0, 0],
		],
		40,
	)
	return mergeGeometries([
		disc,
		paint(slip, '#f49b71'),
		paint(
			new THREE.SphereGeometry(1, 12, 8).scale(0.037, 0.042, 0.021).translate(0, -0.033, -0.402),
			'#f49b71',
		),
		clay,
	])
}

function shelfWare(cup, lamp) {
	// Pinch a spout out of the oil bowl. The loop opposite the flame is for carrying it.
	const bowl = turn([
		[73, 0, '#c7603f'],
		[82, 15],
		[68, 47],
		[88, 70],
		[152, 101],
		[160, 139],
		[151, 154],
		[135, 147],
		[116, 113],
		[0, 113],
	])
	const p = bowl.attributes.position
	for (let i = 0; i < p.count; i++) {
		const pull = Math.max(0, p.getZ(i) / 0.16) ** 6
		p.setZ(i, p.getZ(i) + 0.085 * pull)
		p.setY(i, p.getY(i) + 0.05 * pull)
	}
	bowl.computeVertexNormals()
	const oil = mergeGeometries([
		bowl,
		paint(
			new THREE.TorusGeometry(0.064, 0.019, 8, 18)
				.rotateY(-Math.PI / 2)
				.translate(0, 0.139, -0.157),
			'#963e37',
		),
		turn([
			[128, 133, '#713633'],
			[0, 133],
		]),
		turn(
			[
				[12, 145, '#3f2846'],
				[11, 208],
				[0, 211],
			],
			10,
		).translate(0, 0, 0.202),
	]).translate(...lamp.toArray())
	const tea = mergeGeometries([
		turn([
			[60, 0, '#63a6a0'],
			[65, 16],
			[82, 30],
			[99, 68],
			[95, 137],
			[96, 141, '#ffedcd'],
			[101, 157],
			[97, 166],
			[87, 166],
			[80, 127],
			[0, 127],
		]),
		paint(
			new THREE.TorusGeometry(0.046, 0.016, 8, 16, Math.PI)
				.rotateZ(-Math.PI / 2)
				.rotateY(-Math.PI / 2)
				.translate(0, 0.093, 0.086),
			'#77b6aa',
		),
		turn([
			[86, 141, '#563342'],
			[0, 141],
		]),
	]).translate(...cup.toArray())
	return mergeGeometries([oil, tea])
}

// A narrow wet reflection travels over the uneven rim while the light stays put.
function wetClay(light) {
	return new THREE.ShaderMaterial({
		uniforms: { wick: { value: light } },
		vertexColors: true,
		vertexShader: `varying vec3 tint, n, p;
			void main(){
				tint=color;
				n=mat3(modelMatrix)*normal;
				p=(modelMatrix*vec4(position,1.)).xyz;
				gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.));
			}`,
		fragmentShader: `uniform vec3 wick;
			varying vec3 tint, n, p;
			void main(){
				vec3 N=normalize(n), V=normalize(cameraPosition-p), L=normalize(wick-p);
				float light=dot(N,L);
				float gloss=smoothstep(.954,.996,dot(reflect(-L,N),V));
				vec3 shade=tint*vec3(.39,.32,.56)+vec3(.021,.014,.044);
				vec3 honey=tint*vec3(1.38,1.04,.69)+vec3(.13,.05,.01);
				vec3 clay=mix(shade,honey,smoothstep(-.28,.82,light));
				clay+=vec3(.9,.65,.36)*gloss;
				gl_FragColor=vec4(mix(vec3(.029,.022,.067),clay,smoothstep(.02,.23,dot(N,V))),1.);
			}`,
	})
}

// A wash printed on the clay, after the tower's own glaze. Follow the first few
// facets of the barrel vault so the pool runs up over the lamp without a seam.
function lamplight({ x0, x1, north, south, floor, spring, rise }, wick, cup, lamp) {
	const half = (x1 - x0) / 2
	const middle = (north + south) / 2
	const flags = new THREE.PlaneGeometry(half * 2, south - north, 40, 36)
		.rotateX(-Math.PI / 2)
		.translate(x0 + half, floor + 0.003, middle)
	const shelf = new THREE.PlaneGeometry(ledge.width - 0.05, ledge.depth - 0.05, 20, 40)
		.rotateX(-Math.PI / 2)
		.translate(x0 + ledge.width / 2, cup.y + 0.002, ledge.z)
	const wall = new THREE.PlaneGeometry(south - north, 1, 36, 16)
		.rotateY(Math.PI / 2)
		.translate(0, 0, middle)
	const p = wall.attributes.position
	for (let i = 0; i < p.count; i++) {
		const row = Math.floor(i / (wall.parameters.widthSegments + 1)) - 6
		const angle = (Math.max(0, -row) * Math.PI) / 24
		p.setX(i, x0 + half * (1 - Math.cos(angle)) + 0.006)
		p.setY(i, spring + rise * Math.sin(angle) - (Math.max(row, 0) * (spring - floor)) / 10 - 0.003)
	}
	const amber = new THREE.Color('#ff9c4a'),
		paper = new THREE.Color('#fff3bc'),
		shadow = new THREE.Color('#302145')
	const colors = []
	const tint = new THREE.Color()
	const at = new THREE.Vector3()
	const { smoothstep } = THREE.MathUtils
	const edgeX = p.getX(0)
	for (const face of [flags, shelf, wall]) {
		const points = face.attributes.position
		for (let i = 0; i < points.count; i++) {
			at.fromBufferAttribute(points, i)
			const { x, z } = at
			const warmth = 1 / (1 + 3.1 * at.distanceToSquared(wick))
			let shade = 0
			if (face === flags) {
				const dx = x - wheel.x,
					dz = z - wheel.z
				const heel = Math.max(Math.abs(dx), Math.abs(dz))
				const foot = Math.max(x - x0 - ledge.width, Math.abs(z - ledge.z) - ledge.depth / 2)
				shade = 0.67 * (1 - smoothstep(Math.min(heel - 0.36, foot), -0.07, 0.18))
				if (dx > 0) shade = Math.max(shade, 0.4 * (1 - smoothstep(Math.abs(dz), 0.3, 0.5)))
			} else if (face === shelf) {
				const contact = Math.min(at.distanceTo(cup), at.distanceTo(lamp))
				shade = 0.93 * (1 - smoothstep(contact, 0.052, 0.145))
			}
			const edge = Math.min(z - north, south - z, (face === wall ? edgeX : x1) - x)
			const fade =
				face === shelf ? smoothstep(x0 + ledge.width - x, 0.025, 0.066) : smoothstep(edge, 0, 0.28)
			const alpha = fade * Math.max(shade, warmth)
			tint
				.copy(amber)
				.lerp(paper, warmth ** 2)
				.lerp(shadow, Math.min(1, shade * 2))
			colors.push(tint.r, tint.g, tint.b, alpha)
		}
	}
	const geometry = mergeGeometries([flags, shelf, wall])
	geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
	return geometry
}

function steam(time) {
	return new THREE.ShaderMaterial({
		uniforms: { time },
		transparent: true,
		depthWrite: false,
		vertexShader: `varying vec2 v;
			void main(){
				v=uv;
				vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
				p.x+=position.x;
				p.xyz+=modelViewMatrix[1].xyz*position.y;
				gl_Position=projectionMatrix*p;
			}`,
		fragmentShader: `uniform float time; varying vec2 v;
			void main(){
				float curl=sin(8.*v.y-2.8*time);
				float line=abs(v.x-.5-(.05+.22*v.y)*curl);
				float veil=1.-smoothstep(.012,.065+.19*v.y,line);
				gl_FragColor=vec4(1.,.88,.76,veil*.66*sin(3.14159*v.y));
			}`,
	})
}

// The rider brakes with both feet. On the last turn she comes to rest
// facing whoever came in, or whoever just gave her a push.
function pottersWheel(head, offset, room, moths) {
	const fast = 8.5 // radians per second
	let direction = 1
	let speed = 5
	let brake = 0
	let bearing = 2.64 // the door
	let pushed = false
	function coast(turns) {
		const end = direction * (bearing - head.rotation.y)
		const distance = turns * 2 * Math.PI + Math.atan2(Math.sin(end), Math.cos(end))
		brake = (speed * speed) / (2 * distance)
	}

	// The pot, rim and pedestal already turn a throw aside. Let even a low
	// throw count, but not a second knock from the same bouncing ball.
	function tell(fact) {
		if (fact.kind === 'throw') pushed = false
		if (pushed || (fact.kind !== 'wall' && fact.kind !== 'bounce')) return
		const y = fact.y - offset.y - room.floor
		const x = fact.x - offset.x
		const z = fact.z - offset.z
		const rim = Math.max(Math.abs(x - wheel.x), Math.abs(z - wheel.z))
		const hit = y > 0.001 && y <= wheel.height + 0.27 && rim <= wheel.radius + 0.001
		if (!hit && !moths.hitsShadow(x, y, z)) return
		direction = hit ? 1 : -1
		pushed = true
		moths.invite()
		speed = fast
		coast(3)
	}

	function draw(dt, visitor) {
		if (!visitor || !dt) return
		const x = visitor.x - offset.x
		const z = visitor.z - offset.z
		const below = room.floor + offset.y - visitor.y
		if (brake && visitor.grounded && below > 3.6) {
			brake = 0
			direction = 1
			speed = 5
			moths.reset()
		}
		const inside =
			x > room.x0 &&
			x < room.x1 &&
			z >= room.door.outside &&
			z < room.south &&
			below < 0.25 &&
			below > -1.05
		const dx = wheel.x - x,
			dz = wheel.z - z
		const distance = Math.hypot(dx, dz, below)
		bearing = Math.atan2(-dx, -dz)
		if (inside && !brake) {
			moths.notice()
			coast(1)
		}
		const before = head.rotation.y
		const previous = speed
		speed = Math.max(0, speed - brake * dt)
		const after = before + (direction * dt * (previous + speed)) / 2
		head.rotation.y = (after + 2 * Math.PI) % (2 * Math.PI)
		moths.draw(dt, speed, bearing, distance < 10)

		// One worn spot on the axle, then a lighter brush a third of a turn later.
		const rub = after < 0 || after >= 2 * Math.PI
		const brush = Math.min(before, after) < 2.1 && Math.max(before, after) >= 2.1
		if (!speed || (!rub && !brush)) return
		// The last flight rises a quarter metre per tread. Keep the sound out
		// of the parallel flight and the arches directly underneath.
		const back = room.door.outside - z
		const climbing =
			x > -0.15 && x < 1.25 && back > 0 && back < 6.7 && below < 0.4 + back * 0.5 && below > -1.05
		if (!inside && !climbing) return
		const right = dx * Math.cos(visitor.yaw) - dz * Math.sin(visitor.yaw)
		const strength = speed / fast
		playSample('/sfx/kept/warden.gnomon.arrival--slide-rock.ogg', {
			rate: (rub ? 1.05 : 1.4) + 0.9 * strength,
			spatial: {
				gain: ((rub ? 0.18 : 0.08) * strength) / (1 + (distance / 5) ** 2),
				pan: (0.8 * right) / Math.max(distance, 1),
			},
		})
	}
	return { draw, tell }
}

export function addPotterRoom(group, room, time) {
	const root = new THREE.Group()
	root.name = 'potter-room'
	group.add(root)
	const top = room.floor + ledge.height
	const lamp = new THREE.Vector3(room.x0 + 0.25, top, ledge.z - 0.22)
	const cup = new THREE.Vector3(room.x0 + 0.31, top, ledge.z + 0.25)
	const wick = lamp.clone().add(new THREE.Vector3(0, 0.204, 0.202))
	const add = (geometry, material) => {
		const mesh = new THREE.Mesh(geometry, material)
		mesh.layers.set(FORWARD_LAYER)
		root.add(mesh)
		return mesh
	}
	const clay = wetClay(wick.clone().add(group.position))
	const head = add(wheelHead(), clay)
	head.position.set(wheel.x, room.floor + wheel.height, wheel.z)
	const moths = addLampMoths(head, cup, wick, room.x0)
	const spin = pottersWheel(head, group.position, room, moths)
	add(shelfWare(cup, lamp), clay)
	const breath = add(new THREE.PlaneGeometry(0.16, 0.29).translate(0, 0.145, 0), steam(time))
	breath.position.copy(cup)
	breath.position.y += 0.148
	const wash = add(
		lamplight(room, wick, cup, lamp),
		new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
	)
	wash.renderOrder = -4
	const tongue = turn(
		[
			[0, 0, '#fffbc9'],
			[32, 15],
			[40, 56],
			[17, 103, '#ff9a48'],
			[0, 166],
		],
		12,
	)
	const p = tongue.attributes.position
	for (let i = 0; i < p.count; i++) {
		p.setZ(i, p.getZ(i) + 1.4 * p.getY(i) ** 2)
	}
	const flame = add(tongue, new THREE.MeshBasicMaterial({ vertexColors: true }))
	flame.position.copy(wick)
	glows(flame, '#ff912a')
	return {
		root,
		tell: spin.tell,
		draw(t, dt, visitor) {
			spin.draw(dt, visitor)
			const flicker = 0.06 * Math.sin(7 * t) + 0.04 * Math.sin(16 * t)
			flame.scale.y = 1 + flicker
			flame.rotation.x = 0.14 * Math.sin(4.3 * t)
			wash.material.opacity = 0.89 + flicker
		},
		dispose() {
			moths.dispose()
			flame.clear()
			root.removeFromParent()
			for (const mesh of root.children) mesh.geometry.dispose()
			clay.dispose()
			breath.material.dispose()
			wash.material.dispose()
			flame.material.dispose()
		},
	}
}
