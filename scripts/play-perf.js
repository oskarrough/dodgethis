// Baseline storage, validity/comparability checks, and tables for `bun run play --fps` / `--world-fps`.
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { hostname } from 'node:os'
import { dirname, join } from 'node:path'

export const PERF_SCHEMA = 1
export const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render driver/i
const BASELINE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/

export const isSoftwareRenderer = (renderer) => SOFTWARE_RENDERER.test(String(renderer ?? ''))

export function resolvePerfPath(root, name) {
	if (!BASELINE_NAME.test(String(name ?? '')))
		throw new Error(
			`invalid baseline name "${name}": use letters, digits, ".", "_" or "-" (saved under runs/perf/)`,
		)
	return join(root, 'runs/perf', `${name}.json`)
}

export function readRevision(root) {
	const jj = Bun.which('jj')
	if (jj) {
		const out = Bun.spawnSync(
			[
				jj,
				'log',
				'--quiet',
				'--no-graph',
				'-r',
				'@',
				'-T',
				'commit_id.short(8) ++ "\\t" ++ if(empty, "clean", "dirty")',
			],
			{ cwd: root, stdout: 'pipe', stderr: 'ignore' },
		)
		if (out.exitCode === 0) {
			const [rev, state] = out.stdout.toString().trim().split('\t')
			if (rev) return { rev, dirty: state !== 'clean' }
		}
	}
	const git = Bun.which('git')
	if (git) {
		const revOut = Bun.spawnSync([git, 'rev-parse', '--short=8', 'HEAD'], {
			cwd: root,
			stdout: 'pipe',
			stderr: 'ignore',
		})
		const stOut = Bun.spawnSync([git, 'status', '--porcelain'], {
			cwd: root,
			stdout: 'pipe',
			stderr: 'ignore',
		})
		if (revOut.exitCode === 0) {
			const rev = revOut.stdout.toString().trim()
			if (rev) return { rev, dirty: stOut.stdout.toString().trim().length > 0 }
		}
	}
	return { rev: 'unknown', dirty: false }
}

export function validatePlace(place, { minFrames = 20 } = {}) {
	const reasons = []
	const frames = place.frames ?? 0
	const perfSamples = place.perfSamples ?? 0
	if (frames < minFrames) reasons.push(`too few frames (${frames} < ${minFrames})`)
	if (perfSamples < minFrames || place.cpu?.p95 == null)
		reasons.push(`too few CPU samples (${perfSamples} < ${minFrames})`)
	else if (frames > 0 && perfSamples < Math.floor(frames * 0.8))
		reasons.push(`incomplete CPU coverage (${perfSamples}/${frames})`)
	if (!(place.calls > 0) || !(place.triangles > 0))
		reasons.push(`empty render (calls=${place.calls ?? 0}, tris=${place.triangles ?? 0})`)
	return { ...place, frames, perfSamples, valid: reasons.length === 0, invalidReasons: reasons }
}

function classifyPacing(places) {
	if (!places.length) return '<=60Hz'
	const half = Math.ceil(places.length / 2)
	if (places.filter((p) => p.rafCapped).length >= half) return '60Hz-capped'
	if (places.filter((p) => (p.effectiveHz ?? 0) > 65).length >= half) return '>60Hz'
	return '<=60Hz'
}

