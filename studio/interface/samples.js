// Interface and Type show the same match without mounting the game's input or audio.
import { createScoreboard } from '../../src/modes/dodgeball/scoreboard.js'
import { keyCapHtml } from '../../src/core/keycap.js'
import { presetKeys } from '../../src/core/intents.js'
import { HEROES } from '../../src/modes/moba/heroes.js'
import '../../src/modes/moba/hud.css'

export function scoreSample(node) {
	createScoreboard(node, { updateScore() {} }).render({
		match: { needed: 2, wins: { A: 1, B: 0 }, round: 2 },
		round: { units: ['A', 'A', 'B', 'B'].map((team, i) => ({ team, alive: i !== 3 })) },
	})
}

export function matchSample(node) {
	node.innerHTML = `<span class="moba-objective">Destroy the enemy core to win</span>
		<div class="moba-side mine" data-team="A">
			<div class="moba-dots"></div>
			<b class="moba-kills">3</b>
		</div>
		<div class="moba-clock"><b>03:27</b></div>
		<div class="moba-side theirs" data-team="B">
			<div class="moba-dots"></div>
			<b class="moba-kills">2</b>
		</div>`
	// The two faces and the kit are drawn from the hero definitions, without a match.
	node.querySelector('.mine .moba-dots').innerHTML =
		`<i class="you"><span class="moba-mate-face">${HEROES.ibis.icon}</span><span class="moba-mate-hp" style="--f:.72"></span></i>`
	node.querySelector('.theirs .moba-dots').innerHTML =
		`<i><span class="moba-mate-face">${HEROES.kappa.icon}</span></i>`
}

export function kitSample(row, bind) {
	const keys = presetKeys('moba')
	for (const [i, ability] of Object.values(HEROES.ibis.abilities).slice(0, 3).entries()) {
		const tile = document.createElement('button')
		tile.className = 'moba-slot'
		tile.setAttribute('aria-label', ability.id)
		tile.innerHTML = `<span class="icon">${ability.icon}</span><span class="sweep"></span>${keyCapHtml(keys[i])}<span class="left"></span>`
		bind(tile, ability, keys[i], i)
		row.append(tile)
	}
}
