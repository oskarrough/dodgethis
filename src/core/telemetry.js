// Error reports and a handful of counters, sent to Sentry from the deployed game only.
// Development builds and builds without a DSN never load the SDK or remember anything for it.
const dsn = import.meta.env?.VITE_SENTRY_DSN
const ourHost = /^https:\/\/(ekko|dodgethis)\.0sk\.ar$/.test(globalThis.location?.origin)
export const telemetryOn = Boolean(import.meta.env?.PROD && dsn && ourHost)

// Start a clean series: the old production environment mixed both kinds of play.
const agent = telemetryOn && (navigator.webdriver || /HeadlessChrome/i.test(navigator.userAgent))
const environment = agent ? 'agent' : 'player'
// oxlint-disable-next-line no-undef
const release = typeof __COMMIT__ === 'string' ? __COMMIT__ : 'dev'
export let place = 'boot'
export let light = 'day'
const device = !telemetryOn
	? null
	: /Mobi|Android|Tablet/i.test(navigator.userAgent) ||
		  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
		? 'mobile'
		: 'desktop'

// Metrics carry only these attributes, each with only the values listed (the environment keeps test builds
// out of the numbers); whatever else the SDK adds is dropped before sending.
const among =
	(...words) =>
	(value) =>
		words.includes(value)
// The campaign supplies only its authored places, never a value read from the URL.
const levels = new Set()
const fights = new Set()
export function registerLevels(catalogue) {
	for (const [level, { island }] of catalogue) {
		levels.add(`level-${level}`)
		fights.add(island)
	}
}
const district = among(
	'basin',
	'water',
	'remanso',
	'drain',
	'bridge-approach',
	'forecourt',
	'aqueduct-spans',
	'bridges-west',
	'doorkeeper',
	'chases',
	'bridges-east',
	'arch-route-approach',
	'arch-route-passage',
	'arch-route-belvedere',
	'lasagna',
	'lasagna-bridge',
	'workshop',
	'mirrors',
	'altamesa',
	'water-stair',
)
const screen = among(
	'boot',
	'home',
	'world',
	'campaign',
	'dodgeball',
	'moba',
	'moba-lobby',
	'moba-replay',
	'studio',
	'playground',
)
const island = (name) => fights.has(name) || district(name)
const knownPlace = (name) => levels.has(name) || screen(name) || island(name)

export function setPlace(name, night = false) {
	if (!telemetryOn) return
	place = knownPlace(name) ? name : 'world'
	light = night ? 'night' : 'day'
}

const discovery = among('bell', 'kiln', 'doorkeeper', 'guacharo')
const kept = {
	place: knownPlace,
	find: (name) => fights.has(name) || discovery(name),
	light: among('day', 'night'),
	device: among('mobile', 'desktop'),
	step: among('entered', 'started', 'won', 'continued'),
	cohort: (value) => /^\d{4}-W\d{2}$/.test(value),
	mode: among('home', 'world', 'campaign', 'dodgeball', 'moba', 'moba-lobby', 'moba-replay'),
	island,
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
	'sentry.release': among(release),
}
// Breadcrumbs and console capture record what the player did; sessions are a ping we don't read.
const dropped = new Set(['Breadcrumbs', 'Console', 'BrowserSession'])

let sentry = null
let loading = null
const waiting = []

// Messages can quote a player's text. Keep the fault and the line in our own bundle,
// never the offending value, the page address (a room code) or a script's source.
const faults = [
	'Cannot read properties of undefined',
	'Cannot read properties of null',
	'Cannot set properties of undefined',
	'Cannot set properties of null',
	'Failed to fetch dynamically imported module',
	'Failed to fetch',
	"Failed to execute 'setPointerCapture'",
	"Failed to execute 'setTargetAtTime'",
	'Maximum call stack size exceeded',
	'WebGL context lost',
	'Invalid benchmark duration',
]
function scrubEvent(event) {
	delete event.user
	delete event.breadcrumbs
	delete event.extra
	delete event.transaction
	delete event.request
	delete event.contexts
	delete event.message
	delete event.logentry
	const fallback = event.tags?.boot === true ? 'Boot failed' : 'Game error'
	event.tags = { place, light, device }
	for (const value of event.exception?.values ?? []) {
		if (
			!/^(?:Error|TypeError|RangeError|SyntaxError|ReferenceError|URIError|NotFoundError|InvalidStateError|SecurityError|AbortError|DOMException|UnhandledRejection)$/.test(
				value.type,
			)
		)
			value.type = 'Error'
		value.value = faults.find((fault) => value.value?.startsWith(fault)) ?? fallback
		if (value.mechanism) delete value.mechanism.data
		if (value.stacktrace) {
			value.stacktrace.frames = value.stacktrace.frames.filter((frame) =>
				/^https:\/\/(ekko|dodgethis)\.0sk\.ar\/assets\/[\w.-]+\.js$/.test(frame.filename),
			)
		}
	}
	return event.exception?.values?.length ? event : null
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
					release,
					dataCollection: {
						userInfo: false,
						cookies: false,
						httpHeaders: false,
						httpBodies: [],
						urlQueryParams: false,
					},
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
			// An unfinished round ends on pagehide, after the SDK's visibilitychange flush.
			addEventListener('pagehide', () => {
				queueMicrotask(() => quietly(() => Sentry.flush(1000).catch(() => {})))
			})
			for (const send of waiting.splice(0)) quietly(send)
		})
		.catch(() => {
			// A blocked or failed download leaves the game exactly as it was.
		})
}

// Studio, editors, trials and preview links (a deck, a start or a World location) are us at work, not players.
// Keep those out of player totals even after the address changes. Agents can measure previews.
function atWork() {
	if (location.pathname.startsWith('/studio')) return true
	const query = new URLSearchParams(location.search)
	return ['editor', 'from', 'playground', 'deck', 'start', 'at', 'voyage', 'trial'].some((key) =>
		query.has(key),
	)
}
const openedAtWork = telemetryOn && atWork()
const quiet = () => !agent && (openedAtWork || atWork())

// Reports wait in a short queue until the SDK arrives; a page that never loads it drops them.
// Each goes out under a trace of its own, so no two can be joined to each other or to an error report.
function send(work) {
	if (!telemetryOn || quiet()) return
	const alone = () => sentry.startNewTrace(() => work(sentry))
	if (sentry) return quietly(alone)
	if (waiting.length < 50) waiting.push(alone)
	initTelemetry()
}

// The boot screen catches its own errors, so the global handler never sees them.
export function captureBootError(error) {
	send((Sentry) => Sentry.captureException(error, { tags: { boot: true } }))
}

// One tally of `name`.
export function count(name, attributes) {
	const tags = { place, ...attributes }
	send((Sentry) => Sentry.metrics.count(name, 1, { attributes: tags }))
}

// One sample of a measured `value` in `unit` ('millisecond', 'second', 'ratio').
export function distribution(name, value, unit, attributes) {
	if (!Number.isFinite(value)) return
	const tags = { place, device, ...attributes }
	send((Sentry) => Sentry.metrics.distribution(name, value, { unit, attributes: tags }))
}
