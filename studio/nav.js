// Studio's sections, one click apart from anywhere in Studio: six cut-paper tabs where they fit,
// folded into one tile naming the current section (and a paper menu of all six) where they don't.
// Plain module with no imports, so the static tool pages load it as-is and the game bundles it.
// Units and the Studio-opened editor mount it `fixed` between the back tile and the corner tiles;
// the tool and review pages get it from /studio/reviews/viewer.js beside their back tile.

const SECTIONS = [
	['units', 'Units', '/studio'],
	['levels', 'Levels', '/studio/levels/'],
	['sound', 'Sound', '/studio/sound/'],
	['type', 'Type', '/studio/type/'],
	['interface', 'Interface', '/studio/interface/'],
	['reviews', 'Reviews', '/studio/reviews/'],
]

// Which section an address belongs to, for pages that don't say.
function sectionOf(loc = location) {
	const path = loc.pathname
	const tool = path.match(/^\/studio\/(\w+)/)?.[1]
	if (tool) return tool
	const params = new URLSearchParams(loc.search)
	if (params.has('editor')) return 'levels'
	return 'units'
}

const CARET =
	'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9l7 7 7-7"/></svg>'

export function studioNav(current = sectionOf(), { fixed = false } = {}) {
	addStyle()
	const nav = document.createElement('nav')
	nav.className = 'studio-nav' + (fixed ? ' fixed' : '')
	nav.ariaLabel = 'Studio'
	const link = ([id, name, href], cls) =>
		`<a class="${cls}" href="${href.replace(/&/g, '&amp;')}"${id === current ? ' aria-current="page"' : ''}>${name}</a>`
	const here = SECTIONS.find(([id]) => id === current) ?? SECTIONS[0]
	nav.innerHTML = `<div class="studio-nav-tabs">${SECTIONS.map((s) => link(s, 'studio-nav-tab')).join('')}</div><details class="studio-nav-fold"><summary class="studio-nav-tab">${here[1]} ${CARET}</summary><div class="studio-nav-menu">${SECTIONS.map((s) => link(s, 'studio-nav-item')).join('')}</div></details>`
	const fold = nav.querySelector('details')
	const close = (e) => {
		if (!fold.open) return
		if (e.type === 'keydown' ? e.key === 'Escape' : !fold.contains(e.target)) {
			fold.open = false
			if (e.type === 'keydown') {
				e.stopImmediatePropagation()
				fold.querySelector('summary').focus()
			}
		}
	}
	document.addEventListener('pointerdown', close, true)
	document.addEventListener('keydown', close, true)
	nav.dispose = () => {
		document.removeEventListener('pointerdown', close, true)
		document.removeEventListener('keydown', close, true)
		nav.remove()
	}
	return nav
}

function addStyle() {
	if (document.getElementById('studio-nav-style')) return
	const style = document.createElement('style')
	style.id = 'studio-nav-style'
	style.textContent = CSS
	document.head.append(style)
}

const SHADOW = (points) =>
	`url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><defs><pattern id='h' width='7' height='7' patternUnits='userSpaceOnUse' patternTransform='rotate(28)'><circle cx='3.5' cy='3.5' r='1.75' fill='%2326445f'/></pattern></defs><polygon fill='url(%23h)' points='${points}'/></svg>")`

