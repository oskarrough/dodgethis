// The potter works from the same drawings for the full-sized buildings and the
// little ones on Altamesa. Only the full-sized ones have to bear a traveller.
export function kiln({ block, vault, dome }) {
	vault('oxide', 0, 0, 4.6, 2.65, 0, 3.65, 1.05, 1.52, { side: true, flare: 0.3 })
	dome('biscuit', 0, 0, 3.63, 1.3)
	block('oxide', 0.55, 1.85, 1, 0.9, 3.45, 5.85)
	block('biscuit', 0.55, 1.85, 1.2, 1.1, 5.74, 6.05, 0.07)
}

// Heltborg's three red piers on the rear walk.
export function piers({ vault }) {
	for (const x of [-3.35, 0, 3.35]) vault('oxide', x, 0, 3.36, 0.84, 0, 7.3, 1.24, 4.85)
}
