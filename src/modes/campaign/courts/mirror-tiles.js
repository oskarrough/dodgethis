import * as THREE from 'three'

// The silver stair slips sideways where the two sheets meet. Cut the four pieces in
// centimetres, measured up from the paving and out from the middle of the opening.
function silverLeaf() {
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = 1024
	const c = canvas.getContext('2d')
	c.translate(512, 1024)
	c.scale(2.56, -2.56)
	const cuts = new Path2D(`
		M-41 380 V348 H-56 V330 H-72 V316 H-90 V285 L-163 236 L-146 214 L-157 203
		L-181 236 V270 L-119 311 V347 H-89 V380 Z
		M-178 232 L-118 171 V114 L-175 65 V97 L-127 139 L-178 192 Z
		M77 380 V353 H86 V331 H96 V309 H116 V280 L164 220 L151 206 L155 200
		L180 224 V246 L140 299 V330 H116 V380 Z
		M180 219 L120 161 V107 L177 53 V82 L130 128 L180 190 Z
		M88 343 L91 342 L93 339 L91 338 L90 335 L89 338 L86 339 Z
		M159 249 L161 248 L162 244 L160 245 Z
		M140 196 L145 198 L147 197 L143 192 L139 191 Z
		M150 123 L153 120 L152 131 L150 128 Z
		M121 158 L124 156 L123 151 L126 149 L124 147 L120 148 Z
		M154 76 L158 75 L160 77 L161 74 L163 73 L160 69 Z
		M-132 203 L-128 200 L-127 198 L-131 198 Z
		M-140 221 L-137 218 L-140 215 L-143 217 Z`)
	// Keep the dark outline and the silver in separate channels of one transfer.
	c.lineWidth = 1.3
	c.strokeStyle = '#0f0'
	c.stroke(cuts)
	c.fillStyle = '#f00'
	c.fill(cuts, 'evenodd')
	return new THREE.CanvasTexture(canvas)
}

const tileWash = /* glsl */ `
	float pixel = max(.0025, length(fwidth(p)) * .42);
	if (frameTile || cornice || sill || border) {
		glazed = true;
		float grain = .53 * tuft + .88 * fleck + .78 * pore - 1.095;
		float chip = smoothstep(.27, .65, grain);
		vec2 uv = border ? vec2(edge, p.z - 59.) : vec2(across, height);
		vec2 tile = uv + .005 * (vec2(tuft, fleck) - .5);
		tile.y += sill ? -.012 : .245;
		float row = floor(tile.y / .42);
		tile.x += .21 * mod(row, 2.) + .13 * grit(vec3(row, 0., 0.));
		tile.x += .046 * sin(7.5 * tile.x + row);
		vec2 cut = (.5 - abs(fract(tile / .42) - .5)) * .42;
		float seam = min(cut.x, cut.y);
		float mortar = .0038 + .007 * chip;
		float joint = (1. - smoothstep(mortar - pixel, mortar + pixel, seam)) * min(1., .012 / pixel);
		float fade = 1. - smoothstep(5., 18., distanceToEye);
		float scrape = max(rim, (1. - smoothstep(.005, .020, seam)) * fade);
		if (cornice || kerb) scrape = max(scrape, 1. - smoothstep(.0,.06,lipHeight - p.y));
		float arch = length(vec2(across, max(0., p.y - 1.98))) - 1.16;
		if (reveal) scrape = max(scrape, 1. - smoothstep(.03, .06, arch));
		if (cornice) scrape = max(scrape, .79);
		vec3 indigo = vec3(.045,.04,.1) + vec3(.049,.036,.059) * grain;
		indigo *= 1. + .38 * grit(vec3(floor(tile / .42), 1.));
		float worn = smoothstep(.3,.84, grain + .31 * scrape);
		indigo += vec3(.47,.25,.13) * worn * (.09 + scrape);
		float lip = 1. - smoothstep(.002, .008, abs(seam - .007));
		indigo += lip * vec3(.11,.062,.032) * fade * (.63 + grain);
		indigo *= 1. - .76 * joint;
		if (cornice) indigo += vec3(.45,.25,.115) * smoothstep(.37,.58,grain);
		if (frameTile || border) {
			if (border) uv = vec2((edge - .56) * 3.7, mod(uv.y, 2.625) * (4. / 2.625));
			vec2 ragged = (.006 + .04 * chip) * (vec2(fleck, pore) - .5);
			vec2 leaf = texture2D(foil, (uv + ragged) * .25 + vec2(.5,0.)).rg;
			vec3 metal = vec3(.63,.54,.426) * (1. + .59 * grain);
			metal += vec3(.23,.044,-.074) * (tuft - .5) + vec3(.14,.08,.008) * (drip - .5);
			float flake = .13 * joint + .46 * smoothstep(.51,.77,-grain);
			indigo = mix(indigo * (1. - leaf.g * .76), metal, leaf.r * (1. - flake));
			if (reveal) {
				indigo *= .32 + .68 * smoothstep(.013, .033, arch);
				indigo += vec3(.37,.18,.079) * (1. - smoothstep(.0,.015,abs(arch - .03))) * (.63 + grain);
			}
		}
		col = indigo * mix(vec3(.39,.45,.67), vec3(1.16,1.04,1.02), sunlight);
		float crest = smoothstep(.17,.57,N.y) * rim;
		if (cornice) {
			crest += smoothstep(3.862, 3.901, p.y) * (1. - up);
			col *= .6 + .83 * smoothstep(3.715, 3.82, p.y);
		}
		col += vec3(.95,.68,.44) * crest * sunlight * (.25 + tips);
	}
`

