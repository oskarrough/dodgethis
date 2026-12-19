import * as THREE from 'three'
import { el } from '../../core/dom.js'
import { hex } from '../../core/style.js'
import { makeStyleMaterial } from '../../core/stylepass.js'
import { STEP } from '../../core/app.js'
import { controls } from '../../core/controls.js'
import { throwHint } from '../../core/intents.js'
import { clampMap } from './obstacles.js'
import { edgePip } from './pips.js'
import { look } from './look.js'
import { tune } from './tune.js'
import { hintMemory } from './mechanics/hints/hints-memory.js'

const arrowFor = (angle) =>
	['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8]

// The yellow arrow on the floor that shows a newcomer the way, flat and pointing along +x until
// turned; `fade` stipples it away. The lanes point it at the enemy, the dungeon at its gate.
export function floorArrow(scene) {
	const t = look.onboarding
	const material = makeStyleMaterial('ammo', { flat: true })
	material.uniforms.uFade = { value: 1 }
	material.uniforms.uStipple = { value: t.stipplePixels * window.devicePixelRatio }
	material.fragmentShader = material.fragmentShader.replace(
		'void main() {',
		`uniform float uFade;
uniform float uStipple;
void main() {
	vec2 cell = floor(gl_FragCoord.xy / uStipple);
	float threshold = fract(cell.x * 0.754877666 + cell.y * 0.569840296);
	if (threshold >= uFade) discard;`,
	)
	const shape = new THREE.Shape()
	shape.moveTo(0, -t.arrowWidth / 2)
	shape.lineTo(t.arrowLength - t.arrowHead, -t.arrowWidth / 2)
	shape.lineTo(t.arrowLength - t.arrowHead, -t.arrowWidth)
	shape.lineTo(t.arrowLength, 0)
	shape.lineTo(t.arrowLength - t.arrowHead, t.arrowWidth)
	shape.lineTo(t.arrowLength - t.arrowHead, t.arrowWidth / 2)
	shape.lineTo(0, t.arrowWidth / 2)
	shape.closePath()
	const geometry = new THREE.ShapeGeometry(shape)
	const mesh = new THREE.Mesh(geometry, material)
	mesh.rotation.x = -Math.PI / 2
	scene.add(mesh)
	return {
		mesh,
		fade(value) {
			material.uniforms.uFade.value = value
			material.uniforms.uStipple.value = t.stipplePixels * window.devicePixelRatio
		},
		dispose() {
			mesh.removeFromParent()
			geometry.dispose()
			material.dispose()
		},
	}
}

// Render-only guidance. All lifetime and movement state belongs to this match.
export function createOnboarding({ scene, sim, hero }) {
	const t = look.onboarding
	const root = el('div', 'moba-onboarding', document.body)
	root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:3'
	const sticker = (name, text) => {
		const node = el('div', name, root)
		node.textContent = text
		node.style.cssText = `position:absolute;background:${hex('cream')};color:${hex('ink')};border:${t.stickerBorder}px solid ${hex('ink')};border-radius:${t.stickerCorner}px;padding:${t.stickerPadding}px;box-shadow:0 3px 10px rgba(38,68,95,${t.stickerShadow});font:bold ${t.font}px/1.2 var(--body-font);text-align:center`
		return node
	}
	const pointer = sticker('moba-ball-pointer', '')
	pointer.style.whiteSpace = 'nowrap'
	// The first steps into an enemy tower's ring: a warning over the tower until you walk back out
	// alive, which is the lesson learned (`hints-memory.js`). Dying under it shows it again next time,
	// up to the hints' patience.
	const towerWarning = sticker('moba-tower-warning', t.towerWarning)
	towerWarning.style.maxWidth = `${t.towerWarningWidth}px`
	let warnedBy = null
	const arrow = floorArrow(scene)
	const point = new THREE.Vector3(),
		local = new THREE.Vector3(),
		goal = new THREE.Vector3()
	let previous = null
	let distance = 0
	let fadedAt = null
	let wasDead = hero.dead
	const text = (node, value) => {
		if (node.textContent !== value) node.textContent = value
	}
	const place = (node, position, camera, lift = 0) => {
		point.copy(position).project(camera)
		node.hidden = Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || point.z < -1 || point.z > 1
		point.set(position.x, position.y + lift, position.z).project(camera)
		// The raised anchor must not slip behind the HUD.
		const top = t.pointerTop + t.font + t.stickerPadding * 2 + t.stickerBorder * 2
		node.style.left = `clamp(${t.pointerMargin}px,${(point.x + 1) * 50}%,calc(100% - ${t.pointerMargin}px))`
		node.style.top = `clamp(${top}px,${(1 - point.y) * 50}%,calc(100% - ${t.pointerBottom}px))`
		node.style.transform = 'translate(-50%,-100%)'
	}
	return {
		update({ camera, alpha, ballPosition, frozen = false, device }) {
			const tick = sim.tick + alpha
			const p = hero.body.mesh.position
			// Respawns jump to base. Never count the jump as walking, or restart the lesson.
			if (previous && !hero.dead && !wasDead && !frozen)
				distance += Math.hypot(p.x - previous.x, p.z - previous.z)
			previous = { x: p.x, z: p.z }
			wasDead = hero.dead
			if (distance >= t.walkDistance && fadedAt === null) fadedAt = tick
			const fade = fadedAt === null ? 1 : Math.max(0, 1 - ((tick - fadedAt) * STEP) / t.arrowFade)
			arrow.fade(fade)
			arrow.mesh.visible = !hero.dead && fade > 0 && !sim.lane.match.winner
			const direction = hero.team === 'A' ? 1 : -1
			const at = clampMap({ x: p.x + direction * t.arrowOffset, z: p.z })
			arrow.mesh.position.set(at.x, t.arrowY, at.z)
			arrow.mesh.rotation.z = direction === 1 ? 0 : Math.PI
			pointer.hidden = true
			towerWarning.hidden = true
			const tower =
				!hero.dead &&
				!sim.lane.match.winner &&
				sim.lane.structures.find((u) => {
					const q = u.body.mesh.position
					return (
						u.kind === 'tower' &&
						!u.dead &&
						u.team !== hero.team &&
						Math.hypot(q.x - p.x, q.z - p.z) <= tune.tower.range
					)
				})
			if (warnedBy && !tower) {
				if (!hero.dead) hintMemory.learn('tower')
				warnedBy = null
			}
			if (tower && !warnedBy && hintMemory.on && !hintMemory.learned('tower')) {
				if (hintMemory.shown('tower') >= tune.hints.patience) hintMemory.learn('tower')
				else {
					hintMemory.show('tower')
					warnedBy = tower
					towerWarning.style.background = hex(tower.team === 'A' ? 'teamA' : 'teamB')
				}
			}
			if (warnedBy) place(towerWarning, warnedBy.body.mesh.position, camera, t.goalLift.tower)
			if (sim.lane.match.winner) return
			const goalUnit =
				sim.ball?.carrying(hero) &&
				sim.lane.structures.find((u) => !u.dead && u.team !== hero.team && sim.lane.vulnerable(u))
			if (goalUnit) {
				goal.set(goalUnit.body.position.x, 0, goalUnit.body.position.z)
				pointer.style.background = hex('ammo')
				const lift = t.goalLift[goalUnit.kind]
				point.set(goal.x, lift, goal.z)
				local.copy(point).applyMatrix4(camera.matrixWorldInverse)
				const edge = edgePip(point.project(camera), local.z >= 0)
				const name = goalUnit.kind === 'tower' ? 'Their tower' : 'Their core'
				if (!edge) {
					place(pointer, goal, camera, lift)
					text(pointer, `${throwHint(controls.preset, device)} ↓`)
					return
				}
				pointer.hidden = false
				const angle = Math.atan2(-edge.y, edge.x)
				text(pointer, `${arrowFor(angle)} ${name}`)
				pointer.style.left = `clamp(${t.pointerMargin}px,${(edge.x + 1) * 50}%,calc(100% - ${t.pointerMargin}px))`
				pointer.style.top = `clamp(${t.pointerTop}px,${(1 - edge.y) * 50}%,calc(100% - ${t.pointerBottom}px))`
				pointer.style.transform = 'translate(-50%,-50%)'
				return
			}
			if (!ballPosition) return
			const carrier = sim.find(sim.ball.state.carrier)
			point.copy(ballPosition)
			local.copy(point).applyMatrix4(camera.matrixWorldInverse)
			const edge = edgePip(point.project(camera), local.z >= 0)
			if (!edge) return
			pointer.hidden = false
			pointer.style.background = hex(carrier ? (carrier.team === 'A' ? 'teamA' : 'teamB') : 'ammo')
			const angle = Math.atan2(-edge.y, edge.x)
			const directionLabel = arrowFor(angle)
			text(
				pointer,
				`${directionLabel} ${carrier ? (carrier.id === hero.id ? 'Your Ball' : carrier.team === hero.team ? 'Your team’s Ball' : 'Enemy Ball') : 'Ball'}`,
			)
			pointer.style.left = `clamp(${t.pointerMargin}px,${(edge.x + 1) * 50}%,calc(100% - ${t.pointerMargin}px))`
			pointer.style.top = `clamp(${t.pointerTop}px,${(1 - edge.y) * 50}%,calc(100% - ${t.pointerBottom}px))`
			pointer.style.transform = 'translate(-50%,-50%)'
		},
		dispose() {
			root.remove()
			arrow.dispose()
		},
	}
}
