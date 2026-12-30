import { Object3D } from 'three';
import type { Troop } from './crowd';
import { smooth } from './ease';
import { ink, type Batch } from './kit';
import { FLOOR } from './sites';

/** What stands at Terino's bench: a wall of its cards, and Biscuit, the robot pup of the game. */

type Card = [count: 1 | 2 | 3, shape: 'circle' | 'square' | 'triangle', fill: Fill, color: string];
type Fill = 'solid' | 'striped' | 'outlined';

const [RED, BLUE, GOLD] = ['#ff8d7a', '#58c8f0', '#ffd766'];
/** From left to right, the upper row first. */
const CARDS: Card[] = [
	[1, 'circle', 'solid', RED],
	[3, 'square', 'striped', GOLD],
	[1, 'triangle', 'solid', RED],
	[2, 'square', 'outlined', BLUE],
	[1, 'square', 'solid', RED],
	[3, 'triangle', 'striped', GOLD]
];
/** Every three of them that match by the game's rules: each trait is the same on all, or different on all. */
const MATCHES = [
	[0, 3, 5],
	[0, 2, 4],
	[1, 3, 4]
];
/** Seconds for which each match lights up, and until the next one does. */
const LIT_UP = 3;
const ROUND = 4.5;

const [WIDE, HIGH] = [0.74, 0.58];
/** The wall leans back, so its cards also show from above: how far, and how high its lower edge is. */
const LEAN = 0.42;
const LOW = 0.85;
const [UP, BACK] = [Math.cos(LEAN), Math.sin(LEAN)];
/** Where a point of the wall is, `up` along it and `out` in front of it. */
const on = (up: number, out: number): [y: number, z: number] => [
	LOW + up * UP + out * BACK,
	out * UP - up * BACK
];
/** The middle of a card, seen from the middle of the wall's lower edge. */
const place = (i: number) => [((i % 3) - 1) * 0.8, i < 3 ? 1.04 : 0.4] as const;

/** A flat board on the wall, by its middle. */
function board(
	b: Batch,
	w: number,
	h: number,
	d: number,
	paint: string,
	x: number,
	up: number,
	out: number
) {
	const [y, z] = on(up, out);
	b.box(w, h, d, paint, x, y - h / 2, z, [-LEAN, 0, 0]);
}

/** One of the shapes on a card, by its middle. */
function sign(b: Batch, glow: Batch, [, shape, fill, color]: Card, x: number, up: number) {
	const draw = (to: Batch, r: number, paint: string, out: number) => {
		if (shape === 'square') return board(to, r * 1.7, r * 1.7, 0.02, paint, x, up, out);
		const [y, z] = on(up, out);
		const sides = shape === 'circle' ? 12 : 3;
		to.cyl(r, r, 0.02, paint, x, y - 0.01, z, sides, [-Math.PI / 2 - LEAN, 0, 0]);
	};
	draw(glow, 0.11, color, 0.1);
	if (fill === 'outlined') draw(b, 0.066, ink.dark, 0.11);
	if (fill === 'striped')
		for (const s of [-1, 0, 1]) board(b, 0.024, 0.24, 0.02, ink.dark, x + s * 0.06, up, 0.11);
}