// Both terraces and the arches use this wash. Keep the low run against the glass,
// including the first course below the kerb.
const paint = /* glsl */ `
	float across = (p.z - 55.) * -sign(p.x);
	float span = abs(across);
	bool frameTile = porcelain > .9 && p.y < 3.73 && span < 1.8 && abs(p.x) < 2.8;
	bool cornice = abs(lipHeight - 3.94) < .001;
	bool kerb = abs(lipHeight - .362) < .001 && abs(p.x) > 2.51;
	bool plinth = p.y < 0. && p.y > -.54 && clay.b > .43 && up < .8;
	// The foot of the west post shares its face with the sill.
	bool post = p.x < 0. && p.y <= .161 && clay.g < .2 && span > 1.9;
	bool sill = abs(p.x) < 2.69 && span < 4.01 && (kerb || plinth || post);
	// Fold one half of the arch onto both edges of each tread on the Aqueduct stair.
	float edge = abs(p.x + 3.4);
	bool border = p.z > 59. && p.z < 69.5 && edge > .56 && edge < 1.1 && up > .8 && lipHeight < .7;
	float height = p.y;
	bool reveal = frameTile && abs(p.x) > 2.66;
	${tileWash}
`

// Run the two halves of the silver stair up the fluted posts, not the shutter.
// Approaching from the west, the stage runs along Z instead of X.
export function theatreTiles(tiles, outside = false) {
	return {
		...tiles,
		paint: /* glsl */ `
			float wing = ${outside ? 'p.z - 45.75' : 'p.x + 5.75'};
			float height = ${outside ? 'p.y - 1.8' : 'p.y'};
			float across = sign(wing) * (abs(wing) - ${outside ? '1.29' : '1.49'});
			bool indigoClay = clay.b > .21 && clay.r < .11;
			bool frameTile = indigoClay && height >= 0. && height < 4.1 && abs(across) < 1.91
				&& ${outside ? 'p.x < 84.6 && p.x > 83.7' : 'p.z > -1. && p.z < 0.'};
			bool sill = indigoClay && !frameTile;
			bool border = false, cornice = false, kerb = false, reveal = false;
			float edge = 0.;
			${tileWash}
		`,
	}
}

// The two strokes climb the faces of the sluice gates. Up at the Aqueduct
// they spread apart over the channel and lose their tips among the high lights.
export function lockTiles(tiles, aqueduct = false) {
	return {
		...tiles,
		paint: /* glsl */ `
			float wing = ${aqueduct ? 'p.x + 5.5' : 'p.x - 27.5'};
			float across = sign(wing) * (abs(wing) - ${aqueduct ? '3.2' : '1.'});
			float height = p.y * ${aqueduct ? '.67' : '1.29'};
			bool frameTile = ${aqueduct ? 'abs(p.z - 3.) < .75' : 'abs(p.z + 16.) < .52'}
				&& clay.b > .21 && clay.r < .11 && height >= 0. && abs(across) < 1.94;
			bool sill = false, border = false, cornice = false, kerb = false, reveal = false;
			float edge = 0.;
			vec3 stone = col;
			${tileWash}
			${aqueduct ? '' : 'col = mix(stone, col, .52);'}
		`,
	}
}

export function mirrorTiles(own) {
	return {
		uniforms: { foil: { value: own(silverLeaf()) } },
		declarations: 'uniform sampler2D foil;\n',
		paint,
	}
}
