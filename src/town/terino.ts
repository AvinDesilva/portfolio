import { Object3D } from 'three';
import type { Troop } from './crowd';
import { smooth } from './ease';
import { ink, type Batch } from './kit';
import { FLOOR } from './sites';

/** What stands at Terino's bench: a board of its cards on both sides, two charms from its shop, and Biscuit, the robot pup of the game. */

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
/** The two sides of the board: 1 is the front, and -1 the back. */
export type Side = 1 | -1;
/** Seconds that a round takes, when each card is picked in it, and when Biscuit shows what it thinks. */
const ROUND = 9;
const PICKS = [2.4, 3.5, 4.6];
/** Whoever is beaten to it has picked only two by then. */
const LATE = [2.8, 4.1];
const TOLD = 5.6;
const GONE = 8.3;
/** Seconds to settle in before the first round, and for which Biscuit is sorry that they left. */
const HELLO = 3;
const BYE = 3;

/** How a round goes for one side. */
interface Deal {
	end: 'happy' | 'smug' | 'shock';
	cards: number[];
	picks: number[];
}
const win = (cards: number[], end: Deal['end'] = 'happy'): Deal => ({ end, cards, picks: PICKS });
const miss = (cards: number[], picks = PICKS): Deal => ({ end: 'smug', cards, picks });
/** The rounds of somebody who plays alone, one after the other. */
const ALONE = [
	win(MATCHES[0]),
	miss(MISSES[0]),
	win(MATCHES[1]),
	win(MATCHES[2], 'shock'),
	miss(MISSES[1]),
	win(MATCHES[0]),
	win(MATCHES[1])
];
/** The rounds of two, the front first. Both look for a match on the same cards, and the first to find one wins. */
const DUELS: [Deal, Deal][] = [
	[win(MATCHES[0]), miss(MISSES[0], LATE)],
	[miss(MISSES[1], LATE), win(MATCHES[1])],
	[win(MATCHES[2]), miss(MISSES[1], LATE)],
	[miss(MISSES[0]), miss(MISSES[1])],
	[miss(MISSES[0], LATE), win(MATCHES[0], 'shock')]
];

/** One side of the board, and whoever plays there. */
class Seat {
	who: unknown = null;
	private t = 0;
	/** Seconds of play since the clock of the game last went on. */
	ahead = 0;
	/** How this round goes here, or null for whoever came in the middle of it and waits for the next. */
	deal: Deal | null = null;

	/** Whoever plays calls this at each moment of its own time. */
	play(who: unknown, t: number) {
		if (who !== this.who) [this.who, this.deal, this.ahead] = [who, null, 0];
		else this.ahead += Math.min(1, Math.max(0, t - this.t));
		this.t = t;
	}
}

/**
 * One round after another, as long as somebody plays. Both sides share its clock, which stands still while one of them
 * does something else.
 */
export class Game {
	private seats = { [1]: new Seat(), [-1]: new Seat() };
	private clock = -HELLO;
	private n = -1;
	private left = -Infinity;

	play(side: Side, who: unknown, t: number) {
		this.seats[side].play(who, t);
	}
	/** Goes on to time `t`. `there` says on which sides somebody still is. */
	tick(t: number, there: (side: Side) => boolean) {
		const all = [this.seats[1], this.seats[-1]];
		const before = this.playing;
		for (const side of [1, -1] as const)
			if (!there(side)) this.seats[side].who = this.seats[side].deal = null;
		const here = all.filter((seat) => seat.who);
		if (!here.length) {
			if (before) this.left = t;
			[this.clock, this.n] = [-HELLO, -1];
			return;
		}
		this.clock += Math.min(...here.map((seat) => seat.ahead));
		for (const seat of here) seat.ahead = 0;
		const n = Math.floor(this.clock / ROUND);
		if (n < 0 || n === this.n) return;
		this.n = n;
		if (here.length > 1) [all[0].deal, all[1].deal] = DUELS[n % DUELS.length];
		else here[0].deal = ALONE[n % ALONE.length];
	}

