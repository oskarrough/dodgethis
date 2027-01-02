import * as THREE from 'three'
import { FORWARD_LAYER } from '../../../core/stylepass.js'

// Two transfers from the same drawing, with the origin at the upper left of the
// opening. 200 marks to the metre. The hem crosses the cut on both sides.
const blue = '#42577a'
const wash = '#798f95'
const ivory = '#e0ccb1'

export function transfer(width, height, paint) {
	const canvas = document.createElement('canvas')
	canvas.width = width
	canvas.height = height
	const c = canvas.getContext('2d')
	let seed = 1207
	const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
	// The centre of the brush lays down a full coat. At the edges the last few
	// bristles leave broken tracks, some through the slip and some over it.
	function brush(color, line, strength = 1) {
		const path = new Path2D(line)
		c.save()
		c.fillStyle = c.strokeStyle = color
		c.globalAlpha = strength
		c.fill(path)
		for (let i = 0; i < 16; i++) {
			c.save()
			const spread = 1 + i * 0.88
			c.translate(spread * (roll() * 2 - 1), spread * (roll() * 2 - 1))
			c.globalAlpha = strength * (0.88 - i * 0.026)
			if (i % 3 === 1) {
				c.strokeStyle = color === blue ? wash : color === ivory ? '#ffefcc' : blue
				c.globalAlpha *= color === ivory ? 0.5 : 0.42
			}
			c.lineWidth = 0.68 + roll() * 1.65
			c.setLineDash([roll() * 45, roll() * 9, roll() * 58, 4 + i * 5])
			c.stroke(path)
			c.restore()
		}
		c.restore()
	}
	paint(c, roll, brush)
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	map.anisotropy = 4
	return map
}

function tide(brush) {
	brush(
		wash,
		`M-610 298 C-451 485 -239 185 -102 287 S114 460 284 422
		C492 401 577 222 767 354 S1013 260 1250 316 V590 H-610Z`,
		0.68,
	)
	brush(
		blue,
		`M-610 365 C-405 502 -283 186 -105 317 C30 415 77 342 156 304
		C117 384 36 426 -39 414 C-266 231 -315 520 -610 463Z`,
	)
	brush(ivory, 'M-163 301 Q-32 423 132 304 Q-15 445 -163 301', 0.92)
	brush(
		blue,
		`M-610 418 C-390 569 -247 259 -78 396 C26 476 197 403 272 364
		C147 501 -18 524 -148 433 C-286 354 -381 587 -610 537Z`,
	)
	brush(
		blue,
		`M-610 492 C-429 630 -272 391 -105 455 C204 597 418 385 532 382
		C703 265 754 472 922 398 S1120 324 1250 391 V600 H-610Z`,
	)
	brush(
		wash,
		`M142 483 C333 417 394 475 534 390 S711 428 830 423
		C711 455 664 360 547 447 C436 518 341 468 142 527Z`,
	)
	brush(
		blue,
		`M222 497 C422 435 427 499 575 365 Q620 331 720 376
		C552 316 565 495 350 488Z`,
	)
	brush(
		ivory,
		`M127 482 C270 465 322 397 425 404 C333 413 282 477 127 482
		M310 461 C477 425 480 375 600 325 L548 365 Q613 313 662 325
		C566 325 492 437 310 461`,
	)
	brush(ivory, 'M290 439 C423 408 474 382 648 284 Q492 392 290 439', 0.8)
	brush(
		blue,
		`M305 512 C441 471 468 521 573 437 C694 344 738 454 861 450
		S1045 373 1258 460 V602 H243Z`,
	)
	brush(wash, 'M455 531 C566 445 611 394 743 439 C567 405 606 464 455 531', 0.75)
}

