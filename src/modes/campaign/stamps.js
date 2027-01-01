// The campaign's creature faces, as the editor's palette and plan stamp them and Studio's roster
// shows them: inner SVG drawn in a box about -1.2…1.2, inked by the caller's stroke (currentColor).
// Tinaja is the editor's 'big' jar, Botijo 'tall' and Puffer 'small'.

const JARS = { tinaja: 'big', botijo: 'tall', puffer: 'small' }
const faces = {
	gaban: `
		<path fill="#773063" d="M-9-9Q-25-16-21-5L-14-2Q-26-3-21 6H21Q26-3 14-2L21-5Q25-16 9-9Z"/>
		<path fill="#893a75" d="M-16 16L-13-6Q-12-20 1-19Q13-18 14-4L16 16 9 14 7 19H-7L-10 14Z"/>
		<ellipse cy="9" rx="9" ry="10" fill="#f6e6ce"/>
		<path fill="#34103f" d="M-9-10Q0-7 9-10Q7 2 0-3Q-7 2-9-10Z"/>
		<path stroke="var(--ui-cream)" stroke-width="3" d="M-5-7v2M5-7v2"/>
		<path fill="#e6c3b4" d="M-18 5Q-4 5-12 16Q-24 19-21 10ZM18 5Q4 5 12 16Q24 19 21 10Z"/>
		<path stroke="#d8433a" stroke-width="4" d="M-21 7l7-3M21 7l-7-3"/>`,
	rosca: `
		<path fill="#395f85" d="M-14-3H14Q21 9 10 19H-10Q-21 9-14-3Z"/>
		<path fill="none" stroke="#a4d8bc" stroke-width="4" d="M-13 2Q0 6 14 0M-13 10Q0 15 13 9"/>
		<path fill="#d69945" d="M-5-14L-7-20H6L4-14Z"/>
		<path fill="#fff1dc" d="M-18-3L-15-10Q0-21 15-10L18-3Q0 2-18-3Z"/>
		<path stroke-width="3" d="M-6-9v3M5-9v3"/>`,
	ferryman: `
		<path fill="#8872a2" d="M-16 19L-10-4H6L12 19Z"/>
		<path fill="currentColor" d="M-12-5H8L5 4-2 8-10 4Z"/>
		<path stroke="var(--ui-cream)" stroke-width="3" d="M-6 0v1M2 0v1"/>
		<path fill="#edc583" d="M-22-4L-10-10-7-17H4L7-10 18-4Q-2-1-22-4Z"/>
		<path d="M-10-10Q-2-7 7-10" fill="none"/>
		<path fill="#986346" d="M12 20L19-21 22-20 15 20Z"/>`,
	copycat: `
		<path fill="#c9774b" d="M-4-7L-9-17-4-16-3-22 4-21 4-15 10-17 5-7Z"/>
		<path fill="#a46a4b" d="M-13 0Q-25-4-20 12L-11 9H11L20 12Q25-4 13 0Z"/>
		<circle cy="4" r="15" fill="#bf855c"/>
		<path fill="var(--ui-cream)" d="M-12-2Q-12 16 0 7Q12 16 12-2Z"/>
		<path stroke-width="4" d="M-12-3L0-1 12-3M-5 2v3M5 2v3"/>`,
	guacharo: `
		<path fill="#655883" d="M-12 1Q-23-4-22-20L-15-10-14-17-9-6Q0-12 9-6L14-17 15-10 22-20Q23-4 12 1L16 13 10 11 8 19 3 16-2 21-5 16-12 18-11 11-16 12Z"/>
		<path fill="none" stroke="#fff2bd" stroke-width="3" d="M-10-1L-4 1M10-1L4 1M-6 7L-3 10 0 7 3 10 6 7"/>`,
	skimmer: `
		<path fill="#e9ab78" d="M-8 4Q-24-1-21-21Q-5-17-3 1H3Q5-17 21-21Q24-1 8 4Z"/>
		<path stroke="#a85a3c" d="M-17-14L-8 2M17-14L8 2"/>
		<path fill="#b8561f" d="M-13 2L0-3 13 2 10 11 0 20-10 11Z"/>
		<path fill="none" stroke="#f6e2bd" stroke-width="4" d="M-10 2L0 15 10 2"/>
		<path stroke-width="4" d="M-9 7l2 2M9 7L7 9M-2 17h4"/>`,
	alfil: `
		<path fill="#c8533b" d="M-4-12Q0-23 11-18Q4-12 5-6H-4Z"/>
		<path fill="#e6b84c" d="M-2-15L2-22 6-14Z"/>
		<ellipse cy="1" rx="12" ry="14" fill="#f6e6ce"/>
		<path fill="#342b44" d="M-12-3H12V3H-12Z"/>
		<circle cx="-4.5" cy="0" r="2.2" fill="#f3c95b" stroke="none"/>
		<circle cx="4.5" cy="0" r="2.2" fill="#f3c95b" stroke="none"/>
		<path fill="#c8533b" d="M-10 13Q0 18 10 13L12 19H-12Z"/>`,
}

