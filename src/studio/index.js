import * as THREE from 'three'
import { createCornerNav } from '../core/corner-nav.js'
import { FORWARD_LAYER, makeStyleMaterial } from '../core/stylepass.js'
import { glowMaterial } from '../core/marks.js'
import { createScrubber } from '../modes/campaign/replay/scrubber.js'
import altamesa from '../modes/moba/maps/altamesa/altamesa.js'
import { restyle } from '../modes/moba/restyle.js'
import '../modes/campaign/hud.css'
import { creatureStamp } from './faces.js'
import { studioNav } from '../../studio/nav.js'
import './actions.css'
import './studio.css'

// Studio: one creature at a time on a plinth, in the campaign's own light, with the
// Time machine's scrubber driving its real pose code. `/studio?unit=heron&action=strike`.

const FOV = 32
const clamp = THREE.MathUtils.clamp
const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

// Shapes one clip as the scrubber reads a recording: a flat speed line and its event marks.
function clipSource({ end, markers }) {
	return {
		start: 0,
		timelineMarkers: () => markers,
		nearestMarker(t, direction = 0) {
			if (direction < 0) return markers.findLast((m) => m.t < t - 1e-5) ?? null
			if (direction > 0) return markers.find((m) => m.t > t + 1e-5) ?? null
			let best = null
			for (const m of markers) if (!best || Math.abs(m.t - t) < Math.abs(best.t - t)) best = m
			return best
		},
		forEachSpeed(visit) {
			visit(0, 1)
			visit(end, 1)
		},
	}
}

export function studio(app, map) {
	app.modes.define('studio', {
		scheme: 'direct',
		start(run) {
			map.dispose()
			restyle()
			// The proof sheet: the court's light on the sitter, a clay plinth on the workshop's brown.
			app.setPalette({ ...altamesa.palette(), page: 0x1e1511, hole: 0x8f8070 })
			return startStudio(
				app,
				run,
				() => app.modes.start('home'),
				new URLSearchParams(location.search),
			)
		},
	})
}

