const duration = 3100

export function homeIntro(home, run, reduced, autoplay, center) {
	const { signal } = run
	const credit = document.createElement('p')
	credit.className = 'front-credit'
	credit.innerHTML = '<span>A game by Heltborg Studios</span>'
	credit.style.setProperty('--intro-duration', `${duration}ms`)
	let animations, daybreak
	let paused = false
	function start() {
		center()
		home.querySelector('.front-heading').after(credit)
		home.classList.add('front-intro')
		// Keep the short animations too, even once the two k's have settled.
		animations = home
			.getAnimations({ subtree: true })
			.filter((a) => a.animationName?.startsWith('front-'))
		daybreak = credit.getAnimations()[0]
	}
	function skip() {
		if (paused) return
		credit.remove()
		home.classList.remove('front-intro')
	}
	credit.onanimationend = (event) => {
		if (event.target === credit && daybreak.playState === 'finished') skip()
	}
	// Cancel the tap itself, or its delayed click can start the game underneath.
	credit.addEventListener(
		'touchstart',
		(event) => {
			event.preventDefault()
			skip()
		},
		{ passive: false },
	)
	credit.onpointerdown = (event) => {
		event.preventDefault()
		if (event.pointerType !== 'touch') skip()
	}
	if (autoplay && !reduced.matches) start()

	const row = document.createElement('label')
	row.className = 'front-scrub'
	row.innerHTML = 'Intro <input type="range" min="0" step="1"><output></output>'
	const range = row.querySelector('input')
	const output = row.querySelector('output')
	range.max = duration
	function display() {
		range.value = credit.isConnected ? Math.round(daybreak.currentTime) : duration
		output.value = `${range.value} ms`
	}
	display()
	range.oninput = () => {
		if (!credit.isConnected) start()
		paused = true
		for (const a of animations) {
			a.pause()
			a.currentTime = range.valueAsNumber
		}
		output.value = `${range.value} ms`
	}
	run.debug.panel.addControl(row, signal)
	function resume() {
		if (!paused) return
		paused = false
		const time = range.valueAsNumber
		if (time >= duration) return skip()
		// play() rewinds finished effects. Only restart those with time left.
		for (const a of animations) if (time < a.effect.getComputedTiming().endTime) a.play()
	}
	run.system('present', () => {
		if (row.parentElement?.hidden) resume()
		else if (!paused && (credit.isConnected || range.valueAsNumber !== duration)) display()
	})
	reduced.addEventListener(
		'change',
		() => {
			if (reduced.matches) {
				resume()
				skip()
			}
		},
		{ signal },
	)
	return {
		get playing() {
			return credit.isConnected
		},
		skip,
	}
}