function breaker(c, roll, brush) {
	c.translate(60, 0)
	c.fillStyle = '#abb8ad'
	c.fillRect(-60, 0, 760, 520)
	for (let j = 0; j < 11; j++) {
		for (let i = -1; i < 7; i++) {
			const x = 132 * i + (j % 2) * 66 + roll() * 10
			const y = 55 * j + roll() * 16
			c.beginPath()
			c.arc(x, y, 80, Math.PI, Math.PI * 2)
			const glaze = c.createLinearGradient(x, y - 80, x, y)
			glaze.addColorStop(0, roll() > 0.5 ? '#91a59e' : '#9aaca3')
			glaze.addColorStop(1, '#bac2af')
			c.strokeStyle = '#c9c8ac'
			c.lineWidth = 2
			c.stroke()
			c.fillStyle = glaze
			c.fill()
		}
	}
	tide(brush)
	// The belly rises almost vertically before it doubles back under the curl.
	brush(
		wash,
		`M-80 365 C171 260 193 49 432 30 C627 8 648 158 569 213
		C598 44 391 111 394 272 C400 419 201 468 93 481 L-23 400Z`,
	)
	brush(
		blue,
		`M-61 357 C105 302 164 129 364 51 Q288 92 217 169
		L242 135 Q60 346 -61 357 M177 275 Q337 6 540 63 C348 57 273 175 177 275`,
		0.74,
	)
	brush(
		ivory,
		`M135 227 Q229 77 339 51 L244 120 Q467 -45 598 76
		C518 20 333 74 221 165 L253 121Z`,
	)
	brush(
		blue,
		`M-59 389 C188 365 204 109 453 88 C625 66 624 234 523 224
		C496 217 504 183 531 196 C506 193 551 240 554 182
		C525 117 405 148 398 237 C392 323 349 358 294 389 L344 346
		C200 466 53 509 -60 462 L-60 414 C162 459 330 279 385 179
		C284 242 97 457 -59 408Z`,
	)
	brush(
		wash,
		`M53 409 Q179 376 328 206 Q180 367 53 409 M233 346 Q317 248 353 224
		Q274 314 233 346 M260 257 C355 138 459 94 532 132 Q451 115 367 175Z`,
		0.4,
	)
	brush(
		ivory,
		`M134 408 C299 342 314 319 374 221 Q419 166 457 155
		C360 225 420 268 348 305 L375 272 Q257 388 134 408`,
	)
	brush(
		ivory,
		`M392 96 C534 22 667 113 604 198 L610 159
		C589 278 442 252 489 195 Q499 179 531 184 C470 189 521 275 588 180
		Q604 146 546 112 L588 129 Q543 67 392 96`,
	)
	brush(
		blue,
		'M411 169 Q540 85 579 163 Q516 104 411 169 M526 226 Q557 228 572 199 Q565 224 526 226',
		0.48,
	)
	brush(
		wash,
		`M3 468 Q251 465 366 314 Q284 429 3 468 M313 389 Q393 302 387 251 Q399 319 313 389
		M438 81 Q493 63 548 72 Q508 52 438 81 M233 215 C400 41 506 82 576 137 Q446 36 233 215`,
		0.35,
	)
	brush(
		blue,
		`M74 402 Q212 333 271 228 Q177 358 74 402 M103 446 Q292 387 346 327 Q243 413 103 446
		M221 357 Q321 280 354 211 Q333 277 221 357 M15 416 Q123 395 159 358 Q119 403 15 416`,
		0.66,
	)
	brush(
		ivory,
		'M-6 378 Q42 346 130 322 Q64 365 -6 378 M80 353 Q115 325 153 300 Q109 336 80 353',
		0.95,
	)
	brush(
		wash,
		`M146 207 Q244 106 337 56 Q245 92 146 207 M314 95 Q410 39 471 43 Q389 45 314 95
		M440 100 Q569 63 601 139 Q567 68 440 100 M306 340 Q364 300 383 241 Q358 301 306 340`,
		0.52,
	)
	brush(
		blue,
		'M541 108 Q634 152 560 220 Q624 153 541 108 M505 194 Q477 221 544 237 Q479 226 505 194',
		0.42,
	)
}

