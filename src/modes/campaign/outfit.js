import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeStyleMaterial, styleId } from '../../core/stylepass.js'

// The clothes the player wears in the campaign: a tunic printed like a snake and a
// pair of walking boots. Each print has a ground, a figure drawn on it in ink, a
// heart inside the figure and a paler belly.
const prints = {
	diamondback: { weave: 0, roles: ['leafDeep', 'yours', 'leaf', 'ink'], belly: 'yours' },
	coral: { weave: 1, roles: ['terracotta', 'yours', 'yours', 'ink'], belly: 'yours' },
	adder: { weave: 2, roles: ['enamelViolet', 'yours', 'yours', 'ink'], belly: 'yours' },
}
export const printNames = Object.keys(prints)

function dye(name) {
	const { weave, roles, belly } = prints[name]
	return {
		uWeave: { value: weave },
		uRoles: { value: new THREE.Vector4(...roles.map(styleId)) }, // ground, figure, heart, ink
		uBelly: { value: styleId(belly) },
	}
}

// The first-person sleeve and the figure in a replay share this dye, so a change of
// clothes shows in both at once and costs nothing but these three numbers.
const worn = dye('diamondback')
function redye(uniforms, name) {
	const next = dye(prints[name] ? name : 'diamondback')
	for (const key in next) uniforms[key].value = next[key].value
}
export const wear = (name) => redye(worn, name)
export const dress = (material, name) => redye(material.uniforms, name)

// The two back panels meet at the point. Pull the last stitches tight
// across the seam, and turn the lower edge back on itself.
const hood = {
	glsl: /* glsl */ `
float printId(vec2 uv) {
	float h = uv.y;
	float seam = uv.x;
	float bite = fract(h*11. + seam*8. + .05*sin(h*36.));
	if (fwidth(h) < .036 && abs(seam) < .012 && abs(bite-.5) < .11 && h > .09 && h < .82)
		return ${styleId('yours')}.0;
	if (h < .026 || abs(seam) < .004 && h < .86) return ${styleId('ink')}.0;
	if (h < .082 || seam > .004 && seam < .014 && h < .86) return ${styleId('leaf')}.0;
	return uStyleId;
}`,
}

const glsl = /* glsl */ `
uniform float uWeave, uBelly;
uniform vec4 uRoles;
uniform vec4 uCut; // figures around the cloth, figures along it, half-width of the belly, twist
float printId(vec2 uv) {
	// The turned hem has a dark underside and a narrow line of binding.
	if (uCut.z > 0. && uv.y < .13) {
		if (uv.y < .055 || uv.y > .108) return uRoles.w;
		return uRoles.x;
	}
	// Zero runs down the middle of the back, a half down the middle of the front.
	float front = abs(uv.x - 0.5);
	if (front < uCut.z) {
		if (front > uCut.z - 0.012) return uRoles.w;
		return fract(uv.y * uCut.y * 2.0) < 0.1 ? uRoles.x : uBelly;
	}
	vec2 p = uv * uCut.xy + vec2(uCut.w, 0.5);
	vec2 q = abs(fract(p + vec2(0.5, 0.0)) - 0.5);
	if (uWeave < 0.5) {
		// Diamonds joined nose to tail, with a spot in each gap between two chains.
		float d = max(q.x * 1.1 + q.y, q.x * 1.45);
		if (d < 0.17) return uRoles.z;
		if (d < 0.4) return uRoles.y;
		if (d < 0.53) return uRoles.w;
		return (0.5 - q.x) * 1.4 + 0.5 - q.y < 0.14 ? uRoles.y : uRoles.x;
	}
	if (uWeave < 1.5) {
		// Rings: a wide red one, then ink, cream and ink.
		float r = fract(p.y * 1.3);
		if (r < 0.46) return uRoles.x;
		return r > 0.62 && r < 0.84 ? uRoles.y : uRoles.w;
	}
	// One broad zigzag to each chain, edged in cream.
	float z = abs(fract(p.x + 0.5) - 0.5 + (q.y - 0.25) * 0.9);
	if (z < 0.14) return uRoles.w;
	return z < 0.23 ? uRoles.y : uRoles.x;
}`

// Printed cloth for any surface whose U runs around the wearer and V along the limb.
export function cloth({ across, along, belly = 0, twist = 0, print }) {
	const uniforms = { ...(print ? dye(print) : worn) }
	uniforms.uCut = { value: new THREE.Vector4(across, along, belly, twist) }
	return makeStyleMaterial('leafDeep', { print: { glsl, uniforms } })
}

function boots(own) {
	const leather = own(makeStyleMaterial('driftwood'))
	const rubber = own(makeStyleMaterial('ink'))
	const wool = own(makeStyleMaterial('yours'))
	const at = (geometry, x, y, z) => {
		const loose = geometry.index ? geometry.toNonIndexed() : geometry
		return loose.translate(x, y, z)
	}
	const sew = (parts) => {
		const whole = own(mergeGeometries(parts))
		for (const p of parts) p.dispose()
		return whole
	}
	const tread = (w, h, d) => new THREE.CylinderGeometry(1, 0.95, h, 12).scale(w, 1, d)
	const upper = sew([
		at(new THREE.IcosahedronGeometry(1, 1).scale(0.124, 0.094, 0.14), 0, -0.018, -0.07),
		at(new THREE.CylinderGeometry(0.108, 0.124, 0.13, 10), 0, -0.005, 0.06),
	])
	const sole = sew([
		at(tread(0.145, 0.05, 0.16), 0, -0.084, -0.07),
		at(tread(0.136, 0.062, 0.115), 0, -0.078, 0.075),
	])
	// The sock rolls over the top of the boot, and the laces run down the instep.
	const lace = (y, z) => at(new THREE.BoxGeometry(0.15, 0.024, 0.022).rotateX(-0.5), 0, y, z)
	const trim = sew([
		at(new THREE.CylinderGeometry(0.114, 0.13, 0.066, 10), 0, 0.078, 0.06),
		lace(0.062, -0.115),
		lace(0.035, -0.162),
	])
	return () => {
		const boot = new THREE.Group()
		boot.add(
			new THREE.Mesh(upper, leather),
			new THREE.Mesh(sole, rubber),
			new THREE.Mesh(trim, wool),
		)
		return boot
	}
}

export function createOutfit(own) {
	return {
		hood: own(makeStyleMaterial('leafDeep', { print: hood })),
		tunic: own(cloth({ across: 5, along: 2.2, belly: 0.13 })),
		sleeve: own(cloth({ across: 3, along: 2 })),
		hem: 0.1,
		scarf: { part: 2.6, trim: 0.75, banded: true },
		boot: boots(own),
	}
}