export function buildPerfRun({ root, kind, report, options, sampling, places }) {
	const { rev, dirty } = readRevision(root)
	const validated = places.map((place) => {
		const isPostPlay = place.name.startsWith('World post-play')
		const minFrames = kind === 'world-fps' ? (isPostPlay ? 15 : 20) : 10
		return validatePlace(place, { minFrames })
	})
	const renderer = report.renderer ?? null
	const softwareRenderer = isSoftwareRenderer(renderer)
	const invalidReasons = []
	if (report.failed) invalidReasons.push(`run failed: ${report.failed}`)
	if (!renderer) invalidReasons.push('no WebGL renderer reported')
	else if (softwareRenderer) invalidReasons.push(`software renderer: ${renderer}`)
	if (report.errors?.length) invalidReasons.push(`${report.errors.length} script error(s)`)
	if (!validated.length) invalidReasons.push('no places sampled')
	const bad = validated.filter((place) => !place.valid)
	if (bad.length) {
		const preview = bad
			.slice(0, 3)
			.map((p) => `${p.name} (${p.invalidReasons.join('; ')})`)
			.join(', ')
		invalidReasons.push(
			`${bad.length} invalid place sample(s): ${preview}${bad.length > 3 ? ', …' : ''}`,
		)
	}
	return {
		schema: PERF_SCHEMA,
		kind,
		createdAt: new Date().toISOString(),
		rev,
		dirty,
		machine: hostname(),
		renderer,
		softwareRenderer,
		rafPacing: classifyPacing(validated),
		viewport: report.viewport ?? { width: null, height: null, dpr: null },
		options,
		sampling,
		scriptErrors: report.errors ?? [],
		valid: invalidReasons.length === 0,
		invalidReasons,
		places: validated,
	}
}

export async function savePerfRun(file, run) {
	await mkdir(dirname(file), { recursive: true })
	await writeFile(file, `${JSON.stringify(run, null, '\t')}\n`)
}

export async function loadPerfRun(file) {
	if (!existsSync(file)) throw new Error(`baseline not found: ${file}`)
	let data
	try {
		data = JSON.parse(await readFile(file, 'utf8'))
	} catch (error) {
		throw new Error(`baseline is not valid JSON (${file}): ${error.message}`)
	}
	if (!data || data.schema !== PERF_SCHEMA || !Array.isArray(data.places))
		throw new Error(`baseline has unsupported format (${file})`)
	return data
}

export function checkComparable(base, cur) {
	const reasons = []
	if (!base.valid) reasons.push(`baseline invalid: ${(base.invalidReasons ?? []).join('; ')}`)
	if (!cur.valid) reasons.push(`current run invalid: ${(cur.invalidReasons ?? []).join('; ')}`)
	if (base.softwareRenderer || isSoftwareRenderer(base.renderer))
		reasons.push(`baseline used software renderer (${base.renderer})`)
	if (cur.softwareRenderer || isSoftwareRenderer(cur.renderer))
		reasons.push(`current run used software renderer (${cur.renderer})`)
	if (base.kind !== cur.kind) reasons.push(`mode mismatch (${base.kind} vs ${cur.kind})`)
	if (base.machine !== cur.machine)
		reasons.push(`machine mismatch (${base.machine} vs ${cur.machine})`)
	if (base.renderer !== cur.renderer)
		reasons.push(`renderer mismatch (${base.renderer} vs ${cur.renderer})`)
	if (base.rafPacing !== cur.rafPacing)
		reasons.push(`rAF pacing mismatch (${base.rafPacing} vs ${cur.rafPacing})`)
	const bv = base.viewport ?? {}
	const cv = cur.viewport ?? {}
	if (bv.width !== cv.width || bv.height !== cv.height || bv.dpr !== cv.dpr)
		reasons.push(
			`viewport mismatch (${bv.width}x${bv.height} dpr ${bv.dpr} vs ${cv.width}x${cv.height} dpr ${cv.dpr})`,
		)
	const bo = base.options ?? {}
	const co = cur.options ?? {}
	if ((bo.cpu || 0) !== (co.cpu || 0))
		reasons.push(`CPU throttle mismatch (${bo.cpu || 1}x vs ${co.cpu || 1}x)`)
	if (base.kind === 'fps' && bo.link !== co.link)
		reasons.push(`route mismatch (${bo.link} vs ${co.link})`)
	const bs = base.sampling ?? {}
	const cs = cur.sampling ?? {}
	if (bs.warmupFrames !== cs.warmupFrames || bs.sampleSeconds !== cs.sampleSeconds)
		reasons.push(
			`sampling mismatch (warmup ${bs.warmupFrames}f/${bs.sampleSeconds}s vs ${cs.warmupFrames}f/${cs.sampleSeconds}s)`,
		)
	return reasons
}

const pad = (text, width, right = false) =>
	right ? String(text).padStart(width) : String(text).padEnd(width)
