import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { hex } from '../../../core/style.js'
import { glowMaterial } from '../../../core/marks.js'

const { sin, cos } = Math

// Joined oval sections, heel to crown. Each row gives the height, half-width,
// depth radius and forward drift of the potter's thumb.
function shell(rows, sides = 14) {
	const positions = [],
		indices = []
	for (const [y, width, depth = width, forward = 0] of rows) {
		const base = positions.length / 3
		for (let i = 0; i < sides; i++) {
			const a = (i * 2 * Math.PI) / sides
			positions.push(width * sin(a), y, forward + depth * cos(a))
			if (!base) continue
			const u = base + i,
				v = base + ((i + 1) % sides)
			indices.push(u - sides, v - sides, u, u, v - sides, v)
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	geometry.setIndex(indices)
	geometry.computeVertexNormals()
	return geometry
}

// Alfil: an upright ceramic fencer (~1.82 m) with human proportions and footwork, unmistakably
// nonhuman. Ivory porcelain limbs and cuirass, dark slate joints, oxide-red fencer's sash, and a
// hooded porcelain mask topped by a gold crescent crest that reads cleanly as a headshot target.
export function alfilFigure() {
	const root = new THREE.Group()
	const owned = []
	const own = (x) => (owned.push(x), x)
	const part = (geometry, material) => new THREE.Mesh(own(geometry), material)

	const porcelain = own(makeStyleMaterial('cream'))
	const slate = own(makeStyleMaterial('ink'))
	const sashMat = own(makeStyleMaterial('teamB'))
	const gold = own(makeStyleMaterial('ammo'))
	const ballMat = own(makeStyleMaterial('teamB'))
	const crackMat = own(makeStyleMaterial('ink'))

	// Ground contact shadow
	const shadow = new THREE.Mesh(
		own(new THREE.CircleGeometry(0.54, 24).rotateX(-Math.PI / 2)),
		own(glowMaterial(hex('ink'), 0.28)),
	)
	shadow.position.y = 0.015
	shadow.layers.set(FORWARD_LAYER)
	root.add(shadow)

	const body = new THREE.Group()
	root.add(body)

	// Pelvis
	const pelvis = new THREE.Group()
	body.add(pelvis)
	const hipMesh = part(
		shell(
			[
				[-0.11, 0],
				[-0.095, 0.148, 0.115],
				[-0.064, 0.21, 0.156],
				[-0.015, 0.221, 0.173],
				[0.055, 0.204, 0.167],
				[0.1, 0.171, 0.145],
				[0.11, 0],
			],
			20,
		),
		slate,
	)
	pelvis.add(hipMesh)

	// Articulated legs: hip -> thigh -> knee -> shin + pointed ceramic boot
	function makeLeg(side) {
		const hip = new THREE.Group()
		hip.position.set(side * 0.16, -0.04, 0)
		pelvis.add(hip)
		const thigh = part(
			shell([
				[-0.43, 0.04],
				[-0.396, 0.065],
				[-0.34, 0.067, 0.071, 0.006],
				[-0.18, 0.08, 0.088, 0.009],
				[-0.105, 0.085, 0.091],
				[-0.046, 0.081, 0.084],
				[-0.014, 0.06],
				[0, 0],
			]),
			porcelain,
		)
		hip.add(thigh)

		const knee = new THREE.Group()
		knee.position.y = -0.44
		hip.add(knee)
		const joint = part(new THREE.SphereGeometry(0.068, 10, 8), slate)
		knee.add(joint)
		const shin = part(
			shell([
				[-0.44, 0.029],
				[-0.405, 0.044],
				[-0.34, 0.038, 0.043],
				[-0.265, 0.042, 0.049, -0.005],
				[-0.15, 0.059, 0.068, -0.014],
				[-0.104, 0.064, 0.071, -0.011],
				[-0.05, 0.061, 0.061],
				[-0.025, 0.043],
			]),
			porcelain,
		)
		knee.add(shin)
		const foot = part(
			shell([
				[-0.052, 0.008],
				[-0.038, 0.052, 0.044],
				[0, 0.065, 0.064],
				[0.045, 0.061, 0.048, 0.014],
				[0.104, 0.05, 0.034, 0.025],
				[0.156, 0.027, 0.02, 0.024],
				[0.184, 0, 0, 0.013],
			]).rotateX(Math.PI / 2),
			slate,
		)
		foot.position.y = -0.43
		knee.add(foot)
		return { hip, knee }
	}
	const leftLeg = makeLeg(-1)
	const rightLeg = makeLeg(1)

	// Torso (upright tapered ceramic cuirass + bold oxide sash)
	const torso = new THREE.Group()
	torso.position.y = 0.08
	pelvis.add(torso)

	const cuirass = part(
		shell(
			[
				[0, 0.154, 0.13],
				[0.04, 0.179, 0.147],
				[0.12, 0.199, 0.166],
				[0.22, 0.241, 0.201],
				[0.34, 0.263, 0.224],
				[0.42, 0.27, 0.23],
				[0.466, 0.266, 0.225],
				[0.51, 0.246, 0.199],
				[0.55, 0.208, 0.163],
				[0.575, 0.145, 0.119],
			],
			24,
		),
		porcelain,
	)
	cuirass.scale.x = 1.06
	torso.add(cuirass)

	// The sash rises over one shoulder and lies against the breastplate on both sides.
	const belt = part(
		shell(
			[
				[0.058, 0.175, 0.139],
				[0.064, 0.213, 0.178],
				[0.081, 0.226, 0.189],
				[0.118, 0.23, 0.192],
				[0.134, 0.222, 0.185],
				[0.139, 0.194, 0.156],
			],
			24,
		),
		sashMat,
	)
	torso.add(belt)
	const wrap = shell(
		[
			[-0.041, 0.96],
			[-0.034, 1.02],
			[-0.016, 1.055],
			[0.026, 1.05],
			[0.04, 1.025],
			[0.043, 0.96],
		],
		32,
	)
	const cloth = wrap.attributes.position
	for (let i = 0; i < cloth.count; i++) {
		const x = cloth.getX(i),
			y = 0.338 + 0.157 * x + cloth.getY(i)
		const r = 0.271 - 0.86 * (y - 0.407) ** 2
		cloth.setXYZ(i, 1.06 * r * x, y, 0.85 * r * cloth.getZ(i))
	}
	wrap.computeVertexNormals()
	torso.add(part(wrap, sashMat))

	// Subtle dark crack scar revealed when hurt by a torso hit
	const fissure = new THREE.CatmullRomCurve3(
		[
			[-0.162, 0.332, 0.183],
			[-0.114, 0.389, 0.215],
			[-0.074, 0.379, 0.224],
			[-0.09, 0.411, 0.22],
			[-0.03, 0.473, 0.221],
		].map((p) => new THREE.Vector3(...p)),
	)
	const scar = part(new THREE.TubeGeometry(fissure, 16, 0.012, 6), crackMat)
	scar.visible = false
	torso.add(scar)

	// Collar & slim slate neck (separates head cleanly so headshots read at a glance)
	const collar = part(
		shell(
			[
				[-0.045, 0.147],
				[-0.027, 0.185, 0.16],
				[-0.01, 0.181, 0.159],
				[0.017, 0.143, 0.132],
				[0.035, 0.134, 0.119],
				[0.044, 0.109, 0.102],
				[0.038, 0.048],
			],
			20,
		),
		sashMat,
	)
	collar.position.y = 0.58
	torso.add(collar)
	const neck = part(new THREE.CylinderGeometry(0.055, 0.068, 0.12, 10), slate)
	neck.position.y = 0.64
	torso.add(neck)

	// Head: smooth ivory porcelain mask + dark eye slit + proud terracotta/gold crescent crest
	const head = new THREE.Group()
	head.position.y = 0.7
	torso.add(head)

	const helm = part(
		shell(
			[
				[-0.071, 0.044, 0.061, 0.029],
				[-0.054, 0.084, 0.096, 0.026],
				[0, 0.134, 0.144, 0.016],
				[0.071, 0.164, 0.174, 0.006],
				[0.092, 0.167, 0.178],
				[0.106, 0.151, 0.158],
				[0.15, 0.157, 0.165],
				[0.16, 0.178, 0.192],
				[0.187, 0.176, 0.186],
				[0.234, 0.153, 0.164],
				[0.28, 0.116, 0.13],
				[0.314, 0.069, 0.083],
				[0.331, 0],
			],
			28,
		),
		porcelain,
	)
	head.add(helm)
	// Recessed ink under the overhanging lip of the mask.
	const visor = part(
		shell(
			[
				[0.082, 0.15, 0.163],
				[0.105, 0.167, 0.18],
				[0.143, 0.17, 0.182],
				[0.168, 0.161, 0.167],
			],
			28,
		),
		slate,
	)
	head.add(visor)

	// Gold eye pips on the dark visor
	for (const side of [-1, 1]) {
		const eye = part(new THREE.SphereGeometry(0.023, 12, 8), gold)
		eye.position.set(side * 0.068, 0.126, 0.165)
		head.add(eye)
	}

	// Distinctive high terracotta/gold crescent crest (reads unmistakably in silhouette!)
	const crest = part(
		shell(
			[
				[-0.155, 0, 0, 0.245],
				[-0.145, 0.013, 0.043, 0.282],
				[-0.128, 0.027, 0.062, 0.321],
				[-0.066, 0.037, 0.057, 0.363],
				[0, 0.039, 0.043, 0.39],
				[0.059, 0.036, 0.048, 0.377],
				[0.11, 0.031, 0.053, 0.34],
				[0.174, 0.022, 0.045, 0.295],
				[0.21, 0, 0, 0.19],
			],
			12,
		).rotateX(-Math.PI / 2),
		sashMat,
	)
	head.add(crest)
	const brow = part(
		shell([
			[0.24, 0, 0, 0.14],
			[0.295, 0.039, 0.041, 0.142],
			[0.34, 0.029, 0.035, 0.137],
			[0.39, 0, 0, 0.101],
		]),
		gold,
	)
	head.add(brow)

	// Articulated arms: left balance arm & right throwing arm
	function makeArm(side) {
		const shoulder = new THREE.Group()
		shoulder.position.set(side * 0.29, 0.5, 0)
		torso.add(shoulder)
		const cap = part(new THREE.SphereGeometry(0.072, 10, 8), slate)
		shoulder.add(cap)
		const upper = part(
			shell([
				[-0.33, 0],
				[-0.319, 0.043],
				[-0.285, 0.047],
				[-0.206, 0.052, 0.057, 0.005],
				[-0.128, 0.056, 0.06],
				[-0.075, 0.061],
				[-0.049, 0.054],
				[-0.035, 0.031],
			]),
			porcelain,
		)
		shoulder.add(upper)

		const elbow = new THREE.Group()
		elbow.position.y = -0.32
		shoulder.add(elbow)
		elbow.add(part(new THREE.SphereGeometry(0.044, 10, 6), slate))
		const forearm = part(
			shell([
				[-0.29, 0.033],
				[-0.226, 0.036],
				[-0.14, 0.043, 0.047, -0.004],
				[-0.079, 0.054, 0.056, -0.005],
				[-0.05, 0.053],
				[-0.028, 0.045],
				[-0.015, 0.03],
			]),
			porcelain,
		)
		elbow.add(forearm)
		const cuff = part(
			shell([
				[-0.316, 0.04],
				[-0.3, 0.051],
				[-0.269, 0.049],
				[-0.247, 0.056],
				[-0.238, 0.05],
				[-0.239, 0.031],
			]),
			sashMat,
		)
		elbow.add(cuff)
		const palm = part(
			shell([
				[-0.064, 0, 0, 0.019],
				[-0.049, 0.038, 0.04, 0.01],
				[-0.012, 0.055, 0.059],
				[0.016, 0.052, 0.055],
				[0.036, 0.039],
				[0.04, 0],
			]),
			slate,
		)
		palm.position.y = -0.33
		elbow.add(palm)
		return { shoulder, elbow, palm }
	}
	const leftArm = makeArm(-1)
	const rightArm = makeArm(1)

	// Held glowing ball in right hand during windup (visible telegraph!)
	const heldBall = part(new THREE.SphereGeometry(0.155, 24, 16), ballMat)
	heldBall.position.set(0, -0.36, 0.12)
	heldBall.visible = false
	rightArm.elbow.add(heldBall)

	function draw(pose) {
		const {
			coil,
			lunge,
			stagger,
			fallen,
			headshot,
			hurt,
			go,
			stride,
			look,
			breath,
			shift,
			hipY,
			fwd,
			lean,
			twist,
			holdingBall,
		} = pose

		scar.visible = !!hurt
		heldBall.visible = !!holdingBall
		if (holdingBall) heldBall.scale.setScalar(0.8 + 0.32 * coil)

		pelvis.position.set(0.04 * shift, hipY, fwd)
		pelvis.rotation.set(lean * 0.32, twist * 0.35, -0.06 * shift + 0.25 * fallen)

		torso.rotation.set(lean * 0.68, twist * 0.65, 0.12 * coil - 0.18 * lunge + 0.28 * stagger)
		head.rotation.set(
			-lean * 0.55 - 0.35 * stagger - (headshot ? 0.95 : 0.25) * fallen + 0.04 * breath,
			-twist * 0.6 + look * 0.45 + (headshot ? 0.65 : 0) * fallen,
			(headshot ? 0.55 : 0.15) * fallen,
		)

		// Fencer's footwork: wide en-garde stance + smooth stride while moving + deep lunge on attack!
		const step = sin(stride) * go * 0.62
		const liftL = Math.max(0, cos(stride)) * go * 0.35
		const liftR = Math.max(0, -cos(stride)) * go * 0.35

		// Right leg leads on the lunge; left leg anchors back.
		rightLeg.hip.rotation.set(
			-0.25 - step - 0.38 * coil - 0.85 * lunge + 0.3 * stagger + 0.4 * fallen,
			0.18,
			0.12 + 0.12 * coil,
		)
		rightLeg.knee.rotation.set(0.32 + liftR + 0.48 * coil + 0.92 * lunge + 0.4 * fallen, 0, 0)

		leftLeg.hip.rotation.set(
			0.22 + step + 0.52 * coil + 0.72 * lunge - 0.45 * stagger + 0.6 * fallen,
			-0.25,
			-0.14 - 0.15 * lunge,
		)
		leftLeg.knee.rotation.set(0.28 + liftL + 0.55 * coil + 0.35 * lunge + 0.55 * stagger, 0, 0)

		// Right throwing arm: pulls WAY back & high during coil, snaps straight forward on lunge!
		rightArm.shoulder.rotation.set(
			-0.35 + 1.65 * coil - 1.55 * lunge - 0.85 * stagger - 0.08 * breath + 0.8 * fallen,
			-0.35 * coil + 0.25 * lunge,
			0.22 + 0.75 * coil - 0.15 * lunge + 0.95 * stagger + 0.55 * fallen,
		)
		rightArm.elbow.rotation.set(-0.55 - 0.85 * coil + 0.45 * lunge - 0.2 * stagger, 0, 0)

		// Left balance arm: fencer's high rear counterweight during windup, snaps back on throw!
		leftArm.shoulder.rotation.set(
			0.25 - 1.35 * coil + 0.95 * lunge - 0.75 * stagger + 0.08 * breath + 0.6 * fallen,
			0.25 * coil,
			-0.35 - 0.95 * coil - 0.35 * lunge - 0.95 * stagger - 0.65 * fallen,
		)
		leftArm.elbow.rotation.set(-0.75 - 0.55 * coil - 0.25 * lunge, 0, 0)

		// Shadow softens and stretches as he falls
		shadow.scale.set(1 + 0.3 * fallen, 1, 1 + 0.65 * fallen + 0.25 * lunge)
	}

	return {
		root,
		draw,
		dispose() {
			root.removeFromParent()
			for (const item of owned) item.dispose()
		},
	}
}
