import { statusBar } from './statuses.js'
import './hud.css'
import { setKeyCap } from '../../core/keycap.js'
import { heroDefinition } from './heroes.js'
import { tune } from './tune.js'
import { createMinimap } from './minimap.js'
import { el } from '../../core/dom.js'
import { createCastBar } from './cast-bar.js'
import { queueAction } from '../../core/input.js'
import { createTalentsView } from './talents-view.js'
import {
	abilityCard,
	clock,
	clockCard,
	createTooltip,
	heroCard,
	heroTrait,
	killsCard,
	traitCard,
	levelCard,
	levelProgress,
	objectiveCard,
} from './tooltip.js'
import { controls } from '../../core/controls.js'
import { attackKey, presetKeys } from '../../core/intents.js'
import { STEP } from '../../core/app.js'
import mechanicViews from './mechanics/all-mechanic-views.js'

// The match HUD: top bar, portrait, ability slots and their tooltips. World units get no card in a
// match.
// Every DOM write goes through `put`, which skips unchanged values.

const SLOTS = ['slot1', 'slot2', 'slot3']
const PAD_KEYS = ['RB', 'RT', 'LB']
// The ability bar's key labels, shared with the lobby's lesson so a key looks the same in both.
export const keysFor = (device) => (device === 'gamepad' ? PAD_KEYS : presetKeys(controls.preset))

