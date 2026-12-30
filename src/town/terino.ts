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
/** Three that match by the game's rules, where each trait is the same on all or different on all. */
const MATCHES = [
	[0, 3, 5],
	[0, 2, 4],
	[1, 3, 4]
];
/** Three that only look like it. */
const MISSES = [
	[2, 3, 5],
	[0, 3, 1]
];

/** What Biscuit feels. It never speaks: its eyes, ears and body show it. */
type Mood = 'idle' | 'hello' | 'dare' | 'watch' | 'happy' | 'smug' | 'shock' | 'bye';
/**
 * How it holds itself in each mood. `ears` go from 0, hanging, to 1, straight up, the left one first. `lean` tips the
 * whole body forward, `nod` lowers the head and `tilt` lays it to one side.
 */
const POSES: Record<Mood, { ears: [number, number]; lean: number; nod: number; tilt: number }> = {
	idle: { ears: [0.1, 0.1], lean: 0, nod: -0.08, tilt: 0 },
	hello: { ears: [0.85, 0.85], lean: 0.05, nod: -0.25, tilt: 0.3 },
	dare: { ears: [0.75, 0.1], lean: 0.1, nod: -0.42, tilt: 0.2 },
	watch: { ears: [0.45, 0.45], lean: 0.12, nod: -0.15, tilt: 0 },
	happy: { ears: [0.6, 0.6], lean: -0.05, nod: -0.25, tilt: 0 },
	smug: { ears: [0.3, 0.3], lean: -0.22, nod: -0.2, tilt: 0.2 },
	shock: { ears: [1, 1], lean: -0.12, nod: -0.2, tilt: 0 },
	bye: { ears: [-0.08, -0.08], lean: 0.1, nod: 0.25, tilt: -0.22 }
};
/** How the rounds end, one after the other. */
const ENDS = ['happy', 'smug', 'happy', 'shock', 'smug', 'happy', 'happy'] as const;
/** Seconds that a round takes, when each card is picked in it, and when Biscuit shows what it thinks. */
const ROUND = 9;
const PICKS = [2.4, 3.5, 4.6];
const TOLD = 5.6;
const GONE = 8.3;
/** Seconds to settle in before the first round, and for which Biscuit is sorry that they left. */
const HELLO = 3;
const BYE = 3;

/** One game after another, as long as somebody plays. Its clock stands still while whoever plays does something else. */
export class Game {
	private who: unknown = null;
	private began = 0;
	private t = 0;
	private left = -Infinity;

	/** Whoever plays calls this at each moment of its own time. */
	play(who: unknown, t: number) {
		if (who !== this.who) [this.who, this.began] = [who, t];
		this.t = t;
	}
	/** Nobody is there at time `t`. */
	stop(t: number) {
		if (this.who) this.left = t;
		this.who = null;
	}

	/** What goes on now. */
	get round() {
		const since = this.t - this.began - HELLO;
		const n = Math.max(0, Math.floor(since / ROUND));
		const end = ENDS[n % ENDS.length];
		const nth = ENDS.slice(0, n % ENDS.length).filter((e) => (e === 'smug') === (end === 'smug'));
		const sets = end === 'smug' ? MISSES : MATCHES;
		return {
			on: this.who !== null,
			n,
			/** Seconds since it began. Less than nothing while whoever came settles in. */
			u: since < 0 ? since : since % ROUND,
			end,
			cards: sets[nth.length % sets.length]
		};
	}
	/** Where to point: a card, and how far the hand has gone there from the one before. */
	get aim() {
		const { u, cards } = this.round;
		const i = PICKS.filter((at) => u >= at - 0.6).length - 1;
		if (i < 0 || u > TOLD) return null;
		return { from: cards[i - 1], to: cards[i], k: smooth((u - PICKS[i] + 0.6) / 0.6) };
	}
	mood(t: number): Mood {
		const { on, u, end } = this.round;
		if (!on) return t - this.left < BYE ? 'bye' : 'idle';
		if (u < 0) return 'hello';
		if (u < PICKS[0] - 0.6) return 'dare';
		if (u < TOLD) return 'watch';
		return u < GONE ? end : 'idle';
	}
}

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

