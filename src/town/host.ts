import {
	AmbientLight,
	BufferGeometry,
	Color,
	DirectionalLight,
	Float32BufferAttribute,
	Mesh,
	Object3D,
	OrthographicCamera,
	Scene,
	type Material
} from 'three';
import { Crowd, Troop } from './crowd';
import { smooth } from './ease';
import { SPACE } from './globe';
import { Batch, clamp } from './kit';
import type { createLooks } from './looks';
import { Monkey, SIZE } from './monkey';

/** When, in seconds after it sets off: it has stopped, the pilot pulls the lever, and the lamp and the picture come on. */
const STOP = 1.2;
const PULL = 1.4;
const LAMP = 1.7;
export const SHOWN = 2;
/** Seconds until all of that is over. */
export const HOSTED = 3.4;

/** How big a unit of the saucer is on the page, for each pixel that the picture is wide. */
const UNIT = 0.2;
/** How high the lamp under the saucer is. */
const LENS = -0.78;
/** Where the lever turns, how long it is, and how far it leans before and after it is pulled. */
const LEVER = { x: 0.62, y: 0.24, z: 0.34, long: 0.42, off: -0.65, on: 0.6 };
/** How far the saucer is tipped to the front, so that you see its deck. */
const TIPPED = 0.3;

const HULL = '#7a48b0';
const TRIM = '#ffc94a';

/** The saucer of the hero, with flat plates, fins and a lamp below. The one at the planets is round and silver. */
function hull(material: Material) {
	const b = new Batch();
	b.cyl(0.3, 0.24, 0.16, '#27406e', 0, LENS, 0, 8);
	b.cyl(0.38, 0.3, 0.14, TRIM, 0, LENS + 0.14, 0, 8);
	b.cyl(1.02, 0.4, 0.34, '#4a2a78', 0, -0.5, 0, 10);
	b.cyl(1.5, 1.02, 0.18, HULL, 0, -0.17, 0, 10);
	b.cyl(1.55, 1.55, 0.09, TRIM, 0, 0, 0, 10);
	b.cyl(0.86, 1.46, 0.17, '#a565cf', 0, 0.08, 0, 10);
	b.cyl(0.78, 0.84, 0.1, TRIM, 0, 0.23, 0, 10);
	b.cyl(0.7, 0.7, 0.02, '#27406e', 0, 0.32, 0, 10);
	for (const s of [-1, 1])
		b.at(0, 0, 0, s * 2.35, () => {
			b.box(0.1, 0.5, 0.5, HULL, 0, 0.1, 1.12, [0.5, 0, 0]);
			b.box(0.12, 0.14, 0.42, TRIM, 0, 0.55, 1.36, [0.5, 0, 0]);
		});
	b.rod([-0.62, 0.2, -0.5], [-0.78, 1.15, -0.62], 0.03, '#e9edf5', 5);
	b.box(0.3, 0.14, 0.24, '#596480', LEVER.x, LEVER.y - 0.06, LEVER.z);
	return b.build(material, false);
}

/** The corners of the picture, as `.picture` in style.css cuts it, from its middle and for a width of 1. */
const CORNERS = [
	[-0.2, 0.5],
	[0.2, 0.5],
	[0.5, 0.2],
	[0.5, -0.2],
	[0.2, -0.5],
	[-0.2, -0.5],
	[-0.5, -0.2],
	[-0.5, 0.2]
];
/** How wide the light is at the lamp, and how much wider than the picture where it falls on that. */
const NARROW = 0.26;
const RIM = 1.045;

/**
 * The light from the lamp. It has as many sides as the picture: they widen to its corners, and a bright rim goes around
 * it. The third number of each point is how strong the light is there, from 0 to 1.
 */
