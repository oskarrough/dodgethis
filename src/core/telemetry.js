// Error reports and a handful of counters, sent to Sentry from the deployed game only.
// Development builds and builds without a DSN never load the SDK or remember anything for it.
const dsn = import.meta.env?.VITE_SENTRY_DSN
const ourHost = globalThis.location?.origin === 'https://dodgethis.0sk.ar'
export const telemetryOn = Boolean(import.meta.env?.PROD && dsn && ourHost)

// Start a clean series: the old production environment mixed both kinds of play.
const agent = telemetryOn && (navigator.webdriver || /HeadlessChrome/i.test(navigator.userAgent))
const environment = agent ? 'agent' : 'player'

// Metrics carry only these attributes, each with only the values listed (the environment keeps test builds
// out of the numbers); whatever else the SDK adds is dropped before sending.
const among =
	(...words) =>
	(value) =>
		words.includes(value)
const kept = {
	step: among('entered', 'started', 'won', 'continued'),
	cohort: (value) => /^\d{4}-W\d{2}$/.test(value),
	mode: among('home', 'world', 'campaign', 'dodgeball', 'moba', 'moba-lobby', 'moba-replay'),
	island: (value) => /^(heltborg|island-level-\d{1,2})$/.test(value),
	outcome: among('started', 'won', 'lost', 'retried', 'abandoned', 'created', 'joined', 'failed'),
	reason: among(
		'unavailable-id',
		'peer-unavailable',
		'browser-incompatible',
		'network',
		'server-error',
		'socket-error',
		'socket-closed',
		'refused',
		'stale-build',
		'old-room',
	),
	'sentry.environment': among(environment),
}
// Breadcrumbs and console capture record what the player did; sessions are a ping we don't read.
const dropped = new Set(['Breadcrumbs', 'Console', 'BrowserSession'])

let sentry = null
let loading = null
const waiting = []

// A room link is the bare code as the path and a host's peer id is `dodgethis-` + code, so any
// address but an asset's shrinks to its origin, and peer ids lose their code.
function scrub(text) {
	if (typeof text !== 'string') return text
	return text
		.replace(/https?:\/\/[^\s'"()<>]+/g, (url) => {
			const asset = url.match(/^(https?:\/\/[^/]+\/assets\/[^?#]*)/)
			return asset ? asset[1] : (url.match(/^https?:\/\/[^/?#]+/)?.[0] ?? '')
		})
		.replace(/dodgethis-[A-Za-z0-9-]+/g, 'dodgethis-…')
}

function scrubEvent(event) {
	delete event.user
	delete event.breadcrumbs
	delete event.extra
	delete event.transaction
	if (event.tags) delete event.tags.url
	if (event.request) {
		const agent = event.request.headers?.['User-Agent']
		event.request = agent ? { headers: { 'User-Agent': agent } } : {}
	}
	if (event.message) event.message = scrub(event.message)
	if (event.logentry) {
		event.logentry.message = scrub(event.logentry.message)
		delete event.logentry.params
	}
	for (const value of event.exception?.values ?? []) {
		value.value = scrub(value.value)
		if (value.mechanism) delete value.mechanism.data
		for (const frame of value.stacktrace?.frames ?? []) {
			frame.filename = scrub(frame.filename)
			frame.abs_path = scrub(frame.abs_path)
		}
	}
	return event
}

// The SDK must never take the game down with it.
function quietly(work) {
	try {
		work()
	} catch {
		// Telemetry gives way; play goes on.
	}
}

// Loads the SDK in its own chunk, after first paint has had its turn.
export function initTelemetry() {
	if (!telemetryOn) return
	loading ??= import('./sentry-sdk.js')
		.then((Sentry) => {
			quietly(() =>
				Sentry.init({
					dsn,
					environment,
					sendDefaultPii: false,
					maxBreadcrumbs: 0,
					integrations: (defaults) => defaults.filter((i) => !dropped.has(i.name)),
					beforeBreadcrumb: () => null,
					beforeSend: scrubEvent,
					beforeSendMetric({ name, value, type, unit, attributes }) {
						const only = {}
						for (const [key, allowed] of Object.entries(kept)) {
							const said = attributes?.[key]
							if (typeof said === 'string' && allowed(said)) only[key] = said
						}
						return { name, value, type, unit, attributes: only }
					},
				}),
			)
			sentry = Sentry
			for (const send of waiting.splice(0)) quietly(send)
		})
		.catch(() => {
			// A blocked or failed download leaves the game exactly as it was.
		})
}

// Studio, editors and preview links (a trial, a start or a World location) are us at work, not players.
// Keep those out of player totals even after the address changes. Agents can measure previews.
function atWork() {
	if (location.pathname.startsWith('/studio')) return true
	const query = new URLSearchParams(location.search)
	return ['studio', 'editor', 'from', 'trial', 'start', 'at'].some((key) => query.has(key))
}
const openedAtWork = telemetryOn && atWork()
const quiet = () => !agent && (openedAtWork || atWork())

// Metrics wait in a short queue until the SDK arrives; a page that never loads it drops them.
// Each goes out under a trace of its own, so no two can be joined to each other or to an error report.
function send(work) {
	if (!telemetryOn || quiet()) return
	const alone = () => sentry.startNewTrace(() => work(sentry))
	if (sentry) return quietly(alone)
	if (waiting.length < 50) waiting.push(alone)
	initTelemetry()
}

// One tally of `name`.
export function count(name, attributes) {
	send((Sentry) => Sentry.metrics.count(name, 1, { attributes }))
}

// One sample of a measured `value` in `unit` ('millisecond', 'ratio').
export function distribution(name, value, unit, attributes) {
	if (!Number.isFinite(value)) return
	send((Sentry) => Sentry.metrics.distribution(name, value, { unit, attributes }))
}
