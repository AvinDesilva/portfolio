import { Euler, Object3D, Vector3 } from 'three';
import type { Size, Troop } from './crowd';
import { smooth } from './ease';
import { type Item, type Lying, Thing } from './items';
import { openBook } from './props';
import { SIZE, type Monkey, type Stance } from './monkey';
import { put, turned, type Site } from './sites';
import { far } from './globe';
import type { Mime } from './talk';

/** How far arms go out over a rim in a second, as a part of the whole way. */
const OUT = 1.4;
/** The same for letting them down to the sides once they are back, or lifting them again. */
const DOWN = 1.8;

interface Spatial {
	x: number;
	y?: number;
	z: number;
}
/** How high to jump from one place to another: not at all if they are the same, and more if one is up on something. */
export const leap = (a: Spatial, b: Spatial) =>
	far(a, b) > 0.15 ? 0.34 + Math.max(0, Math.abs((a.y ?? 0) - (b.y ?? 0)) - 0.4) * 0.6 : 0;

/** What a monkey can feel like. */
export type Need = 'rest' | 'learn' | 'make' | 'play';

/** Something that stays with a spot: whoever works there holds it, and it lies ready when nobody does. */
export class Tool extends Thing {
	/** What only shows in use, such as the water from a can. Seen from the body of whoever holds it. */
	readonly loose = new Object3D();

	/** Where it is while in use, seen from the hand or the body. */
	private place = new Vector3();
	private tilt = new Euler();

	/** `at` and `turn` are where it lies when nobody uses it. */
	constructor(
		troop: Troop,
		readonly on: 'hand' | 'body',
		private at: Size,
		private turn: Size = [0, 0, 0]
	) {
		super();
		this.base = troop.base;
		this.lay();
	}

	/** What the place where it lies is measured from. */
	private base: Object3D;

	private held = false;

	/** Puts it back where it lies. With a time `t` it goes there bit by bit. */
	lay(t = -Infinity) {
		this.hang(this.base, t);
		this.base.add(this.loose);
		this.held = false;
		this.set();
		this.loose.scale.setScalar(0.0001);
	}

	/** Puts it right into its place, in the hand or on the table. The work can turn it from there. */
	set(size = 1) {
		const { node } = this;
		if (this.held) {
			node.position.copy(this.place);
			node.rotation.copy(this.tilt);
			node.scale.setScalar(1);
		} else {
			node.position.set(...this.at);
			node.rotation.set(...this.turn);
			// As big as in the hand of a grown monkey
			node.scale.setScalar(SIZE * size);
		}
	}

	/** Takes the place it has now as the one for use, and lays it down. */
	hold() {
		this.place.copy(this.node.position);
		this.tilt.copy(this.node.rotation);
		this.lay();
	}

	give(who: Monkey, t = -Infinity) {
		this.hang(this.on === 'hand' ? who.hands[1] : who.body, t);
		who.body.add(this.loose);
		this.held = true;
		this.set();
		this.loose.scale.setScalar(1);
	}
}

/** An open book that lies at this place, pages up, when nobody reads it. */
export function bookTool(troop: Troop, cover: string, x: number, y: number, z: number) {
	const tool = new Tool(troop, 'body', [x, y + 0.02, z], [-Math.PI / 2, 0, 0.4]);
	openBook(troop, tool.node, cover);
	tool.hold();
	return tool;
}

/** A ladder. Whoever climbs it stands on the ground at the door of a spot first. */
export interface Climb {
	/** Which way someone on it faces, and how far away from it the feet are at its upper end. */
	facing: number;
	gap: number;
	/** How far apart its rungs are, and how much further away it gets with each step up, if it leans. */
	rung: number;
	lean?: number;
	/** Where the feet are at its upper end. */
	top: Size;
	/** Where to step from there, if that isn't the place itself. */
	onto?: Size;
}

