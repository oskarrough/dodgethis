import * as THREE from 'three'
import { fontFamily, watchFont } from '../../core/fonts.js'
import { FORWARD_LAYER } from '../../core/stylepass.js'

// The words over a portal. Sizes are canvas pixels; the caller scales and places the sprite.
// Disposing its material also frees the texture and stops watching the font.
export function portalLabel(text, { width, height, fontSize, outline, maxWidth }) {
	const canvas = document.createElement('canvas')
	canvas.width = width
	canvas.height = height
	const ctx = canvas.getContext('2d')
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	function paint() {
		ctx.clearRect(0, 0, width, height)
		ctx.font = `${fontSize}px ${fontFamily('action')}`
		ctx.textAlign = 'center'
		ctx.textBaseline = 'middle'
		ctx.lineJoin = 'round'
		ctx.lineWidth = outline
		ctx.strokeStyle = '#16233a'
		ctx.fillStyle = '#fbf0d9'
		ctx.strokeText(text, width / 2, height / 2, maxWidth)
		ctx.fillText(text, width / 2, height / 2, maxWidth)
		map.needsUpdate = true
	}
	paint()
	const stop = watchFont('action', paint)
	// Give the lens the depth of the lettering, not the sky behind it or the whole canvas.
	const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, alphaTest: 1 / 255 }))
	label.layers.set(FORWARD_LAYER)
	label.renderOrder = 52
	label.material.addEventListener('dispose', () => {
		stop()
		map.dispose()
	})
	return label
}