const svg = (body) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`
export const ICONS = {
	wave: svg(
		'<path class="ink-line" d="M14 40 L14 8"/><path class="tone" d="M15 9 L36 14 L15 21 Z"/><circle class="cream" cx="28" cy="34" r="6"/><circle class="cream" cx="38" cy="36" r="5"/>',
	),
	tower: svg(
		'<path class="stone" d="M16 44 L18 22 L30 22 L32 44 Z"/><path class="tone" d="M14 22 L24 6 L34 22 Z"/>',
	),
	fort: svg(
		'<path class="stone" d="M12 44 L14 20 L34 20 L36 44 Z"/><path class="tone" d="M12 20 L36 20 L36 12 L12 12 Z"/>',
	),
	gatehouse: svg(
		'<path class="stone" d="M6 40 L6 24 L42 24 L42 40 Z"/><path class="tone" d="M6 24 L6 18 L42 18 L42 24 Z"/>',
	),
	laser: svg(
		'<path class="stone" d="M8 42 L8 10 L16 10 L16 42 Z M32 42 L32 10 L40 10 L40 42 Z"/><path class="tone" d="M16 20 L32 20 L32 28 L16 28 Z"/>',
	),
	core: svg(
		'<path class="stone" d="M10 44 L13 36 L35 36 L38 44 Z"/><path class="tone" d="M24 3 L36 19 L24 35 L12 19 Z"/><path class="ink-line" d="M12 19 L36 19 M24 3 L24 35"/>',
	),
	momentum: svg('<path class="gold" d="M8 30 L22 6 L20 22 L40 18 L24 42 L26 28 Z"/>'),
	pocket: svg(
		'<path class="cream" d="M10 14 L38 14 L36 38 Q24 44 12 38 Z"/><circle class="gold" cx="24" cy="24" r="6"/>',
	),
	'out-throw': svg(
		'<path class="tone" d="M10 6 H38 V42 H10 Z"/><circle class="cream" cx="24" cy="24" r="8"/>',
	),
	// Default faces, by silhouette
	circle: svg('<circle class="tone" cx="24" cy="24" r="15"/>'),
	square: svg('<rect class="tone" x="10" y="10" width="28" height="28" rx="5"/>'),
	triangle: svg('<path class="tone" d="M24 8 L42 40 L6 40 Z"/>'),
	bar: svg('<rect class="tone" x="8" y="18" width="32" height="14" rx="5"/>'),
	empty: svg('<path class="ink-line" d="M16 24 L32 24" opacity="0.4"/>'),
	attack: svg(
		'<path class="tone" d="M34 6 L42 6 L42 14 L18 38 L10 30 Z"/><path class="ink-line" d="M8 40 L16 32 M12 36 L6 42"/>',
	),
	recall: svg(
		'<path class="tone" d="M24 5 Q35 24 24 43 Q13 24 24 5 Z"/><path class="ink-line" d="M24 12 Q29 24 24 36 Q19 24 24 12 Z"/>',
	),
}

// Countdown ring fraction for a timer that resets to `total`, quantised so the ring only rewrites when it moves.
const ring = (left, total) =>
	total > 0 ? Math.round(Math.max(0, Math.min(1, left / total)) * 200) / 200 : 0

// The HUD's view of a running match for the local hero, `blend` ticks past the last step.
export function matchFrame(sim, hero, blend, step) {
	const until = (tick) => (tick - sim.tick - blend) * step
	const outOfPlay = hero.definition.outOfPlay?.({ hero, sim, alpha: blend })
	return {
		...(outOfPlay && { definition: { ...hero.definition, abilities: outOfPlay.abilities } }),
		hero,
		sim,
		step,
		blend,
		cooldowns:
			outOfPlay?.cooldowns ?? hero.cd.slice(0, 3).map((cd) => Math.max(0, cd - blend) * step),
		elapsed: sim.tick * step,
		teams: sim.lane?.teams,
		carryingBall: sim.ball?.carrying(hero) ?? false,
		nextWave: sim.lane ? until(sim.lane.nextWave) : undefined,
		localTeam: hero.team,
		hp: hero.hp,
		maxHp: hero.maxHp,
		respawn: !hero.dead
			? null
			: Number.isFinite(hero.respawnTick)
				? Math.max(0, until(hero.respawnTick))
				: Infinity,
	}
}

export function createHud({ lobby = false, layout, mechanics, onMinimap } = {}) {
	const minimap = lobby ? null : createMinimap(ICONS, layout, mechanics, onMinimap)
	// Unchanged values never touch the DOM. Keyed per node, then per field.
	const touchScreen = globalThis.matchMedia?.('(any-hover: none)').matches ?? false
	const shown = new WeakMap()
	function put(node, field, value, write) {
		let fields = shown.get(node)
		if (!fields) shown.set(node, (fields = new Map()))
		if (fields.get(field) === value) return
		fields.set(field, value)
		write(value)
	}
	const text = (node, value) => put(node, 'text', value, (v) => (node.textContent = v))
	const keycap = (node, value) => put(node, 'key', value, (v) => setKeyCap(node, v))
	const prop = (node, name, value) => put(node, name, value, (v) => node.style.setProperty(name, v))
	const flag = (node, name, on) =>
		put(node, `.${name}`, on, (v) => (v ? node.classList.add(name) : node.classList.remove(name)))
	const data = (node, name, value) => put(node, `@${name}`, value, (v) => (node.dataset[name] = v))

	// Hover, long-press and focus targets. A hovered card takes the pointer, so its keywords can be
	// read: leaving the source starts a short grace, and the card stays while the pointer is on it.
	let hover = null
	let press = null
	// Touch: a long press pins its card until the next tap outside it, so its keywords can be tapped.
	let pinned = null
	const sourceOf = new Map()
	// One rect around one node or several (the top bar and the objective line under it).
	const rectOf = (nodes) => {
		const rects = [nodes]
			.flat()
			.map((node) => node.getBoundingClientRect?.())
			.filter((r) => r && (r.width || r.height))
		if (!rects.length) return { left: 0, top: 0, right: 0, bottom: 0 }
		return {
			left: Math.min(...rects.map((r) => r.left)),
			top: Math.min(...rects.map((r) => r.top)),
			right: Math.max(...rects.map((r) => r.right)),
			bottom: Math.max(...rects.map((r) => r.bottom)),
		}
	}
	// A card centres on its source and clears the whole readout above or below it.
	const anchorOf = (source) => {
		const node = rectOf(source.node)
		const around = rectOf(source.around)
		return { left: node.left, right: node.right, top: around.top, bottom: around.bottom }
	}
	// `around` is what the card must not cover: the node itself, or the whole readout it sits in.
	const hot = (node, source, around = node) => {
		sourceOf.set(node, source)
		source.around = around
		node.classList.add('hot')
		node.setAttribute('aria-describedby', 'moba-tip')
		const anchor = () => anchorOf(source)
		node.addEventListener('pointerenter', (e) => {
			if (e.pointerType === 'mouse' && !lobby && !touchScreen) hover = { source, anchor: anchor() }
		})
		node.addEventListener('pointermove', (e) => {
			if ((lobby || touchScreen) && e.pointerType === 'mouse' && (e.movementX || e.movementY))
				hover = { source, anchor: anchor() }
		})
		source.node = node
		node.addEventListener('pointerleave', () => {
			if (hover?.source === source) hover.grace = tune.hud.tipGrace
		})
		node.addEventListener('pointerdown', (e) => {
			if (e.button === 0) e.preventDefault?.() // keep focus on the game, never on a HUD button
			if (e.pointerType !== 'mouse') press = { source, anchor: anchor(), held: 0 }
		})
		for (const type of ['pointerup', 'pointercancel'])
			node.addEventListener(type, () => {
				if (press?.source !== source) return
				if (type === 'pointerup' && press.held >= tune.hud.longPress) pinned = press
				press = null
			})
		node.addEventListener('contextmenu', (e) => e.preventDefault?.())
		return node
	}

	// One strip of paper: who's alive on each side, the takedown score, the clock and each mechanic's timer.
	// The next wave lives in the clock's card. Every number has a reserved width, so the strip never resizes.
	const top = el('div', 'moba-score moba-top')
	top.setAttribute('role', 'group')
	top.setAttribute('aria-label', 'Match status')
	// Cards from the top bar open below the bar and its objective together.
	const objective = el('span', 'moba-objective', top)
	const topBar = [top, objective]
	// A mechanic's view may say how its match is won instead (`goal`: line, card).
	const goal = (mechanics ?? []).map(({ id }) => mechanicViews[id]?.goal).find(Boolean)
	hot(objective, { kind: 'objective' }, topBar)
	if (!goal?.marks) objective.textContent = goal?.line ?? 'Destroy the enemy core to win'
	// A goal with `marks` is drawn: a small mark per target, struck through when it falls.
	const marks = new Map()
	function drawMarks(list) {
		for (const m of list) {
			let mark = marks.get(m.id)
			if (!mark) {
				mark = el('i', 'moba-mark', objective, m.icon)
				const lock = el('i', 'moba-mark-lock', mark, goal.lock ?? '')
				const strike = el('i', 'moba-mark-strike', mark)
				marks.set(m.id, mark)
				mark.parts = { lock, strike }
			}
			data(mark, 'state', m.state)
			data(mark, 'last', String(!!m.last))
			put(mark, 'label', m.name, (v) => mark.setAttribute('aria-label', v))
		}
		const says = list.map((m) => `${m.name}${m.state === 'down' ? ' fallen' : ''}`).join(', ')
		put(objective, 'says', says, (v) => objective.setAttribute('aria-label', v))
	}
	const summary = el('span', 'moba-sr', top)
	const sides = {}
	const side = (which) => {
		const node = el('div', `moba-side ${which}`, top)
		const dots = hot(el('div', 'moba-dots', node), { kind: 'level', which }, topBar)
		const kills = hot(el('b', 'moba-kills', node), { kind: 'kills', which }, topBar)
		sides[which] = { node, dots, kills }
	}
	side('mine')
	const clockNode = hot(el('div', 'moba-clock', top), { kind: 'clock' }, topBar)
	const clockText = el('b', '', clockNode)
	// A mechanic's view may bring a countdown (`timer`: icon, read, card), shown beside the clock.
	const timers = (mechanics ?? []).flatMap(({ id }) => {
		const timer = mechanicViews[id]?.timer
		if (!timer) return []
		const node = hot(el('div', `moba-timer ${id}`, clockNode), { kind: 'timer', id }, topBar)
		const face = el('i', 'moba-ring', node, timer.icon)
		const seconds = el('b', '', node)
		return [{ id, timer, node, face, seconds, reading: null }]
	})
	side('theirs')

	const root = el('div', 'moba-hud')
	const bar = el('div', 'moba-bar', root)
	const castBar = createCastBar(root)
	root.prepend(castBar.node)
	const unitFrame = el('div', 'moba-hud moba-unit')
	const portrait = el('div', 'moba-portrait', unitFrame)
	// The hero's mark printed straight on the paper, level on its corner. Only the mark opens the hero
	// card; the whole frame sits too close to play to tip on every pass.
	const avatar = hot(el('div', 'moba-avatar', portrait), { kind: 'portrait' }, unitFrame)
	const face = el('span', '', avatar)
	const heroLevel = el('b', 'moba-lv', avatar)
	const respawnNode = el('b', 'moba-respawn', avatar)
	const vitals = el('div', 'moba-vitals', portrait)
	const nameRow = el('div', 'moba-name', vitals)
	const heroName = el('span', '', nameRow)
	const trait = hot(el('span', 'moba-trait', nameRow), { kind: 'trait' }, unitFrame)
	const traitIcon = el('span', '', trait)
	const traitText = el('span', '', trait)
	const health = el('div', 'moba-health moba-meter', vitals)
	health.setAttribute('role', 'status')
	const healthText = el('span', '', health)
	const xpBar = el('div', 'moba-xp moba-meter', vitals)
	const xpText = el('span', '', xpBar)
	// Party frames: a smaller scrap of the same paper for each teammate, stacked under yours.
	const party = el('div', 'moba-party', unitFrame)
	const mates = []
	// The talent chip hangs under the last frame, however many teammates there are.
	const frameSize = globalThis.ResizeObserver
		? new ResizeObserver(() =>
				document.documentElement.style.setProperty(
					'--unit-frame-bottom',
					`${Math.round(unitFrame.getBoundingClientRect().bottom)}px`,
				),
			)
		: null
	frameSize?.observe(unitFrame)
	const slotRow = el('div', 'moba-slots', bar)
	slotRow.dataset.quiet = '' // a slot casts; the ability is its sound
	const slots = SLOTS.map((action, index) => {
		const slot = hot(el('button', 'moba-slot', slotRow), { kind: 'slot', index })
		slot.type = 'button'
		slot.tabIndex = -1
		const icon = el('span', 'icon', slot)
		el('span', 'sweep', slot)
		const key = el('span', 'key-cap', slot)
		const left = el('span', 'left', slot)
		return { action, slot, icon, key, left, deniedFor: 0, fraction: -1 }
	})
	// Attack: a small chip with the key that fires the basic attack, set like Recall beside it.
	const attack = el('div', 'moba-slot moba-recall moba-attack', slotRow)
	attack.setAttribute('aria-label', 'Attack')
	el('span', 'icon', attack).innerHTML = ICONS.attack
	const attackKeyNode = el('span', 'key-cap', attack)
	// Recall (B): a smaller chip after the kit. Its sweep is the cooldown, or the tear's progress while recalling.
	const recall = el('div', 'moba-slot moba-recall', slotRow)
	recall.setAttribute('aria-label', 'Recall')
	el('span', 'icon', recall).innerHTML = ICONS.recall
	el('span', 'sweep', recall)
	const recallKey = el('span', 'key-cap', recall)
	const recallLeft = el('span', 'left', recall)
	let recallDenied = 0
	// The feed: a drum mid-right printed with the game log's calls. A new line turns the drum, so the newest sits
	// sharp at the front and older ones roll up and away; each line keeps its own clock.
	const feed = el('div', 'moba-feed')
	feed.setAttribute('aria-live', 'polite')
	// The lobby is for walking and picking; the hero frame only earns its corner in a match.
	document.body.append(top, root, ...(lobby ? [] : [unitFrame]), feed)
	const bossBar = createCastBar(document.body, { kind: 'boss', min: 0 })
	// The talent tree, in a dungeon run (talents.js); it stays hidden wherever a hero has no picks.
	const talents = lobby
		? null
		: createTalentsView(document.body, (column) => queueAction(`talent${column + 1}`))
	const tip = createTooltip(document.body)
	// A tap outside a pinned card lets it go.
	const onDown = (e) => {
		if (pinned && !tip.element.contains(e.target) && e.target !== pinned.source.node) pinned = null
	}
	globalThis.window?.addEventListener('pointerdown', onDown, { capture: true, passive: true })
	const lines = []
	// A line leaving the drum fades where it is, or rolls one more step over the top when pushed off.
	function drop(line, age) {
		if (age != null) line.node.style.setProperty('--age', age)
		line.node.classList.add('gone')
		setTimeout(() => line.node.remove(), 400)
	}
	let lastSwap = null

	// Lane totals come from the host ledger; training falls back to visible death edges.
	const kills = { A: 0, B: 0 }
	const wasDead = new Map()
	function cardFor(source, frame) {
		const { hero, sim, teams, localTeam, elapsed, nextWave } = frame
		const enemy = localTeam === 'A' ? 'B' : 'A'
		const team = (which) => (which === 'mine' ? localTeam : enemy)
		switch (source.kind) {
			case 'slot': {
				const ability = frame.definition.abilities[SLOTS[source.index]]
				return abilityCard(ability, {
					level: hero?.level ?? 1,
					key: keysFor(frame.device)[source.index],
				})
			}
			case 'portrait':
				return hero ? heroCard(hero, { localTeam, localId: hero.id, lobby: frame.lobby }) : null
			case 'trait':
				return traitCard(frame.heroId)
			case 'level':
				return teams
					? levelCard(teams[team(source.which)], { mine: source.which === 'mine' })
					: null
			case 'kills':
				return killsCard({ mine: source.which === 'mine' })
			case 'clock':
				return clockCard({
					elapsed,
					nextWave,
					layout,
					reinforcements: sim?.lane?.reinforcements,
					team: localTeam,
				})
			case 'timer': {
				const t = timers.find((t) => t.id === source.id)
				return t ? t.timer.card(t.reading, { device: frame.device }) : null
			}
			case 'objective':
				return goal?.card(sim) ?? objectiveCard()
		}
		return null
	}

	function updateTip(dt, frame) {
		if (frame.device === 'touch' || hover?.source.node?.closest?.('[hidden]')) hover = null
		if (press?.source.node?.closest?.('[hidden]')) press = null
		if (pinned?.source.node?.closest?.('[hidden]')) pinned = null
		// The grace runs while the pointer crosses from the source to its card, and pauses on the card.
		if (hover?.grace !== undefined && !tip.held && (hover.grace -= dt) <= 0) hover = null
		if (press) press.held += dt

		let source = null
		let anchor = null
		let live = false
		if (press && press.held >= tune.hud.longPress) ({ source, anchor } = press)
		else if (pinned) ({ source, anchor } = pinned)
		else if (hover) ({ source, anchor } = hover)
		if (pinned || hover) live = true
		const card = source && cardFor(source, frame)
		if (card) tip.show(card, anchor, { live })
		else tip.hide()
	}

	return {
		feed(message, seconds = tune.hud.feedLife) {
			const node = el('p', '', feed)
			node.textContent = message
			node.style.setProperty('--age', -1)
			node.getBoundingClientRect() // enter from below the front, so the turn animates
			lines.push({ node, left: seconds })
			while (lines.length > tune.hud.feedLines) drop(lines.shift(), tune.hud.feedLines)
			lines.forEach((line, i) => line.node.style.setProperty('--age', lines.length - 1 - i))
		},
		// A press on cooldown outside the buffer: the icon flashes for 60 ms.
		deny(action) {
			if (action === 'recall') {
				recallDenied = 0.06
				recall.classList.add('denied')
				return
			}
			const s = slots[SLOTS.indexOf(action)]
			if (!s) return
			s.deniedFor = 0.06
			s.slot.classList.add('denied')
		},
		get tooltip() {
			return tip
		},
		get kills() {
			return { ...kills }
		},
		// The cast bars read the cancel as a fact, since the cast is already gone by the next frame.
		castCancelled(fact) {
			castBar.cancelled(fact)
			bossBar.cancelled(fact)
		},
		update(dt, frame) {
			minimap?.update(frame)
			const casting = {
				units: frame.sim?.heroes ?? [],
				step: frame.step ?? 1 / 60,
				blend: frame.blend,
			}
			castBar.update(dt, { ...casting, unit: frame.hero })
			bossBar.update(dt, { ...casting, unit: frame.sim?.dungeon?.bossUnit() })
			talents?.update({ hero: frame.hero, pad: frame.pad, device: frame.device })
			const {
				cooldowns,
				device = 'keyboard',
				hp,
				maxHp,
				respawn,
				elapsed = 0,
				teams,
				nextWave,
				carryingBall,
				localTeam = 'A',
				hero,
				sim,
			} = frame
			if (hero?.swapFact && hero.swapFact !== lastSwap) {
				lastSwap = hero.swapFact
				// Labels/icons read the new definition below; old denial and ready pulses do not transfer.
				for (const s of slots) {
					s.deniedFor = 0
					s.fraction = -1
					s.slot.classList.remove('denied', 'ready')
				}
				tip.hide()
			}
			const enemy = localTeam === 'A' ? 'B' : 'A'
			if (sim?.matchStats) {
				kills.A = kills.B = 0
				for (const row of Object.values(sim.matchStats))
					kills[row.team === 'A' ? 'B' : 'A'] += row.deaths
			} else if (sim)
				for (const h of sim.heroes) {
					if (h.dead && wasDead.get(h.id) === false) kills[h.team === 'A' ? 'B' : 'A']++
					wasDead.set(h.id, !!h.dead)
				}

			// Practice has no lane status; the portrait, kit and tooltips stay real.
			put(top, 'hidden', !teams, (hidden) => (top.hidden = hidden))
			for (const node of [heroLevel, xpBar])
				put(node, 'hidden', !teams && !frame.lobby, (hidden) => {
					node.hidden = hidden
					node.style.display = hidden ? 'none' : ''
				})
			if (teams) {
				for (const [which, team] of [
					['mine', localTeam],
					['theirs', enemy],
				]) {
					const s = sides[which]
					const heroes = sim?.heroes?.filter((h) => h.team === team) ?? []
					data(s.node, 'team', team)
					while (s.dots.children.length < heroes.length) {
						const chip = el('i', '', s.dots)
						el('span', 'moba-mate-face', chip)
						el('b', 'moba-mate-wait', chip)
						if (which === 'mine') el('span', 'moba-mate-hp', chip)
					}
					while (s.dots.children.length > heroes.length) s.dots.lastChild.remove()
					// A face per hero; your side also shows health. Enemy health stays a thing you have to look at.
					heroes.forEach((h, i) => {
						const chip = s.dots.children[i]
						const [face, wait, hp] = chip.children
						const definition = h.definition ?? {}
						put(face, 'icon', h.heroId, (id) => {
							face.innerHTML =
								definition.icon ?? ICONS[id] ?? ICONS[definition.silhouette] ?? ICONS.circle
						})
						flag(chip, 'down', !!h.dead)
						flag(chip, 'you', h === hero)
						const left =
							h.dead && Number.isFinite(h.respawnTick)
								? Math.ceil((h.respawnTick - sim.tick) * (frame.step ?? 1 / 60))
								: null
						text(wait, left > 0 ? String(left) : '')
						if (hp) prop(hp, '--f', String(h.dead ? 0 : ring(h.hp, h.maxHp)))
					})
					text(s.kills, String(kills[team]))
				}
				text(clockText, clock(elapsed))
				for (const t of timers) {
					t.reading =
						sim && hero
							? t.timer.read(sim, hero, frame.blend ?? 0, frame.step ?? STEP, layout)
							: null
					const r = t.reading
					data(t.node, 'state', r?.state ?? 'off')
					text(t.seconds, r?.seconds ?? '')
					prop(t.face, '--f', String(!r ? 0 : r.full ? 1 : ring(r.left, r.total)))
					flag(t.node, 'warn', !!r?.warn)
				}
				if (goal?.marks) drawMarks(goal.marks(sim))
				const alive = (t) => sim?.heroes?.filter((h) => h.team === t && !h.dead).length ?? 0
				// One plain sentence for screen readers and scripts; only rewritten when a whole second ticks.
				text(
					summary,
					`Your team ${alive(localTeam)} up, ${kills[localTeam]} kills · ${clock(elapsed)} · Enemy ${alive(enemy)} up, ${kills[enemy]} kills · wave ${Math.ceil(Math.max(0, nextWave ?? 0))}s${timers.map((t) => (t.reading ? ` · ${t.reading.says}` : '')).join('')}`,
				)
			}
			for (let i = lines.length - 1; i >= 0; i--)
				if ((lines[i].left -= dt) <= 0) drop(lines.splice(i, 1)[0])

			const level = hero?.level ?? teams?.[localTeam].level ?? 1
			data(root, 'team', localTeam)
			data(unitFrame, 'team', localTeam)
			data(top, 'local', localTeam)
			const definition = frame.definition ?? hero?.definition ?? heroDefinition()
			const heroId = hero?.heroId ?? definition.id
			text(heroName, definition.name ?? heroId.replace(/^./, (c) => c.toUpperCase()))
			put(
				face,
				'icon',
				heroId,
				(id) =>
					(face.innerHTML =
						definition.icon ?? ICONS[id] ?? ICONS[definition.silhouette] ?? ICONS.empty),
			)
			text(heroLevel, String(level))
			const heroicTrait = heroTrait(heroId)
			flag(trait, 'none', !heroicTrait)
			put(
				traitIcon,
				'icon',
				heroicTrait?.icon ?? '',
				(id) => (traitIcon.innerHTML = ICONS[id] ?? ''),
			)
			text(traitText, heroicTrait?.chip ?? '')
			const timed = Number.isFinite(respawn)
			flag(portrait, 'dead', respawn != null)
			text(respawnNode, timed ? String(Math.ceil(respawn)) : '')
			const shield = statusBar(hero, 'shield')
			const pending = statusBar(hero, 'pending')
			const shieldHp = shield.amount
			const staggerHp = pending.amount
			prop(health, '--f', String(respawn != null ? 0 : ring(hp, maxHp)))
			prop(health, '--tick', `${((tune.hud.hpTick / Math.max(1, maxHp)) * 100).toFixed(3)}%`)
			text(
				healthText,
				respawn == null
					? `${Math.min(Math.ceil(hp), Math.round(maxHp))} / ${Math.round(maxHp)}${shieldHp > 0 ? ` + ${Math.ceil(shieldHp)} ${shield.label.toLowerCase()}` : ''}${staggerHp > 0 ? ` · ${Math.ceil(staggerHp)} ${pending.label.toLowerCase()}` : ''}`
					: timed
						? `Respawn in ${Math.ceil(respawn)} s`
						: 'Down',
			)
			const team = sim?.heroes?.filter((h) => h.team === localTeam && h !== hero) ?? []
			while (mates.length < team.length) {
				const node = el('div', 'moba-portrait moba-mate', party)
				const mark = el('div', 'moba-avatar', node)
				const vitals = el('div', 'moba-vitals', node)
				mates.push({
					node,
					face: el('span', '', mark),
					wait: el('b', 'moba-respawn', mark),
					name: el('div', 'moba-name', vitals),
					hp: el('div', 'moba-health moba-meter', vitals),
				})
			}
			while (mates.length > team.length) mates.pop().node.remove()
			team.forEach((h, i) => {
				const m = mates[i]
				const definition = h.definition ?? heroDefinition(h.heroId)
				put(m.face, 'icon', h.heroId, (id) => {
					m.face.innerHTML =
						definition.icon ?? ICONS[id] ?? ICONS[definition.silhouette] ?? ICONS.circle
				})
				text(m.name, definition.name ?? h.heroId)
				const left =
					h.dead && Number.isFinite(h.respawnTick)
						? Math.ceil((h.respawnTick - sim.tick) * (frame.step ?? 1 / 60))
						: null
				flag(m.node, 'dead', !!h.dead)
				text(m.wait, left > 0 ? String(left) : '')
				prop(m.hp, '--f', String(h.dead ? 0 : ring(h.hp, h.maxHp)))
				prop(m.hp, '--tick', `${((tune.hud.hpTick / Math.max(1, h.maxHp)) * 100).toFixed(3)}%`)
			})
			if (teams) {
				const progress = levelProgress(teams[localTeam].xp)
				prop(xpBar, '--f', String(progress.need ? ring(progress.into, progress.need) : 1))
				text(
					xpText,
					progress.need
						? `Lv ${teams[localTeam].level} · ${Math.round(progress.into)} / ${Math.round(progress.need)} XP`
						: `Lv ${teams[localTeam].level} · max`,
				)
			}

			const keys = keysFor(device)
			for (const [i, s] of slots.entries()) {
				const ability = definition.abilities[s.action]
				const total = ability?.stats.cooldown ?? 0
				const cooldown = cooldowns?.[i] ?? 0
				if (s.deniedFor > 0 && (s.deniedFor -= dt) <= 0) s.slot.classList.remove('denied')
				put(
					s.icon,
					'icon',
					ability?.id ?? 'empty',
					(id) => (s.icon.innerHTML = ability?.icon ?? ICONS[id] ?? ''),
				)
				keycap(s.key, keys[i])
				put(s.key, 'touch', device === 'touch', (v) => (s.key.style.display = v ? 'none' : ''))
				flag(s.slot, 'ball', !!carryingBall)
				const fraction = total > 0 ? ring(cooldown, total) : 0
				if (fraction !== s.fraction) {
					if (fraction === 0 && s.fraction > 0) {
						s.slot.classList.remove('ready')
						void s.slot.offsetWidth // restart the animation
						s.slot.classList.add('ready')
					}
					s.fraction = fraction
				}
				prop(s.slot, '--cd', `${fraction}turn`)
				flag(s.slot, 'cooling', cooldown > 0)
				flag(
					s.slot,
					'unready',
					!!ability?.ready && !!sim && !!hero && !ability.ready({ hero, sim, tick: sim.tick }),
				)
				text(
					s.left,
					cooldown > 0 ? (cooldown > 1 ? String(Math.ceil(cooldown)) : cooldown.toFixed(1)) : '',
				)
			}

			keycap(attackKeyNode, attackKey(controls.preset, device))
			put(attack, 'touch', device === 'touch', (v) => (attack.hidden = v))
			put(recall, 'hidden', !teams || frame.lobby, (hidden) => (recall.hidden = hidden))
			if (recallDenied > 0 && (recallDenied -= dt) <= 0) recall.classList.remove('denied')
			keycap(recallKey, device === 'gamepad' ? '▼' : 'B')
			put(
				recallKey,
				'touch',
				device === 'touch',
				(v) => (recallKey.style.display = v ? 'none' : ''),
			)
			const recallCd = Math.max(0, ((hero?.recallReady ?? 0) - (sim?.tick ?? 0)) * STEP)
			const tear = hero?.recall
			// Opening fills the sweep; open shows the seconds left to walk in; the cooldown follows the close.
			const recallFraction =
				tear?.phase === 'opening'
					? 1 - tear.left / Math.max(1, tear.total)
					: tear
						? 1
						: ring(recallCd, tune.recall.cooldown)
			prop(recall, '--cd', `${recallFraction}turn`)
			flag(recall, 'recalling', !!tear)
			flag(recall, 'open', tear?.phase === 'open')
			flag(recall, 'cooling', recallCd > 0 && !tear)
			text(
				recallLeft,
				tear?.phase === 'open'
					? String(Math.ceil(tear.left * STEP))
					: recallCd > 0 && !tear
						? String(Math.ceil(recallCd))
						: '',
			)

			updateTip(dt, {
				...frame,
				device,
				localTeam,
				level,
				definition,
				heroId,
				step: frame.step ?? 1 / 60,
			})
		},
		dispose() {
			minimap?.dispose()
			globalThis.window?.removeEventListener('pointerdown', onDown, { capture: true })
			top.remove()
			root.remove()
			bossBar.node.remove()
			talents?.dispose()
			frameSize?.disconnect()
			unitFrame.remove()
			feed.remove()
			tip.dispose()
		},
	}
}