/** What there is to do at one place, for any monkey. */
export interface Job {
	name: string;
	/** Where it is done, seen from the middle of the island, and which way that faces. */
	at: Size;
	facing: number;
	/** The point of the island's trail from which it is entered: the place itself, or where to jump onto the seat from. */
	door: string;
	/** The ladder that leads up here from its door. Left out, it is close enough to the ground for a jump. */
	climb?: Climb;
	/** The point to ask for this place from, close by and in view of whoever is there. Left out, nobody asks for it. */
	ask?: string;
	/** How far the whole body can turn there to look at someone. Left out, only the head turns. */
	swivel?: number;
	/** The names of other jobs that make sense right after this one. */
	next?: string[];
	/** Whoever is there hears nobody. */
	deaf?: boolean;
	/** How others show it when they talk about it. Left out, that follows from what it is good for. */
	mime?: Mime;
	/** What it is good for. */
	fills: Need;
	tool?: Tool;
	/** What lies ready here for whoever wants to take it along. */
	store?: Item[];
	/** Where to put down a book that someone gave to whoever is here. */
	desk?: Lying;
	/** How much higher the tail is held, and between which angles it may swing, where furniture is close behind. */
	tail?: [up: number, low?: number, high?: number];
	/** Sits down and puts on an expression: whatever stays the same all the time. */
	settle?: (who: Monkey) => void;
	/** One moment of the work. It may change only the monkey and the tool. */
	act?: (who: Monkey, t: number, out: number) => void;
	/**
	 * What it works at has a rim that the arms have to go over. They go out once whoever comes has settled in, and
	 * back and down to its sides before it leaves or talks. The third number that `act` gets says how far out they are, from 0 to 1.
	 */
	rim?: boolean;
}

/** Where a job is done on the planet, if it was measured on a site. */
function moved({ at, facing, climb }: Job, site: Site): Partial<Job> {
	const to = ([x, y, z]: Size): Size => {
		const [px, pz] = put(site, x, z);
		return [px, y, pz];
	};
	return {
		at: to(at),
		facing: turned(facing, site),
		climb: climb && {
			...climb,
			facing: turned(climb.facing, site),
			top: to(climb.top),
			onto: climb.onto && to(climb.onto)
		}
	};
}

/** A place where one monkey at a time does something. */
export class Spot {
	/** Whoever is here now. */
	who: Monkey | null = null;
	/** How the monkey was when it came, while it still changes from that to the work. */
	private from: Stance | null = null;
	private since = -Infinity;
	private over = 0;
	/** How much the work rests, from 0 to 1, how long it has rested in all, and when that was. */
	rest = 0;
	private rested = 0;
	/** Whether whoever is here does the work standing. */
	stands = true;
	/** Set by whoever adds to the pose of the work, which then starts afresh. */
	mixed = false;
	/** Set to take the arms back, and how far they are out, from 0 to 1. */
	back = false;
	out = 1;
	/** How far the arms are down at its sides, from 0 to 1. They go down only once they are back over the rim. */
	down = 0;
	private last = 0;

	readonly job: Job;
	/** What the job is measured from. */
	readonly base: Object3D;

	constructor(troop: Troop, job: Job) {
		const { site, base } = troop;
		if (job.desk) job.desk.on = base;
		this.base = base;
		this.job = site ? { ...job, ...moved(job, site) } : job;
		troop.spots.push(this);
	}

	/** Lets a monkey start here at time `t`. It takes `over` seconds to get from how it is now into the work. */
	take(who: Monkey, over = 0, t = -Infinity) {
		if (this.who) throw new Error(`${this.job.name} is taken`);
		this.who = who;
		this.rest = this.rested = 0;
		this.back = false;
		this.out = over ? 0 : 1;
		this.down = 1 - this.out;
		this.over = over;
		this.since = t;
		this.from = over ? who.stance() : null;
		this.job.tool?.give(who, t);
		this.start(who);
		return this;
	}

	/** Sends the monkey away. It stays as it is until something else moves it. */
	leave(t?: number) {
		const { who } = this;
		this.who = this.from = null;
		this.job.tool?.lay(t);
		return who;
	}

	private start(who: Monkey) {
		const { at, facing, settle, tail } = this.job;
		who.stand().place(...at, facing);
		settle?.(who);
		if (tail) who.curl(...tail);
		this.stands = who.hips[0].rotation.x === 0;
	}

	/** `lit` goes from 0 to 1 once everything has risen. */
	move(t: number, lit = 1) {
		const { who, job } = this;
		job.tool?.set(Math.max(0.0001, lit));
		if (who) this.work(who, t);
		job.tool?.ease(t);
	}

