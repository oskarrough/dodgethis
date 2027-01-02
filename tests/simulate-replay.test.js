import { expect, test } from 'bun:test'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { agentRoster } from '../src/modes/moba/agents.js'
import { readReplay, replayHash } from '../src/modes/moba/agent-match.js'
import { simulateMatch } from '../scripts/simulate.js'
import { bootAgentMatch } from './moba-harness.js'

async function simulatedTape(roster, player = null) {
	const directory = await mkdtemp(tmpdir() + '/simulate-replay-')
	try {
		const result = await simulateMatch({
			directory,
			matchId: 'test',
			seed: 2,
			roster,
			maxSeconds: 15,
			player,
		})
		return readReplay(JSON.parse(await readFile(result.tapeFilename, 'utf8')))
	} finally {
		await rm(directory, { recursive: true, force: true })
	}
}

function replayHashOf(tape) {
	const run = bootAgentMatch({ roster: tape.roster, seed: tape.seed, replay: tape })
	try {
		while (run.step());
		return replayHash(run.sim.snapshot())
	} finally {
		run.dispose()
	}
}

test('all-bot simulated tape is a botReplay with no inputs and round-trips', async () => {
	const tape = await simulatedTape(agentRoster({ seats: [] }))
	expect(tape.botReplay).toBe(true)
	expect(tape.inputs).toHaveLength(0)
	expect(replayHashOf(tape)).toBe(tape.result.hash)
}, 120000)

test('--player simulated tape records inputs, round-trips and is rejected as a botReplay', async () => {
	const roster = agentRoster({ seats: ['A1'] })
	const tape = await simulatedTape(roster, { id: 'A1', lane: null })
	expect(tape.botReplay).toBeUndefined()
	expect(tape.inputs.length).toBeGreaterThan(0)
	expect(tape.roster.some((seat) => seat.controller === 'agent')).toBe(true)
	expect(replayHashOf(tape)).toBe(tape.result.hash)
	expect(() => readReplay({ ...tape, botReplay: true })).toThrow(
		'Bot replays require an all-bot roster and no recorded inputs',
	)
}, 120000)

test('--idle simulated tape records inputs and round-trips', async () => {
	const roster = agentRoster({ seats: [], idle: ['A1'] })
	const tape = await simulatedTape(roster)
	expect(tape.botReplay).toBeUndefined()
	expect(tape.inputs.length).toBeGreaterThan(0)
	expect(tape.roster.some((seat) => seat.controller === 'idle')).toBe(true)
	expect(replayHashOf(tape)).toBe(tape.result.hash)
}, 120000)