function light(material: Material) {
	const at: number[] = [];
	/** Which points are at the lamp, and on which side of it. */
	const lamp: [i: number, side: number][] = [];
	const wide = 1 / UNIT;
	type Spot = [corner: number, strong: number, size?: number];
	const corner = ([k, strong, size = RIM]: Spot) =>
		at.push(CORNERS[k][0] * wide * size, CORNERS[k][1] * wide * size, strong);
	const source = (side: number, strong: number) => {
		lamp.push([at.length / 3, side]);
		at.push(0, 0, strong);
	};
	// The front one, and one on each side of it
	(source(-1, 1), corner([0, 0.55]), corner([1, 0.55]));
	(source(-1, 1), corner([1, 0.55]), source(1, 1));
	(source(-1, 0.6), corner([7, 0.22]), corner([0, 0.32]));
	(source(1, 0.6), corner([1, 0.32]), corner([2, 0.22]));
	for (let k = 0; k < 8; k++) {
		const next = (k + 1) % 8;
		(at.push(0, 0, 0.12), corner([next, 0.3]), corner([k, 0.3]));
		(corner([k, 1]), corner([k, 1, 0.99]), corner([next, 1]));
		(corner([next, 1]), corner([k, 1, 0.99]), corner([next, 1, 0.99]));
	}
	const { r, g, b } = new Color('#8df3ff');
	const geometry = new BufferGeometry();
	const position = new Float32BufferAttribute(at, 3);
	geometry.setAttribute('position', position);
	geometry.setAttribute(
		'color',
		new Float32BufferAttribute(
			at.map((_, i) => [r, g, b][i % 3]),
			3
		)
	);
	const mesh = new Mesh(geometry, material);
	mesh.frustumCulled = false;
	return {
		mesh,
		/** Puts the lamp at a place, seen from the middle of the picture. */
		from(x: number, y: number) {
			for (const [i, side] of lamp) position.setXY(i, x + side * NARROW, y);
			position.needsUpdate = true;
		}
	};
}

