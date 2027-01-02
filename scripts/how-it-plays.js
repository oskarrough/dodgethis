// bun run how-it-plays — the last seven days of players from Sentry: slow frames, rounds, discoveries, falls and errors.
// Read the dashboard itself so the questions and their filters have just one home.
import { execFileSync } from 'node:child_process'

const report = JSON.parse(
	execFileSync(
		'sentry',
		['dashboard', 'view', 'oskarrough/dodgethis/11160787', '--period', '7d', '--fresh', '--json'],
		{ encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'inherit'] },
	),
)
console.log(`${report.title} · players · ${report.period} · ${report.url}`)
for (const widget of report.widgets.sort((a, b) => a.layout.y - b.layout.y)) {
	if (widget.displayType !== 'table') continue
	const { title, data, queries } = widget
	const { fields, fieldAliases, conditions } = queries[0]
	if (!['sentry.environment:player', 'environment:player'].includes(conditions))
		throw new Error(`Check the player filter on ${title}`)
	if (data.type !== 'table') throw new Error(`Sentry did not return ${title}: ${data.type}`)
	const rows = data.rows.filter((row) => fields.some((key) => row[key] != null))
	console.log(`${title}${rows.length ? '' : ': no samples'}`)
	if (!rows.length) continue
	console.log(fieldAliases.join('\t'))
	for (const row of rows)
		console.log(
			fields
				.map((key) => {
					const value = row[key]
					if (value == null) return '–'
					if (key === 'release') return value.slice(0, 8)
					return typeof value === 'number' ? Number(value.toFixed(4)) : value
				})
				.join('\t'),
		)
}
