// Local playtest only. Neither draft is part of the campaign or required by a clean checkout.
const drafts = import.meta.env?.DEV
	? import.meta.glob('/runs/playground-puzzles/0[12]-*.json', { eager: true, import: 'default' })
	: {}

// Don't give the trick away on the Play card or in Studio.
export const trials = new Map()
for (const [id, draft] of [
	['1', drafts['/runs/playground-puzzles/01-the-carom.json']],
	['2', drafts['/runs/playground-puzzles/02-the-low-parapet.json']],
]) {
	if (draft) trials.set(id, { ...draft, title: `Trial ${id}` })
}