export function creatureStamp(kind) {
	kind = JARS[kind] ?? kind
	if (Object.hasOwn(faces, kind))
		return `<g transform="scale(.05)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">${faces[kind]}</g>`
	if (kind === 'jar-pipe') {
		const jar = creatureStamp('big')
		return `<path fill="none" stroke-width=".24" d="M-.6.2V.75H.6V.2"/>
			<g transform="translate(-.6 -.15) scale(.55)" stroke-width=".16">${jar}</g>
			<g transform="translate(.6 -.15) scale(.55)" stroke-width=".16">${jar}</g>`
	}
	if (kind === 'snapper')
		return `<path fill="#86ab58" d="M0-.7Q-.95-1.25 0-.98Q.8-1.19 0-.7Z"/><circle r=".92" fill="#ed662d"/><path fill="var(--ui-cream)" d="M-.86-.19Q0-.42.86-.19Q.79 1.15-.68.48Z"/><path fill="none" d="M-.8.1H.8M-.4-.26V.57M0-.3V.63M.4-.26V.55M-.56-.56L-.16-.45M.56-.56L.16-.45"/>`
	if (kind === 'heron')
		return `<path fill="none" stroke-linecap="round" d="M-.55-.38Q-.85-.75-1.08-.8M-.5-.5Q-.68-.92-.9-1.02"/><path fill="#dfe6e8" d="M-.62.55Q-.5 1.05-.18 1.1H.2Q-.12.8-.06.52Z"/><circle cx="-.2" cy="0" r=".6" fill="#eef2f2"/><path fill="#f2b33d" d="M.3-.12L1.12.12 .3.3Z"/><circle cx="-.02" cy="-.08" r=".1" fill="currentColor"/><path fill="none" stroke-linecap="round" d="M.3.09H.85"/>`
	if (kind === 'salvia')
		return `<path fill="#bdb17f" stroke-linejoin="round" d="M0-1.12L.72.12H-.72Z"/><path fill="none" d="M0-1.12L.16.12"/><ellipse cy=".3" rx=".58" ry=".3" fill="#6f625a"/><circle cx="-.2" cy=".3" r=".09" fill="#f3d36b" stroke="none"/><circle cx=".2" cy=".3" r=".09" fill="#f3d36b" stroke="none"/><path fill="#e8452c" stroke-linejoin="round" d="M-.62.58Q0 .82.62.58L.66.8Q0 1.04-.66.8ZM.42.82L1.08 1.02 .95 1.14.3.95Z"/>`
	if (kind === 'small')
		return `<g transform="scale(.05)" stroke-linejoin="round" stroke-width="2.2">
			<path fill="#ef914c" d="M-12 0Q-26-10-21 7L-14 9M12 0Q26-10 21 7L14 9"/>
			<path fill="#f9d94c" d="M-16-5L-20-13-11-12-7-16-5-21 0-17 8-15 16-18 15-8Q22 6 10 14L9 19 3 16Q-5 18-11 13L-16 14-15 8Q-19 1-16-5Z"/>
			<path fill="#fff2bd" stroke="none" d="M-13 6Q0 0 14 6Q1 24-13 6Z"/>
			<path fill="var(--ui-cream)" d="M-12-6L-2-2Q-8 7-12-6ZM12-6L2-2Q8 7 12-6Z"/>
			<path fill="none" stroke-linecap="round" stroke-width="3" d="M-12-6L-2-2M12-6L2-2M-4 9Q0 4 4 9"/>
		</g>`
	if (kind !== 'big' && kind !== 'tall') return null
	const tall = kind === 'tall'
	return `<g fill="#d77b52" stroke-linejoin="round">
		${tall ? '<path fill="none" stroke-width=".16" d="M.32-.55Q1.18-.6.48.32"/><path d="M-.3-.82H.3L.53-.1 .5.54 .31.93H-.31L-.52.54-.55-.1Z"/>' : '<path d="M-.51-.57H.51L.87-.22 .95.22 .78.62 .47.86H-.47L-.78.62-.95.22-.87-.22Z"/>'}
		<ellipse cy="${tall ? '-.82' : '-.61'}" rx="${tall ? '.34' : '.57'}" ry=".2" fill="currentColor" stroke="#ffe0a6" stroke-width=".12"/>
		<path stroke-width=".13" d="M-.36-.06L0 .03 .36-.06"/><path stroke="white" stroke-width=".13" d="M-.25.13h.12M.13.13h.12"/>
		<path fill="none" stroke="#f9b37c" d="M-.31.52L0 .65 .31.52"/></g>`
}
