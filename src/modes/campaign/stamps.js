// The campaign's creature faces, as the editor's palette and plan stamp them and Studio's roster
// shows them: inner SVG drawn in a box about -1.2…1.2, inked by the caller's stroke (currentColor).
// Tinaja is the editor's 'big' jar, Botijo 'tall' and Puffer 'small'; anything else has no face.

const JARS = { tinaja: 'big', botijo: 'tall', puffer: 'small' }

export function creatureStamp(kind) {
	kind = JARS[kind] ?? kind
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