	private work(who: Monkey, t: number) {
		const { job, from } = this;
		// The last moment left it somewhere in between, so the work starts again from its beginning.
		if (from || this.mixed) this.start(who);
		this.mixed = false;
		// Whoever looks at something else turns these
		who.root.rotation.y = job.facing;
		who.head.rotation.set(0, 0, 0);
		const step = t - this.last;
		this.last = t;
		if (step > 0 && step < 0.5) this.rested += step * this.rest;
		if (job.rim) {
			// First it settles in, and then the arms go out
			const to = this.back || t < this.since + this.over ? 0 : 1;
			const past = step > 0.5 ? 1 : Math.max(0, step);
			if (to) {
				this.down = Math.max(0, this.down - past * DOWN);
				if (!this.down) this.out = Math.min(1, this.out + past * OUT);
			} else {
				this.out = Math.max(0, this.out - past * OUT);
				if (!this.out) this.down = Math.min(1, this.down + past * DOWN);
			}
		}
		job.act?.(who, t - this.rested, smooth(this.out));
		// Whoever holds a tool keeps its hands on it
		if (job.rim && !job.tool && this.down) {
			const reaching = who.stance();
			who.rest();
			who.body.rotation.x = 0;
			who.ease(reaching, smooth(this.down));
		}
		if (!from) return;
		const k = (t - this.since) / this.over;
		if (k >= 1) this.from = null;
		else {
			const jump = leap(from.at, who.root.position);
			who.ease(from, smooth(k));
			who.root.position.y += jump * 4 * k * (1 - k);
		}
	}
}

/** The points and ways of one island that are clear of furniture. */
export interface Trail {
	/** Each point as x and z, seen from the middle of the island. */
	points: Record<string, [x: number, z: number]>;
	/** Rows of points. Monkeys walk straight from each to the next, both ways. */
	ways: string[][];
}

/** All trails together, joined by the rocket. A point is called `island:point`. */
export class Trails {
	readonly points = new Map<string, Vector3>();
	/** The points that can be reached from each, and how far they are. */
	private next = new Map<string, Map<string, number>>();

	constructor(islands: { id: string; at: Vector3; trail: Trail }[]) {
		for (const { id, at, trail } of islands) {
			for (const [name, [x, z]] of Object.entries(trail.points))
				this.points.set(`${id}:${name}`, new Vector3(at.x + x, 0, at.z + z));
			for (const way of trail.ways)
				for (let i = 1; i < way.length; i++) {
					this.link(`${id}:${way[i - 1]}`, `${id}:${way[i]}`);
					this.link(`${id}:${way[i]}`, `${id}:${way[i - 1]}`);
				}
		}
	}

	/** Lets monkeys walk from one point to another, but not back. */
	link(from: string, to: string) {
		for (const name of [from, to])
			if (!this.points.has(name)) throw new Error(`No trail leads to ${name}`);
		if (!this.next.has(from)) this.next.set(from, new Map());
		this.next.get(from)!.set(to, far(this.points.get(from)!, this.points.get(to)!));
	}

	/** Every straight piece of the way, from one point to another. */
	*links(): Generator<[string, string]> {
		for (const [from, list] of this.next) for (const to of list.keys()) yield [from, to];
	}

	/** The points on the shortest way, both ends included, or null if there is none. */
	route(
		from: string,
		to: string,
		blocked: (from: string, to: string) => boolean = () => false
	): string[] | null {
		const gone = new Map([[from, 0]]);
		const back = new Map<string, string>();
		const open = new Set([from]);
		while (open.size) {
			let here = '';
			for (const name of open) if (!here || gone.get(name)! < gone.get(here)!) here = name;
			if (here === to) {
				const way = [to];
				while (way[0] !== from) way.unshift(back.get(way[0])!);
				return way;
			}
			open.delete(here);
			for (const [name, long] of this.next.get(here) ?? []) {
				const d = gone.get(here)! + long;
				if (d >= (gone.get(name) ?? Infinity) || blocked(here, name)) continue;
				gone.set(name, d);
				back.set(name, here);
				open.add(name);
			}
		}
		return null;
	}
}
