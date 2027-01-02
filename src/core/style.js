// The game's palette by role — one definition per color; DOM-free, and applyCssVariables() mirrors the same numbers into CSS at boot so HTML chrome and WebGL world can't drift.
// Gabán's fur, the fur in shadow, the hide round her eyes, her bare front, and her hands.
const coat = (gabanHide, gabanDeep, gabanFace, gabanBelly, gabanPaw) => ({
	gabanHide,
	gabanDeep,
	gabanFace,
	gabanBelly,
	gabanPaw,
})
const gabanCoats = {
	aubergine: coat(0x661a5c, 0x34103f, 0x661a5c, 0xf6e6ce, 0xe6c3b4),
	ivory: coat(0xf0dfc0, 0xb08f74, 0x4a2b3c, 0xfff6e2, 0x8a5a58),
	raspberry: coat(0xb02a5b, 0x6b1640, 0xb02a5b, 0xf6e6ce, 0xf0c4b8),
}

export const PALETTE = {
	page: 0xb5dce8, // sky behind the court
	court: 0x79bd86,
	courtLine: 0xfff7c7,
	courtRim: 0xffd35d, // painted edge warning — no collision
	courtShade: 0x4aa653, // printed drop shadow on the court
	scenery: 0x91aeb3, // quiet bleacher paint
	ink: 0x26445f, // every outline, badge and mark
	cream: 0xfffdf4, // highlight and sticker fill
	hole: 0x16233a, // the dark inside a portal
	// Difficulty pads retain their own semantic colors through the style pass.
	portalChill: 0x1b9f5a,
	portalSpicy: 0xff9f1c,
	portalChaos: 0xff4f6d,
	teamA: 0x5db4ff,
	teamB: 0xff5d5d,
	ammo: 0xffd35d, // the scarce-arrow accent: trail, reticle, marker
	ammoShaft: 0xcaa15a,
	ammoTip: 0xdfe6f0,
	ammoFletch: 0xff5d5d,
	bowl: 0x8a6cff,
	perfect: 0xff5dff, // release quality, never a damage class
	godmode: 0x8ae8ff,
	godmodeGlow: 0xc8f0ff,
	godmodeCore: 0xe8fbff,
	godmodeDeep: 0x1a4466,
	sand: 0xc4ad82,
	driftwood: 0x8a6c4c,
	seaTeal: 0x5f9a98,
	terracotta: 0xc98462,
	yours: 0xfff0b8, // warm cream: the ring under your own unit, never a team colour
	leaf: 0x7fa86a, // overgrowth on walls (overgrowth.js): lit clumps…
	leafDeep: 0x55805e, // …and the fronds and tufts in their shade
	kingGreen: 0x74cf4b, // the flying king (king-figure.js), as fresh as a felt-tip
	kingDeep: 0x3f9f45, // …and his back, his eyelids and the rings of his spots
	pufferStraw: 0xfdeb94, // Puffers from palest to deepest, with `ammo` second (puffer-figure.js)
	pufferHoney: 0xfabd2c,
	pufferAmber: 0xe8a70f,
	enamelViolet: 0x9b8ca8, // Lasso's worn enamel, muted beneath the team-coloured weight
	enamelDusk: 0x655883, // the guácharo's hide, a shade lighter than its night
	...gabanCoats.aubergine, // Gabán's colours: name another of her coats to change them
	gabanBand: 0xd8433a, // the bands on the wrists of the two that ask for the ball
	eye: 0xfffdf4, // cream, but it shines in the dark (night.js)
	lizardGlaze: 0x2c6670, // where the sun lizard's glaze has pooled (sun-lizard-figure.js)
	skimmerFur: 0xb8561f, // the skimmer (skimmer-figure.js): its flanks, its back…
	skimmerBack: 0x5e3029,
	skimmerSail: 0xe9ab78, // …its ears with the sun through them, and what runs in them
	skimmerVein: 0xa85a3c,
	skimmerIvory: 0xf6e2bd,
	momoBack: 0x213e69,
	momoFin: 0x101a39,
	momoSpot: 0xfff0c9,
	momoBelly: 0xfff8e6,
	momoGum: 0xdb4063,
	momoTongue: 0xff8090,
	momoPalate: 0x812643,
}

// '#rrggbb' for canvas textures, CSS and anything that wants a string.
export function hex(role) {
	return `#${PALETTE[role].toString(16).padStart(6, '0')}`
}

// Roles that also exist as CSS custom properties on :root.
const CSS_ROLES = {
	page: '--page-bg',
	court: '--court-bg',
	courtLine: '--court-line',
	courtRim: '--court-rim',
	ink: '--ui-text',
	ammo: '--accent-bow',
	bowl: '--accent-bowl',
	perfect: '--accent-perfect',
	teamA: '--team-a',
	teamB: '--team-b',
}

export function applyCssVariables(
	root = typeof document === 'undefined' ? null : document.documentElement,
) {
	if (!root) return
	for (const [role, prop] of Object.entries(CSS_ROLES)) root.style.setProperty(prop, hex(role))
}
