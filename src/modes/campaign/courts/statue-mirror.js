import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { PALETTE } from '../../../core/style.js'
import { plateHalf } from '../devices.js'
import { clayWorld } from './architecture.js'
import { clayGeometry } from './architecture-view.js'
import { buildStatueRoom, door, lurePlate, statueDoor, statueRoom } from './statue-room.js'

// A handspan below eye level, so the feet and the near lip of the plate both fit.
const radius = 0.53
export function statueMirror(walk, offset, statue, devices) {
	const owned = []
	function mesh(parent, geometry, material) {
		owned.push(geometry, material)
		const m = new THREE.Mesh(geometry, material)
		parent.add(m)
		return m
	}
	const rim = new THREE.Group()
	rim.position.set(offset.x + lurePlate.x, offset.y + 0.91, offset.z + statueRoom.z1 - 0.05)
	walk.add(rim)
	mesh(rim, new THREE.TorusGeometry(radius + 0.03, 0.052, 8, 32), makeStyleMaterial('ink'))
	mesh(
		rim,
		new THREE.TorusGeometry(radius + 0.03, 0.016, 6, 32),
		makeStyleMaterial('sand'),
	).position.z = -0.05
	const print = new THREE.WebGLRenderTarget(384, 384)
	mesh(
		rim,
		new THREE.CircleGeometry(radius, 64).rotateY(Math.PI),
		new THREE.ShaderMaterial({
			uniforms: { silver: { value: print.texture } },
			vertexShader: `varying vec2 p;
		void main(){p = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);}`,
			fragmentShader: `uniform sampler2D silver;
		varying vec2 p;
		void main(){
			vec3 image = texture2D(silver,vec2(1.-p.x,p.y)).rgb;
			float grey = dot(image,vec3(.3,.55,.15));
			vec3 col = mix(image, grey * vec3(.81,.95,1.09),.55);
			float d = length(p-.5);
			float streak = p.x - .52*p.y;
			float sheen = smoothstep(.34,.49,d);
			sheen += .42 * (1.-smoothstep(.01,.04,abs(streak+.15)));
			sheen += .22 * (1.-smoothstep(.002,.009,abs(streak+.09)));
			gl_FragColor = vec4(col + vec3(.65,.85,1.) * (.018+.32*sheen),1.);
		}`,
		}),
	).layers.set(FORWARD_LAYER)

	// Only the little room goes into the silver. Borrow the carving's meshes and
	// live transforms, not its gaze test or any part of the World renderer.
	const room = new THREE.Scene()
	room.background = new THREE.Color(0xb7cddd)
	const sun = new THREE.DirectionalLight(0xffeed9, 2.2)
	sun.position.set(-4, 6, 3)
	room.add(sun, new THREE.HemisphereLight(0xfffaff, 0xdac6ca, 1.45))
	const clay = clayWorld()
	buildStatueRoom(clay)
	mesh(
		room,
		clayGeometry(clay.geometry.forms),
		new THREE.MeshLambertMaterial({ vertexColors: true }),
	).position.copy(offset)
	statue.traverse((part) => {
		if (!part.isMesh) return
		const material = new THREE.MeshLambertMaterial({ color: part.material.userData.styleColor })
		owned.push(material)
		const twin = new THREE.Mesh(part.geometry, material)
		twin.matrixAutoUpdate = false
		twin.matrix = part.matrixWorld
		room.add(twin)
	})
	const gate = devices.doors.findIndex((d) => d.id === statueDoor)
	const plate = devices.plates.findIndex(
		(d) => d.to?.includes(statueDoor) && d.z === offset.z + lurePlate.z,
	)
	const shutter = mesh(
		room,
		new THREE.BoxGeometry(door.halfX * 2, door.height, door.halfZ * 2),
		new THREE.MeshLambertMaterial({ color: PALETTE.seaTeal }),
	)
	const slab = mesh(
		room,
		new THREE.BoxGeometry(plateHalf * 2, 0.07, plateHalf * 2),
		new THREE.MeshLambertMaterial({ color: PALETTE.sand }),
	)
	const disc = mesh(
		slab,
		new THREE.CircleGeometry(plateHalf * 0.55, 28),
		new THREE.MeshBasicMaterial(),
	)
	disc.rotation.x = -Math.PI / 2
	disc.position.y = 0.045
	const ring = mesh(
		disc,
		new THREE.RingGeometry(plateHalf * 0.62, plateHalf * 0.78, 32),
		new THREE.MeshBasicMaterial({ color: PALETTE.ammo }),
	)
	const eye = new THREE.PerspectiveCamera()
	const frustum = new THREE.Frustum()
	const matrix = new THREE.Matrix4()
	const glass = new THREE.Sphere(rim.position, radius)
	return {
		draw(renderer, camera, state) {
			const { x, y, z } = camera.position
			const near = rim.position.z - z
			if (
				near < 0.01 ||
				near > 8 ||
				Math.abs(x - rim.position.x) > 2.6 ||
				Math.abs(y - rim.position.y) > 2.2
			)
				return
			frustum.setFromProjectionMatrix(
				matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
			)
			if (!frustum.intersectsSphere(glass)) return
			statue.updateWorldMatrix(true, true)
			shutter.position.set(
				offset.x + door.x,
				offset.y + door.height / 2 - state.doors[gate] * (door.height + 0.05),
				offset.z + door.z,
			)
			const down = !!state.plates[plate]
			slab.position.set(
				offset.x + lurePlate.x,
				offset.y + (down ? -0.015 : 0.035),
				offset.z + lurePlate.z,
			)
			ring.visible = down
			disc.material.color.set(down ? PALETTE.ammo : PALETTE.cream)
			// Reflect the eye in the south wall. The glass itself is the near plane,
			// so a sidestep reveals the opposite corner instead of panning a picture.
			eye.position.set(x, y, z + 2 * near)
			const dx = rim.position.x - x,
				dy = rim.position.y - y
			eye.projectionMatrix.makePerspective(
				dx - radius,
				dx + radius,
				dy + radius,
				dy - radius,
				near,
				near + 10,
			)
			const previous = renderer.getRenderTarget()
			try {
				renderer.setRenderTarget(print)
				renderer.render(room, eye)
			} finally {
				renderer.setRenderTarget(previous)
			}
		},
		dispose() {
			rim.removeFromParent()
			print.dispose()
			for (const o of owned) o.dispose()
		},
	}
}