	get playing() {
		return !!(this.seats[1].who || this.seats[-1].who);
	}
	get both() {
		return !!(this.seats[1].who && this.seats[-1].who);
	}
	/** Seconds since the round began. Less than nothing while whoever came first settles in. */
	get u() {
		return this.clock < 0 ? this.clock : this.clock % ROUND;
	}
	deal(side: Side) {
		return this.seats[side].deal;
	}
	/** Where to point: a card, and how far the hand has gone there from the one before. */
	aim(side: Side) {
		const { u } = this;
		const deal = this.deal(side);
		if (!deal || u > TOLD) return null;
		const { cards, picks } = deal;
		const i = picks.filter((at) => u >= at - 0.6).length - 1;
		if (i < 0) return null;
		return { from: cards[i - 1], to: cards[i], k: smooth((u - picks[i] + 0.6) / 0.6) };
	}
	/** The side that Biscuit wants to see now. With two, it keeps going back and forth, and ends at whoever wins. */
	get goal(): Side {
		if (!this.both) return this.seats[-1].who ? -1 : 1;
		const best: Side = (this.deal(-1)?.end ?? 'smug') === 'smug' ? 1 : -1;
		const { u } = this;
		if (u < 0) return u < -1.5 ? 1 : -1;
		return (u > 1.7 && u < 3.3) || (u > 4.6 && u < GONE) ? best : best === 1 ? -1 : 1;
	}
	/** What Biscuit feels while it is on this side. */
	mood(t: number, side: Side): Mood {
		const { u } = this;
		if (!this.playing) return t - this.left < BYE ? 'bye' : 'idle';
		if (u < 0) return 'hello';
		const deal = this.deal(side);
		if (!deal) return 'watch';
		if (u < PICKS[0] - 0.6) return 'dare';
		if (u < TOLD) return 'watch';
		return u < GONE ? deal.end : 'idle';
	}
	/** How much Biscuit starts at a card that was just picked on this side, from 1 down to 0. */
	start(side: Side) {
		const { u } = this;
		const at = this.deal(side)?.picks.findLast((pick) => u >= pick);
		return at === undefined || u > TOLD ? 0 : 1 - smooth((u - at) / 0.55);
	}
}

