// bun run review -- --title "…" --ask "…" [files…] [--link "Label=/path"] [--at ISO]
//   [--pair before.png after.png]  one side-by-side image, labelled before and after
//   [--body notes.md]              prose shown under the ask (markdown)
//   [--update <slug>]              change an existing page in place: new media and text replace the old
//   [--close <slug>]               remove the item, generated page and media copies
// Playable links need only an anchor on Reviews. Media and notes get a page of their own.
import {
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	rmdirSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { lanPort } from './dev-agent-lan.js'

const pages = join(import.meta.dir, '..', 'reviews')
const itemsPath = join(pages, 'items.json')
const isVideo = (file) => /\.(webm|mp4)$/i.test(file)

export const slugOf = (item) =>
	`${item.at.slice(0, 10)}-${item.title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.slice(0, 40)}`

// A bare URL may have = in its query. Only split a label before the path.
function reviewLink(value) {
	const [, label, href] = value.match(/^(?:([^/=?]+)=)?(\/(?![/\\]).*|https:\/\/.+)$/) ?? []
	if (!href || !URL.canParse(href, 'https://dodgethis.0sk.ar')) {
		console.error('review: use --link "Label=/path" or --link /path')
		process.exit(1)
	}
	// Save the full destination, so the very same view works on Vite and after a short link moves.
	let destination = href
	if (href.startsWith('/play/')) {
		const line = readFileSync(join(pages, '../public/_redirects'), 'utf8')
			.split('\n')
			.find((rule) => rule.startsWith(`${href} `))
		if (!line) {
			console.error(`review: no such short link: ${href}`)
			process.exit(1)
		}
		destination = line.split(' ')[1]
	}
	return { label: label?.trim() || 'Play', href: destination }
}

function pageLink(link) {
	const href = link.href ?? link
	return `<a href="${Bun.escapeHTML(href)}">${Bun.escapeHTML(link.label ?? href)}</a>`
}

export function writePage(item) {
	const directory = join(pages, item.page)
	mkdirSync(directory, { recursive: true })
	const figure = (file) => {
		const name = basename(file)
		const tag = isVideo(file)
			? `<video src="../${file}" controls></video>`
			: `<img src="../${file}" alt="${name}" loading="lazy" />`
		return `<figure>${tag}<figcaption>${name}</figcaption></figure>`
	}
	writeFileSync(
		join(directory, 'index.html'),
		`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${Bun.escapeHTML(item.title)} · DodgeThis</title>
<link rel="stylesheet" href="/reviews/page.css" />
</head>
<body class="page">
<main>
<h1>${Bun.escapeHTML(item.title)}</h1>
<p><small>${item.at.slice(0, 10)}</small></p>
<p><b>${Bun.escapeHTML(item.ask)}</b></p>
${item.body ? Bun.markdown.html(item.body) : ''}
<div class="media">${item.media.map(figure).join('\n')}</div>
${item.links.length ? `<p>${item.links.map(pageLink).join(' · ')}</p>` : ''}
<script src="../viewer.js"></script>
</main>
</body>
</html>
`,
	)
}

const generatedPage = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\/$/
const mediaFile = /\.(png|webp|jpe?g|gif|webm|mp4)$/i

// A review owns only its index and the files it copied. Leave neighbours and link targets alone.
function removeCopies(item) {
	const directory = join(pages, 'media', item.page)
	for (const file of item.media) {
		if (file === `media/${item.page}${basename(file)}`) rmSync(join(pages, file), { force: true })
	}
	if (existsSync(directory) && !readdirSync(directory).length) rmdirSync(directory)
}

// Before and after in one picture, side by side, each labelled.
function pairImage(before, after, out) {
	const run = Bun.spawnSync(
		[
			'montage',
			'-background',
			'#1a1a1a',
			'-fill',
			'white',
			'-pointsize',
			'28',
			'-tile',
			'2x1',
			'-geometry',
			'+8+8',
			'-label',
			'before',
			before,
			'-label',
			'after',
			after,
			out,
		],
		{ stderr: 'pipe' },
	)
	if (run.exitCode !== 0) throw new Error(`montage failed: ${run.stderr.toString().trim()}`)
}

if (import.meta.main) {
	// --pair takes two paths, which parseArgs cannot; lift them out first
	const argv = Bun.argv.slice(2).filter((argument) => argument !== '--')
	const at = argv.indexOf('--pair')
	const pair = at >= 0 ? argv.splice(at, 3).slice(1) : null
	const { values, positionals } = parseArgs({
		args: argv,
		allowPositionals: true,
		options: {
			title: { type: 'string' },
			ask: { type: 'string' },
			close: { type: 'string' },
			decision: { type: 'string' }, // Older --update … --decision … also closes without saving the answer.
			thread: { type: 'string' }, // Accept older invocations without publishing a thread ID.
			link: { type: 'string', multiple: true },
			at: { type: 'string' },
			body: { type: 'string' },
			update: { type: 'string' },
		},
	})
	const root = join(import.meta.dir, '..')
	const items = existsSync(itemsPath) ? JSON.parse(readFileSync(itemsPath, 'utf8')) : []
	function save(queue) {
		writeFileSync(itemsPath, JSON.stringify(queue, null, '\t') + '\n')
		Bun.spawnSync(['bunx', 'oxfmt', itemsPath])
	}
	// --update and --close take the anchor or folder name, or any unique part of it.
	const slug = (page) => page.replace(/^#/, '').replace(/\/$/, '')
	const want = slug((values.close ?? values.update)?.replace(/^(reviews|pages)\//, '') ?? '')
	const exact = items.filter((entry) => slug(entry.page) === want)
	const matches = want && !exact.length ? items.filter((entry) => entry.page.includes(want)) : exact
	if (want && matches.length !== 1) {
		console.error(
			matches.length
				? `review: "${want}" matches ${matches.length} pages, e.g. ${matches
						.slice(0, 3)
						.map((entry) => entry.page)
						.join(' ')}`
				: `review: no page matching "${want}" in reviews/items.json`,
		)
		process.exit(1)
	}
	const existing = matches[0] ?? null
	if (values.close !== undefined || values.decision !== undefined) {
		if (!existing || (values.close !== undefined && values.update !== undefined)) {
			console.error('review: use --close <slug>')
			process.exit(1)
		}
		if (generatedPage.test(existing.page)) {
			const directory = join(pages, existing.page)
			rmSync(join(directory, 'index.html'), { force: true })
			if (existsSync(directory) && !readdirSync(directory).length) rmdirSync(directory)
			removeCopies(existing)
		}
		save(items.filter((entry) => entry !== existing))
		console.log(`Closed ${existing.title}. ${items.length - 1} open.`)
		process.exit(0)
	}
	if (existing && !existing.page.startsWith('#') && !generatedPage.test(existing.page)) {
		console.error(`review: ${existing.page} is a hand-written page, edit it directly`)
		process.exit(1)
	}
	const files = positionals.filter((file) => mediaFile.test(file) && existsSync(file))
	const links = values.link?.map(reviewLink)
	if (pair) {
		const stage = join(process.env.TMPDIR || '/tmp', 'dodgethis-review-pairs')
		mkdirSync(stage, { recursive: true })
		const [before, after] = pair
		if (
			!before ||
			!after ||
			![before, after].every((file) => existsSync(file) && mediaFile.test(file))
		) {
			console.error('review: --pair needs two existing images: --pair before.png after.png')
			process.exit(1)
		}
		const out = join(
			stage,
			`${basename(before).replace(/\.\w+$/, '')}-vs-${basename(after).replace(/\.\w+$/, '')}.png`,
		)
		pairImage(before, after, out)
		files.unshift(out)
	}
	const body = values.body ? readFileSync(values.body, 'utf8').trim() : undefined
	if (
		!existing &&
		(!values.title?.trim() || !values.ask?.trim() || !(files.length || links || body))
	) {
		console.error(
			'usage: bun run review -- --title "…" --ask "…" [--link "Label=/path"] [files…] [--pair a.png b.png] [--body notes.md]\n       bun run review -- --close <slug>\n       bun run review -- --update <slug> [--title …] [--ask …] [--body notes.md] [files…]',
		)
		process.exit(1)
	}
	const item = existing ?? {
		at: (values.at ? new Date(values.at) : new Date()).toISOString(),
		title: values.title,
		ask: values.ask ?? '',
		status: 'To review',
		media: [],
		links: links ?? [],
	}
	if (existing) {
		if (values.title) item.title = values.title
		if (values.ask !== undefined) item.ask = values.ask
		if (links) item.links = links
	}
	if (body !== undefined) item.body = body
	const pageSlug = existing ? slug(existing.page) : slugOf(item)
	if (!existing && items.some((entry) => slug(entry.page) === pageSlug)) {
		console.error(`review: already queued, use --update ${pageSlug}`)
		process.exit(1)
	}
	const newPage = !existing || existing.page.startsWith('#')
	item.page =
		files.length || item.media.length || item.body ? `${pageSlug}/` : (item.page ?? `#${pageSlug}`)
	if (
		newPage &&
		!item.page.startsWith('#') &&
		(existsSync(join(pages, pageSlug)) || existsSync(join(pages, 'media', pageSlug)))
	) {
		console.error(`review: ${pageSlug} already exists outside the queue, choose another title`)
		process.exit(1)
	}
	if (files.length) {
		const mediaDir = join(pages, 'media', pageSlug)
		// read first: on --update the new media may sit in the folder that is about to be cleared
		const copies = files.map((file) => [basename(file), readFileSync(file)])
		if (!newPage) removeCopies(item)
		mkdirSync(mediaDir, { recursive: true })
		for (const [name, data] of copies) writeFileSync(join(mediaDir, name), data)
		item.media = files.map((file) => `media/${pageSlug}/${basename(file)}`)
	}
	if (!existing) items.unshift(item)
	save(items)
	if (!item.page.startsWith('#')) writePage(item)
	// A --lan server for this checkout gets the page checked and its tailnet link; else the live link
	const port = lanPort(root)
	if (port) {
		const check = Bun.spawnSync(
			['bun', join(import.meta.dir, 'dev-agent-lan.js'), port, `/reviews/${item.page}`],
			{ stdout: 'inherit', stderr: 'inherit' },
		)
		process.exit(check.exitCode)
	}
	console.log(`https://dodgethis.0sk.ar/reviews/${item.page} (live once pushed to main)`)
}
