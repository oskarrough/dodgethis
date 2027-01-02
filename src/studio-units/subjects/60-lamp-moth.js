import * as THREE from 'three'
import { addLampMoths } from '../../modes/campaign/courts/lamp-moths.js'

function studioLampMoth() {
	return {
		id: 'lamp-moth',
		name: 'Lamp moth',
		group: 'world',
		actions: [
			{ id: 'ride', name: 'On the wheel', end: 4, markers: [] },
			{ id: 'peek', name: 'Caught', end: 2, markers: [] },
		],
		build(holder) {
			// Keep the wheel and shelf offstage; bring only the first rider into view.
			const wheel = new THREE.Group()
			new THREE.Group().add(wheel)
			const perch = new THREE.Group()
			holder.add(perch)
			let moths, age, clip
			return {
				draw(t, action) {
					if (clip !== action || t < age) {
						moths?.lead.removeFromParent()
						moths?.dispose()
						moths = addLampMoths(wheel, wheel.position, wheel.position, 0)
						perch.add(moths.lead)
						if (action === 'peek') moths.notice()
						age = 0
						clip = action
					}
					moths.draw(t - age, action === 'ride' ? 5 : 0, 0, true)
					moths.lead.position.z = 0
					age = t
				},
				dispose: () => moths?.dispose(),
			}
		},
	}
}

export const subjects = [studioLampMoth()]
