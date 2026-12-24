import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'

// The same two ribbons of glaze run through both mouths of the bay crossing. Walk out
// on the blue, follow the bend back on the pink. Leave the traveller's view in their hands.
export function bayCrossing(walk, portals, signal) {
	const { a, b } = portals.find((pair) => pair.name === 'bay-crossing')
	const tile = document.createElement('canvas')
	tile.width = 256
	tile.height = 512
	const g = tile.getContext('2d')
	const glaze = g.createLinearGradient(64, 0, 192, 0)
	glaze.addColorStop(0, '#68dbe5')
	glaze.addColorStop(0.5, '#fff3d4')
	glaze.addColorStop(1, '#ff92c9')
	g.beginPath()
	g.moveTo(64, 0)
	g.arc(128, 413, 64, Math.PI, 0, true)
	g.lineTo(192, 0)
	for (const [width, colour] of [
		[48, '#413861'],
		[40, '#fff3d4'],
		[32, glaze],
	]) {
		g.lineWidth = width
		g.strokeStyle = colour
		g.stroke()
	}
	g.lineWidth = 9
	g.lineJoin = 'round'
	g.strokeStyle = '#413861'
	for (const sign of [-1, 1]) {
		const x = 128 + sign * 64
		for (let y = 52; y < 413; y += 86) {
			g.beginPath()
			g.moveTo(x - 22, y + sign * 12)
			g.lineTo(x, y - sign * 12)
			g.lineTo(x + 22, y + sign * 12)
			g.stroke()
		}
	}
	const map = new THREE.CanvasTexture(tile)
	map.colorSpace = THREE.SRGBColorSpace
	const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
	const geometry = new THREE.PlaneGeometry(2, 4)
	geometry.rotateX(-Math.PI / 2).translate(0, 0.022, 2) // just above the paving at 0.018
	for (const { at, yaw } of [a, b]) {
		const path = new THREE.Mesh(geometry, material)
		path.layers.set(FORWARD_LAYER)
		path.rotation.y = yaw
		path.position.copy(at)
		walk.add(path)
	}
	signal.addEventListener('abort', () => {
		geometry.dispose()
		material.dispose()
		map.dispose()
	})
}