const CSS = `
.studio-nav{--head:clamp(44px,3.6vw,58px);--ink:var(--ui-text,#26445f);--paper:var(--ui-paper,#fbf0d9);--wash:var(--ui-wash,#f6cf9c);font:700 15px/1 var(--action-font,'Redaction page',Georgia,serif);color:var(--ink)}
.studio-nav-tabs{display:flex;flex-wrap:wrap;gap:6px}
.studio-nav-fold{display:none;position:relative}
.studio-nav-tab{--tint:var(--paper);position:relative;isolation:isolate;display:inline-flex;align-items:center;gap:8px;min-height:36px;box-sizing:border-box;padding:6px 16px 10px 12px;margin:1px 0;color:var(--ink)!important;text-decoration:none!important;cursor:pointer;list-style:none;background:no-repeat 100% 100%/100% 100% ${SHADOW('6,22 100,16 98,100 4,97')};transition:transform .14s cubic-bezier(.2,1.9,.45,1)}
.studio-nav .studio-nav-tab,.studio-nav .studio-nav-item{text-transform:none;letter-spacing:normal;border:0;border-radius:0;box-shadow:none;background-color:transparent}
.studio-nav .studio-nav-tab{font:inherit}
.studio-nav-tab::-webkit-details-marker{display:none}
.studio-nav-tab::marker{content:''}
.studio-nav-tab::before,.studio-nav-tab::after{content:'';position:absolute;inset:0 5px 5px 0;pointer-events:none;background:no-repeat 0 0/100% 100%}
.studio-nav-tab::before{z-index:-1;background-color:var(--tint);clip-path:polygon(4% 5%,55% 8%,97% 3%,94% 50%,98% 95%,45% 92%,3% 97%,7% 44%)}
summary.studio-nav-tab{--tint:var(--wash)}
.studio-nav .studio-nav-tab[aria-current]{background:none;border-image:url(/splash/wash-day.webp) 0 48 fill/0 20px/7px 9px 5px}
.studio-nav-tab[aria-current]::before,.studio-nav-tab[aria-current]::after{display:none}
.studio-nav-tab:active{transform:translate(2px,2px)}
.studio-nav-tab:focus-visible,.studio-nav-item:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
@media (hover:hover){.studio-nav-tab:not([aria-current]):hover{--tint:color-mix(in srgb,var(--wash) 45%,var(--paper))}.studio-nav-item:not([aria-current]):hover{translate:0 -2px}}
.studio-nav-tab svg{width:13px;height:13px;transition:rotate .12s}
.studio-nav-fold[open] svg{rotate:180deg}
.studio-nav-menu{position:absolute;z-index:30;top:calc(100% + 6px);left:0;min-width:180px;padding:6px 0;background:var(--paper);border:1.5px solid var(--ink);border-radius:10px;box-shadow:0 10px 30px #0006}
.studio-nav-item{display:block;padding:9px 16px;font:400 17px/1.25 var(--body-font,'Redaction page',Georgia,serif);color:var(--ink)!important;text-decoration:none!important}
.studio-nav-item[aria-current]{border-image:url(/splash/wash-day.webp) 0 48 fill/0 20px/0 stretch}
.studio-nav.float{position:fixed;top:12px;right:12px;z-index:40}
.studio-nav.float .studio-nav-tabs{display:none}
.studio-nav.float .studio-nav-fold{display:block}
.studio-nav.float .studio-nav-menu{left:auto;right:0}
.studio-nav[hidden]{display:none}
.studio-nav.fixed{position:fixed;top:12px;left:calc(16px + var(--head) + 18px);height:var(--head);display:flex;align-items:center;z-index:20;pointer-events:auto}
@media (max-width:860px){.studio-nav.fixed .studio-nav-tabs{display:none}.studio-nav.fixed .studio-nav-fold{display:block}}
@media (max-width:480px){.studio-nav-tabs{display:none}.studio-nav-fold{display:block}}
.studio-nav-tab:nth-child(1){rotate:-2deg}
.studio-nav-tab:nth-child(1)::before{clip-path:polygon(3% 9%,40% 4%,97% 7%,95% 47%,98% 93%,55% 97%,4% 94%,1% 50%)}
.studio-nav-tab:nth-child(1)::after{background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none' fill='none' stroke='%2326445f' stroke-width='1.6' stroke-linejoin='round'><polygon vector-effect='non-scaling-stroke' points='3,9 40,4 97,7 95,47 98,93 55,97 4,94 1,50'/></svg>")}
.studio-nav-tab:nth-child(2){rotate:1.5deg}
.studio-nav-tab:nth-child(2)::before{clip-path:polygon(2% 4%,60% 8%,98% 3%,96% 52%,97% 96%,38% 92%,3% 97%,5% 46%)}
.studio-nav-tab:nth-child(2)::after{background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none' fill='none' stroke='%2326445f' stroke-width='1.6' stroke-linejoin='round'><polygon vector-effect='non-scaling-stroke' points='2,4 60,8 98,3 96,52 97,96 38,92 3,97 5,46'/></svg>")}
.studio-nav-tab:nth-child(3){rotate:-1deg}
.studio-nav-tab:nth-child(3)::before{clip-path:polygon(4% 7%,35% 3%,96% 8%,98% 55%,94% 95%,62% 98%,2% 93%,3% 40%)}
.studio-nav-tab:nth-child(3)::after{background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none' fill='none' stroke='%2326445f' stroke-width='1.6' stroke-linejoin='round'><polygon vector-effect='non-scaling-stroke' points='4,7 35,3 96,8 98,55 94,95 62,98 2,93 3,40'/></svg>")}
.studio-nav-tab:nth-child(4){rotate:2deg}
.studio-nav-tab:nth-child(4)::before{clip-path:polygon(1% 5%,52% 9%,95% 4%,98% 44%,96% 97%,45% 93%,5% 96%,2% 55%)}
.studio-nav-tab:nth-child(4)::after{background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none' fill='none' stroke='%2326445f' stroke-width='1.6' stroke-linejoin='round'><polygon vector-effect='non-scaling-stroke' points='1,5 52,9 95,4 98,44 96,97 45,93 5,96 2,55'/></svg>")}
.studio-nav-tab:nth-child(5){rotate:-1.5deg}
.studio-nav-tab:nth-child(5)::before{clip-path:polygon(3% 3%,45% 7%,98% 6%,94% 50%,98% 92%,30% 97%,2% 95%,5% 48%)}
.studio-nav-tab:nth-child(5)::after{background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none' fill='none' stroke='%2326445f' stroke-width='1.6' stroke-linejoin='round'><polygon vector-effect='non-scaling-stroke' points='3,3 45,7 98,6 94,50 98,92 30,97 2,95 5,48'/></svg>")}
.studio-nav-tab:nth-child(6){rotate:1deg}
.studio-nav-tab:nth-child(6)::before{clip-path:polygon(2% 8%,65% 3%,97% 5%,96% 48%,95% 94%,50% 98%,4% 92%,1% 45%)}
.studio-nav-tab:nth-child(6)::after{background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none' fill='none' stroke='%2326445f' stroke-width='1.6' stroke-linejoin='round'><polygon vector-effect='non-scaling-stroke' points='2,8 65,3 97,5 96,48 95,94 50,98 4,92 1,45'/></svg>")}
`