/** The monkey who flies in with the hero, stops over the picture and projects it. Drawn over everything else. */
export function createHost(looks: ReturnType<typeof createLooks>) {
	const scene = new Scene();
	const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 100);
	camera.position.z = 50;
	scene.add(new DirectionalLight('#ffffff', 2.5), new AmbientLight('#b9b4ff', 1.4));

	const crowd = new Crowd();
	const crew = crowd.add(new Troop());
	// Out in space, where nothing is bent around a planet
	crew.node.position.z = SPACE;
	const who = new Monkey(crew, { fur: '#8c5230', top: '#3b8f96', glasses: true, tail: 'tailHook' });
	const saucer = new Object3D();
	crew.node.add(saucer);
	saucer.add(who.root);
	who.root.position.set(0, 0.3, 0);
	who.sit(0.2);
	who.aloft();
	const rim = Array.from({ length: 10 }, (_, i) => {
		const a = ((i + 0.5) / 10) * Math.PI * 2;
		const lamp = who.joint(saucer, Math.sin(a) * 1.3, -0.1, Math.cos(a) * 1.3);
		lamp.rotation.y = a;
		who.hang('spark', lamp, i % 2 ? '#58f0c8' : '#ff8d7a', [0.2, 0.1, 0.1]);
		return lamp;
	});
	const tip = who.joint(saucer, -0.78, 1.2, -0.62);
	who.hang('spark', tip, '#ff5a5a', [0.12, 0.12, 0.12]);
	const lens = who.joint(saucer, 0, LENS - 0.02);
	who.hang('spark', lens, '#8df3ff', [0.34, 0.1, 0.34]);
	const lever = who.joint(saucer, LEVER.x, LEVER.y, LEVER.z);
	who.hang('box', lever, '#e9edf5', [0.05, LEVER.long, 0.05], [0, LEVER.long / 2, 0]);
	who.hang('dot', lever, '#ef5a4a', [0.1, 0.1, 0.1], [0, LEVER.long, 0]);

	const body = hull(looks.plates);
	const beam = light(looks.beam);
	body.position.z = beam.mesh.position.z = SPACE;
	scene.add(
		crowd.build(looks.guest, looks.spark, undefined, looks.helmet, looks.shade),
		body,
		beam.mesh
	);
	crowd.rise(() => 1);

	/** Where it is on its way, from the left edge of the page, which it leaves small, to 0 for over the picture. */
	const path = (s: number) => {
		const k = clamp(s / STOP, 0, 1);
		// Goes a little too far, and comes back
		const x = (1 - k) ** 2.2 * (1 - 1.25 * k * k) - Math.sin(k * Math.PI) ** 2 * k ** 3 * 0.12;
		return { x, y: Math.sin(k * Math.PI * 1.15) * (1 - k) ** 0.8, near: 0.35 + 0.65 * smooth(k) };
	};
	/** How far the glitch has got that pointing at the picture sets off, from 0 to 1. */
	let upset = 0;

	/** Puts a hand on a place on the saucer. */
	const hold = (side: 0 | 1, x: number, y: number, z: number) => {
		const { root, body } = who;
		who.grab(
			side,
			(x - root.position.x) / SIZE - body.position.x,
			(y - root.position.y) / SIZE - body.position.y,
			(z - root.position.z) / SIZE - body.position.z,
			[side ? 1 : -1, -0.4, -0.4]
		);
	};

	return {
		scene,
		camera,
		/**
		 * `s` is how long ago it set off, and `t` the time. `at` is where the picture is, in pixels of the page, and `free`
		 * the room for the saucer above it. `glitch` says whether the picture is being pointed at.
		 */
		place(
			s: number,
			t: number,
			dt: number,
			width: number,
			height: number,
			at: { x: number; y: number; size: number; free: number },
			glitch: boolean
		) {
			const unit = at.size * UNIT;
			camera.left = -width / unit / 2;
			camera.right = -camera.left;
			camera.top = height / unit / 2;
			camera.bottom = -camera.top;
			camera.position.z = 50;
			camera.updateProjectionMatrix();
			camera.updateMatrixWorld();
			upset += ((glitch ? 1 : 0) - upset) * (1 - Math.exp(-dt * 8));

			// The middle of the picture, and of the saucer once it has stopped
			const px = (at.x + at.size / 2 - width / 2) / unit;
			const top = (height / 2 - at.y) / unit;
			const home = top + at.free / unit - 1.95;
			const p = path(s);
			const soon = path(s + 0.12);
			const far = px + width / unit / 2 + 2;
			const still = smooth((s - STOP + 0.5) / 0.6);
			saucer.position.set(
				px - p.x * far,
				home - p.y * Math.min(3.2, (height / unit) * 0.3) + Math.sin(t * 1.5) * 0.07 * still,
				0
			);
			const speed = (p.x - soon.x) * far;
			const rock = Math.max(0, s - STOP + 0.35);
			saucer.rotation.set(
				TIPPED,
				0,
				clamp(-speed * 0.22, -0.45, 0.45) +
					Math.sin(rock * 7) * Math.exp(-rock * 2.6) * 0.2 * smooth(rock * 5) +
					Math.sin(t * 1.1) * 0.03 * still
			);
			saucer.scale.setScalar(p.near);
			body.position.copy(saucer.position).setZ(SPACE);
			body.rotation.copy(saucer.rotation);
			body.scale.copy(saucer.scale);

			// Takes the lever, pulls it, and lets go once the picture is there
			const pull = smooth((s - PULL) / 0.35);
			const reach = smooth((s - STOP + 0.15) / 0.4) * (1 - smooth((s - SHOWN - 0.35) / 0.6));
			lever.rotation.x = LEVER.off + (LEVER.on - LEVER.off) * pull;
			const knob = [
				LEVER.x,
				LEVER.y + Math.cos(lever.rotation.x) * LEVER.long,
				LEVER.z + Math.sin(lever.rotation.x) * LEVER.long
			];
			const mix = (a: number, b: number) => a + (b - a) * reach;
			hold(1, mix(0.46, knob[0]), mix(0.42, knob[1]), mix(0.62, knob[2]));
			hold(0, -0.46, 0.42 + Math.sin(t * 1.3) * 0.02, 0.62);

			// Looks where it goes, at the lever, at the picture below, and then at you
			const flying = 1 - smooth((s - STOP + 0.45) / 0.5);
			const proud = smooth((s - SHOWN) / 0.3) * (1 - smooth((s - SHOWN - 0.8) / 0.5));
			const down = Math.max(proud, upset);
			who.root.rotation.y = flying * 1.05 + Math.sin(t * 0.37) * 0.12 * (1 - flying);
			who.head.rotation.set(
				-TIPPED * 0.5 + reach * 0.15 + down * 0.4,
				reach * (1 - proud) * 0.45 + Math.sin(t * 0.6) * 0.2 * (1 - reach) * (1 - upset),
				Math.sin(t * 0.8) * 0.05
			);
			who.look(0.35 + upset * 0.4, 0, 0.6 - upset * 1.2);

			// The lamp stutters when it comes on, and whenever the picture does
			const lit = clamp((s - LAMP) / 0.3, 0, 1);
			const starting = lit > 0 && lit < 1 && Math.sin(s * 60) < -0.2 ? 0.2 : 1;
			const slip = upset > 0.05 && Math.sin(t * 9) + Math.sin(t * 23) > 1.2 ? 1 - upset * 0.4 : 1;
			const on = lit * starting * slip;
			lens.scale.setScalar(Math.max(0.0001, on));
			looks.uniforms.beam.value = on;
			beam.mesh.visible = on > 0;
			const middle = top - 0.5 / UNIT;
			beam.mesh.position.set(px, middle, SPACE);
			const tilt = saucer.rotation.z;
			beam.from(
				saucer.position.x - px - Math.sin(tilt) * LENS,
				saucer.position.y - middle + (LENS - 0.05) * Math.cos(TIPPED) * Math.cos(tilt)
			);
			for (const [i, lamp] of rim.entries())
				lamp.scale.setScalar(0.6 + 0.4 * Math.max(0, Math.sin(t * 4 - i * 1.257)));
			tip.scale.setScalar(Math.sin(t * 5) > 0.2 ? 1 : 0.6);

			crowd.update(t, 1, camera);
		}
	};
}
