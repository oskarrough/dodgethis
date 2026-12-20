import * as THREE from 'three'

// Airbrush on canvas: a round spray for the glow and a long thin one for the flare's streak. Drawn once, shared.
let sprays = null
export function airbrush() {
	if (sprays) return sprays
	const paint = (w, h, draw) => {
		const canvas = document.createElement('canvas')
		canvas.width = w
		canvas.height = h
		draw(canvas.getContext('2d'), w, h)
		const texture = new THREE.CanvasTexture(canvas)
		texture.colorSpace = THREE.SRGBColorSpace
		return texture
	}
	sprays = {
		glow: paint(128, 128, (g, w) => {
			const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
			r.addColorStop(0, 'rgba(255,255,255,1)')
			r.addColorStop(0.12, 'rgba(255,255,255,0.85)')
			r.addColorStop(0.4, 'rgba(255,255,255,0.28)')
			r.addColorStop(1, 'rgba(255,255,255,0)')
			g.fillStyle = r
			g.fillRect(0, 0, w, w)
		}),
		streak: paint(256, 16, (g, w, h) => {
			const x = g.createLinearGradient(0, 0, w, 0)
			x.addColorStop(0, 'rgba(255,255,255,0)')
			x.addColorStop(0.5, 'rgba(255,255,255,1)')
			x.addColorStop(1, 'rgba(255,255,255,0)')
			const y = g.createLinearGradient(0, 0, 0, h)
			y.addColorStop(0, 'rgba(0,0,0,0)')
			y.addColorStop(0.5, 'rgba(0,0,0,1)')
			y.addColorStop(1, 'rgba(0,0,0,0)')
			g.fillStyle = x
			g.fillRect(0, 0, w, h)
			g.globalCompositeOperation = 'destination-in'
			g.fillStyle = y
			g.fillRect(0, 0, w, h)
		}),
	}
	return sprays
}
// `count` tapered strokes laid radially between `inner` and 1 (unit radius), each a thin kite pointing outward.
export function spokeGeometry(count, inner, width) {
	const positions = []
	for (let i = 0; i < count; i++) {
		const a = (i / count) * Math.PI * 2
		const [sx, sz] = [Math.sin(a), Math.cos(a)]
		// Root at `inner` (full width), tip at 1 (a point).
		const root = [sx * inner, sz * inner]
		const half = width / 2
		positions.push(
			root[0] + sz * half,
			0,
			root[1] - sx * half,
			root[0] - sz * half,
			0,
			root[1] + sx * half,
			sx,
			0,
			sz,
		)
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	return geometry
}

const shellVert = `
varying vec3 vNormal;
varying vec3 vView;
void main() {
	vec4 world = modelViewMatrix * vec4(position, 1.0);
	vNormal = normalize(normalMatrix * normal);
	vView = normalize(-world.xyz);
	gl_Position = projectionMatrix * world;
}`
const shellFrag = `
uniform vec3 uColor;
uniform float uOpacity;
varying vec3 vNormal;
varying vec3 vView;
void main() {
	float rim = pow(1.0 - abs(dot(vNormal, vView)), 2.0);
	gl_FragColor = vec4(uColor, uOpacity * (0.15 + 0.85 * rim));
}`

// A see-through shell, faint face-on and bright at the rim; `uniforms.uOpacity` fades it.
export function shellMaterial(color, opacity = 1) {
	return new THREE.ShaderMaterial({
		uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
		vertexShader: shellVert,
		fragmentShader: shellFrag,
		transparent: true,
		depthWrite: false,
	})
}

// A see-through flat colour for marks drawn over the style pass.
export function glowMaterial(color, opacity = 1) {
	return new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false })
}

// Stretch a unit box (`linkGeometry`) from one ground point at height y to another at height toY.
export const linkGeometry = () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5)
export function link(mesh, from, to, y, width, toY = y) {
	const dx = to.x - from.x,
		dy = toY - y,
		dz = to.z - from.z
	mesh.position.set(from.x, y, from.z)
	mesh.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ')
	mesh.scale.set(width, width, Math.hypot(dx, dy, dz))
	mesh.visible = true
}
