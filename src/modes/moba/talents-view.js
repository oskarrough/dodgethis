import { createTalentPanel } from './talent-panel.js'
import { treeOf, rowLevel, openRow } from './talents.js'
import { renderCardTemplate, sentenceHtml } from './tooltip.js'
import { HEROES } from './heroes.js'

// A panel needs the ink on the sheet, not the spells each pick changes.
export function talentSheet(id) {
	const tree = treeOf(id)
	if (!tree) return null
	const ids = { prefix: 'moba-talent', next: 0 }
	return {
		name: HEROES[id].name,
		rows: tree.rows.map((row) =>
			row.map((talent) => ({
				name: talent.name,
				icon: talent.icon,
				html: sentenceHtml(
					renderCardTemplate(talent.text, `heroes.${id}.talents.${talent.id}`),
					ids,
				),
			})),
		),
	}
}

export function createTalentsView(parent, onPick, keys = globalThis.window) {
	return createTalentPanel(parent, onPick, keys, { sheetOf: talentSheet, rowLevel, openRow })
}
