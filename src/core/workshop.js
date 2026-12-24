// Keys meant for the workshop (the Tuner, a level's editor, flight) are easy for a child to hit by
// accident, so on the live site Home and the campaign answer them only with `&debug` (or `&knobs`) in the
// address the page opened with, or when it is opened from Studio. A local dev server always does.
const opened = new URLSearchParams(location.search)
const asked = opened.has('debug') || opened.has('knobs')

// Where a child plays. Dodgeball, the MOBA and Studio keep the Tuner and its saved values.
const childrens = new Set([null, 'home', 'campaign'])
export const tunerShut = (mode) => childrens.has(mode) && !workshopOpen()

export const workshopOpen = () =>
	import.meta.env.DEV || asked || new URLSearchParams(location.search).get('from') === 'studio'