function wings(c, roll, brush) {
	c.scale(0.75, 0.75)
	c.translate(600, 700)
	c.fillStyle = '#f6e1c4'
	c.fillRect(-600, -700, 1840, 1320)
	// The loaded brush has dripped from the coping and from the window sills.
	for (let i = 0; i < 850; i++) {
		const x = i >= 300 && i < 385 ? 775 + roll() * 116 : roll() * 1840 - 600
		const y = i < 300 ? -341 : i < 385 ? 149 : roll() * 700 - 466
		const length = 30 + roll() ** 2 * 330
		c.fillStyle = i % 3 ? '#71a2a3' : '#b87951'
		c.globalAlpha = 0.125 + roll() * 0.21
		c.beginPath()
		c.moveTo(x, y)
		c.lineTo(x + roll() ** 3 * 32 + 1, y - roll() * 40)
		c.lineTo(x + roll() * 4, y + length)
		c.fill()
	}
	c.globalAlpha = 1
	brush(
		wash,
		`M-600 76 Q-532 205 -444 177 T-248 94 Q-146 32 -33 175 L15 520 H-600Z
		M660 287 Q688 186 764 269 T853 257 Q885 162 986 161 T1240 129 V539 H651Z`,
		0.23,
	)
	brush(
		blue,
		`M-468 -129 C-404 -387 -325 -529 -74 -466 C-318 -426 -320 -358 -468 -129
		M-538 264 C-388 8 -459 -74 -203 -120 C-396 -7 -306 182 -538 264
		M480 -26 Q607 -187 725 -54 Q602 -119 480 -26
		M501 -201 C724 -91 613 -404 918 -372 C633 -372 787 -10 501 -201
		M708 334 C707 -19 876 107 1074 -105 C923 143 787 28 708 334
		M945 191 Q1076 -73 1272 -93 Q1063 18 945 191`,
		0.94,
	)
	brush(
		blue,
		'M616 -157 C789 -208 680 -269 990 -249 C717 -261 797 -174 616 -157 M744 246 Q781 138 933 53 Q785 152 744 246',
		0.8,
	)
	brush(
		wash,
		`M-461 156 Q-408 -34 -244 -86 Q-391 -31 -461 156 M740 177 Q770 90 839 62 Q769 103 740 177
		M684 -245 Q728 -351 830 -364 Q735 -333 684 -245 M-369 -452 Q-442 -400 -458 -282 Q-432 -392 -369 -452`,
		0.52,
	)
	tide(brush)
}

// A pair of carp swim up the end stones of the ferry arches.
export function carp(c, roll, brush) {
	c.scale(0.75, 0.75)
	brush(wash, 'M238 71 Q53 361 226 570 T127 1090 Q397 815 265 568 T238 71', 0.65)
	brush(
		blue,
		'M307 149 C88 230 27 402 173 667 Q219 767 127 854 Q71 896 60 1027 Q124 931 190 915 Q244 932 313 1031 Q298 911 241 858 Q200 829 245 739 C351 545 167 479 303 249 Q330 200 307 149',
	)
	brush(
		wash,
		'M88 389 Q119 246 295 165 Q93 365 233 645 Q269 739 203 814 Q239 726 153 624 Q76 510 88 389',
	)
	brush(
		ivory,
		'M306 158 Q155 301 276 299 Q205 323 170 268 Q221 205 306 158 M160 384 Q180 476 78 562 Q110 486 120 372 Q127 417 160 384 M202 873 Q129 907 89 972 Q109 911 202 873',
	)
	brush(blue, 'M190 230 Q207 192 245 222 Q218 266 190 230')
	c.beginPath()
	c.arc(215, 230, 9, 0, Math.PI * 2)
	c.fillStyle = ivory
	c.fill()
	for (let i = 0; i < 6; i++) {
		c.save()
		c.translate(185 + i * i * 2, 447 + i * 32)
		c.scale(1 - 0.06 * i, 1)
		brush(ivory, 'M-49 -7 Q-20 23 9 -10 Q34 17 62 -8 Q42 29 9 2 Q-15 33 -49 -7', 0.65)
		c.restore()
	}
	for (let i = 0; i < 13; i++) {
		const x = 39 + roll() * 308,
			y = 41 + roll() * 830
		if (x > 87 && x < 280 && y > 141) continue
		c.beginPath()
		c.arc(x, y, 5 + roll() * 13, 0, Math.PI * 2)
		c.lineWidth = 5
		c.strokeStyle = wash
		c.stroke()
	}
}

