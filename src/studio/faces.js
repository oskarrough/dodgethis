import { creatureStamp as worldStamp } from '../modes/campaign/stamps.js'

const variants = {
	'puffer-shades': 'puffer',
	'puffer-breath': 'puffer',
	'snapper-fetch': 'snapper',
	'copycat-bridge': 'copycat',
}

// The same strip of ink with two little cuts in it as on a hero's costume.
function brow(x, y) {
	return `<g transform="translate(${x} ${y})">
		<path fill="currentColor" d="M-11-3H11L9 4H-9Z"/>
		<path stroke="var(--ui-cream)" stroke-width="3" d="M-5 0h1M4 0h1"/></g>`
}

const faces = {
	momo: `
		<path fill="#101a39" d="M-6-9Q-19-20-23-16Q-22-3-10 1M-1-8Q4-20 12-19L8-6Z"/>
		<path fill="#fff8e6" d="M-13 0Q-9 20 14 17L4 2Z"/>
		<path fill="#812643" d="M-7 0L17 2 14 15Q0 14-7 0Z"/>
		<path fill="#ff8090" d="M0 9Q8 10 10 7Q16 6 14 14Q6 16 0 9Z"/>
		<path fill="#213e69" d="M-13 2Q-16-13-5-14Q1-15 7-9L16-9Q23-9 21 3L-6 2-11 6Z"/>
		<path stroke="#fff0c9" fill="none" d="M-5-5Q-2-2 2-5M-9-8h.5M-10-3h.5M-4-10h.5"/>
		<path stroke-width="3" d="M16-4l1 2"/>`,
	'hero-ibis': `
		<path fill="#d9513e" d="M-9 10L-22-9-21-16-16-12ZM-9 8L-15-15-12-21-9-15ZM-7 9L-6-15-2-20 0-13Z"/>
		<path fill="#5f9a98" d="M-14 19Q-13 2-4 0L6 4 9 19Z"/>
		<path fill="#fff4da" d="M-6 7L-3-7-6-16 0-13 0-18 9-11 9-4 4 0 4 10Z"/>
		<path fill="currentColor" d="M6-9Q22-6 22 3L17-1 6-4Z"/>
		<path stroke-width="4" d="M2-8h1"/>`,
	'hero-kappa': `
		<path fill="#f2d6a5" d="M-16-7L-18-19-9-11H2L10-19 8-7Z"/>
		<path fill="#ce8462" d="M-20 10V-6L-14-12H6L12-6V10L7 15H-15Z"/>
		${brow(-5, -4)}
		<path fill="#fff1cd" d="M6 17L0 6Q-1 0 7 6L6-4Q8-11 12-5Q17-11 18-3Q25-5 21 9L17 17Z"/>
		<path fill="none" d="M12-5V1M18-3L17 2M6 17H17"/>`,
	'hero-lasso': `
		<path fill="#ac99bc" d="M11-19Q-6-7 2 6Q7 14 17 10L10 18Q-9 23-17 5Q-24-19 11-19Z"/>
		${brow(-8, -3)}
		<path d="M-6 11Q16 6 16-10" fill="none"/>
		<circle cx="15" cy="-10" r="7" fill="#d65243"/>
		<circle cx="15" cy="-10" r="2" fill="#ffead1" stroke="none"/>`,
	'hero-mandador': `
		<path fill="#fff5db" d="M-19-16H-8L-5-11-2-16H7L12-11V16H-19Z"/>
		<path fill="#ad7c55" d="M-19 11H12V16H-19Z"/>
		${brow(-5, -6)}
		<path fill="#df5644" d="M-4 3L5 2 17-5V16L5 9H-4Z"/>
		<ellipse cx="17" cy="5.5" rx="4" ry="11" fill="currentColor" stroke="#e57e5f"/>`,
	'hero-oolong': `
		<path fill="#976945" d="M-20-10L-11-16H4L13-10V13L4 18H-11L-20 13Z"/>
		<path fill="#e2b77f" d="M-20-10L-11-16H4L13-10 5-7H-11Z"/>
		${brow(-5, 0)}
		<path fill="#f8eaca" d="M7 5L4 1H18L16 5 22 1 19 10Q19 19 10 18Q-1 17 7 5Z"/>
		<path fill="none" d="M8-4Q13-8 9-13M15-7Q20-11 16-16"/>`,
	'hero-undine': `
		<ellipse cx="-14" cy="-2" rx="7" ry="10" fill="none" stroke-width="5"/>
		<path fill="#65aaa6" d="M-9-12Q-24 4-10 15Q0 21 10 14L21-11 14-9 10-4 6-12Z"/>
		<ellipse cx="-1" cy="-13" rx="10" ry="4" fill="currentColor" stroke="#a4dcca"/>
		${brow(-2, -1)}
		<path fill="none" stroke="#d7f0dc" d="M-8 10Q-3 14 5 11"/>`,
	'hero-carambola': `
		<path fill="#fff5da" d="M-21-7L-15-15H5L12-7 1 15H-10Z"/>
		${brow(-5, -6)}
		<path fill="#c0a984" d="M-14 4L-4-1 4 4-4 19Z"/>
		<path fill="#976945" d="M7 17L12 3Q3-2 9-12Q14-18 21-11L18-7 22-6Q23 3 16 4L12 19Z"/>`,
	'warden-manos': `
		<path fill="#d77850" d="M-12 19L-21 1-16-3-10 5V-15H-4V-20H3V-17H10V-13H16V10L12 19Z"/>
		<path fill="none" d="M-4-15V-4M3-17V-4M10-13V-4M-10 5Q-3 9-4 14"/>
		<path stroke-width="3" d="M-3 3H10"/>`,
	'warden-tinaja': `
		<path fill="#c87955" d="M-13-12H13L21 11 11 17H-11L-21 11Z"/>
		<path fill="#e5996c" d="M-7-10H7L11 17H-11Z"/>
		<ellipse cy="-12" rx="14" ry="5" fill="currentColor" stroke="#f9ce92" stroke-width="4"/>`,
	'warden-botijo': `
		<ellipse cx="-11" cy="-4" rx="9" ry="10" fill="none" stroke-width="5"/>
		<path fill="#f3d09a" d="M4-3L17-15 21-9 6 4Z"/>
		<path fill="#d77b52" d="M-7-16H6L12 14 6 19H-7L-12 14Z"/>
		<path fill="#e5996c" d="M-3-15H3L6 19H-7Z"/>
		<ellipse cy="-16" rx="7" ry="3" fill="currentColor" stroke="#f9ce92" stroke-width="3"/>`,
	'warden-fornax': `
		<path fill="#a9583b" d="M-20 17Q-20-12-9-13L-10-19H7L6-13Q19-9 20 17Z"/>
		<path fill="#554149" d="M-14-7L-9-13-10-19H7L6-13 13-7 0-2Z"/>
		<path stroke="#ffe0a6" stroke-width="3" d="M-8-4l3 2M8-4L5-2"/>
		<path fill="#ff8e42" stroke-width="3" d="M-11 17V9Q0-3 11 9V17ZM-4 6V16M4 6V16"/>
		<path fill="#fff2ce" d="M-18 16L-17 5-11 16ZM18 16L17 5 11 16Z"/>`,
	'warden-barquero': `
		<path fill="#8c75a6" d="M-12 9L-6-9H0L6 9Z"/>
		<path fill="#efd29d" d="M-14-8V-13H8V-8Z"/>
		<path fill="#906c53" d="M6 15L14-21 17-20 9 15Z"/>
		<path fill="#cba886" d="M-22 2L-15 3-13 8H13L15 3 22 2 17 17H-17Z"/>`,
	'warden-carillon': `
		<circle cy="-15" r="6" fill="none" stroke-width="4"/>
		<circle cy="14" r="6" fill="currentColor"/>
		<path fill="#ac7751" d="M-15 8L-9-11H9L15 8Z"/>
		<path fill="#f1cd96" d="M-18 7H18V13H-18Z"/>
		<path stroke-width="3" d="M6-8L9 6"/>`,
	'warden-espejo': `
		<path fill="#a390b6" d="M-14-20H14V16H-14Z"/>
		<path fill="#d3e6ee" d="M-10-16H10V13H-10Z"/>
		<path stroke="var(--ui-cream)" stroke-width="4" d="M-7 9L4-13M2 8L7-2"/>
		<path fill="#897886" d="M-17 15H17V20H-17Z"/>`,
	'warden-gnomon': `
		<ellipse cy="11" rx="21" ry="8" fill="#efd4a7"/>
		<path fill="#63527b" d="M-17 11L7 6 1 14Z"/>
		<path fill="#aa94bf" d="M-9 9L2-22 10 9 1 13Z"/>
		<path stroke="#ffedd7" d="M2-10L1 10"/>`,
}

export function creatureStamp(id) {
	if (!Object.hasOwn(faces, id)) return worldStamp(variants[id] ?? id)
	return `<g transform="scale(.05)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">${faces[id]}</g>`
}
