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

type Mood = 'idle' | 'smug' | 'happy' | 'shock';
/** What Biscuit says, mostly in the words of the game. */
const LINES = {
	hello: 'Who’s brave enough to climb?',
	dare: [
		'I hid one match in there. Go fetch.',
		'Find one match. Bet you can’t.',
		'No rush. Sniff it out.',
		'Time to overthink.'
	],
	happy: ['Good nose!', 'Fine, you got me.', 'Treats for you, points for me.'],
	smug: ['I win that one.', 'Woof. Need a little help?'],
	shock: ['You climbed the whole thing!'],
	bye: 'Come back for a rematch.'
};
/** How the rounds end, one after the other. */
const ENDS = ['happy', 'smug', 'happy', 'shock', 'smug', 'happy', 'happy'] as const;
/** Seconds that a round takes, when each card is picked in it, and when Biscuit has its say. */
const ROUND = 9;
const PICKS = [2.4, 3.5, 4.6];
const SAID = 5.6;
const GONE = 8.3;
/** Seconds to settle in before the first round, and for which Biscuit says goodbye. */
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
		if (i < 0 || u > SAID) return null;
		return { from: cards[i - 1], to: cards[i], k: smooth((u - PICKS[i] + 0.6) / 0.6) };
	}
	mood(t: number): Mood {
		const { on, u, end } = this.round;
		if (!on) return t - this.left < BYE ? 'happy' : 'idle';
		if (u >= SAID && u < GONE) return end;
		return u >= 0 && u < PICKS[0] ? 'smug' : 'idle';
	}
	line(t: number) {
		const { on, u, n, end } = this.round;
		if (!on) return t - this.left < BYE ? LINES.bye : '';
		if (u < 0) return u > 0.4 - HELLO ? LINES.hello : '';
		if (u < PICKS[1]) return LINES.dare[n % LINES.dare.length];
		const lines = LINES[end];
		return u >= SAID && u < GONE ? lines[n % lines.length] : '';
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
		const shown = u < SAID ? 0 : end === 'smug' ? 2 : 1;
		rims.forEach((three, color) =>
			three.forEach((rim, i) => {
				const lit = played && color === shown && u >= PICKS[i];
				const k = lit ? smooth((u - PICKS[i]) / 0.25) * (1 - smooth((u - GONE) / 0.3)) : 0;
				const [cx, up] = place(cards[i]);
				const [ry, rz] = on(up, 0.06);
				// Three that don't match shake
				const shake = color === 2 ? Math.sin(u * 40) * 0.03 * (1 - smooth((u - SAID) / 0.6)) : 0;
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
	for (const s of [-1, 1])
		crew.hang('ball', head, ears, [0.065, 0.17, 0.09], [s * 0.31, 0.17, 0], [0, 0, s * 0.25]);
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
		crew.hang('spark', round, '#8df3ff', [0.12, 0.13, 0.02], [0, 0, 0.005]);
		crew.hang('box', round, ink.dark, [0.045, 0.05, 0.02], [0, 0, 0.012]);
		return { side, open, arch, round };
	});
	const show = (o: Object3D, on: boolean) => o.scale.setScalar(on ? 1 : 0.001);
	let mood: Mood = 'idle';
	let since = 0;
	let last = 0;
	/** How far it looks over to whoever plays, from 0 to 1. */
	let glance = 0;
	return (t: number) => {
		const now = game.mood(t);
		if (now !== mood) [mood, since] = [now, t];
		const u = t - since;
		const step = Math.min(0.1, Math.max(0, t - last));
		last = t;
		const { on, u: at } = game.round;
		const watches = on && mood === 'idle' && at > 0;
		glance += ((watches ? 1 : 0) - glance) * (1 - Math.exp(-step * 5));

		// Two hops for a match, one high one with a turn when it can't believe it, and a shake of the head for none
		const hops =
			mood === 'happy' && u < 1.2 ? Math.abs(Math.sin((u / 1.2) * Math.PI * 2)) * 0.16 : 0;
		const leap = mood === 'shock' && u < 0.9 ? Math.sin((u / 0.9) * Math.PI) * 0.38 : 0;
		dog.position.y = FLOOR + 0.1 + hops + leap;
		dog.rotation.y = ry + (mood === 'shock' ? smooth(u / 0.9) * Math.PI * 2 : 0);
		const no = mood === 'smug' && at >= SAID ? Math.sin(u * 9) * 0.3 * (1 - smooth(u - 0.8)) : 0;
		head.rotation.set(
			-0.08,
			Math.sin(t * 0.6) * 0.3 * (1 - glance) - glance * 0.8 + no,
			Math.sin(t * 0.9) * 0.1 + (mood === 'smug' ? 0.14 * smooth(u / 0.4) : 0)
		);
		const wag = mood === 'happy' || mood === 'shock' ? 16 : 5;
		tail.rotation.z = Math.sin(t * wag) * 0.35;
		const blink = t % 3.7 < 0.14;
		for (const { side, open, arch, round } of eyes) {
			show(arch, mood === 'happy');
			show(round, mood === 'shock');
			show(open, mood === 'idle' || mood === 'smug');
			if (mood === 'idle' && blink) open.scale.y = 0.12;
			// Half shut, the inner corners lowest
			if (mood === 'smug') open.scale.set(1.3, 0.45, 1);
			open.rotation.z = mood === 'smug' ? side * 0.3 : 0;
		}
	};
}
