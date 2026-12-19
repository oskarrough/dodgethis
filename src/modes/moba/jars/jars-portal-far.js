import * as THREE from 'three'
import { PALETTE } from '../../../core/style.js'
import { sandstone } from '../carve.js'
import { tune } from '../tune.js'
import { towerLevel } from './campaign.js'
import { jarFigure } from './jars-figure.js'
import levels from './jars-levels.json'
import { pufferPose } from './jars-sim.js'
import T from './jars-tune.js'
import { pufferFigure } from './puffer-figure.js'
import { createCourt, createTower } from './tower.js'
import { clayColors } from './tower-light.js'

// Keep the span, piers and windows, without cutting bevels or baking a second sun plate.
function masonry({ feet, openings, w, d, side, low, top, radius }) {
	if (radius) return new THREE.SphereGeometry(radius, 16, 8).translate(0, low, 0)
	if (!feet) return new THREE.BoxGeometry(w, top - low, d).translate(0, (top + low) / 2, 0)
	const shape = new THREE.Shape()
	shape.moveTo(-feet[0][0], feet[0][1])
	for (const [r, y, dx] of feet.slice(1)) shape.lineTo(dx - r, y)
	for (const [r, y, dx] of [...feet].reverse()) shape.lineTo(dx + r, y)
	for (const [i, [x, sill, r, spring, rise]] of openings.entries()) {
		const path = i ? new THREE.Path() : shape
		if (i) path.moveTo(x + r, sill)
		else path.lineTo(x + r, sill)
		path.lineTo(x + r, spring)
		path.absellipse(x, spring, r, rise, 0, Math.PI)
		path.lineTo(x - r, sill)
		if (i) shape.holes.push(path)
	}
	const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 6 })
	g.translate(0, 0, -d / 2)
	if (side) g.rotateY(-Math.PI / 2)
	return g
}

// Only the opening tableau, in the destination's coordinates. The core tear carries the
// viewer's camera through it each frame; nothing here runs a second simulation or style pass.
export function createJarDestination(level, radius) {
	const scene = new THREE.Scene()
	const exit = new THREE.Vector3(0, radius, 0)
	const normal = new THREE.Vector3(0, 0, 1)
	const owned = new Set()
	const far = {
		scene,
		exit,
		normal,
		dispose() {
			for (const item of owned) item.dispose()
			scene.clear()
		},
	}
	function add(geometry, material, x, y, z) {
		owned.add(geometry)
		owned.add(material)
		const mesh = new THREE.Mesh(geometry, material)
		mesh.position.set(x, y, z)
		scene.add(mesh)
		return mesh
	}
	if (level === null) {
		scene.background = new THREE.Color('#12222c')
		const map = new THREE.TextureLoader().load('/splash/impact.webp')
		map.colorSpace = THREE.SRGBColorSpace
		owned.add(map)
		// Centre the Ball and jar, leaving Home's menu space outside the tear.
		add(new THREE.PlaneGeometry(6.4, 3.6), new THREE.MeshBasicMaterial({ map }), -0.8, radius, -0.6)
		return far
	}

	const clay = level === towerLevel ? createTower() : createCourt(level)
	const { spawn, boxes, jars, zones } = levels[level - 1] ?? clay
	exit.set(spawn.x, radius + (spawn.y ?? 0), spawn.z)
	// The aqueduct's two jars flank an empty channel; look down the left walk.
	if (level === 2) normal.set(spawn.x - jars[0].x, 0, spawn.z - jars[0].z).normalize()
	if (spawn.pitch) normal.y = -Math.tan(spawn.pitch)
	scene.background = new THREE.Color('#f7d2a6')
	scene.fog = new THREE.Fog(scene.background, 18, 75)
	const sun = new THREE.DirectionalLight('#ffead2', 2)
	sun.position.set(-0.78, 1, 0.29)
	scene.add(sun, new THREE.HemisphereLight('#fff4e8', '#9186b9', 2))
	const light = { value: new THREE.Vector3() }
	scene.onBeforeRender = (_, __, camera) => {
		light.value.copy(sun.position).transformDirection(camera.matrixWorldInverse)
	}
	const pigments = new Map()
	function paint(color) {
		if (!pigments.has(color)) {
			const material = new THREE.MeshLambertMaterial({ color })
			pigments.set(color, material)
			owned.add(material)
		}
		return pigments.get(color)
	}
	if (clay) {
		for (const form of clay.forms)
			add(masonry(form), paint(clayColors[form.clay]), form.x, 0, form.z)
	} else {
		const { halfX, halfZ, floor } = tune.altamesa
		add(new THREE.BoxGeometry(2 * halfX, 1, 2 * halfZ), paint(floor.base), 0, -0.5, 0)
		for (const { x, z, halfX, halfZ, height } of boxes) {
			const slab = sandstone(2 * halfX, height, 2 * halfZ)
			add(slab, paint(PALETTE.cream), x, height / 2, z)
			const stripe = add(slab, paint(PALETTE.seaTeal), x, Math.min(1.25, height * 0.72), z)
			stripe.scale.set(1 + 0.006 / halfX, 0.08 / height, 1 + 0.006 / halfZ)
		}
	}
	for (const { x, y = 0, z, r } of zones ?? []) {
		const ring = new THREE.RingGeometry(r - 0.05, r, 40).rotateX(-Math.PI / 2)
		add(ring, paint(PALETTE.terracotta), x, y + 0.02, z)
	}
	const shadow = new THREE.MeshBasicMaterial({
		color: PALETTE.ink,
		transparent: true,
		opacity: 0.3,
	})
	const disc = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2)
	for (const [i, { preset, x, y = 0, z }] of jars.entries()) {
		const { id, scale } = T.jars.find((spec) => spec.preset === preset)
		const fish = id === 'puffer'
		const figure = fish ? pufferFigure(i) : jarFigure(id)
		owned.add(figure)
		if (fish) figure.draw(0, 0, pufferPose(0), false, 0)
		else figure.root.scale.setScalar(scale)
		figure.root.position.add(new THREE.Vector3(x, y, z))
		figure.root.rotation.y = Math.atan2(spawn.x - x, spawn.z - z)
		// Replace only deferred materials. The eyes and glaze are already forward shaders.
		figure.root.traverse((part) => {
			part.layers.set(0)
			const color = part.material?.userData.styleColor
			if (color !== undefined) part.material = paint(color)
			else if (part.material?.uniforms?.uLightDir) part.material.uniforms.uLightDir = light
		})
		scene.add(figure.root)
		add(disc, shadow, x, y + 0.02, z).scale.setScalar(fish ? 0.5 : scale)
	}
	return far
}
