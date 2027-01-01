import * as THREE from 'three'
import { FORWARD_LAYER, makeStyleMaterial } from '../../../core/stylepass.js'
import { hex } from '../../../core/style.js'
import { glowMaterial } from '../../../core/marks.js'

const { sin, cos } = Math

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
	const hipMesh = part(new THREE.CylinderGeometry(0.18, 0.22, 0.2, 12), slate)
	pelvis.add(hipMesh)

	// Articulated legs: hip -> thigh -> knee -> shin + pointed ceramic boot
	function makeLeg(side) {
		const hip = new THREE.Group()
		hip.position.set(side * 0.16, -0.04, 0)
		pelvis.add(hip)
		const thigh = part(new THREE.CylinderGeometry(0.085, 0.068, 0.44, 10), porcelain)
		thigh.position.y = -0.22
		hip.add(thigh)

		const knee = new THREE.Group()
		knee.position.y = -0.44
		hip.add(knee)
		const joint = part(new THREE.SphereGeometry(0.068, 10, 8), slate)
		knee.add(joint)
		const shin = part(new THREE.CylinderGeometry(0.062, 0.042, 0.44, 10), porcelain)
		shin.position.y = -0.22
		knee.add(shin)
		const foot = part(new THREE.ConeGeometry(0.068, 0.22, 8).rotateX(Math.PI / 2), slate)
		foot.position.set(0, -0.43, 0.07)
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
		new THREE.LatheGeometry(
			[
				[0.16, 0.0],
				[0.24, 0.22],
				[0.27, 0.46],
				[0.21, 0.56],
				[0.1, 0.59],
			].map(([r, y]) => new THREE.Vector2(r, y)),
			14,
		),
		porcelain,
	)
	cuirass.scale.set(1.06, 1, 0.84)
	torso.add(cuirass)

	// Diagonal oxide-red fencer's sash + waist belt
	const belt = part(new THREE.TorusGeometry(0.21, 0.036, 8, 18).rotateX(Math.PI / 2), sashMat)
	belt.position.y = 0.1
	torso.add(belt)
	const sash = part(new THREE.TorusGeometry(0.255, 0.032, 8, 18), sashMat)
	sash.position.y = 0.32
	sash.rotation.set(0.22, 0.45, -0.58)
	torso.add(sash)

	// Subtle dark crack scar revealed when hurt by a torso hit
	const scar = part(new THREE.BoxGeometry(0.22, 0.038, 0.04), crackMat)
	scar.position.set(0.03, 0.34, 0.21)
	scar.rotation.z = 0.42
	scar.visible = false
	torso.add(scar)

	// Collar & slim slate neck (separates head cleanly so headshots read at a glance)
	const collar = part(new THREE.CylinderGeometry(0.13, 0.19, 0.08, 12), sashMat)
	collar.position.y = 0.58
	torso.add(collar)
	const neck = part(new THREE.CylinderGeometry(0.055, 0.068, 0.12, 10), slate)
	neck.position.y = 0.64
	torso.add(neck)

	// Head: smooth ivory porcelain mask + dark eye slit + proud terracotta/gold crescent crest
	const head = new THREE.Group()
	head.position.y = 0.7
	torso.add(head)

	const helm = part(new THREE.SphereGeometry(0.19, 14, 12), porcelain)
	helm.scale.set(0.92, 1.12, 0.98)
	helm.position.y = 0.12
	head.add(helm)

	// Dark ink visor band across the front (nonhuman mask)
	const visor = part(
		new THREE.CylinderGeometry(0.182, 0.182, 0.065, 14, 1, false, -0.8, 1.6),
		slate,
	)
	visor.position.set(0, 0.13, 0.01)
	head.add(visor)

	// Gold eye pips on the dark visor
	for (const side of [-1, 1]) {
		const eye = part(new THREE.SphereGeometry(0.024, 8, 6), gold)
		eye.position.set(side * 0.068, 0.135, 0.175)
		head.add(eye)
	}

	// Distinctive high terracotta/gold crescent crest (reads unmistakably in silhouette!)
	const crest = part(new THREE.TorusGeometry(0.15, 0.036, 8, 16, Math.PI * 1.15), sashMat)
	crest.position.set(0, 0.25, -0.02)
	crest.rotation.set(0, Math.PI / 2, -0.35)
	head.add(crest)
	const brow = part(new THREE.ConeGeometry(0.045, 0.14, 6), gold)
	brow.position.set(0, 0.34, 0.09)
	brow.rotation.x = 0.35
	head.add(brow)

	// Articulated arms: left balance arm & right throwing arm
	function makeArm(side) {
		const shoulder = new THREE.Group()
		shoulder.position.set(side * 0.29, 0.5, 0)
		torso.add(shoulder)
		const cap = part(new THREE.SphereGeometry(0.072, 10, 8), slate)
		shoulder.add(cap)
		const upper = part(new THREE.CylinderGeometry(0.056, 0.048, 0.32, 10), porcelain)
		upper.position.y = -0.16
		shoulder.add(upper)

		const elbow = new THREE.Group()
		elbow.position.y = -0.32
		shoulder.add(elbow)
		const forearm = part(new THREE.CylinderGeometry(0.048, 0.038, 0.3, 10), porcelain)
		forearm.position.y = -0.15
		elbow.add(forearm)
		const cuff = part(new THREE.CylinderGeometry(0.052, 0.048, 0.07, 10), sashMat)
		cuff.position.y = -0.28
		elbow.add(cuff)
		const palm = part(new THREE.SphereGeometry(0.058, 10, 8), slate)
		palm.position.y = -0.33
		elbow.add(palm)
		return { shoulder, elbow, palm }
	}
	const leftArm = makeArm(-1)
	const rightArm = makeArm(1)

	// Held glowing ball in right hand during windup (visible telegraph!)
	const heldBall = part(new THREE.SphereGeometry(0.155, 14, 12), ballMat)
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