function startStudio(app, run, back, params) {
	const signal = run.signal
	const canvas = document.querySelector('.app')
	signal.addEventListener('abort', () => app.setPalette({}), { once: true })
	// Studio is the proof sheet behind the finished game: the sky is left clear so a warm workshop
	// brown with a faint cutting-mat grid shows behind the sitter (studio.css, .studio-sheet).
	const clearSky = app.setStylePreset?.({ alpha: true })
	canvas.classList.add('studio-sheet')
	signal.addEventListener(
		'abort',
		() => {
			clearSky?.()
			canvas.classList.remove('studio-sheet')
		},
		{ once: true },
	)

	const el = document.createElement('div')
	el.className = 'jars-hud studio'
	el.innerHTML = `
		<div class="studio-side">
			<div class="studio-now">
				<div class="studio-head">
					<h1 class="studio-name"><button type="button" class="studio-pick" aria-expanded="false" aria-controls="studio-roster"></button></h1>
					<div class="studio-flip">
						<button type="button" class="studio-step" data-step="-1" aria-label="Previous creature"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></button>
						<button type="button" class="studio-step" data-step="1" aria-label="Next creature"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 5.5 16 12l-6.5 6.5"/></svg></button>
					</div>
				</div>
				<div class="studio-scenes" role="group" aria-label="Scene"></div>
				<div class="studio-takes" role="group" aria-label="Version" hidden></div>
				<div class="studio-actions" role="group" aria-label="Movement"></div>
				<input class="studio-link" type="text" readonly hidden aria-label="Link to this moment">
			</div>
			<aside class="studio-card studio-roster" id="studio-roster">
				<nav class="studio-list" aria-label="Creatures"></nav>
				<div class="studio-steps">
					<button type="button" class="studio-step" data-step="-1" aria-label="Previous creature" aria-keyshortcuts="ArrowUp">
						<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 14.5 12 8l6.5 6.5"/></svg>
					</button>
					<button type="button" class="studio-step" data-step="1" aria-label="Next creature" aria-keyshortcuts="ArrowDown">
						<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 9.5 12 16l6.5-6.5"/></svg>
					</button>
				</div>
			</aside>
		</div>
		<button type="button" class="studio-share" aria-label="Copy link to this moment" title="Copy link to this moment">
			<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>
		</button>`

	// Studio's sections, the same tabs every Studio page carries.
	const sectionsNav = studioNav('units', { fixed: true })
	el.prepend(sectionsNav)
	signal.addEventListener('abort', () => sectionsNav.dispose(), { once: true })
	document.body.append(el)
	signal.addEventListener('abort', () => el.remove(), { once: true })
	const nav = createCornerNav(el)
	nav.online.remove()
	nav.back.onclick = back
	const cardEl = el.querySelector('.studio-roster')
	const phone = matchMedia('(max-width: 600px)')
	const captionEl = el.querySelector('.studio-now')
	const nameEl = el.querySelector('.studio-pick')
	const scenesEl = el.querySelector('.studio-scenes')
	const actionsEl = el.querySelector('.studio-actions')
	const takesEl = el.querySelector('.studio-takes')
	const listEl = el.querySelector('.studio-list')
	const scrubber = createScrubber(el, signal, { loop: true, autoplay: true })
	const scrubRoot = el.querySelector('.jars-scrubber')

	// The plinth and its shadow, sized to each sitter.
	const stage = new THREE.Group()
	stage.name = 'studio'
	app.scene.add(stage)
	const holder = new THREE.Group()
	const plinthGeometry = new THREE.CylinderGeometry(1, 1.04, 0.16, 48).translate(0, -0.08, 0)
	const plinthMaterial = makeStyleMaterial('hole', { flat: true }) // unlit, so the warm court light can't lift it
	const plinth = new THREE.Mesh(plinthGeometry, plinthMaterial)
	const shadowGeometry = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2)
	const shadowMaterial = glowMaterial('#0b161c', 0.4)
	const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial)
	shadow.layers.set(FORWARD_LAYER)
	shadow.position.y = 0.01
	stage.add(plinth, shadow, holder)
	signal.addEventListener(
		'abort',
		() => {
			sitter?.dispose()
			stage.removeFromParent()
			for (const thing of [plinthGeometry, plinthMaterial, shadowGeometry, shadowMaterial])
				thing.dispose()
		},
		{ once: true },
	)

	// Orbit around the sitter: drag turns, wheel or pinch zooms, double click or R resets.
	// Zoom is relative to a home distance that fits the sitter into the screen the card leaves free.
	const view = { yaw: 0, pitch: 0.2, zoom: 1 }
	const home = { yaw: 0, pitch: 0.2, distance: 6 }
	const fit = { center: new THREE.Vector3(0, 1, 0), box: new THREE.Box3() }
	const shift = { x: 0, y: 0 } // the free area's centre, in screen heights from the middle
	const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
	const target = new THREE.Vector3()
	const eye = new THREE.Vector3()
	const right = new THREE.Vector3()
	const up = new THREE.Vector3()
	const pointers = new Map()
	let pinch = 0
	function resetView() {
		view.yaw = home.yaw
		view.pitch = home.pitch
		view.zoom = 1
	}
	function layout() {
		if (fit.box.isEmpty()) return
		const W = innerWidth,
			H = innerHeight
		const card = cardEl.getBoundingClientRect()
		const scrub = scrubRoot.hidden ? null : scrubRoot.getBoundingClientRect()
		const across = phone.matches
		captionEl.style.left = ''
		const caption = captionEl.getBoundingClientRect()
		// On a phone the caption sits up top, the roster folded away, and the sitter takes what is left.
		const top = across ? Math.max(card.bottom, caption.bottom) : 0
		const bottom = scrub ? scrub.top : H
		// Fit the clip's width and height, seen from the home angle, into the free area.
		const c = Math.cos(home.pitch)
		const dir = new THREE.Vector3(
			Math.sin(home.yaw) * c,
			Math.sin(home.pitch),
			Math.cos(home.yaw) * c,
		)
		const side = new THREE.Vector3(Math.cos(home.yaw), 0, -Math.sin(home.yaw))
		const lift = new THREE.Vector3().crossVectors(dir, side)
		const spans = [0, 0, 0]
		const corner = new THREE.Vector3()
		for (let i = 0; i < 8; i++) {
			const { min, max } = fit.box
			corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z)
			corner.sub(fit.center)
			spans[0] = Math.max(spans[0], Math.abs(corner.dot(side)))
			spans[1] = Math.max(spans[1], Math.abs(corner.dot(lift)))
			spans[2] = Math.max(spans[2], Math.abs(corner.dot(dir)))
		}
		const fill = 0.82 * tanHalf * 2
		const tall = Math.max(80, bottom - top) / H
		const fitFrom = (left) => {
			const wide = Math.max(80, W - left) / H
			home.distance =
				spans[2] + Math.max(0.8, (2 * spans[0]) / (fill * wide), (2 * spans[1]) / (fill * tall))
			shift.x = left / (2 * H)
		}
		shift.y = (top + bottom - H) / 2 / H
		if (across) return fitFrom(0)
		// Beside the roster the caption is lettered just left of the plinth's rim, worked out from the
		// home view, so it holds still while the camera turns. If the plinth leaves too little room,
		// the sitter moves right instead.
		const clear = card.right + 44 // past the roster's step tabs
		fitFrom(clear)
		const reach = Math.max(spans[0], plinth.scale.x)
		const rim = clear + (W - clear) / 2 - (reach / (home.distance * tanHalf)) * (H / 2)
		const from = Math.max(clear, rim - 28 - caption.width)
		captionEl.style.left = `${from - cardEl.parentElement.getBoundingClientRect().left}px`
		if (from + caption.width + 16 > rim) fitFrom(from + caption.width + 16)
	}
	window.addEventListener('resize', layout, { signal })
	canvas.addEventListener(
		'pointerdown',
		(e) => {
			if (e.button !== 0 && e.pointerType === 'mouse') return
			pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
			canvas.setPointerCapture(e.pointerId)
			el.classList.add('camera-dragging')
		},
		{ signal },
	)
	canvas.addEventListener(
		'pointermove',
		(e) => {
			const last = pointers.get(e.pointerId)
			if (!last) return
			if (pointers.size === 1) {
				view.yaw -= (e.clientX - last.x) * 0.008
				view.pitch = clamp(view.pitch + (e.clientY - last.y) * 0.006, -0.15, 1.4)
			}
			last.x = e.clientX
			last.y = e.clientY
			if (pointers.size === 2) {
				const [a, b] = [...pointers.values()]
				const span = Math.hypot(a.x - b.x, a.y - b.y)
				if (pinch) zoom(pinch / span)
				pinch = span
			}
		},
		{ signal },
	)
	const release = (e) => {
		pointers.delete(e.pointerId)
		pinch = 0
		if (!pointers.size) el.classList.remove('camera-dragging')
	}
	canvas.addEventListener('pointerup', release, { signal })
	canvas.addEventListener('pointercancel', release, { signal })
	canvas.addEventListener('dblclick', resetView, { signal })
	canvas.addEventListener(
		'wheel',
		(e) => {
			e.preventDefault()
			zoom(Math.exp(e.deltaY * 0.0012))
		},
		{ signal, passive: false },
	)
	function zoom(k) {
		view.zoom = clamp(view.zoom * k, 0.25, 3)
	}
	run.camera.frame(() => {
		// A sitter that runs about is followed, from wherever its clip has you standing.
		const seen = subject?.follow && sitter?.follow(now, action.id)
		const yaw = view.yaw + (seen?.yaw ?? 0)
		const pitch = clamp(view.pitch + (seen?.pitch ?? 0), -0.15, 1.4)
		const c = Math.cos(pitch)
		const distance = home.distance * view.zoom
		eye.set(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c)
		// Slide the look point so the sitter lands in the middle of the free area.
		right.set(Math.cos(yaw), 0, -Math.sin(yaw))
		up.crossVectors(eye, right)
		const perHeight = 2 * distance * tanHalf
		target
			.copy(seen?.center ?? fit.center)
			.addScaledVector(right, -shift.x * perHeight)
			.addScaledVector(up, shift.y * perHeight)
		eye.multiplyScalar(distance).add(target)
		return { eye, target, fov: FOV }
	})

	let subjects = []
	let groups = []
	let subject = null
	let action = null
	let sitter = null
	// Two versions of one movement (`takes` of a subject), switched on the same instant. A link with
	// no `take` opens the last, which is the one the game uses.
	let take = params.get('take')
	const takeOf = (s) => (s.takes?.find((k) => k.id === take) ?? s.takes?.at(-1))?.id
	const draw = (t, id) => sitter.draw(t, id, takeOf(subject))
	function choose(id) {
		take = id
		const url = new URL(location.href)
		url.searchParams.set('take', id)
		history.replaceState(history.state, '', url)
		paintTakes()
		draw(now, action.id)
	}
	function paintTakes() {
		const chosen = takeOf(subject)
		takesEl.hidden = !subject.takes
		takesEl.innerHTML = (subject.takes ?? [])
			.map(
				(k) =>
					`<button type="button" data-take="${k.id}" aria-pressed="${k.id === chosen}" aria-keyshortcuts="C" title="Switch versions (C)">${escapeHtml(k.name)}</button>`,
			)
			.join('')
	}
	function otherTake() {
		const i = subject.takes.findIndex((k) => k.id === takeOf(subject))
		choose(subject.takes[(i + 1) % subject.takes.length].id)
	}

	// A new sitter gets a plinth to its standing size and a three-quarter view from its front.
	function seatSitter() {
		draw(0, subject.actions[0].id)
		const size = new THREE.Box3().setFromObject(holder).getSize(new THREE.Vector3())
		const footprint = Math.max(0.7, Math.hypot(size.x, size.z) / 2)
		plinth.scale.set(footprint * 1.5, 1, footprint * 1.5)
		shadow.scale.setScalar(footprint * 0.75)
		home.yaw = (subject.facing ?? 0) + 0.55
		home.pitch = 0.22
		plinth.visible = shadow.visible = !subject.follow
		if (subject.follow) home.yaw = home.pitch = 0
	}
	// Fit the sitter once, so the caption and marks hold still while you scrub
	// or switch movements.
	function fitSubject() {
		const pose = new THREE.Box3()
		fit.box.makeEmpty()
		if (subject.follow) {
			// Room for the sitter alone. The camera brings its own middle.
			fit.box.setFromCenterAndSize(fit.center.set(0, 0, 0), subject.follow)
			return layout()
		}
		for (const clip of subject.frameActions ?? subject.actions) {
			for (let t = 0; t <= clip.end + 1e-6; t += 0.1) {
				draw(t, clip.id)
				fit.box.union(pose.setFromObject(holder))
			}
		}
		fit.box.getCenter(fit.center)
		layout()
	}

	function show(id, actionId, moment = null) {
		const next = subjects.find((s) => s.id === id) ?? subjects[0]
		const fresh = next !== subject
		if (fresh) {
			sitter?.dispose()
			holder.clear()
			subject = next
			sitter = subject.build(holder)
			seatSitter()
		}
		action = subject.actions.find((a) => a.id === actionId) ?? subject.actions[0]
		const at = moment?.t == null ? null : clamp(moment.t, 0, action.end)
		scrubber.close()
		scrubber.open(clipSource(action), at ?? 0, action.end, true, at == null)
		now = at ?? 0
		const url = new URL(location.href)
		url.searchParams.set('unit', subject.id)
		url.searchParams.set('action', action.id)
		if (!moment) {
			url.searchParams.delete('t')
			url.searchParams.delete('view')
		}
		history.replaceState(history.state, '', url)
		linkEl.hidden = true
		paint()
		// Fit a new sitter once the card and scrubber have taken their size; another clip keeps
		// the frame, your angle and zoom.
		if (fresh) fitSubject()
		if (fresh) resetView()
		if (moment?.view) {
			view.yaw = moment.view.yaw
			view.pitch = clamp(moment.view.pitch, -0.15, 1.4)
			view.zoom = clamp(moment.view.zoom, 0.25, 3)
		}
		draw(now, action.id)
	}

	// A creature has one place in the roster, however many scenes it sits for.
	const ownerOf = (s) => subjects.find((o) => o.id === s.of) ?? s

	let reserved = false
	// Hold the room the longest name and the fullest set of movements need, so nothing below jumps.
	function reserve() {
		nameEl.style.minHeight = actionsEl.style.minHeight = ''
		const keep = [nameEl.textContent, actionsEl.innerHTML]
		let nameH = 0,
			actionsH = 0
		for (const s of subjects) {
			nameEl.textContent = ownerOf(s).name
			actionsEl.innerHTML = actionButtons(s, null)
			nameH = Math.max(nameH, nameEl.offsetHeight)
			actionsH = Math.max(actionsH, actionsEl.offsetHeight)
		}
		nameEl.textContent = keep[0]
		actionsEl.innerHTML = keep[1]
		nameEl.style.minHeight = nameH + 'px'
		actionsEl.style.minHeight = actionsH + 'px'
	}
	addEventListener('resize', reserve, { signal })
	function actionButtons(s, current) {
		return s.actions
			.map(
				(a, i) =>
					`<button type="button" data-action="${a.id}" aria-pressed="${a === current}" aria-keyshortcuts="${i + 1}">${escapeHtml(a.name)}</button>`,
			)
			.join('')
	}

	function paint() {
		const owner = ownerOf(subject)
		nameEl.textContent = owner.name
		const scenes = subjects.filter((s) => ownerOf(s) === owner)
		scenesEl.hidden = scenes.length < 2
		scenesEl.innerHTML = scenes
			.map(
				(s) =>
					`<button type="button" data-scene="${s.id}" aria-pressed="${s === subject}">${escapeHtml(s.scene ?? 'Alone')}</button>`,
			)
			.join('')
		actionsEl.innerHTML = actionButtons(subject, action)
		paintTakes()
		if (!reserved) {
			reserved = true
			reserve()
		}
		for (const button of listEl.querySelectorAll('button')) {
			const on = button.dataset.subject === owner.id
			if (on) button.setAttribute('aria-current', 'true')
			else button.removeAttribute('aria-current')
		}
		if (!phone.matches) listEl.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' })
	}

	function step(dir) {
		const creatures = subjects.filter((s) => !s.of)
		const i = creatures.indexOf(ownerOf(subject))
		show(creatures[(i + dir + creatures.length) % creatures.length].id)
	}

	for (const button of el.querySelectorAll('[data-step]'))
		button.onclick = () => subject && step(Number(button.dataset.step))
	scenesEl.addEventListener(
		'click',
		(e) => {
			const id = e.target.closest('button')?.dataset.scene
			if (!id) return
			show(id)
			// The buttons are painted afresh, so hand the keyboard back to the one chosen.
			scenesEl.querySelector('[aria-pressed="true"]').focus()
		},
		{ signal },
	)
	actionsEl.addEventListener(
		'click',
		(e) => {
			const id = e.target.closest('button')?.dataset.action
			if (id) show(subject.id, id)
		},
		{ signal },
	)
	takesEl.addEventListener(
		'click',
		(e) => {
			const id = e.target.closest('button')?.dataset.take
			if (!id) return
			choose(id)
			takesEl.querySelector('[aria-pressed="true"]').focus()
		},
		{ signal },
	)
	listEl.addEventListener(
		'click',
		(e) => {
			const id = e.target.closest('button')?.dataset.subject
			if (!id) return
			show(id)
			pick(false)
		},
		{ signal },
	)
	// On a phone the roster waits folded away: the name opens it over the stage, the paper arrows
	// beside the name step through it, and choosing, Escape or a tap on the stage folds it again.
	function pick(open) {
		if (!phone.matches) open = false
		el.classList.toggle('picking', open)
		nameEl.setAttribute('aria-expanded', String(open))
		if (open) listEl.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' })
	}
	nameEl.onclick = () => pick(!el.classList.contains('picking'))
	phone.addEventListener('change', () => pick(false), { signal })
	canvas.addEventListener('pointerdown', () => pick(false), { signal })
	window.addEventListener(
		'keydown',
		(e) => {
			if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
			if (e.target?.closest?.('input, textarea, select, [contenteditable]')) return
			if (e.code === 'Escape') {
				if (el.classList.contains('picking')) pick(false)
				else if (!scrubber.cancelGesture()) back()
			} else if (!subject) return
			else if (e.code === 'ArrowUp' || e.code === 'PageUp') step(-1)
			else if (e.code === 'ArrowDown' || e.code === 'PageDown') step(1)
			else if (e.code === 'KeyR' && !e.repeat) resetView()
			else if (e.code === 'KeyC' && !e.repeat && subject.takes) otherTake()
			else if (/^Digit[1-9]$/.test(e.code)) {
				const next = subject.actions[Number(e.code.slice(5)) - 1]
				if (!next) return
				show(subject.id, next.id)
			} else return
			e.preventDefault()
		},
		{ signal },
	)

	let now = 0
	run.system('present', ({ dt }) => {
		if (!sitter) return
		now = scrubber.update(dt, false)
		draw(now, action.id)
		// Bring the view camera to this frame's eye, as the campaign does after its draw.
		app.camera.update(0)
	})

	function load() {
		el.setAttribute('aria-busy', 'true')
		nameEl.textContent = ''
		listEl.replaceChildren()
		import('./subjects.js').then(fill, () => {
			if (signal.aborted) return
			el.removeAttribute('aria-busy')
			nameEl.textContent = 'Studio did not open'
			const retry = document.createElement('button')
			retry.type = 'button'
			retry.className = 'studio-retry'
			retry.textContent = 'Try again'
			retry.onclick = load
			listEl.replaceChildren(retry)
			retry.focus()
		})
	}
	// The World's creatures carry the editor's little faces beside their names.
	function face(id) {
		const art = creatureStamp(id)
		return art
			? `<svg class="studio-face" viewBox="-1.25 -1.25 2.5 2.5" aria-hidden="true" stroke="currentColor" stroke-width=".1">${art}</svg>`
			: ''
	}
	function fill(roster) {
		if (signal.aborted) return
		;({ subjects, groups } = roster)
		listEl.innerHTML = groups
			.map(([group, title]) => {
				const items = subjects.filter((s) => s.group === group && !s.of)
				return `<h2>${title}</h2><ul>${items
					.map(
						(s) =>
							`<li><button type="button" data-subject="${s.id}">${face(s.id)}${escapeHtml(s.name)}</button></li>`,
					)
					.join('')}</ul>`
			})
			.join('')
		show(params.get('unit'), params.get('action'), shared(params))
		// Reveal the fitted creature and its controls together, never the empty plinth.
		requestAnimationFrame(() => el.removeAttribute('aria-busy'))
	}

	// A shared link names a moment and a view; anything unreadable falls back to a plain open.
	function shared(source) {
		const t = source.get('t')?.trim() ? Number(source.get('t')) : NaN
		const parts = source.get('view')?.split(',') ?? []
		const [yaw, pitch, zoom] = parts.map(Number)
		const view =
			parts.length === 3 && parts.every((n) => n.trim() && Number.isFinite(Number(n)))
				? { yaw, pitch, zoom }
				: null
		return { t: Number.isFinite(t) ? t : null, view }
	}

	const shareBtn = el.querySelector('.studio-share')
	const linkEl = el.querySelector('.studio-link')
	let shareTimer = 0
	signal.addEventListener('abort', () => clearTimeout(shareTimer), { once: true })
	function shareUrl() {
		const url = new URL(location.href)
		url.searchParams.set('unit', subject.id)
		url.searchParams.set('action', action.id)
		if (subject.takes) url.searchParams.set('take', takeOf(subject))
		// Keep the exact side of contact, even when the blow falls between milliseconds.
		url.searchParams.set('t', String(now))
		url.searchParams.set(
			'view',
			[view.yaw % (Math.PI * 2), view.pitch, view.zoom].map((n) => n.toFixed(3)).join(','),
		)
		return url.href.replaceAll('%2C', ',')
	}
	shareBtn.onclick = () => {
		if (!subject) return
		const href = shareUrl()
		linkEl.hidden = true
		const done = (ok) => {
			shareBtn.classList.toggle('copied', ok)
			clearTimeout(shareTimer)
			if (ok) shareTimer = setTimeout(() => shareBtn.classList.remove('copied'), 1400)
			else {
				// Without the clipboard, hand over the link selected, ready to copy by hand.
				linkEl.value = href
				linkEl.hidden = false
				linkEl.focus()
				linkEl.select()
			}
		}
		const clipboard = navigator.clipboard?.writeText?.(href)
		if (clipboard)
			clipboard.then(
				() => done(true),
				() => done(false),
			)
		else done(false)
	}
	linkEl.addEventListener('blur', () => (linkEl.hidden = true), { signal })
	load()

	run.debug.expose({
		screen: 'studio',
		studio: {
			get creature() {
				return subject?.id ?? null
			},
			get action() {
				return action?.id ?? null
			},
			creatures: () => subjects.map((s) => s.id),
			show: (id, actionId) => show(id, actionId),
		},
	})

	return {
		snapshot: () => ({
			screen: 'studio',
			creature: subject?.id ?? null,
			action: action?.id ?? null,
		}),
		apply: () => false,
		validFact: () => false,
	}
}
