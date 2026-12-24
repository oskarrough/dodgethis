// Only what telemetry.js uses, so the lazy chunk leaves replay, feedback and tracing behind.
export { captureException, flush, init, metrics, startNewTrace } from '@sentry/browser'
