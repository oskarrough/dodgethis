import lock from './playground-lock.json'

// Trials 1, 2 and 5 depend on local drafts.
const drafts = import.meta.env?.DEV
	? import.meta.glob('/runs/playground-puzzles/0[125]-*.json', { eager: true, import: 'default' })
	: {}

// Don't give the trick away on the Play card or in Studio.
export const trials = new Map()
for (const [id, draft] of [
	['1', drafts['/runs/playground-puzzles/01-the-carom.json']],
	['2', drafts['/runs/playground-puzzles/02-the-low-parapet.json']],
	['3', lock],
	['5', drafts['/runs/playground-puzzles/05-the-high-shot.json']],
]) {
	if (draft) trials.set(id, { ...draft, title: `Trial ${id}` })
}
