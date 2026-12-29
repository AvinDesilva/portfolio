import {
	AmbientLight,
	DirectionalLight,
	Group,
	Mesh,
	MeshLambertMaterial,
	OrthographicCamera,
	Scene,
	Vector3,
	type Camera,
	type Material
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ballDepth } from './bend';
import { smooth } from './ease';
import { shines } from './glow';
import { along, hearts, homes, places, R, SPACE, star } from './globe';
import { plans } from './islands/plan';
import { Batch } from './kit';
import { globe } from './land';
import { craters, CUTS, noise, reliefOf } from './relief';

/** The hero's rocket lands on a small moon that circles the workshop. */
const MOON = 2.3;
const STAR = 1.9;
/** Seconds for one round, and how far it is from the workshop's middle. */
const MONTH = 84;
const ORBIT = 13.6;
/** How its round is tilted: low between the planets, and high on the other side. */
const LEANS = 0.8;
/** Where on its round the rocket lands, seen from the side of the library. The front is a quarter ahead. */
const LANDS = 0.5;
const right = homes.library.clone().sub(homes.workshop).setY(0).normalize();
const front = new Vector3(-right.z, 0, right.x);
const low = right.clone().multiplyScalar(Math.cos(LEANS)).setY(-Math.sin(LEANS));
/** Where the moon is, `t` seconds after the rocket has landed. It goes the way the planets spin. */
export function moonAt(t: number, to: Vector3) {
	const a = LANDS - (t / MONTH) * Math.PI * 2;
	to.set(0, 0, 0)
		.addScaledVector(low, Math.cos(a) * ORBIT)
		.addScaledVector(front, Math.sin(a) * ORBIT);
	return along(to).add(hearts.workshop);
}

/** The ground of both planets, in one draw. What stands on them is bent around it. */
export function planets(material: Material) {
	const grounds = [
		globe(R, CUTS, 3, ['#4a2a78', '#7a48b0', '#a565cf'], reliefOf(plans.workshop)),
		globe(R, CUTS, 8, ['#0c5a58', '#15897a', '#37b68c'], reliefOf(plans.library))
	];
	grounds.forEach((g, i) => g.translate(i ? places.library.x : places.workshop.x, 0, 0));
	const mesh = new Mesh(mergeGeometries(grounds), material);
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.frustumCulled = false;
	mesh.customDepthMaterial = ballDepth;
	return mesh;
}

/** The moon. Call `move` once the planets are in their places. */
export function moon(material: Material) {
	const dent = craters(5, 9, () => true);
	const bumps = noise(5);
	const relief = (way: Vector3) => {
		const dip = dent(way);
		const { x, y, z } = way;
		return { land: bumps(x * 4, y * 4, z * 4) * 0.05 - dip * MOON, dip: Math.max(0, dip) };
	};
	const mesh = new Mesh(globe(MOON, 9, 5, ['#8d8fa8', '#c3c4d6', '#dcdcea'], relief), material);
	mesh.frustumCulled = false;
	return {
		mesh,
		/** `size` is how big it is drawn. */
		move(t: number, size: number) {
			moonAt(t, mesh.position).z += SPACE;
			mesh.scale.setScalar(Math.max(0.0001, size));
			mesh.visible = size > 0.01;
		}
	};
}

/** The star that the planets go around: a rough ball of a few bright faces that slowly turns. */
export function sunball(material: Material) {
	const flat = () => ({ land: 0, dip: 0 });
	const mesh = new Mesh(globe(STAR, 2, 2, ['#ffffff', '#ffc79c', '#ffffff'], flat), material);
	mesh.frustumCulled = false;
	return {
		mesh,
		move(t: number) {
			mesh.position.copy(star).z += SPACE;
			mesh.rotation.set(t * 0.05, t * 0.13, 0);
			mesh.scale.setScalar(1 + Math.sin(t * 0.9) * 0.025);
		}
	};
}