// The two ferry carp turn towards one another on the potter's gate.
export function potterCarp(fish) {
	return {
		uniforms: { carp: fish },
		declarations: 'uniform sampler2D carp;\n',
		paint: /* glsl */ `
			if (porcelain > .9 && p.z > -1.5 && p.z < -1.2 && N.z > .8) {
				vec2 uv = vec2(.5 - (abs(p.x + 6.) - 4.9) / 1.44, (p.y - .16) / 3.88);
				vec4 fish = texture2D(carp, uv);
				col = mix(col, fish.rgb * (.35 + sunlight) * (.8 + .4 * pore), fish.a);
			}
		`,
	}
}

const paving = /* glsl */ `
	vec2 drift = .02 * (vec2(tuft,fleck)-.5) + .038 * (vec2(bed,drip)-.5);
	vec3 shell = texture2D(shells,(p.xz+drift)/4.3).rgb;
	vec3 flags = shell * mix(vec3(.29,.26,.39), vec3(1.14,1.,.89), direct);
`

export function waterQuay(own, baths) {
	return {
		uniforms: { ...baths.uniforms, carp: { value: own(transfer(300, 810, carp)) } },
		declarations: baths.declarations + 'uniform sampler2D carp;\n',
		paint: /* glsl */ `
			vec2 drag = .016 * (vec2(tuft,fleck)-.5) + .032 * (vec2(bed,drip)-.5);
			float grain = 1. + .43*(pore-.5) + .25*(fleck-.5);
			float height = p.y - .9;
			if (porcelain > .9 && height > 0. && !glazed) {
				vec2 uv = vec2((p.x+p.z)/5.5, height/4.) + drag * .24;
				if (uv.y > .7) uv.y = .7 + .25*sin(4.*(uv.y-.7));
				vec3 dye = texture2D(breakers,uv).rgb;
				bool west = p.x < -78.;
				if (N.z < -.9 && p.z < 81.5) {
					float across = west ? (p.x+81.65)/1.33 : (-73.85-p.x)/1.7;
					vec2 panel = vec2(.5+across,(height-.66)/(west ? 6.6 : 4.8));
					vec4 fish = texture2D(carp,panel + drag * .45);
					dye = mix(dye,fish.rgb,fish.a);
				}
				vec3 ink = mix(vec3(.38,.41,.62),vec3(1.09,.98,.89),dry);
				col = mix(col,dye*ink*grain,.97-.45*rim);
			} else if (abs(height) < .01) {
				${paving}
				col = mix(col,flags,.8*up);
			}
		`,
	}
}