const [WIDE, HIGH] = [0.74, 0.58];
/** Both sides lean against each other, so the cards also show from above: how far, how high the lower edge is, and how far that is from the middle. */
const LEAN = 0.3;
const FOOT = 0.46;
const LOW = 0.85;
const [UP, BACK] = [Math.cos(LEAN), Math.sin(LEAN)];
/** Where a point of a side is, `up` along it and `out` in front of it. */
const on = (up: number, out: number): [y: number, z: number] => [
	LOW + up * UP + out * BACK,
	FOOT + out * UP - up * BACK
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

/** The board with the same cards on both sides, by the middle of its foot. What it returns lights up those that are picked. */
export function cardWall(b: Batch, glow: Batch, crew: Troop, game: Game, x: number, z: number) {
	const half = () => {
		for (const s of [-1, 1])
			b.rod([s * 1.1, 0, FOOT + 0.22], [s * 1.1, ...on(1.4, -0.06)], 0.055, ink.wood);
		board(b, 2.62, 1.52, 0.05, ink.woodTop, 0, 0.72, 0);
		board(b, 2.46, 1.36, 0.05, ink.navy, 0, 0.72, 0.02);
		board(b, 2.62, 0.06, 0.2, ink.woodTop, 0, -0.03, 0.1);
		CARDS.forEach((card, i) => {
			const [cx, up] = place(i);
			board(b, WIDE, HIGH, 0.03, ink.dark, cx, up, 0.08);
			for (let k = 0; k < card[0]; k++)
				sign(b, glow, card, cx + (k - (card[0] - 1) / 2) * 0.23, up);
		});
	};
	const sides = ([1, -1] as const).map((side) => {
		const turn = side > 0 ? 0 : Math.PI;
		b.at(x, FLOOR, z, turn, () => glow.at(x, FLOOR, z, turn, half));
		// Yellow for those picked so far, then green for a match and red for none
		const rims = ['#ffd766', '#7fe0a0', '#ff8d7a'].map((color) =>
			[0, 1, 2].map(() => crew.loose('spark', color))
		);
		return { side, turn, rims };
	});
	// Closes the gap between the two at the top
	b.box(2.62, 0.08, 0.2, ink.woodTop, x, FLOOR + on(1.47, 0)[0], z);
	return () => {
		const { u } = game;
		for (const { side, turn, rims } of sides) {
			const deal = game.deal(side);
			const shown = u < TOLD ? 0 : deal?.end === 'smug' ? 2 : 1;
			rims.forEach((three, color) =>
				three.forEach((rim, i) => {
					const pick = deal?.picks[i] ?? Infinity;
					const lit = color === shown && u >= pick;
					const k = lit ? smooth((u - pick) / 0.25) * (1 - smooth((u - GONE) / 0.3)) : 0;
					const [cx, up] = place(deal?.cards[i] ?? 0);
					const [ry, rz] = on(up, 0.06);
					// Those that don't match shake
					const shake = color === 2 ? Math.sin(u * 40) * 0.03 * (1 - smooth((u - TOLD) / 0.6)) : 0;
					rim.position.set(x + side * (cx + shake), FLOOR + ry, z + side * rz);
					rim.rotation.set(-LEAN, turn, 0, 'YXZ');
					rim.scale.set((WIDE + 0.07) * k + 0.001, (HIGH + 0.07) * k + 0.001, 0.02);
				})
			);
		}
	};
}

/** The hive beacon from the game's shop: a glowing hexagon on a stand, with a wave to each side. */
export function hiveBeacon(b: Batch, glow: Batch, x: number, z: number, ry: number) {
	const peri = '#b9b4ff';
	b.at(x, FLOOR, z, ry, () => {
		b.cyl(0.24, 0.27, 0.06, ink.navy, 0, 0, 0, 6);
		b.cyl(0.08, 0.22, 0.52, peri, 0, 0.06, 0, 6);
		b.cyl(0.3, 0.3, 0.14, GOLD, 0, 0.86, -0.07, 6, [Math.PI / 2, 0, 0]);
		for (const s of [-1, 1])
			for (const k of [-1, 0, 1]) {
				const a = k * 0.42;
				const [px, py] = [s * Math.cos(a) * 0.46, 0.86 + Math.sin(a) * 0.46];
				b.box(0.05, 0.2, 0.05, peri, px, py - 0.1, 0, [0, 0, s * a]);
			}
	});
	glow.at(x, FLOOR, z, ry, () =>
		glow.cyl(0.15, 0.15, 0.17, GOLD, 0, 0.86, -0.085, 6, [Math.PI / 2, 0, 0])
	);
}

/** The laser pointer from the game's shop, propped up on a block, with its red dot. */
export function laserDot(b: Batch, glow: Batch, x: number, z: number, ry: number) {
	const tilt = 0.75;
	const along = (far: number) => [Math.cos(tilt) * far, 0.2 + Math.sin(tilt) * far] as const;
	b.at(x, FLOOR, z, ry, () => {
		b.box(0.34, 0.12, 0.3, ink.navy, -0.14, 0, 0);
		const [px, py] = along(0);
		b.box(0.5, 0.17, 0.17, ink.stone, px - 0.08, py - 0.06, 0, [0, 0, tilt]);
	});
	glow.at(x, FLOOR, z, ry, () => {
		glow.rod([...along(0.26), 0], [...along(0.5), 0], 0.025, RED);
		const [px, py] = along(0.6);
		glow.ball(0.1, RED, px, py, 0);
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * Math.PI * 2 + tilt + Math.PI / 6;
			const at = (far: number): [number, number, number] => [
				px + Math.cos(a) * far,
				py + Math.sin(a) * far,
				0
			];
			glow.rod(at(0.2), at(0.3), 0.02, RED);
		}
	});
}

/** Seconds in which Biscuit's paws go around once, and how fast it walks. */
const STRIDE = 0.36;
const PACE = 2.3;