/** The rocket of the hero. It is drawn over everything else, in pixels of the page. */
export function createRocket() {
	const scene = new Scene();
	const camera = new OrthographicCamera(0, 1, 0, -1, -500, 500);
	const sun = new DirectionalLight('#ffffff', 2.6);
	sun.position.set(-1, 0.6, 1.2);
	scene.add(sun, new AmbientLight('#b9b4ff', 1.3));
	const b = new Batch();
	b.cyl(0.42, 0.34, 0.5, '#e9edf5', 0, -0.9, 0, 8);
	b.cyl(0.42, 0.42, 0.7, '#e9edf5', 0, -0.4, 0, 8);
	b.cyl(0.43, 0.43, 0.14, '#ef5a4a', 0, -0.32, 0, 8);
	b.cyl(0.27, 0.42, 0.4, '#ef5a4a', 0, 0.3, 0, 8);
	b.cyl(0, 0.27, 0.45, '#ef5a4a', 0, 0.7, 0, 8);
	b.cyl(0.2, 0.28, 0.16, '#596480', 0, -1.05, 0, 8);
	for (let i = 0; i < 4; i++)
		b.at(0, 0, 0, (i * Math.PI) / 2 + 0.4, () => {
			b.box(0.1, 0.55, 0.5, '#ef5a4a', 0, -1.15, 0.5, [0.35, 0, 0]);
		});
	b.at(0, 0.02, 0, 0.35, () => {
		b.cyl(0.2, 0.2, 0.08, '#ffc94a', 0, 0.06, 0.4, 8, [Math.PI / 2, 0, 0]);
		b.cyl(0.14, 0.14, 0.1, '#58d8ff', 0, 0.06, 0.42, 8, [Math.PI / 2, 0, 0]);
	});
	const paint = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
	const body = b.build(shines(paint), false);
	const f = new Batch();
	f.cyl(0.24, 0, 1, '#ff8a2a', 0, -1, 0, 6);
	f.cyl(0.13, 0, 0.6, '#fff2a8', 0, -0.6, 0.12, 6);
	const flameMaterial = new MeshLambertMaterial({
		vertexColors: true,
		emissive: '#ff9a3a',
		emissiveIntensity: 0.8
	});
	const flame = f.build(shines(flameMaterial, 1), false);
	flame.position.y = -1.05;
	const ship = new Group();
	ship.add(body, flame);
	scene.add(ship);
	const v = new Vector3();
	return {
		scene,
		camera,
		/**
		 * `k` is how far it has flown, from 0 in the hero to 1 on the moon, `span` how much of the world a pixel shows, and
		 * `moon` where that is and how big. Returns how deep in the picture it stands there, from 0 to 1.
		 */
		place(
			k: number,
			width: number,
			height: number,
			t: number,
			view: Camera,
			span: number,
			moon: { t: number; size: number }
		) {
			camera.right = width;
			camera.bottom = -height;
			camera.updateProjectionMatrix();
			moonAt(moon.t, v).y += MOON * moon.size;
			v.project(view);
			// The view is only that far down once it has arrived, so where it lands moves up with it
			const lx = ((v.x + 1) / 2) * width;
			const ly = ((1 - v.y) / 2) * height;
			const big = Math.min(width, height) < 600 ? 30 : 38;
			const sx = width / 2;
			const sy = height - 92 + Math.sin(t * 2.2) * 5 * (1 - Math.min(1, k * 8));
			// As large as fits the moon, however near that is
			const land = (1.15 * Math.max(0.0001, moon.size)) / span;
			// Dives first, then waits for the moon to come up under it
			const down = smooth(Math.min(1, k / 0.25));
			const settle = smooth(Math.min(1, Math.max(0, (k - 0.62) / 0.38)));
			const midx = sx + Math.sin(k * Math.PI * 2) * width * 0.09;
			const midy = sy + (height * 0.44 - sy) * smooth(Math.min(1, k / 0.6));
			const x = midx + (lx - midx) * settle;
			const y = midy + (ly - land * 1.1 - midy) * settle;
			const scale = big + (land - big) * settle;
			ship.position.set(x, -y, 0);
			ship.scale.setScalar(scale);
			// Nose down while it dives, and upright again to land. Drawn from slightly above.
			const over = down * (1 - smooth(Math.min(1, Math.max(0, (k - 0.55) / 0.3))));
			ship.rotation.set(0.35, 0, 0);
			ship.rotateZ(over * Math.PI + Math.cos(k * Math.PI * 2) * 0.25 * over);
			body.rotation.y = t * 0.9;
			const burn = k > 0.002 && k < 0.985 ? 1 : 0.35 * (k < 0.5 ? 1 : 0);
			flame.scale.set(1, Math.max(0.001, burn * (0.85 + 0.25 * Math.sin(t * 47))), 1);
			flame.visible = burn > 0;
			return (v.z + 1) / 2;
		}
	};
}