export function waterGate(devices, own, baths) {
	const { x, y, z } = devices.find((d) => d.id === 'water:gate')
	return {
		uniforms: {
			shells: baths.uniforms.shells,
			wings: { value: own(transfer(1380, 990, wings)) },
			gate: { value: new THREE.Vector3(x, y, z) },
		},
		declarations: 'uniform vec3 gate; uniform sampler2D wings, shells;\n',
		paint: /* glsl */ `
			vec3 v = p - gate;
			if (p.z > 61.67 && p.z < 80.28 && abs(p.x+78.) < 1.6 && p.y > -2.) {
				${paving}
				vec3 slip = vec3(.08,.27,.32) * (.5+.5*direct+.38*(fleck-.5));
				col = mix(col,mix(slip,flags,up),.86-.35*rim);
			} else if (abs(v.x) < .67 && v.y > -.44 && (clay.g < .2 || porcelain > .9 || glazed)) {
				vec2 drag = vec2(tuft, fleck) - .5;
				vec2 uv = (v.zy + vec2(4.6,.5) + drag * .026) / vec2(9.2,6.6);
				vec3 dye = texture2D(wings, uv).rgb;
				float hem = 1. - smoothstep(.64,.69,v.y + .065 * (fleck-.5) + .1*(drip-.5));
				// Marbled shell and celadon mouldings stand proud of the wall.
				if (glazed || porcelain > .9) {
					float vein = sin(19. * (v.y - v.z - .5*v.x) + 18.*bed + 8.*drip + 1.7*tuft + 1.1*fleck);
					vec3 shell = mix(vec3(.82,.55,.44),vec3(1.,.83,.69),smoothstep(-1.,.24,vein + bed -.27));
					vec3 jade = mix(vec3(.25,.39,.39), vec3(.55,.65,.56), tips);
					dye = mix(glazed ? jade : shell,dye,.96*hem);
				}
				dye = mix(dye, vec3(.06,.12,.17), hem * .09);
				float patina = smoothstep(.49,.72,.38*drip + .4*tuft + .22*pore);
				dye = mix(dye, vec3(.24,.48,.45), .2*patina);
				float wash = smoothstep(.07,.55,light) * (.57 + .43*direct);
				vec3 pigment = dye * mix(vec3(.15,.14,.21), vec3(1.03,1.01,.99), wash);
				pigment *= 1. + .23 * (pore-.5) + .21 * (fleck-.5) + .25 * (bed-.5);
				float amount = smoothstep(-.44,-.13,v.y) * (.99 - .45 * rim) * (.4 + .6*abs(N.x));
				// The high north vault turns the brush across the reveal, above the windows.
				if (porcelain > .9 && v.z < -2. && v.y > 4.1) {
					float inside = (1. - abs(N.x)) * smoothstep(4.1,4.26,v.y);
					vec2 arch = uv + vec2(.108*(.55 + v.x), -.059);
					pigment = mix(pigment, texture2D(wings,arch).rgb * vec3(.87,.86,.81) * (1.-.84*smoothstep(5.1,5.64,v.y)), inside);
					amount = mix(amount, .92, inside);
				}
				col = mix(col,pigment,amount);
			} else if (v.x > -.91 && v.x < -.39 && v.y > -.1 && abs(v.z) < 2.21 && clay.g < .5) {
				// The short biscuit stones under the feet of the arch.
				col = mix(col, vec3(.36,.43,.39) * (.56 + .68 * sunlight + .43 * (tuft-.5) + .36 * (fleck-.5)), .87 - .19*rim - .22*up);
			}
		`,
	}
}

// Borrow the shutter's actual facets on the forward pass. Even the bevel goes
// down with the door, and the drawing on the far face meets the same two jambs.
export function paintWaterDoor(shutter, keep) {
	const material = keep(
		new THREE.ShaderMaterial({
			uniforms: { breaker: { value: keep(transfer(760, 520, breaker)) } },
			transparent: true,
			depthWrite: false,
			vertexShader: /* glsl */ `
			varying vec2 tile;
			varying float light;
			void main() {
				tile = position.zy;
				light = .4 + .6 * max(0.,-normal.x);
				gl_Position = projectionMatrix * (modelViewMatrix * vec4(position,1.));
			}`,
			fragmentShader: /* glsl */ `
			uniform sampler2D breaker;
			varying vec2 tile;
			varying float light;
			float grain(vec2 xy) {
				vec3 h = fract(floor(xy).xyx * vec3(.1031,.103,.0973));
				h += dot(h,h.yzx + 33.33);
				return fract((h.x + h.y)*h.z) - .5;
			}
			void main() {
				float dust = grain(tile * 280.);
				float chip = grain(tile * 102.);
				vec2 uv = .5 + (tile + vec2(dust,chip)*.008) / vec2(3.8,2.6);
				vec3 col = texture2D(breaker, uv).rgb;
				float edge = min(1.3 - abs(tile.y), 1.6 - abs(tile.x));
				float shade = mix(.39, .972, smoothstep(0.,.122,edge)) * light;
				shade *= 1. - .32*(1.-smoothstep(.003,.018,abs(tile.y-1.205)));
				gl_FragColor = vec4(col * shade * (1. + .12*dust + .065*chip),.985);
			}`,
		}),
	)
	const coat = new THREE.Mesh(shutter.geometry, material)
	coat.layers.set(FORWARD_LAYER)
	coat.renderOrder = -5
	shutter.add(coat)
}