/** A card's middle, seen from the middle of the wall's foot. */
export const cardAt = (i: number): [x: number, y: number, z: number] => {
	const [x, up] = place(i);
	return [x, ...on(up, 0.1)];
};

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

/** The cards on their wall. What it returns lights up those that are picked. */
export function cardWall(b: Batch, glow: Batch, crew: Troop, game: Game, x: number, z: number) {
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
	// Yellow for those picked so far, then green for a match and red for none
	const rims = ['#ffd766', '#7fe0a0', '#ff8d7a'].map((color) =>
		[0, 1, 2].map(() => crew.loose('spark', color))
	);
	return () => {
		const { on: played, u, end, cards } = game.round;
		const shown = u < TOLD ? 0 : end === 'smug' ? 2 : 1;
		rims.forEach((three, color) =>
			three.forEach((rim, i) => {
				const lit = played && color === shown && u >= PICKS[i];
				const k = lit ? smooth((u - PICKS[i]) / 0.25) * (1 - smooth((u - GONE) / 0.3)) : 0;
				const [cx, up] = place(cards[i]);
				const [ry, rz] = on(up, 0.06);
				// Three that don't match shake
				const shake = color === 2 ? Math.sin(u * 40) * 0.03 * (1 - smooth((u - TOLD) / 0.6)) : 0;
				rim.position.set(x + cx + shake, FLOOR + ry, z + rz);
				rim.rotation.x = -LEAN;
				rim.scale.set((WIDE + 0.07) * k + 0.001, (HIGH + 0.07) * k + 0.001, 0.02);
			})
		);
	};
}