/** Biscuit, who walks along `x`, up to `far` to each side of `z`. What it returns moves it, and lets it show what it thinks of the game. */
export function pup(crew: Troop, game: Game, x: number, z: number, far: number) {
	const dog = new Object3D();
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
	const paws = [-1, 1].flatMap((s) =>
		[0.1, -0.09].map((front) => {
			const paw = joint(dog, s * 0.12, 0.05, front);
			crew.hang('ball', paw, ears, [0.08, 0.05, 0.095]);
			return { paw, front, beat: s * front > 0 ? 0 : Math.PI };
		})
	);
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
	/** Where it is on its way, how fast it goes there, how much it walks, which way it looks, and how far its paws are. */
	const way = { z: far, speed: 0, walks: 0, turn: 0, beat: 0 };
	return (t: number) => {
		const step = Math.min(1, Math.max(0, t - last));
		last = t;
		const { goal } = game;
		const gap = goal * far - way.z;
		// Slows down before it gets there
		way.speed = Math.min(PACE, Math.abs(gap) * 7);
		way.z += Math.sign(gap) * Math.min(Math.abs(gap), way.speed * step);
		const walking = Math.abs(gap) > 0.12;
		way.walks += ((walking ? 1 : 0) - way.walks) * (1 - Math.exp(-step * 12));
		way.beat += (step / STRIDE) * Math.PI * 2;
		// Along its way while it walks. Once there it turns to the board, and to the front to show what it thinks
		const shows = mood !== 'watch' && mood !== 'idle';
		const to = walking ? (gap > 0 ? 0 : Math.PI) : shows ? -0.45 : goal > 0 ? -0.4 : -0.1;
		way.turn += (to - way.turn) * (1 - Math.exp(-step * 11));

		const feels = game.mood(t, goal);
		// It shows what it thinks of a round once it is with whoever played it
		const now = walking && feels !== 'bye' && feels !== 'idle' ? 'watch' : feels;
		if (now !== mood) [mood, since] = [now, t];
		const u = t - since;
		const at = game.u;
		const pose = POSES[mood];
		const near = (from: number, to: number, speed: number) =>
			from + (to - from) * (1 - Math.exp(-step * speed));
		held.left = near(held.left, pose.ears[0], 11);
		held.right = near(held.right, pose.ears[1], 11);
		held.lean = near(held.lean, pose.lean, 8);
		held.nod = near(held.nod, pose.nod, 8);
		held.tilt = near(held.tilt, pose.tilt, 7);
		held.glance = near(held.glance, mood === 'watch' && !walking ? 1 : 0, 6);

		/** From 1 down to 0 after each card that is picked: it starts, and its ears shoot up. */
		const start = mood === 'watch' ? game.start(goal) : 0;
		/** It can hardly wait once the third card is picked. */
		const thrill = mood === 'watch' && at < TOLD ? smooth((at - PICKS[2]) / 0.5) : 0;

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
		const stride = Math.sin(way.beat);
		dog.position.set(x, FLOOR + up + Math.abs(stride) * 0.05 * way.walks, z + way.z);
		for (const { paw, front, beat } of paws) {
			const swing = way.beat + beat;
			paw.position.y = 0.05 + Math.max(0, Math.cos(swing)) * 0.07 * way.walks;
			paw.position.z = front + Math.sin(swing) * 0.08 * way.walks;
		}
		const joy = mood === 'happy' ? 1 - smooth((u - 2) / 0.5) : 0;
		dog.rotation.set(
			held.lean,
			way.turn + (mood === 'shock' ? smooth((u - 0.25) / 0.9) * Math.PI * 2 : 0),
			Math.sin(u * 10.5) * 0.16 * joy +
				(mood === 'dare' ? Math.sin(u * 7) * 0.07 : 0) +
				Math.sin(t * 38) * 0.018 * thrill +
				stride * 0.07 * way.walks
		);

		// Shakes its head slowly over three that don't match
		const no = mood === 'smug' ? Math.sin(u * 8) * 0.42 * (1 - smooth((u - 1.3) / 0.5)) : 0;
		head.rotation.set(
			held.nod,
			Math.sin(t * 0.6) * (mood === 'idle' ? 0.3 : 0.05) + held.glance * 0.5 + no,
			held.tilt + Math.sin(t * 0.9) * 0.05
		);
		// Ears: they flap with joy, one waggles for a dare, and both twitch at each card
		const flap = Math.sin(u * 21) * 0.22 * joy;
		const waggle = mood === 'dare' ? Math.sin(u * 13) * 0.12 : 0;
		for (const { side, ear } of flaps) {
			const raised = (side < 0 ? held.left + waggle : held.right) + flap - stride * 0.1 * way.walks;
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
			eye.position.x = side * 0.09 + held.glance * 0.025;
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
