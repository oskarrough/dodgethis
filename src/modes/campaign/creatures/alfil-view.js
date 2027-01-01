import { alfilFigure } from './alfil-figure.js'
import { alfilPose } from './alfil.js'
import { facing } from './weight.js'

// Roster view for Alfils: draws every Alfil from the recorded frame so live play and replays match.
export function createAlfilsView(root) {
	const figures = []
	return {
		draw({ alfils, t }) {
			const list = Array.isArray(alfils) ? alfils : []
			while (figures.length < list.length) {
				const fig = alfilFigure()
				root.add(fig.root)
				figures.push(fig)
			}
			figures.forEach((fig, i) => {
				const a = list[i]
				fig.root.visible = !!a
				if (!a) return
				fig.root.position.set(a.x, a.y ?? 0, a.z)
				const pose = alfilPose(a, t)
				fig.root.rotation.y = facing(a, Math.max(pose.coil, pose.lunge))
				fig.draw(pose)
			})
		},
		dispose() {
			for (const fig of figures) fig.dispose()
		},
	}
}
