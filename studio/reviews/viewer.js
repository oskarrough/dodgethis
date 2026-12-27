// Shared by every page: the game's back tile (src/core/corner-nav.js, styled as in index.html),
// Studio's section tabs (/studio/nav.js) beside it, and click any picture to see it large (← →
// browse, Esc or a click outside closes). A review goes back to Reviews; Reviews and Studio's tools
// go back to Studio. Tile and tabs fill a page's own `[data-back]` slot, else join a full-height
// tool's header bar ahead of its first heading, else lead the page in a row of their own, so a page keeps one
// header. On a long page, once they scroll away, a folded section tile waits in the top corner.
{
	const review =
		location.pathname.startsWith('/studio/reviews/') &&
		!/^\/studio\/reviews\/(index\.html)?$/.test(location.pathname)
	const back = document.createElement('a')
	back.className = 'page-back'
	back.href = review ? '/studio/reviews/' : '/studio'
	back.title = back.ariaLabel = review ? 'Back to Reviews' : 'Back to Studio'
	back.innerHTML =
		'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5m6-7-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
	const slot = document.querySelector('[data-back]')
	const heading = document.querySelector('h1')
	let row = null
	if (slot) slot.replaceWith(back)
	// A full-height tool (body.app) has no room for another row, so they join its header bar.
	else if (
		document.body.classList.contains('app') &&
		heading &&
		getComputedStyle(heading.parentElement).display.includes('flex')
	) {
		back.classList.add('inline')
		heading.before(back)
	} else {
		row = document.createElement('div')
		row.className = 'page-top'
		back.classList.add('inline')
		row.append(back)
		document.body.prepend(row)
	}
	import('/studio/nav.js').then(({ studioNav }) => {
		const nav = studioNav()
		if (row) row.append(nav)
		else back.after(nav)
		// The corner tile shows only once the tabs have scrolled out of sight.
		const corner = studioNav(undefined, { float: true })
		corner.classList.add('float')
		corner.hidden = true
		document.body.append(corner)
		new IntersectionObserver(([entry]) => {
			corner.hidden = entry.isIntersecting
		}).observe(nav)
	})
}
document.head.insertAdjacentHTML(
	'beforeend',
	`<style>
.page-back{--corner-size:clamp(44px,3.6vw,58px);position:relative;isolation:isolate;display:grid;place-items:center;flex:none;width:var(--corner-size);height:var(--corner-size);margin:0 0 12px;color:#26445f!important;rotate:1deg;background:no-repeat 100% 100%/100% 100% url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><defs><pattern id='h' width='7' height='7' patternUnits='userSpaceOnUse' patternTransform='rotate(28)'><circle cx='3.5' cy='3.5' r='1.75' fill='%2326445f'/></pattern></defs><polygon fill='url(%23h)' points='16.0,20 100.0,14 99.0,100 14.0,98'/></svg>");transition:transform .14s cubic-bezier(.2,1.9,.45,1)}
.page-back.inline{margin:0}
.page-top{display:flex;align-items:center;flex-wrap:wrap;gap:12px 18px;margin:0 0 18px}
html{overflow-x:clip}
body>.page-top{box-sizing:border-box;margin:0 calc(50% - 50vw) 18px;padding:12px 16px 0}
.page:has(>.page-top:first-child){padding-top:0}
.page-back+.studio-nav{display:flex;align-items:center;align-self:flex-start;height:var(--head)}
.page-back::before,.page-back::after{content:'';position:absolute;inset:0 5px 5px 0;pointer-events:none;background:no-repeat 0 0/100% 100%}
.page-back::before{z-index:-1;background-color:#fbf0d9;clip-path:polygon(4% 5%,55% 8%,97% 3%,94% 50%,98% 95%,45% 92%,3% 97%,7% 44%)}
.page-back::after{background-image:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none' fill='none' stroke='%2326445f' stroke-width='1.6' stroke-linejoin='round' stroke-linecap='round'><polygon vector-effect='non-scaling-stroke' points='4,5 55,8 97,3 94,50 98,95 45,92 3,97 7,44'/><path vector-effect='non-scaling-stroke' d='M3 97 0.5 99.5'/></svg>")}
.page-back svg{display:block;width:50%;translate:-2px -2px}
.page-back:active{transform:translate(2px,2px)}
.page-back:focus-visible{outline:2px solid #26445f;outline-offset:3px}
.media{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px}
.media :is(img,video){aspect-ratio:16/10}
main img:not(a img),.media img{cursor:zoom-in}
dialog.viewer{width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#111e;color:#ddd}
dialog.viewer img{display:block;width:100%;height:calc(100% - 32px);object-fit:contain;margin:0;padding:0;cursor:default;border:0;background:none;aspect-ratio:auto}
dialog.viewer p{margin:0;text-align:center;line-height:32px}
</style>`,
)
const viewer = document.createElement('dialog')
viewer.className = 'viewer'
viewer.innerHTML = '<img /><p></p>'
document.body.append(viewer)
let imgs = []
let index = 0
const show = (i) => {
	index = (i + imgs.length) % imgs.length
	viewer.querySelector('img').src = imgs[index].currentSrc || imgs[index].src
	viewer.querySelector('p').textContent =
		`${index + 1} / ${imgs.length} · ${imgs[index].alt} · ← → to browse, Esc to close`
}
const viewable = (el) => el.tagName === 'IMG' && !el.closest('dialog, a, button')
document.addEventListener('click', (e) => {
	if (viewable(e.target)) {
		imgs = [...document.querySelectorAll('img')].filter(viewable)
		show(imgs.indexOf(e.target))
		viewer.showModal()
	} else if (e.target.closest('dialog.viewer')) viewer.close()
})
document.addEventListener('keydown', (e) => {
	if (!viewer.open) return
	if (e.key === 'ArrowRight') show(index + 1)
	if (e.key === 'ArrowLeft') show(index - 1)
})
