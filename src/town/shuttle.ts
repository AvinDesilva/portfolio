import { Group, LatheGeometry, Object3D, Vector2, type Material } from 'three';
import type { Troop } from './crowd';
import { rocketAt, type Moment } from './ferry';
import { SPACE } from './globe';
import { Batch } from './kit';

const PALE = '#e9edf5';
const RED = '#ef5a4a';
const INSIDE = '#27406e';
/** Height of the rim, which the lid lies on, and of the bench inside. */
const RIM = 1.34;
const BENCH = 0.92;

/** A line turned all the way around the middle. Going up it faces outwards, and going down inwards. */
const turned = (...line: [number, number][]) =>
	new LatheGeometry(
		line.map(([r, y]) => new Vector2(r, y)),
		12
	);
/** A flat ring standing on `y`, with nothing in the middle. */
const hoop = (b: Batch, inner: number, outer: number, h: number, color: string, y: number) =>
	b.add(turned([inner, 0], [outer, 0], [outer, h], [inner, h], [inner, 0]), color, 0, y);

/** The rocket that takes monkeys from one planet to the other: an open tub with a bench for two, and a glass lid. */
export function shuttle(crew: Troop, material: Material, moment: Moment) {
	const b = new Batch();
	b.cyl(0.42, 0.62, 0.3, '#596480', 0, 0.2, 0, 10);
	b.cyl(0.98, 0.6, 0.42, PALE, 0, 0.46, 0, 12);
	// Hollow on top, down to the bench
	b.add(turned([0.98, 0.88], [1.06, 1.22]), PALE);
	b.cyl(0.88, 0.88, 0.02, INSIDE, 0, 0.94, 0, 12);
	b.add(turned([0.95, RIM - 0.03], [0.91, 1.22], [0.85, 0.9]), INSIDE);
	hoop(b, 0.99, 1.075, 0.1, RED, 0.98);
	hoop(b, 0.95, 1.12, 0.1, '#ffc94a', RIM - 0.12);
	for (let i = 0; i < 4; i++)
		b.at(0, 0, 0, (i / 4) * Math.PI * 2 + Math.PI / 4, () => {
			b.box(0.13, 0.62, 0.5, RED, 0, 0.18, 0.86, [-0.35, 0, 0]);
			b.box(0.16, 0.12, 0.42, RED, 0, 0, 1.12);
		});
	for (const s of [0, Math.PI])
		b.at(0, 0, 0, s, () => {
			b.cyl(0.21, 0.21, 0.08, '#ffc94a', 0, 0.75, 0.92, 8, [Math.PI / 2, 0, 0]);
			b.cyl(0.14, 0.14, 0.1, '#58d8ff', 0, 0.75, 0.94, 8, [Math.PI / 2, 0, 0]);
		});
	const hull = b.build(material, false);
	const l = new Batch();
	// Seen from the hinge at the back
	l.at(0, 0, 1.05, 0, () => {
		// Open in the middle, so that whoever sits there fits through
		hoop(l, 0.96, 1.11, 0.08, RED, 0);
		l.cyl(0.42, 0.62, 0.2, RED, 0, 1.36, 0, 10);
		l.cyl(0, 0.42, 0.62, RED, 0, 1.56, 0, 10);
		l.ball(0.09, '#ffc94a', 0, 2.2, 0, 1);
		for (let i = 0; i < 4; i++) {
			const a = (i / 4) * Math.PI * 2;
			const [x, z] = [Math.sin(a), Math.cos(a)];
			l.rod([x * 1.06, 0.05, z * 1.06], [x * 1, 0.8, z * 1], 0.04, PALE, 5);
			l.rod([x * 1, 0.8, z * 1], [x * 0.58, 1.38, z * 0.58], 0.04, PALE, 5);
		}
	});
	const lid = l.build(material, false);
	lid.position.set(0, RIM, -1.05);
	const ship = new Group();
	ship.add(hull, lid);

	const joint = new Object3D();
	crew.node.add(joint);
	const glass = new Object3D();
	joint.add(glass);
	glass.position.copy(lid.position);
	crew.hang('canopy', glass, '#ffffff', [1, 1.35, 1], [0, 0, 1.05]);
	const flames = [
		['#ff8a2a', 0.5],
		['#ffd766', 0.34],
		['#fff6cf', 0.18]
	].map(([color, wide], i) => {
		const flame = new Object3D();
		joint.add(flame);
		flame.position.y = 0.2;
		crew.hang(
			'spark',
			flame,
			color as string,
			[wide as number, 1, wide as number],
			[0, -0.5, 0],
			[0, i * 0.8, 0]
		);
		return flame;
	});
	crew.hang('box', joint, '#c9a27a', [1.56, 0.12, 0.5], [0, BENCH + 0.02, -0.1]);

	return {
		ship,
		move(t: number) {
			rocketAt(t, moment);
			for (const one of [ship, joint]) {
				one.position.copy(moment.at).z += SPACE;
				one.quaternion.copy(moment.turn);
			}
			lid.rotation.x = glass.rotation.x = -1.75 * moment.open;
			for (const [i, flame] of flames.entries())
				flame.scale.y = Math.max(
					0.001,
					moment.burn * (1.5 - i * 0.4) * (0.85 + 0.25 * Math.sin(t * 43 + i * 2))
				);
		}
	};
}