/** The cards on their wall. What it returns lights up one match after the other. */
export function cardWall(b: Batch, glow: Batch, crew: Troop, x: number, z: number) {
	b.at(x, FLOOR, z, 0, () =>
		glow.at(x, FLOOR, z, 0, () => {
			for (const s of [-1, 1]) {
				b.rod([s * 1.1, 0, 0.12], [s * 1.1, ...on(1.4, -0.06)], 0.055, ink.wood);
				b.rod([s * 1.1, 0, -0.5], [s * 1.1, ...on(0.9, -0.06)], 0.045, ink.woodDark);
			}
			board(b, 2.62, 1.52, 0.05, ink.woodTop, 0, 0.72, 0);
			board(b, 2.46, 1.36, 0.05, ink.navy, 0, 0.72, 0.02);
			board(b, 2.62, 0.06, 0.2, ink.woodTop, 0, -0.03, 0.1);
			CARDS.forEach((card, i) => {
				const [cx, up] = place(i);
				board(b, WIDE, HIGH, 0.03, ink.dark, cx, up, 0.08);
				for (let k = 0; k < card[0]; k++)
					sign(b, glow, card, cx + (k - (card[0] - 1) / 2) * 0.23, up);
			});
		})
	);
	const rims = [0, 1, 2].map(() => crew.loose('spark', '#7fe0a0'));
	return (t: number) => {
		const cards = MATCHES[Math.floor(t / ROUND) % MATCHES.length];
		const u = t % ROUND;
		rims.forEach((rim, i) => {
			// One card after the other, and all go out together
			const k = smooth((u - i * 0.4) / 0.25) * (1 - smooth((u - LIT_UP) / 0.3));
			const [cx, up] = place(cards[i]);
			const [ry, rz] = on(up, 0.06);
			rim.position.set(x + cx, FLOOR + ry, z + rz);
			rim.rotation.x = -LEAN;
			rim.scale.set((WIDE + 0.07) * k + 0.001, (HIGH + 0.07) * k + 0.001, 0.02);
		});
	};
}

/** Biscuit on its cushion. What it returns lets it tilt its head, wag its aerial and blink. */
export function pup(b: Batch, crew: Troop, x: number, z: number, ry: number) {
	b.cyl(0.36, 0.4, 0.1, ink.orange, x, FLOOR, z, 9);
	const dog = new Object3D();
	dog.position.set(x, FLOOR + 0.1, z);
	dog.rotation.y = ry;
	crew.base.add(dog);
	const joint = (on: Object3D, px: number, py: number, pz: number) => {
		const o = new Object3D();
		o.position.set(px, py, pz);
		on.add(o);
		return o;
	};
	const white = '#e9edf5';
	const ears = '#b9b4ff';
	crew.hang('ball', dog, white, [0.2, 0.19, 0.17], [0, 0.22, 0]);
	crew.hang('disc', dog, ink.gold, [0.045, 0.02, 0.045], [0, 0.23, 0.165], [Math.PI / 2, 0, 0]);
	for (const s of [-1, 1]) crew.hang('ball', dog, ears, [0.09, 0.05, 0.12], [s * 0.12, 0.05, 0.08]);
	const tail = joint(dog, 0, 0.2, -0.14);
	crew.hang('limb', tail, white, [0.04, 0.14, 0.04], [0, 0.26, -0.03]);
	crew.hang('ball', tail, '#ff9fc4', [0.05, 0.05, 0.05], [0, 0.3, -0.03]);
	const head = joint(dog, 0, 0.42, 0.02);
	crew.hang('ball', head, white, [0.31, 0.26, 0.25], [0, 0.2, 0]);
	crew.hang('ball', head, ink.dark, [0.24, 0.15, 0.1], [0, 0.19, 0.18]);
	for (const s of [-1, 1])
		crew.hang('ball', head, ears, [0.065, 0.17, 0.09], [s * 0.31, 0.17, 0], [0, 0, s * 0.25]);
	const eyes = [-1, 1].map((s) => {
		const eye = joint(head, s * 0.09, 0.2, 0.275);
		crew.hang('spark', eye, '#8df3ff', [0.05, 0.085, 0.02]);
		return eye;
	});
	return (t: number) => {
		// Hops when all three cards of a match are lit
		const hop = (t % ROUND) - 1.1;
		dog.position.y =
			FLOOR + 0.1 + (hop > 0 && hop < 0.7 ? Math.sin((hop / 0.7) * Math.PI) * 0.14 : 0);
		head.rotation.set(-0.08, Math.sin(t * 0.6) * 0.35, Math.sin(t * 0.9) * 0.12);
		tail.rotation.z = Math.sin(t * 7) * 0.35;
		const open = t % 3.7 < 0.14 ? 0.12 : 1;
		for (const eye of eyes) eye.scale.y = open;
	};
}
