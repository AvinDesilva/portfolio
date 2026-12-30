import {
	AmbientLight,
	DirectionalLight,
	Group,
	Mesh,
	MeshLambertMaterial,
	OrthographicCamera,
	Quaternion,
	Scene,
	Vector3,
	type Camera,
	type Material
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ballDepth } from './bend';
import { smooth } from './ease';
import { shines } from './glow';
import { out, places, R, round, SPACE, type Flat } from './globe';
import { ground, plans } from './islands/plan';
import { Batch } from './kit';
import { globe } from './land';
import { CUTS, reliefOf } from './relief';

/** Where the hero's rocket lands on the library, on the flat map, and how high the floor is there. */
const LANDS: Flat = {
	x: places.library.x + plans.library.sites.landing.at[0],
	z: plans.library.sites.landing.at[1]
};
/** How big it is there, and how high its middle is above its fins. */
const BIG = 1.5;
const FINS = 1.24;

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

/**
 * The rocket of the hero. While it flies it is drawn over everything else, in pixels of the page. Once it has landed,
 * `parked` stands on the planet in its place.
 */
export function createRocket(material: Material) {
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
	const parked = new Mesh(body.geometry, material);
	parked.frustumCulled = false;
	parked.scale.setScalar(BIG);
	const up = out(LANDS);
	parked.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), up);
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
	const [flies, stands] = [new Quaternion(), new Quaternion()];
	return {
		scene,
		camera,
		parked,
		/**
		 * `k` is how far it has flown, from 0 in the hero to 1 on the library, and `span` how much of the world a pixel
		 * shows.
		 */
		place(k: number, width: number, height: number, t: number, view: Camera, span: number) {
			camera.right = width;
			camera.bottom = -height;
			camera.updateProjectionMatrix();
			round(LANDS, ground(LANDS.x, LANDS.z) + FINS * BIG, v);
			parked.position.copy(v).z += SPACE;
			parked.visible = k >= 1;
			v.project(view);
			// The view is only that far down once it has arrived, so where it lands moves up with it
			const lx = ((v.x + 1) / 2) * width;
			const ly = ((1 - v.y) / 2) * height;
			const big = Math.min(width, height) < 600 ? 30 : 38;
			const sx = width / 2;
			const sy = height - 92 + Math.sin(t * 2.2) * 5 * (1 - Math.min(1, k * 8));
			const land = BIG / span;
			// Dives first, then waits for the planet to come up under it
			const down = smooth(Math.min(1, k / 0.25));
			const settle = smooth(Math.min(1, Math.max(0, (k - 0.62) / 0.38)));
			const midx = sx + Math.sin(k * Math.PI * 2) * width * 0.09;
			const midy = sy + (height * 0.44 - sy) * smooth(Math.min(1, k / 0.6));
			ship.position.set(midx + (lx - midx) * settle, -(midy + (ly - midy) * settle), 0);
			ship.scale.setScalar(big + (land - big) * settle);
			// Nose down while it dives, and upright again to land. Drawn from slightly above.
			const over = down * (1 - smooth(Math.min(1, Math.max(0, (k - 0.55) / 0.3))));
			ship.rotation.set(0.35, 0, 0);
			ship.rotateZ(over * Math.PI + Math.cos(k * Math.PI * 2) * 0.25 * over);
			// Comes to stand on the round ground as it is seen from here
			stands.copy(view.quaternion).invert().multiply(parked.quaternion);
			ship.quaternion.copy(flies.copy(ship.quaternion).slerp(stands, settle));
			body.rotation.y = Math.sin(t * 0.7) * 1.1 * (1 - settle);
			const burn = k > 0.002 && k < 0.985 ? 1 : 0.35 * (k < 0.5 ? 1 : 0);
			flame.scale.set(1, Math.max(0.001, burn * (0.85 + 0.25 * Math.sin(t * 47))), 1);
			flame.visible = burn > 0;
		}
	};
}