/** Biscuit on its cushion. What it returns moves it, and lets it show what it thinks of the game. */
export function pup(b: Batch, crew: Troop, game: Game, x: number, z: number, ry: number) {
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
	// Each ear turns at its upper end, where it meets the head
	const flaps = [-1, 1].map((side) => {
		const ear = joint(head, side * 0.27, 0.29, 0);
		crew.hang('ball', ear, ears, [0.07, 0.19, 0.095], [side * 0.02, -0.14, 0]);
		return { side, ear };
	});
	// It has no mouth: the two lights on its screen do all the talking
	const eyes = [-1, 1].map((side) => {
		const eye = joint(head, side * 0.09, 0.2, 0.275);
		const [open, arch, round] = [0, 1, 2].map(() => joint(eye, 0, 0, 0));
		crew.hang('spark', open, '#8df3ff', [0.05, 0.085, 0.02]);
		for (const s of [-1, 1])
			crew.hang(
				'spark',
				arch,
				'#8df3ff',
				[0.07, 0.032, 0.02],
				[s * 0.025, 0, 0.005],
				[0, 0, s * -0.8]
			);
		crew.hang('spark', round, '#8df3ff', [0.085, 0.115, 0.02], [0, 0, 0.005]);
		crew.hang('box', round, ink.dark, [0.03, 0.04, 0.02], [0, 0, 0.012]);
		return { side, eye, open, arch, round };
	});
	const show = (o: Object3D, on: boolean) => o.scale.setScalar(on ? 1 : 0.001);
	dog.rotation.order = 'YXZ';
	let mood: Mood = 'idle';
	let since = 0;
	let last = 0;
	/** How it holds itself now, on its way to the pose of its mood, and how far it looks over to the cards. */
	const held = { left: 0.1, right: 0.1, lean: 0, nod: -0.08, tilt: 0, glance: 0 };
	return (t: number) => {
		const now = game.mood(t);
		if (now !== mood) [mood, since] = [now, t];
		const u = t - since;
		const step = Math.min(1, Math.max(0, t - last));
		last = t;
		const at = game.round.u;
		const pose = POSES[mood];
		const near = (from: number, to: number, speed: number) =>
			from + (to - from) * (1 - Math.exp(-step * speed));
		held.left = near(held.left, pose.ears[0], 11);
		held.right = near(held.right, pose.ears[1], 11);
		held.lean = near(held.lean, pose.lean, 8);
		held.nod = near(held.nod, pose.nod, 8);
		held.tilt = near(held.tilt, pose.tilt, 7);
		held.glance = near(held.glance, mood === 'watch' ? 1 : 0, 6);

		/** From 1 down to 0 after each card that is picked: it starts, and its ears shoot up. */
		let start = 0;
		if (mood === 'watch')
			for (const pick of PICKS) if (at >= pick) start = 1 - smooth((at - pick) / 0.55);
		/** It can hardly wait once the third card is picked. */
		const thrill = mood === 'watch' ? smooth((at - PICKS[2]) / 0.5) : 0;

		// Little hops for a hello, big ones for a match, and a leap with a turn when it can't believe it
		let up = 0;
		if (mood === 'hello' && u < 0.9) up = Math.abs(Math.sin((u / 0.9) * Math.PI * 2)) * 0.09;
		if (mood === 'happy' && u < 1.8) up = Math.abs(Math.sin((u / 1.8) * Math.PI * 3)) * 0.2;
		if (mood === 'shock' && u > 0.25 && u < 1.15)
			up = Math.sin(((u - 0.25) / 0.9) * Math.PI) * 0.42;
		up += start * 0.03;
		// Ducks before the leap, stretches in the air, and sinks together when it is left alone
		const ducks = mood === 'shock' ? Math.sin(Math.min(1, u / 0.25) * Math.PI) * 0.22 : 0;
		const sunk = mood === 'bye' ? 0.1 * smooth(u / 0.5) * (1 - smooth((u - 2.4) / 0.6)) : 0;
		const tall = 1 + Math.min(0.12, up * 0.45) - ducks - sunk + Math.sin(t * 2.2) * 0.012;
		dog.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
		dog.position.y = FLOOR + 0.1 + up;
		const joy = mood === 'happy' ? 1 - smooth((u - 2) / 0.5) : 0;
		dog.rotation.set(
			held.lean,
			ry + (mood === 'shock' ? smooth((u - 0.25) / 0.9) * Math.PI * 2 : 0),
			Math.sin(u * 10.5) * 0.16 * joy +
				(mood === 'dare' ? Math.sin(u * 7) * 0.07 : 0) +
				Math.sin(t * 38) * 0.018 * thrill
		);

		// Shakes its head slowly over three that don't match
		const no = mood === 'smug' ? Math.sin(u * 8) * 0.42 * (1 - smooth((u - 1.3) / 0.5)) : 0;
		head.rotation.set(
			held.nod,
			Math.sin(t * 0.6) * (mood === 'idle' ? 0.3 : 0.05) - held.glance * 0.8 + no,
			held.tilt + Math.sin(t * 0.9) * 0.05
		);
		// Ears: they flap with joy, one waggles for a dare, and both twitch at each card
		const flap = Math.sin(u * 21) * 0.22 * joy;
		const waggle = mood === 'dare' ? Math.sin(u * 13) * 0.12 : 0;
		for (const { side, ear } of flaps) {
			const raised = (side < 0 ? held.left + waggle : held.right) + flap;
			ear.rotation.z = side * (0.25 + 2.3 * Math.min(1.05, raised + start * 0.35 + thrill * 0.25));
		}
		const wag = mood === 'happy' || mood === 'shock' || mood === 'hello' ? 16 : 5;
		tail.rotation.z = Math.sin(t * wag) * (mood === 'bye' ? 0.08 : 0.35);

		const blink = t % 3.7 < 0.14;
		for (const { side, eye, open, arch, round } of eyes) {
			show(arch, mood === 'happy');
			show(round, mood === 'shock');
			show(open, mood !== 'happy' && mood !== 'shock');
			open.rotation.z = 0;
			// They grow at each card, and look over to the wall with the head
			eye.scale.setScalar(1 + start * 0.35 + thrill * 0.25);
			eye.position.x = side * 0.09 - held.glance * 0.025;
			if (mood === 'hello') open.scale.setScalar(1.2);
			// Half shut, the inner corners lowest
			if (mood === 'dare' || mood === 'smug') {
				open.scale.set(1.4, 0.45, 1);
				open.rotation.z = side * 0.35;
			}
			// The outer corners lowest
			if (mood === 'bye') {
				open.scale.set(1.3, 0.55, 1);
				open.rotation.z = side * -0.45;
			}
			// One wink with the dare
			if (mood === 'dare' && side > 0 && u > 0.9 && u < 1.25) open.scale.y = 0.12;
			if (blink && (mood === 'idle' || mood === 'hello')) open.scale.y = 0.12;
		}
	};
}