const fmtMs = (v) => (v == null ? '-' : v.toFixed(1))
const fmtCount = (v) => (v == null ? '-' : Math.round(v).toLocaleString('en-US'))
const fmtCompact = (v) => {
	if (v == null) return '-'
	if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`
	if (Math.abs(v) >= 10_000) return `${Math.round(v / 1000)}k`
	return Math.round(v).toLocaleString('en-US')
}
const fmtSigned = (v, digits = 1) => {
	if (v == null) return '-'
	const r = digits ? Math.round(v * 10) / 10 : Math.round(v)
	return `${r >= 0 ? '+' : ''}${digits ? r.toFixed(digits) : r}`
}
const fmtPct = (before, after) =>
	!(before > 0) || after == null
		? '-'
		: `${after >= before ? '+' : ''}${(((after - before) / before) * 100).toFixed(1)}%`

const pacingLabel = (pacing) =>
	pacing === '60Hz-capped'
		? '60 Hz rAF cap'
		: pacing === '>60Hz'
			? '>60 Hz rAF'
			: '<=60 Hz rAF (not proven >60 Hz)'

export function formatRunTable(run) {
	const rev = `${run.rev}${run.dirty ? ' dirty' : ''}`
	const vp = `${run.viewport.width}x${run.viewport.height} dpr ${run.viewport.dpr}`
	const cpu = run.options?.cpu > 1 ? `cpu ${run.options.cpu}x` : 'cpu 1x'
	const lines = [`run: ${rev} · ${run.machine} · ${vp} · ${cpu} · ${pacingLabel(run.rafPacing)}`]
	if (run.rafPacing !== '>60Hz')
		lines.push(
			'WARNING: rAF is at or below 60 Hz (~16.7 ms) — NOT a 144 Hz render proof; do not extrapolate FPS from CPU. Compare cpu p95, ren p95, frm max, calls and tris.',
		)
	const rows = [...run.places].sort(
		(a, b) => (b.cpu?.p95 ?? b.frame?.p95 ?? 0) - (a.cpu?.p95 ?? a.frame?.p95 ?? 0),
	)
	const head = [
		pad('Place', 28),
		pad('cpu p95', 8, true),
		pad('cpu max', 8, true),
		pad('ren p95', 8, true),
		pad('frm p95', 8, true),
		pad('frm max', 8, true),
		pad('calls', 7, true),
		pad('tris', 10, true),
	].join('  ')
	lines.push(head, '-'.repeat(head.length))
	for (const r of rows) {
		const flag = r.valid ? '' : `  [INVALID: ${r.invalidReasons.join('; ')}]`
		lines.push(
			[
				pad(r.name, 28),
				pad(fmtMs(r.cpu?.p95), 8, true),
				pad(fmtMs(r.cpu?.max), 8, true),
				pad(fmtMs(r.render?.p95), 8, true),
				pad(fmtMs(r.frame?.p95), 8, true),
				pad(fmtMs(r.frame?.max), 8, true),
				pad(fmtCount(r.calls), 7, true),
				pad(fmtCount(r.triangles), 10, true),
			].join('  ') + flag,
		)
	}
	if (!run.valid) lines.push(`INVALID RUN: ${run.invalidReasons.join('; ')}`)
	return lines.join('\n')
}

export function formatComparison(base, cur, { baseLabel = 'baseline', curLabel = 'current' } = {}) {
	const problems = checkComparable(base, cur)
	if (problems.length) {
		return {
			ok: false,
			text: [
				`INCOMPARABLE (${baseLabel} vs ${curLabel}) — refusing to accept as a win:`,
				...problems.map((reason) => `  - ${reason}`),
			].join('\n'),
		}
	}
	const baseMap = new Map(base.places.map((p) => [p.name, p]))
	const curMap = new Map(cur.places.map((p) => [p.name, p]))
	const shared = [...curMap.entries()]
		.filter(([name]) => baseMap.has(name))
		.map(([name, after]) => ({ name, before: baseMap.get(name), after }))
	if (!shared.length)
		return {
			ok: false,
			text: `INCOMPARABLE (${baseLabel} vs ${curLabel}) — no matching places between runs`,
		}
	shared.sort(
		(a, b) =>
			(b.after.cpu?.p95 ?? 0) -
			(b.before.cpu?.p95 ?? 0) -
			((a.after.cpu?.p95 ?? 0) - (a.before.cpu?.p95 ?? 0)),
	)
	const lines = [
		`compare: ${baseLabel} (${base.rev}${base.dirty ? ' dirty' : ''}, ${base.createdAt.slice(0, 16).replace('T', ' ')}Z) -> ${curLabel} (${cur.rev}${cur.dirty ? ' dirty' : ''})`,
		`meta: ${cur.machine} · ${cur.viewport.width}x${cur.viewport.height} dpr ${cur.viewport.dpr} · cpu ${cur.options?.cpu > 1 ? `${cur.options.cpu}x` : '1x'} · ${pacingLabel(cur.rafPacing)} · ${cur.renderer}`,
	]
	const head = [
		pad('Place', 26),
		pad('cpu p95 (Δ ms)', 20, true),
		pad('frm max (Δ ms)', 20, true),
		pad('calls (Δ)', 18, true),
		pad('tris (Δ)', 22, true),
	].join('  ')
	lines.push(head, '-'.repeat(head.length))
	let worstCpu = null
	let worstCalls = null
	let worstTris = null
	const spikes = []
	for (const { name, before, after } of shared) {
		const dCpu =
			before.cpu?.p95 != null && after.cpu?.p95 != null ? after.cpu.p95 - before.cpu.p95 : null
		const dFrm =
			before.frame?.max != null && after.frame?.max != null
				? after.frame.max - before.frame.max
				: null
		const dCalls = before.calls != null && after.calls != null ? after.calls - before.calls : null
		const dTrisPct =
			before.triangles > 0 && after.triangles != null
				? ((after.triangles - before.triangles) / before.triangles) * 100
				: null
		if (dCpu != null && (!worstCpu || dCpu > worstCpu.delta)) worstCpu = { name, delta: dCpu }
		if (dCalls != null && (!worstCalls || dCalls > worstCalls.delta))
			worstCalls = { name, delta: dCalls }
		if (dTrisPct != null && (!worstTris || dTrisPct > worstTris.pct))
			worstTris = { name, pct: dTrisPct }
		if ((after.frame?.max ?? 0) >= 25) spikes.push(`${name} ${fmtMs(after.frame.max)}ms`)
		lines.push(
			[
				pad(name, 26),
				pad(
					`${fmtMs(before.cpu?.p95)}->${fmtMs(after.cpu?.p95)} (${fmtSigned(dCpu, 1)})`,
					20,
					true,
				),
				pad(
					`${fmtMs(before.frame?.max)}->${fmtMs(after.frame?.max)} (${fmtSigned(dFrm, 1)})`,
					20,
					true,
				),
				pad(
					`${fmtCount(before.calls)}->${fmtCount(after.calls)} (${fmtSigned(dCalls, 0)})`,
					18,
					true,
				),
				pad(
					`${fmtCompact(before.triangles)}->${fmtCompact(after.triangles)} (${fmtPct(before.triangles, after.triangles)})`,
					22,
					true,
				),
			].join('  '),
		)
	}
	const onlyBase = [...baseMap.keys()].filter((name) => !curMap.has(name))
	const onlyCur = [...curMap.keys()].filter((name) => !baseMap.has(name))
	if (onlyBase.length) lines.push(`missing in current: ${onlyBase.join(', ')}`)
	if (onlyCur.length) lines.push(`new in current: ${onlyCur.join(', ')}`)
	lines.push(
		[
			`${shared.length} place(s) compared`,
			worstCpu ? `worst cpu p95 Δ ${fmtSigned(worstCpu.delta, 1)} ms (${worstCpu.name})` : null,
			worstCalls ? `worst calls Δ ${fmtSigned(worstCalls.delta, 0)} (${worstCalls.name})` : null,
			worstTris ? `worst tris Δ ${fmtSigned(worstTris.pct, 1)}% (${worstTris.name})` : null,
			spikes.length ? `frame spikes >=25ms: ${spikes.join(', ')}` : null,
		]
			.filter(Boolean)
			.join(' · '),
	)
	return { ok: true, text: lines.join('\n') }
}
