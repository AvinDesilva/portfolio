import { Quaternion, Vector3, type Object3D } from 'three';
import type { Size, Troop } from './crowd';
import { smooth } from './ease';
import { lasts, SHUFFLE, shuffled, turning, walked, wrap } from './gait';
import type { Item, Lying } from './items';
import { seeded } from './kit';
import { climbing, descending, downAt, holdAt, type Hold, type Hop } from './ladder';
import { aboard, DOORS, faces, nextRide, type Aboard, type Port, type Ride } from './ferry';
import { bearing, far as apart, NORTH, towards } from './globe';
import { PACE, SIZE, type Monkey, type Stance } from './monkey';
import type { Room } from './room';
import { leap, Trails, type Climb, type Need, type Spot, type Trail } from './spots';
import { Gift, Talk, type Meeting } from './talk';

/** Where someone is on the ground, and which way it faces. */
export interface Place {
	/** How high it is, for whoever isn't on the ground. */
	y?: number;
	x: number;
	z: number;
	facing: number;
}
/** Everyone who walks a fixed round, at any time to come. Seen from the middle of the world. */
export type Foresee = (t: number) => Place[];

/** How fast monkeys walk, for each second. */
const SPEED = 0.62;
/** Seconds to get on a seat or off it, and to start or stop a job that is done standing. */
const HOP = 0.75;
/** Seconds between two decisions. They come at fixed times, so the same start always leads to the same day. */
const BEAT = 0.25;
/** Nobody moves before everything has risen. */
const FIRST = 7;
/** Steps in time when looking ahead, in seconds. Two of them fit in a beat, so they fall on the same times again. */
const LOOK = BEAT / 2;
/** Seconds that a monkey looks at where it is going before it gets up. */
const NOTICE = 1;
/** The same with its arms over a rim, so there is time to take something out. */
const LONG_NOTICE = 3.5;
/** How far it can turn while it jumps on a seat or off it, and how far its head can turn. */
const SPIN = 1.5;
const NECK = 1;
/** Seconds from when someone comes to ask for a spot: the answer, and the end of it. */
const ANSWER = 2.25;
const ANSWERED = 3.25;
/** Seconds after which someone who finds no way looks at every spot, and at longer ways. */
const STUCK = 15;
/** Seconds for which someone looks for a way to another island, before it stays on this one. */
const ROAM = 75;
/** Longest that someone stands beside the rocket before it can get in. */
const WAITS = 2.5;
/** How likely it is that someone goes there next, and how much more for each one who is here too many, and with something to take along. */
const ROAMS = { usual: 0.3, each: 0.15, item: 0.3, lent: 0.7 };
/** Seconds after which a visitor stops waiting for a spot. */
const PATIENCE = 10;
/** Seconds that someone stands between others who are in the way before they make room. */
const CROWDED = 2;
/** The longest that a talk takes, in seconds. */
const LONGEST = 16;
/** Seconds from reaching for something until it is in the hand, or lies where it should. */
const FETCH = 0.75;
/** The same over a rim, how high above it the hand goes, and how long it takes to get in and out. */
const REACH = { fetch: 1.75, high: 0.36, over: 0.9 };
/** Seconds until something is out over the rim. */
const LIFT = 0.6;
/** Seconds that it takes to get the arms back before leaving. */
const CLEAR = 0.9;
/** Seconds that it takes to eat a banana, and until another one lies in its place. */
const MEAL = 9;
const RENEW = 20;
/** How many bites a banana takes. */
const BITES = 4;
/** Where the left hand is when it carries something, seen from the body. */
const CARRIED: Size = [-0.25, 0.05, 0.42];
/** Where it is just after taking something out over a rim. */
const AT_CHEST: Size = [-0.26, 0.42, 0.36];
/** Corners sharper than this are not walked round. */
const SHARP = 2;
/** From here on it is turning back. */
const BACK = 2.45;
/** The corners of a way are rounded from this far. */
const ROUND = 0.32;
/** How far back and ahead on its way a monkey looks to see which way to face. */
const AROUND = 0.3;

/**
 * How close the middles of two monkeys may get, seen from above: their heads just don't touch. Ears fold back and
 * tails swing aside for whoever comes close, so only the tail of someone who walks needs room of its own.
 */
const APART = 0.92;
/** The same for a walker from another island, who doesn't look out for anyone here. */
const WIDE = 1.25;
/** With less room than this from side to side a monkey goes sideways, and how far it looks to both sides for that. */
const NARROW = 1.1;
const SIDES = 0.9;
/** How much of that someone beside it takes, from the middle on. */
const BROAD = 0.4;
/** Seconds to turn sideways or back, and the shortest time to walk straight on in between. */
const ASIDE = 0.6;
const STRAIGHT = 1.6;
/** Closer than this to something solid the arms start to go in, and from here on they are in. */
const SNUG = { from: 0.85, to: 0.62 };
/** How fast the head follows where it should look, and the most it turns in a second. */
const HEAD = 11;
const TURNS = 4.5;
/** How a tail is carried on the way: up and close behind, so it brushes along nothing. */
const CARRY: [up: number, low: number, high: number] = [0.6, -0.12, 0.12];
/** How far a tail reaches from where it grows, and how much of that it can curl up. */
const SWEEP = { long: 1.25, curl: 0.72 };
const TAIL = { long: 1.15, room: 0.62 };
/** From which difference in height on one is above another's head, or at least above its body and needs less room. */
const OVER = { head: 1.7, body: 0.55, apart: 0.72 };
/** From this height on, a place counts as off the ground. */
const HIGH = 0.7;
/** How many seconds it takes to get from a ladder onto what it leads to. */
const ONTO = 1.1;

/** How the hand turns that holds a tool while its owner talks. */
const TIPPED = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.9);

const length = (way: { x: number; z: number }[]) =>
	way.reduce((sum, p, i) => sum + (i ? apart(p, way[i - 1]) : 0), 0);

/** Whether two monkeys touch. `tails` counts the tail that each drags behind itself. */
export function touch(a: Place, b: Place, tails = false, apart = APART) {
	const [dx, dz] = towards(a, b);
	const far = Math.hypot(dx, dz);
	const over = Math.abs((a.y ?? 0) - (b.y ?? 0));
	if (over > OVER.head) return false;
	if (far < (over > OVER.body ? Math.min(apart, OVER.apart) : apart)) return true;
	if (!tails || far > TAIL.long + TAIL.room) return false;
	/** Whether something this far away is over the tail of someone who faces this way. */
	const behind = (x: number, z: number, facing: number) => {
		const back = -(x * Math.sin(facing) + z * Math.cos(facing));
		const side = Math.abs(x * Math.cos(facing) - z * Math.sin(facing));
		return back > 0 && back < TAIL.long + 0.3 && side < TAIL.room;
	};
	return behind(dx, dz, a.facing) || behind(...towards(b, a), b.facing);
}

/** A way in short steps, each from one place to another on the same map, and how long it is up to the end of each. */
interface Path {
	steps: { x: number; z: number; dx: number; dz: number }[];
	far: number[];
}

/** One piece of a trip: a walk without sharp corners, a turn on the spot, a ladder, or a flight. */
interface Leg {
	from: number;
	long: number;
	/** The way walked. Without it this is a turn, or a ladder. */
	path?: Path;
	/** The ladder, and whether the way is up. */
	climb?: Rungs;
	ride?: Ride;
	at: Place;
	turn: number;
	/** What the feet have done before this. */
	phase: number;
	/** How far the feet get in this, as `stride` counts it. */
	steps: number;
}

/** A ladder on the way: where its foot is, and whether the way is up. */
interface Rungs extends Climb {
	foot: { x: number; z: number };
	low: number;
	up: boolean;
}

/** The rocket to those who live on the other planet. */
interface Line {
	life: Life;
	/** Where it leaves from. */
	port: Port;
}
/** From when on someone on a trip belongs to those on the other planet. */
interface Crossing {
	life: Life;
	t: number;
}
/** The seat of the rocket for those who live here, and the points of the trails where they get in and out. */
const SEAT = 1;
const GATE = `pad${DOORS[SEAT]}`;

/** The whole way from one place to another, known in advance to the second. */
class Trip {
	readonly legs: Leg[] = [];
	readonly walks: number;
	/** When it arrives and starts to sit down, which is on a beat. */
	readonly end: number;

	constructor(
		/** When it gets up. */
		readonly start: number,
		readonly origin: Place,
		readonly goal: Place,
		points: { x: number; z: number }[],
		private size: number,
		/** The ladders that lead down from its place and up to the other one, and how high the ground is. */
		{ down, up }: { down?: Climb; up?: Climb } = {},
		ground: (x: number, z: number) => number = () => 0,
		/** The flight to another planet, and the way to go on there. */
		flight?: { port: Port; points: { x: number; z: number }[] }
	) {
		this.walks = start + HOP;
		let clock = this.walks;
		const real = (points: { x: number; z: number }[]) =>
			points.filter((p, i) => !i || apart(p, points[i - 1]) > 0.02);
		const way = real(points);
		/** As far as it can turn from one way to another in a jump, if there is one. */
		const spin = (a: number, b: number, jumps: boolean) =>
			jumps ? Math.max(-SPIN, Math.min(SPIN, wrap(b - a))) : 0;
		let { facing } = origin;
		/** How high it is, off the ground. */
		let y: number | undefined;
		const ladder = (climb: Climb, up: boolean) => {
			const foot = way[up ? way.length - 1 : 0];
			const low = ground(foot.x, foot.z);
			const [x, top, z] = climb.onto ?? climb.top;
			if (!up) {
				y = top;
				facing += climb.onto ? 0 : spin(facing, climb.facing, true);
				turnTo({ x, z }, climb.facing);
			} else turnTo(foot, climb.facing);
			const long = ladderTime(climb, low, up);
			const at = up ? { x: foot.x, z: foot.z, facing } : { x, z, facing, y: top };
			this.legs.push({
				from: clock,
				long,
				climb: { ...climb, foot, low, up },
				at,
				turn: 0,
				phase: 0,
				steps: 0
			});
			clock += long;
			y = up ? top : undefined;
		};
		if (!down && way.length > 1)
			facing += spin(facing, bearing(way[0], way[1]), leap(origin, way[0]) > 0);
		let phase = 0;
		const turnTo = (at: { x: number; z: number }, to: number) => {
			const turn = wrap(to - facing);
			if (Math.abs(turn) > 0.01) {
				const { long, steps } = turning(turn);
				this.legs.push({ from: clock, long, at: { ...at, facing, y }, turn, phase, steps });
				clock += long;
				phase += steps;
			}
			facing = to;
		};
		if (down) ladder(down, false);
		/** How far the way turns at a point of it. */
		const corner = (way: { x: number; z: number }[], i: number) =>
			wrap(bearing(way[i], way[i + 1]) - came(way[i - 1], way[i]));
		const walk = (way: { x: number; z: number }[]) => {
			for (let i = 0; i < way.length - 1;) {
				// As far as it goes without a sharp corner
				let last = i + 1;
				while (last < way.length - 1 && Math.abs(corner(way, last)) < SHARP) last++;
				turnTo(way[i], bearing(way[i], way[i + 1]));
				const path = this.round(way.slice(i, last + 1));
				const whole = path.far[path.far.length - 1];
				const steps = whole / this.pace;
				const long = lasts(whole, SPEED);
				this.legs.push({
					from: clock,
					long,
					path,
					at: { x: way[i].x, z: way[i].z, facing },
					turn: 0,
					phase,
					steps
				});
				clock += long;
				phase += steps;
				facing = came(way[last - 1], way[last]);
				i = last;
			}
		};
		walk(way);
		if (flight) {
			const { port, points: rest } = flight;
			turnTo(way[way.length - 1], faces(SEAT, false));
			const ride = nextRide(port, SEAT, clock);
			this.waits = ride.boards - clock;
			this.ride = ride;
			clock = ride.ends;
			const from = ride.boards;
			const at = { ...way[way.length - 1], facing };
			this.legs.push({ from, long: clock - from, ride, at, turn: 0, phase, steps: 0 });
			facing = faces(SEAT, true);
			walk(real(rest));
			way.push(...rest);
		}
		if (up) ladder(up, true);
		const end = up ? { x: (up.onto ?? up.top)[0], z: (up.onto ?? up.top)[2] } : way[way.length - 1];
		turnTo(end, goal.facing - spin(facing, goal.facing, leap(end, goal) > 0));
		this.end = Math.ceil(clock / BEAT) * BEAT;
	}

	/** Whom it leads to on another planet, if it does. */
	over?: Crossing;
	/** The flight there, and how long it has to wait for that. */
	ride?: Ride;
	waits = 0;

	/** The same trip, seen from somewhere else. Only its end is walked there, so ladders on the way down stay behind. */
	moved(dx: number, dz: number): Trip {
		const to = <P extends { x: number; z: number }>(p: P) => ({ ...p, x: p.x + dx, z: p.z + dz });
		const legs = this.legs.map((leg) => ({
			...leg,
			at: to(leg.at),
			path: leg.path && {
				steps: leg.path.steps.map(to),
				far: leg.path.far
			}
		}));
		return Object.assign(Object.create(Trip.prototype) as Trip, this, {
			legs,
			origin: to(this.origin),
			goal: to(this.goal),
			over: undefined
		});
	}

	private get pace() {
		return (PACE * this.size) / SIZE;
	}

	private round(points: { x: number; z: number }[]): Path {
		const all = [points[0]];
		for (let i = 1; i < points.length - 1; i++) {
			// Seen from the corner, on its map
			const b = points[i];
			const [ax, az] = towards(b, points[i - 1]);
			const [cx, cz] = towards(b, points[i + 1]);
			const before = Math.hypot(ax, az);
			const after = Math.hypot(cx, cz);
			const cut = Math.min(ROUND, before / 2, after / 2);
			for (let k = 0; k <= 8; k++) {
				const u = k / 8;
				const [p, r] = [((1 - u) ** 2 * cut) / before, (u * u * cut) / after];
				all.push({ x: b.x + ax * p + cx * r, z: b.z + az * p + cz * r });
			}
		}
		all.push(points[points.length - 1]);
		const path: Path = { steps: [], far: [] };
		let far = 0;
		for (let i = 1; i < all.length; i++) {
			const { x, z } = all[i - 1];
			const [dx, dz] = towards(all[i - 1], all[i]);
			path.steps.push({ x, z, dx, dz });
			path.far.push((far += Math.hypot(dx, dz)));
		}
		return path;
	}

	/** Where it is at time `t`, with what its feet do then and how much they do it, from 0 to 1. */
	at(t: number, to: Place & Moving) {
		to.phase = to.effort = 0;
		to.ladder = to.aboard = undefined;
		const { legs } = this;
		if (!legs.length) return Object.assign(to, this.origin);
		let leg = legs[0];
		for (const one of legs) if (one.from <= t) leg = one;
		const { path, long, at, turn, climb } = leg;
		to.y = at.y;
		const time = Math.min(long, Math.max(0, t - leg.from));
		if (climb) return onLadder(climb, time, long, to);
		if (leg.ride && t < leg.from + long) {
			to.aboard = aboard(t, leg.ride);
			const { x, y, z, facing } = to.aboard;
			return Object.assign(to, { x, y, z, facing });
		}
		if (leg.ride) return Object.assign(to, leg.at);
		if (!path) {
			const k = smooth(time / long);
			to.x = at.x;
			to.z = at.z;
			to.facing = at.facing + turn * k;
			to.phase = leg.phase + leg.steps * k;
			to.effort = shuffled(time, long);
			return to;
		}
		const whole = path.far[path.far.length - 1];
		const { gone, effort } = walked(time, whole, SPEED);
		along(path, gone, to);
		// Faces from a bit behind to a bit ahead, so it comes round little by little on a tight corner too
		const around = Math.max(0.01, Math.min(AROUND, gone, whole - gone));
		const back = along(path, gone - around, { x: 0, z: 0 });
		const front = along(path, gone + around, { x: 0, z: 0 });
		// At an end there is nothing behind it, or nothing ahead
		const ahead = whole - gone < 0.005 ? came(back, to) : bearing(to, front);
		const behind = gone < 0.005 ? ahead : came(back, to);
		to.facing = behind + wrap(ahead - behind) / 2;
		to.phase = leg.phase + gone / this.pace;
		to.effort = effort;
		return to;
	}
}

/** What someone on the way does with its feet, how much, and on which ladder. */
interface Moving {
	phase?: number;
	effort?: number;
	/** `hold` is how it holds on, `hop` how it hops off, and `pull` how far it has got from there over the edge. */
	ladder?: Climb & { hold: Hold; hop?: Hop; pull: number };
	/** What it does in the rocket. */
	aboard?: Aboard;
}

/** How many seconds a ladder takes. */
const ladderTime = ({ top, onto, rung }: Climb, low: number, up: boolean) =>
	(up ? climbing : descending)(top[1] - low, rung) + (onto ? ONTO : 0);

/** Where someone is on a ladder, `time` seconds after it started at one of its ends. */
function onLadder(climb: Rungs, time: number, long: number, to: Place & Moving) {
	const { top, onto, low, facing, foot, rung, up } = climb;
	const high = top[1] - low;
	const over = onto ? ONTO : 0;
	const { hold, hop }: ReturnType<typeof downAt> = up
		? { hold: holdAt(Math.min(long - over, time), high, rung) }
		: downAt(Math.max(0, time - over), high, rung);
	const k = Math.max(0, hop ? hop.from * (1 - hop.flown) : hold.up) / high;
	to.x = foot.x + (top[0] - foot.x) * k;
	to.z = foot.z + (top[2] - foot.z) * k;
	to.y = low + hold.up;
	to.facing = facing;
	const pull = onto ? Math.max(0, (up ? time - long + ONTO : ONTO - time) / ONTO) : 0;
	if (onto && pull) {
		// Up first, and then forward over the edge
		const [high, ahead] = [smooth(pull / 0.65), smooth((pull - 0.3) / 0.7)];
		to.x += (onto[0] - top[0]) * ahead;
		to.y += (onto[1] - top[1]) * high + Math.sin(ahead * Math.PI) * 0.12;
		to.z += (onto[2] - top[2]) * ahead;
	}
	to.effort = up ? Math.min(1, time / 0.35) : Math.min(1, (long - time) / 0.12);
	const away = Math.hypot(foot.x - top[0], foot.z - top[2]) * (1 - k);
	const gap = climb.gap + away - (climb.lean ?? 0) * (high - hold.up);
	to.ladder = { ...climb, gap, hold, hop, pull };
	return to;
}

/** Which way someone faces who comes from one place to another, on the map of the second one. */
function came(from: { x: number; z: number }, to: { x: number; z: number }) {
	const [x, z] = towards(to, from);
	return Math.atan2(-x, -z);
}

/** The point on a way after this distance. */
function along<P extends { x: number; z: number }>({ steps, far }: Path, gone: number, to: P) {
	let i = 0;
	while (i < far.length - 1 && far[i] < gone) i++;
	const before = i ? far[i - 1] : 0;
	const k = Math.min(1, Math.max(0, (gone - before) / (far[i] - before || 1)));
	const { x, z, dx, dz } = steps[i];
	to.x = x + dx * k;
	to.z = z + dz * k;
	return to;
}

/** Someone whose ways are known in advance. */
type Seen = Pick<Resident, 'trip' | 'where'>;

/** One monkey that lives on an island and decides for itself where to go. */
class Resident {
	/** Where it works or is heading for. */
	spot: Spot | null = null;
	trip: Trip | null = null;
	/** The spot it stands beside, waiting for whoever is there. */
	wants: Spot | null = null;
	/** Where it goes once it gets up from here: to a spot, or to ask for one. */
	next: { spot: Spot | null; wants: Spot | null; visits?: boolean } | null = null;
	/** Whether it only comes to talk with whoever is there. */
	visits = false;
	/** Its talk with someone, and which side of it this one is. */
	talk: { with: Resident; side: 0 | 1; talk: Meeting } | null = null;
	/** How much it would like to talk. */
	lonely = 0;
	/** The spot that someone told it about. */
	hint: Spot | null = null;
	/** When it last came to a spot. */
	settled = -Infinity;
	/** What it has in its left hand. */
	holds: Item | null = null;
	/** Something that it takes from somewhere, or puts down there, and since when. */
	errand: { item: Item; to: Lying | null; from: number } | null = null;
	/** Where and when it took something out over a rim, and until when it keeps that high. */
	taken: { at: Size; on?: Object3D; from: number; until: number } | null = null;
	/** Since when it has been eating what it holds. */
	meal: number | null = null;
	/** Where the left hand is for all that, seen from the body: where it goes, how far it has got, and how much it counts. */
	private grip = {
		to: new Vector3(),
		mid: new Vector3(),
		at: new Vector3(),
		much: 0,
		high: 0,
		t: 0
	};
	/** Since when it has been asking. */
	private asked = NaN;
	/** When it has had enough of what it does. */
	until = 0;
	/** From 0 to 1. The lower it is, the more it feels like going to another island next. */
	roams = 1;
	/** How much it feels like each kind of thing, from 0 on. */
	needs: Record<Need, number>;
	/** The last few spots it was at. */
	past: Spot[] = [];
	/** Where it stands still when it is at no spot. */
	stays: Place = { x: 0, z: 0, facing: 0 };
	/** The pose it gets up from. */
	from: Stance | null = null;
	/** Who asks it for its spot, since when, and whether it says no. */
	guest: { from: number; who: Resident; at: Place; no: boolean } | null = null;
	/** How far it turns its body and its head to look at something, and how much that counts, all three eased. */
	private gaze = { body: 0, head: 0, much: 0, low: 0, t: 0, steps: 0 };
	readonly still: Stance;
	private now: Place & Moving = { x: 0, z: 0, facing: 0 };
	/** Where the head is turned, and how fast that changes, so it never snaps. */
	private nod = { at: new Vector3(), speed: new Vector3(), was: new Vector3(), t: -Infinity };
	/** When it goes sideways on this trip, and to which side it faces then. */
	private narrow: { trip: Trip; parts: { from: number; to: number; side: number }[] } | null = null;
	/** How far the arms are in, from 0 to 1, and how far it is turned sideways, as an angle. */
	private snug = 0;
	private aside = 0;
	/** How far away the next one is. */
	near = Infinity;

	constructor(
		readonly who: Monkey,
		readonly likes: Spot[],
		rand: () => number
	) {
		this.lonely = rand();
		this.needs = { rest: rand(), learn: rand(), make: rand(), play: rand() };
		this.still = who
			.stand()
			.curl(...CARRY)
			.stance();
	}

	/** Where it will be at `t`, as far as is decided. */
	where(t: number, to: Place) {
		const { trip } = this;
		if (!trip) return Object.assign(to, { y: undefined }, this.stays);
		if (t < trip.walks)
			return between(trip.origin, trip.legs[0]?.at ?? trip.origin, (t - trip.start) / HOP, to);
		if (t < trip.end) return trip.at(t, to);
		return between(trip.at(t, to), trip.goal, (t - trip.end) / HOP, to);
	}

	/** Whether its left hand has something to do, or will have as soon as it can. */
	get busy() {
		return !!this.errand || this.meal !== null || !!this.holds;
	}

	/** How long it has been asking. */
	ask(t: number) {
		if (Number.isNaN(this.asked)) this.asked = t;
		return t - this.asked;
	}
	calm() {
		this.asked = NaN;
		this.wants = null;
		this.refused = this.visits = false;
	}

	/** Poses it, unless it is busy at a spot. */
	move(t: number) {
		const { who, trip, now, still } = this;
		if (trip && t >= trip.start) {
			who.stand();
			this.squeeze(trip, t);
			if (t < trip.walks) {
				const k = Math.max(0, (t - trip.start) / HOP);
				this.pause(trip, trip.walks);
				if (!now.ladder) who.head.rotation.y = this.ahead(t);
				if (this.from) {
					const jump = leap(this.from.at, who.root.position);
					who.ease(this.from, smooth(k));
					who.root.position.y += jump * 4 * k * (1 - k);
				}
				return;
			}
			this.from = null;
			trip.at(t, now);
			if (now.ladder) return this.climb(now.ladder);
			if (now.aboard) return sitAboard(who, now.aboard, this.snug);
			if (trip.ride) who.root.scale.setScalar(who.size);
			who.stride(now.phase!, this.aside);
			who.curl(...CARRY);
			who.swing(0, now.phase!);
			who.swing(1, now.phase!);
			who.head.rotation.x = -0.06;
			who.ease(still, now.effort!);
			who.tuck(this.snug, Math.abs(Math.sin(this.aside)));
			who.head.rotation.y = this.ahead(t);
			who.place(now.x, now.y ?? this.floor(now.x, now.z), now.z, now.facing + this.aside);
			return;
		}
		this.aside = 0;
		const { x, z, facing } = this.stays;
		this.tighten(t, this.wants ? this.closeness(x, z) : 0);
		if (!this.wants) return;
		who
			.stand()
			.curl(...CARRY)
			.tuck(this.snug, 0)
			.place(x, this.floor(x, z), z, facing);
		if (this.visits) return;
		const since = t - this.asked;
		// Waves once the other one looks
		const wave = smooth((since - 0.6) * 2.5) * (1 - smooth((since - ANSWER + 0.4) * 2.5));
		if (wave > 0) {
			const before = who.stance();
			who.grab(1, 0.6 + Math.sin(t * 9) * 0.09, 0.62, 0.36, [1, -0.6, 0]);
			who.ease(before, wave);
		}
		who.look(wave * 0.6, 0, this.refused ? -0.8 : 0.6);
		// A sigh
		if (this.refused) who.head.rotation.x = 0.22 * smooth((since - ANSWER - 0.5) * 2);
	}

	/** Poses it as it is at time `t` of a trip: standing, or on a ladder. */
	pause(trip: Trip, t: number) {
		const { who, now } = this;
		trip.at(t, now);
		if (now.ladder && !now.ladder.onto) return this.climb(now.ladder);
		who
			.stand()
			.curl(...CARRY)
			.tuck(this.snug, 0);
		who.place(now.x, now.y ?? this.floor(now.x, now.z), now.z, now.facing);
	}

	/** Works out how far it has to turn sideways and take its arms in where it is at time `t` of a trip. */
	private squeeze(trip: Trip, t: number) {
		const { room, residents } = this.who.troop.life!;
		this.aside = 0;
		if (!room) return;
		if (this.narrow?.trip !== trip) {
			const others = residents.filter((o) => o !== this);
			this.narrow = { trip, parts: narrows(trip, room, others) };
		}
		for (const { from, to, side } of this.narrow.parts)
			this.aside += side * smooth((t - from) / ASIDE) * smooth((to - t) / ASIDE) * (Math.PI / 2);
		const { x, z } = trip.at(Math.max(t, trip.walks), { x: 0, z: 0, facing: 0 });
		this.tighten(t, Math.max(Math.abs(Math.sin(this.aside)), this.closeness(x, z)));
	}

	/** Takes the arms in or out bit by bit. */
	private tighten(t: number, to: number) {
		const step = t - this.nod.t;
		const near = step < 0 || step > 0.3 ? 1 : 1 - Math.exp(-step * 7);
		this.tight += (to - this.tight) * near;
		this.snug += (this.tight - this.snug) * near;
	}
	private tight = 0;

	/** How far the arms have to go in at a place, from 0 to 1, to keep off everything and everyone. */
	private closeness(x: number, z: number) {
		const { room } = this.who.troop.life!;
		const close = Math.min(room ? room.gap(x, z) : Infinity, this.near - 0.35);
		return smooth((SNUG.from - close) / (SNUG.from - SNUG.to));
	}

	/** Brings the head round to where it should look without ever jumping there. Comes after everything else. */
	steady(t: number) {
		const { nod, who } = this;
		const { rotation } = who.head;
		const step = t - nod.t;
		nod.t = t;
		nod.was.copy(nod.at);
		hand.set(rotation.x, rotation.y, rotation.z);
		if (step < 0 || step > 0.3) {
			nod.at.copy(hand);
			nod.speed.setScalar(0);
			return;
		}
		// A spring that never swings past its goal
		const away = nod.at.sub(hand);
		const pull = nod.speed.addScaledVector(away, HEAD).multiplyScalar(step);
		const left = Math.exp(-HEAD * step);
		const speed = pull.clone().divideScalar(step || 1);
		away.add(pull).multiplyScalar(left);
		nod.speed.copy(speed).multiplyScalar(left).addScaledVector(away, -HEAD);
		// Not faster than a head turns, however far it is
		const gone = away.add(hand).sub(nod.was);
		const most = TURNS * step;
		if (gone.length() > most) nod.speed.copy(gone.setLength(most)).divideScalar(step || 1);
		nod.at.copy(nod.was.add(gone));
		rotation.set(nod.at.x, nod.at.y, nod.at.z);
	}

	/** Goes up or down a ladder, and pulls itself up over the edge at its end. */
	private climb({ hold, hop, gap, lean, pull, onto }: NonNullable<Moving['ladder']>) {
		const { who, now, still } = this;
		const { x, z, facing } = now;
		who.climb(hold, gap, lean);
		who.curl(...CARRY);
		who.place(x, now.y!, z, facing);
		if (hop) {
			const on = who.stance();
			who
				.stand()
				.hop(hop)
				.curl(...CARRY)
				.place(x, now.y!, z, facing);
			who.ease(on, smooth(hop.flown / 0.6));
			who.ease(still, now.effort!);
			who.tuck(this.snug * (1 - now.effort!), 0);
			who.place(x, now.y!, z, facing);
			return;
		}
		if (pull && onto) {
			const on = who.stance();
			who
				.stand()
				.curl(...CARRY)
				.place(x, now.y!, z, facing);
			who.ease(on, smooth((pull - 0.35) / 0.65));
			// The hands press down on the edge while the legs come up
			who.keep();
			who.body.updateWorldMatrix(true, false);
			const deep = Math.hypot(onto[0] - x, onto[2] - z) - 0.3;
			for (const s of [0, 1] as const) {
				const side = s ? 0.24 : -0.24;
				hand.set(
					x + Math.cos(facing) * side + Math.sin(facing) * deep,
					onto[1] + 0.12,
					z - Math.sin(facing) * side + Math.cos(facing) * deep
				);
				const p = who.body.worldToLocal(who.troop.node.localToWorld(hand));
				who.grab(s, p.x, p.y, p.z);
			}
			who.mix(smooth(pull / 0.2) * (1 - smooth((pull - 0.45) / 0.35)));
		}
		who.ease(still, now.effort!);
		// As it came, or will go on
		const stands = Math.max(1 - now.effort!, smooth((pull - 0.5) / 0.5));
		who.tuck(this.snug * stands, 0);
		who.place(x, now.y!, z, facing);
	}

	private floor(x: number, z: number) {
		return this.who.troop.life!.floor(x, z);
	}

	/** Whether the one it asks says no. */
	refused = false;

	/** How far its head turns towards where it is going, at time `t` of a trip. */
	private ahead(t: number) {
		const { trip, now, spot, wants } = this;
		const at = wants ?? spot;
		if (!trip || !at) return 0;
		// Seen from here, a spot on another island is only known as the end of the trip
		const to = trip.over ? this.heads(trip, t) : placeOf(at);
		this.where(t, now);
		const [x, z] = towards(now, to);
		// Something behind it can't be seen, so the head comes round with the body
		const turn =
			Math.sin(wrap(Math.atan2(x, z) - now.facing)) * 0.8 * (1 - Math.abs(Math.sin(this.aside))) -
			// Sideways it looks where it goes
			Math.sin(this.aside) * 0.95;
		return turn * smooth(Math.hypot(x, z) / 0.8) * smooth((trip.end - t) / 0.5);
	}

	/** What it looks at on its way to another planet: the rocket, and later its place there. */
	private heads(trip: Trip, t: number) {
		return t < trip.ride!.lands ? { x: 0, z: NORTH } : trip.goal;
	}

	/** Turns to whoever asks, or to where it goes next, while it is still at a spot. */
	turn(t: number) {
		const { who, spot, trip, guest, next, stays, gaze } = this;
		const step = Math.max(0, Math.min(0.1, t - gaze.t));
		const near = 1 - Math.exp(-step * 6);
		gaze.t = t;
		const { talk } = this;
		if ((!spot && !talk) || (trip && t >= trip.start)) {
			gaze.much = gaze.low = gaze.body = gaze.head = 0;
			who.untwist();
			return;
		}
		const goal = next && (next.wants ?? next.spot);
		const stands = !spot || spot.stands;
		let turned = 0;
		const about = talk?.talk.about && placeOf(talk.talk.about);
		const to =
			this.errand && spot?.job.rim
				? null
				: goal
					? trip?.over
						? this.heads(trip, t)
						: placeOf(goal)
					: talk
						? about && talk.talk.points(t, talk.side)
							? about
							: talk.with.stays
						: guest && t > guest.from + 0.2
							? guest.at
							: this.sees(t);
		// Whoever stands at its work can turn round on its feet, once its arms are out of the way
		const free = !spot?.job.rim || (spot.out < 0.05 && !trip);
		const most = spot?.job.swivel ?? (spot && stands && free && (talk || guest) ? 1 : 0);
		/** How far something is to its side, and how much of that the body turns. */
		const aside = (at: { x: number; z: number }) => {
			const far = wrap(bearing(stays, at) - stays.facing);
			return [far, Math.sign(far) * Math.max(0, Math.min(most, Math.abs(far) - 0.5))];
		};
		if (to) {
			const [far, body] = aside(to);
			// Something right behind it could be on either side
			const rest = far - body;
			const head =
				goal || to === about ? Math.sin(rest) * NECK : Math.max(-NECK, Math.min(NECK, rest));
			turned = body;
			gaze.head += (head - gaze.head) * near;
		}
		const before = gaze.body;
		const quick = TURNS * 0.5 * step;
		const comes = (turned - before) * (1 - Math.exp(-step * 3.5));
		gaze.body += Math.max(-quick, Math.min(quick, comes));
		gaze.much += ((to ? 1 : 0) - gaze.much) * near;
		// Arms go back to work only once it has turned back to it
		const turnedAway = Math.abs(gaze.body) > 0.1;
		const lowers = talk || guest || this.busy || turnedAway;
		gaze.low = Math.max(0, Math.min(1, gaze.low + (lowers ? step : -step) * 1.6));
		// They come back over a rim to talk or to eat
		const stops = !!talk || !!guest || (this.busy && !this.errand);
		if (spot) spot.back = turnedAway || (trip ? t > trip.start - CLEAR : stops);
		if (spot) spot.rest = lowers || gaze.low ? 1 : 0;
		if (gaze.much < 0.001 && !gaze.low) return;
		if (spot) spot.mixed = true;
		const { rotation } = who.head;
		who.root.rotation.y += gaze.body;
		who.twist = gaze.body;
		const speed = step && Math.abs(gaze.body - before) / step;
		if (stands && speed > 0.05) {
			// Small steps on the spot
			gaze.steps += step * SHUFFLE;
			const still = who.stance();
			who.stride(gaze.steps);
			who.ease(still, Math.min(0.8, speed));
		}
		const { tool, rim, desk } = spot?.job ?? {};
		// Arms that come back over a rim are up to the spot, and a book stays where both hands hold it
		if (gaze.low > 0.001 && spot && (tool ? tool.on === 'hand' : !rim)) {
			// Lowers its hands and what it holds, instead of keeping them up at its work
			const still = who.stance();
			if (stands) {
				who.grab(0, -0.3, 0.02, 0.4);
				who.grab(1, 0.3, 0.02, 0.4);
				// Its tip up, not at the other one
				if (tool) who.level(1).multiply(TIPPED);
			} else if (tool && !desk) who.grab(1, 0.3, 0.02, 0.4);
			who.ease(still, smooth(gaze.low));
		}
		rotation.y += (gaze.head - rotation.y) * gaze.much;
		rotation.x += (0 - rotation.x) * gaze.much;
		if (talk) {
			// As seen once it has turned there, or the arm would swing over when it passes right behind
			const [far, body] = about ? aside(about) : [0, 0];
			// It doesn't poke the other one, or whoever is there
			const reach = (at: { x: number; z: number }) => {
				const [x, z] = towards(stays, at);
				const beside = Math.abs(wrap(Math.atan2(x, z) - stays.facing - far));
				return beside < 0.9 ? (Math.hypot(x, z) - 0.62) / who.size : Infinity;
			};
			const room = Math.min(reach(talk.with.stays), about ? reach(about) : Infinity);
			talk.talk.pose(who, t, talk.side, far - body, !spot?.job.tool, room);
		}
		if (!guest) return;
		const s = t - guest.from - ANSWER;
		const answer = smooth(s * 5) * (1 - smooth((s - 0.6) * 4));
		if (guest.no) rotation.y += Math.sin(s * 14) * 0.5 * answer;
		else rotation.x += (0.5 - Math.cos(s * 14) * 0.5) * 0.5 * answer;
	}

	/** Keeps the tail off everyone and everything: it trails behind on the way, and curls up where there is no room. */
	trail(t: number, near: number, all: Place[], me: Place) {
		const { who, trip, aside } = this;
		const { room } = who.troop.life!;
		if (!trip || t < trip.start || !room) return who.coil(1 - smooth((near - 1.1) / 0.5), null);
		const back = who.root.rotation.y + Math.PI;
		// From where it grows
		const x = who.root.position.x + Math.sin(back) * 0.23;
		const z = who.root.position.z + Math.cos(back) * 0.23;
		let best = { worst: -Infinity, to: 0, long: 0 };
		for (let k = -8; k <= 8; k++) {
			const to = k * 0.23;
			const [dx, dz] = [Math.sin(back + to), Math.cos(back + to)];
			// How far it could stick out this way
			let long = room.free(x, z, dx, dz, SWEEP.long, 0.1);
			for (const o of all) {
				if (o === me) continue;
				const [ox, oz] = towards({ x, z }, o);
				const ahead = ox * dx + oz * dz;
				const beside = Math.abs(ox * dz - oz * dx);
				if (ahead > 0 && beside < 0.5) long = Math.min(long, Math.max(0, ahead - 0.45));
			}
			const worst =
				long * 2 - Math.abs(to + aside * 1.18) * 0.35 - Math.abs(to - this.swings) * 0.15;
			if (worst > best.worst) best = { worst, to, long };
		}
		this.swings = best.to;
		// Also takes it in while it swings over, or it would sweep over what is in between
		const swings = Math.abs(best.to - who.tail.rotation.y);
		who.coil(Math.min(1, Math.max((SWEEP.long - best.long) / SWEEP.curl, swings)), best.to);
	}
	private swings = 0;

	/** What it looks up at from its work, if it can see that without turning round. */
	private sees(t: number) {
		const { who, spot, trip, stays } = this;
		if (!spot || spot.job.deaf || trip) return null;
		const { residents, sight } = who.troop.life!;
		// Not all at the same moment
		const it = sight?.(t - (residents.indexOf(this) % 4) * 0.35);
		if (!it) return null;
		const turn = wrap(bearing(stays, it) - stays.facing);
		return Math.abs(turn) < 1.3 ? it : null;
	}

	/** Looks up at the sky, `since` seconds after the light changed. */
	wonder(since: number) {
		const { who, talk, spot, trip } = this;
		if (since < 0 || since > 4 || talk || trip || !spot || spot.job.deaf) return;
		const s = since - (who.troop.life!.residents.indexOf(this) % 5) * 0.12;
		const up = smooth(s * 2.5) * (1 - smooth((s - 1.7) * 1.6));
		if (!up) return;
		spot.mixed = true;
		who.head.rotation.x += (-0.42 - who.head.rotation.x) * up;
		who.look(up * 0.35, 0, up);
	}

	/** Moves the left hand to what it takes, gives, carries or eats. Comes after everything else. */
	hold(t: number) {
		const { who, talk, errand, meal, holds, grip, spot } = this;
		const step = Math.max(0, Math.min(0.1, t - grip.t));
		grip.t = t;
		const to = this.handle(t);
		if (!to && !grip.much) return;
		if (to) {
			grip.to.copy(to);
			if (!grip.much) {
				// Sets off from where the hand is
				who.hands[0].updateWorldMatrix(true, false);
				who.body.worldToLocal(who.hands[0].getWorldPosition(grip.at));
				grip.mid.copy(grip.at);
			}
		}
		// Eased twice, so it sets off gently too
		const near = 1 - Math.exp(-step * 7);
		grip.mid.lerp(grip.to, near);
		grip.at.lerp(grip.mid, near);
		grip.much = Math.max(0, Math.min(1, grip.much + (to ? step * 4 : step * -1.8)));
		if (spot?.who === who) spot.mixed = true;
		const before = who.stance();
		const { x, y, z } = grip.at;
		// Over a rim the elbow goes up
		const high = this.taken || (errand && spot?.job.rim) ? 1 : 0;
		grip.high += (high - grip.high) * (grip.much ? 1 - Math.exp(-step * 5) : 1);
		const up = grip.high;
		// And with little room it goes down
		const down = this.snug * (1 - up);
		who.grab(0, x, y, z, [
			-1 + up * 0.5 + down * 0.85,
			-0.5 + up * 1.5 - down * 0.5,
			-0.3 + up * 0.3
		]);
		who.level(0);
		if (meal !== null && holds) {
			const { bite, chew } = eating(t - meal);
			who.head.rotation.x += 0.12 - bite * 0.05;
			who.look(Math.max(smooth((bite - 0.35) / 0.4) * 0.9, chew * 0.35), 0, 0.5);
		} else if (errand && !talk) {
			// Looks down at it, but keeps its chin off something it holds up high
			const chin = holds ? smooth((y - 0.02) / 0.2) : 0;
			who.head.rotation.set(0.2 - chin * 0.35, 0.35, 0);
		}
		who.ease(before, smooth(grip.much));
	}

	/** Where its left hand should be now, seen from its body, or null if it is free. */
	private handle(t: number): Vector3 | null {
		const { who, talk, errand, meal, holds, spot } = this;
		const { node } = who.troop;
		const seen = (p: Vector3, on: Object3D = node) => {
			who.body.updateWorldMatrix(true, false);
			on.updateWorldMatrix(true, false);
			return who.body.worldToLocal(on.localToWorld(p));
		};
		if (errand) {
			const { at, on } = errand.to ?? errand.item.lies;
			hand.set(...at);
			if (spot?.job.rim) hand.y += t < errand.from + REACH.over ? REACH.high : 0.08;
			return seen(hand, on);
		}
		if (holds && this.taken) {
			// Out of the cart the way it came: up, back to the chest, and lower only on the way
			const { at, on, from, until } = this.taken;
			if (t < from + LIFT) return seen(hand.set(at[0], at[1] + REACH.high, at[2]), on);
			if (t < until) return hand.set(...AT_CHEST);
			this.taken = null;
		}
		if (talk?.talk instanceof Gift && talk.talk.reaches(t, talk.side)) {
			const { stays, who: other } = talk.with;
			// Half way, at the height of their chests. The one who gets it takes it further up
			const high = (o: Monkey) => o.root.position.y + o.body.position.y * o.size;
			const y = (high(who) + high(other)) / 2 + 0.3 + (talk.side ? 0 : 0.24);
			const [dx, dz] = towards(this.stays, stays);
			return seen(hand.set(this.stays.x + dx / 2, y, this.stays.z + dz / 2));
		}
		if (!holds) return null;
		if (meal === null) {
			hand.set(...CARRIED);
			return hand.lerp(CLOSE, this.snug);
		}
		const { bite } = eating(t - meal);
		return hand.set(-0.24 + bite * 0.22, 0.03 + bite * 0.11, 0.42 + bite * 0.02);
	}
}

const hand = new Vector3();
/** Where the left hand carries something with little room: close to the shirt, but clear of the chin. */
const CLOSE = new Vector3(-0.13, -0.03, 0.39);

/** Finds where a trip leads between things or others that leave little room, with the side to face there. */
function narrows(trip: Trip, room: Room, others: Resident[]) {
	const parts: { from: number; to: number; side: number }[] = [];
	const at: Place = { x: 0, z: 0, facing: 0 };
	const there: Place = { x: 0, z: 0, facing: 0 };
	const { ride } = trip;
	for (let t = trip.walks; t < trip.end; t += 0.1) {
		const { x, z, facing } = trip.at(t, at);
		const [dx, dz] = [Math.cos(facing), -Math.sin(facing)];
		let left = room.free(x, z, dx, dz, SIDES);
		let right = room.free(x, z, -dx, -dz, SIDES);
		for (const o of others) {
			o.where(t, there);
			const [ox, oz] = towards(at, there);
			if (there.y !== undefined || Math.abs(ox * dz - oz * dx) > 0.5) continue;
			const beside = ox * dx + oz * dz;
			if (beside > 0) left = Math.min(left, beside - BROAD);
			else right = Math.min(right, -beside - BROAD);
		}
		if (left + right > NARROW || at.y !== undefined) continue;
		const last = parts[parts.length - 1];
		if (last && t - last.to < STRAIGHT && !(ride && last.to < ride.boards && t > ride.ends)) {
			last.to = t;
			last.side += left - right;
		} else parts.push({ from: t, to: t, side: left - right });
	}
	/** Which side to face for less of a turn from or to the way it faces at an end of the trip. */
	const sideOf = (facing: number, t: number) =>
		Math.sin(facing - trip.at(t, at).facing) < 0 ? -1 : 1;
	const pick = ({ from, to, side }: (typeof parts)[number]) => {
		// The front needs more room than the back
		if (Math.abs(side) > ((to - from) / 0.1) * 0.12) return side;
		return trip.end - to < STRAIGHT
			? sideOf(trip.goal.facing, to)
			: sideOf(trip.origin.facing, from);
	};
	// On a ladder it faces the rungs
	const down = trip.legs.find(({ climb }) => climb && !climb.up);
	const start = down ? down.from + down.long : trip.walks;
	const end = trip.legs.find(({ climb }) => climb?.up)?.from ?? trip.end;
	// It gets into the rocket and out of it straight
	return parts
		.map((part) => ({
			side: pick(part) < 0 ? -1 : 1,
			from: Math.max(ride && part.from > ride.boards ? ride.ends : start, part.from - ASIDE),
			to: Math.min(ride && part.from < ride.boards ? ride.boards : end, part.to + ASIDE)
		}))
		.filter(({ from, to }) => to - from > 2 * ASIDE);
}

/** Poses someone who gets into the rocket, sits in it or gets out. `snug` is how far its arms are in outside. */
export function sitAboard(who: Monkey, { x, y, z, facing, sits, leans, size }: Aboard, snug = 0) {
	who.stand();
	const stood = who.stance();
	who.sit(0);
	who.ease(stood, sits);
	who.curl(0.9, -0.2, 0.2);
	who.tuck(snug + (1 - snug) * sits, 0);
	who.look(0.5 * (1 - sits), 0, 0.7);
	who.place(x, y, z, facing);
	who.root.quaternion.premultiply(leans);
	who.root.scale.setScalar(who.size * size);
}

/** How someone eats a banana, `s` seconds after it began: how close it is to the mouth, and how much is left. */
function eating(s: number) {
	const each = MEAL / BITES;
	const n = Math.floor(s / each);
	const u = (s - n * each) / each;
	const bite = smooth((u - 0.1) * 3.5) * (1 - smooth((u - 0.5) * 3.5));
	const left = 1 - (Math.min(BITES, n) + (n < BITES ? smooth((u - 0.4) * 8) : 0)) / BITES;
	return { bite, left, chew: u > 0.75 || (n && u < 0.15) ? Math.abs(Math.sin(s * 9)) : 0 };
}

function between(a: Place, b: Place, k: number, to: Place) {
	const s = smooth(k);
	const { x, z, facing } = a;
	const [dx, dz] = towards(a, b);
	to.x = x + dx * s;
	to.z = z + dz * s;
	to.facing = facing + wrap(b.facing - facing) * s;
	to.y =
		a.y === undefined && b.y === undefined ? undefined : (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * s;
	return to;
}

/**
 * The daily life on one island. Each monkey stays at a spot for a while, and then picks another one. It sets off only
 * once it knows a way on which it meets nobody, so nobody ever has to stop or step aside on the way.
 */
export class Life {
	/** Those who are here now. Whoever flies here joins the others half way. */
	readonly residents: Resident[] = [];
	/** Who else is there but never moves. Whoever is up on something needs less room. */
	fixtures: (Place & { apart?: number })[] = [];
	/** How much room there is between things here. Only poses need it. */
	room: Room | null = null;
	/** How high the ground of the island is at a place. */
	land: (x: number, z: number) => number = () => 0;
	/** The life on all islands, in the order in which they decide. */
	private world: Life[] = [this];
	private lines: Line[] = [];
	/** How many live here at first. */
	private home = 0;
	/** Something further away that those who can see it look up at, while there is something to see. */
	sight: ((t: number) => Place | null) | null = null;
	/** When the light last changed. */
	private changed = -Infinity;
	private trails: Trails;
	/** The walkers from other islands. */
	private passers: Foresee = () => [];
	private ahead = new Map<number, Place[]>();
	/** The names of spots that a visitor of the page looks at up close. Someone always stays there. */
	private watched: string[] = [];
	private rand: () => number;
	private beat = Math.ceil(FIRST / BEAT);
	private turn = 0;

	constructor(
		readonly troop: Troop,
		private middle: Vector3,
		trail: Trail,
		seed: number
	) {
		troop.life = this;
		this.rand = seeded(seed);
		this.trails = new Trails([{ id: '', at: new Vector3(), trail }]);
	}

	/** Lets monkeys fly between planets. */
	static join(world: Record<Port, Life>) {
		const all = Object.entries(world) as [Port, Life][];
		for (const [port, life] of all) {
			life.world = all.map(([, one]) => one);
			life.lines = all.filter(([to]) => to !== port).map(([, to]) => ({ life: to, port }));
		}
	}

	/** The part of the way around the top on which those who always travel come back to the rocket. */
	private taken = new Set<string>();
	keepOff(points: string[]) {
		this.taken = new Set(points.map((name) => `:${name}`));
	}

	/** How high the ground is at a place. */
	floor(x: number, z: number) {
		return this.land(x, z);
	}

	/** Everyone on all islands. */
	private get everyone() {
		return this.world.flatMap((life) => life.residents);
	}

	/** Those who are on the way here from other islands, seen from here. */
	private coming(): Seen[] {
		return this.world
			.filter((life) => life !== this)
			.flatMap((life) =>
				life.residents
					.filter((one) => one.trip?.over?.life === this)
					.map((one) => this.seen(life, one))
			);
	}

	/** How far the middle of another island is from this one. */
	private to({ middle }: Life) {
		return [middle.x - this.middle.x, middle.z - this.middle.z];
	}

	/** Someone on another island as seen from here. */
	private seen(life: Life, one: Seen): Seen {
		const [dx, dz] = this.to(life);
		return {
			trip: one.trip,
			where(t, to) {
				one.where(t, to);
				to.x += dx;
				to.z += dz;
				return to;
			}
		};
	}

	/** Tells everyone here where the walkers from other islands will be. */
	meet(foresee: Foresee) {
		this.passers = foresee;
	}

	/** Everyone looks up for a moment, one a little after the other. */
	startle(t: number) {
		this.changed = t;
	}

	/** Lets a monkey live here. It starts at `spot`, and is there or at the spots it `likes` more often than elsewhere. */
	add(who: Monkey, spot: Spot, likes: Spot[] = []) {
		const one = new Resident(who, [spot, ...likes], this.rand);
		spot.take(who);
		one.spot = spot;
		one.stays = placeOf(spot);
		// The first ones get up soon, and the others one by one
		one.until = FIRST + ((this.residents.length * 5) % 9) * 7 + this.rand() * 5;
		this.home = this.residents.push(one);
		return this;
	}

	/** Keeps someone at the spots with these names, and brings someone there if nobody is. */
	watch(spots: string[]) {
		this.watched = spots;
	}

	/** Decides everything up to time `t`. */
	think(t: number) {
		// Beat by beat on all islands together, or the day would depend on how fast pictures are drawn
		while (this.beat * BEAT <= t) for (const life of this.world) life.decide(life.beat++ * BEAT);
	}

	private decide(t: number) {
		const { residents } = this;
		for (const one of [...residents]) {
			for (const need of Object.keys(one.needs) as Need[]) one.needs[need] += BEAT / 150;
			one.lonely += BEAT / 120;
			this.handle(one, t);
			const { trip, spot } = one;
			if (spot && !trip) one.needs[spot.job.fills] *= 1 - BEAT / 30;
			if (one.next && t >= trip!.start) this.depart(one, t);
			else if (trip && t >= trip.end) this.arrive(one, trip, t);
			else if (trip?.over && t >= trip.over.t) this.hand(one, trip, trip.over.life);
			if (one.guest?.no && t > one.guest.from + ANSWERED) one.guest = null;
		}
		for (const one of residents) {
			if (one.trip || one.spot) continue;
			if (one.wants) this.wait(one, t);
			else if (t - one.until > CROWDED) this.crowd(one, t);
		}
		if (this.watched.length) this.staff(t);
		this.chat(t);
		this.refill(t);
		// Only a few of them look for a way at one time, and everyone gets a turn.
		const turns = residents.map((_, i) => residents[(this.turn + i) % residents.length]);
		const ready = turns.filter(
			(one) => !one.trip && !one.talk && !(one.spot && one.busy) && !one.wants && t >= one.until
		);
		// One of those who stand around or are waited for goes first, and then one of the others, who may be in the way
		const urgent = ready.find((one) => !one.spot || one.guest);
		for (const one of [urgent, ready.find((o) => o !== urgent && o.spot && !o.guest)])
			if (one) this.leave(one, t);
		this.turn++;
	}

	private stock?: Item[];
	/** Everything on this island that monkeys carry around, wherever it comes from. */
	get items() {
		return (this.stock ??= this.troop.spots.flatMap((spot) => spot.job.store ?? []));
	}

	/** Hands something over to those on another island. */
	private send(item: Item, to: Life) {
		if (to === this) return;
		this.items.splice(this.items.indexOf(item), 1);
		to.items.push(item);
		this.troop.pass(item.node, to.troop);
	}

	/** Half way through a flight someone joins those on the other side, with all it has. */
	private hand(one: Resident, trip: Trip, to: Life) {
		const { residents } = this;
		residents.splice(residents.indexOf(one), 1);
		if (one.holds) this.send(one.holds, to);
		one.who.join(to.troop);
		const [dx, dz] = to.to(this);
		one.trip = trip.moved(dx, dz);
		to.residents.push(one);
	}

	/** Goes on with whatever someone does with its left hand. */
	private handle(one: Resident, t: number) {
		const { talk, errand, spot } = one;
		if (errand && t >= errand.from + (spot?.job.rim ? REACH.fetch : FETCH)) {
			const { item, to } = errand;
			const over = !to && spot?.job.rim && one.trip;
			one.taken = over
				? { at: item.lies.at, on: item.lies.on, from: t, until: one.trip!.start + HOP }
				: null;
			if (to) item.lay(to, t, this.troop);
			else item.give(one.who, t);
			one.holds = to ? null : item;
			one.errand = null;
		}
		if (talk?.talk instanceof Gift && !talk.side && !one.holds) {
			const { item, from } = talk.talk;
			if (t >= from + Gift.SWAP) {
				item.give(one.who, t);
				one.holds = item;
				talk.with.holds = null;
			}
		}
		if (talk && t >= talk.talk.end) one.talk = null;
		if (one.meal !== null && t >= one.meal + MEAL) {
			const item = one.holds!;
			item.left = 0;
			item.lay(item.home, t);
			const home = item.troop.life!;
			home.eaten.push({ item, at: t });
			this.send(item, home);
			one.meal = one.holds = null;
		}
		// Sees to what it has as soon as it sits or stands at its work
		if (!one.holds || !spot || one.trip || one.talk || one.errand || one.meal !== null) return;
		const item = one.holds;
		if (t < one.settled + HOP + 0.25) return;
		if (item.kind === 'banana') one.meal = t;
		else one.errand = { item, to: this.place(item, spot) ?? item.home, from: t };
		one.until = Math.max(one.until, t + (item.kind === 'banana' ? MEAL : FETCH) + 2);
	}

	/** What was eaten, and when. */
	private eaten: { item: Item; at: number }[] = [];

	/** Lays new ones where those came from that were eaten. */
	private refill(t: number) {
		this.eaten = this.eaten.filter(({ item, at }) => {
			if (t < at + RENEW) return true;
			item.renew(t);
			return false;
		});
	}

	/** Where someone at this spot can put this down, if anywhere. */
	private place(item: Item, { job }: Spot) {
		if (job.store?.includes(item)) return item.home;
		return job.desk && !this.items.some((o) => !o.holder && o.lies === job.desk) ? job.desk : null;
	}

	/** Something that lies ready at someone's spot. */
	private ready(spot: Spot) {
		const { eaten } = this;
		return spot.job.store?.find(
			(item) => !item.holder && item.lies === item.home && !eaten.some((o) => o.item === item)
		);
	}

	/** Gets those around someone who can't get past them to move on. */
	private crowd(one: Resident, t: number) {
		for (const o of this.residents) {
			const near = apart(o.stays, one.stays) < 2.2;
			// Whoever is about to be asked stays for that
			const asked = o.spot && this.at(o.spot).some((other) => other !== o && other !== one);
			if (o.spot && !o.trip && near && !asked) o.until = Math.min(o.until, t);
		}
	}

	/** Sees to it that someone is at each spot that is looked at. */
	private staff(t: number) {
		const { residents, troop } = this;
		const kept = (one: Resident) =>
			this.watched.includes((one.next?.spot ?? one.spot)?.job.name ?? '');
		for (const one of residents) if (kept(one)) one.until = Math.max(one.until, t + 5);
		const empty = troop.spots.find(
			(spot) =>
				this.watched.includes(spot.job.name) &&
				!this.everyone.some((one) => (one.next ? one.next.spot : one.spot) === spot)
		);
		if (!empty) return;
		const goal = placeOf(empty);
		const far = ({ stays }: Resident) => apart(stays, goal);
		const free = residents
			.filter(
				(one) => !one.trip && !one.wants && !one.guest && !one.talk && !one.busy && !kept(one)
			)
			.sort((a, b) => far(a) - far(b));
		// One after another, as it takes a moment to look for a way
		const one = free[this.turn % Math.max(1, Math.min(4, free.length))];
		const trip = one && this.plan(one, t, goal, empty);
		if (trip) this.go(one, trip, empty, null);
	}

	private arrive(one: Resident, trip: Trip, t: number) {
		one.trip = null;
		one.stays = { ...trip.goal };
		if (one.wants) return;
		const { spot } = one;
		if (!spot) return;
		// Poses it as it stands now, which it takes its seat from
		one.pause(trip, trip.end);
		spot.take(one.who, HOP, t);
		one.past = [spot, ...one.past].slice(0, 3);
		one.settled = t;
		one.roams = this.rand();
		one.until = t + (40 + this.rand() * 80) * (spot.job.fills === 'rest' ? 1.4 : 1);
	}

	/** How much this one would like to be at a spot. */
	private wish(one: Resident, spot: Spot, from: { x: number; z: number } = one.stays) {
		const at = placeOf(spot);
		const past = one.past.indexOf(spot);
		return (
			Math.min(2, one.needs[spot.job.fills]) +
			(one.likes.includes(spot) ? 0.45 : 0) +
			(one.hint === spot ? 3 : 0) +
			(this.ready(spot) ? 0.5 : 0) +
			(one.spot &&
			this.items.some(
				(o) => !o.holder && o.lies === one.spot!.job.desk && spot.job.store?.includes(o)
			)
				? 1.5
				: 0) +
			// One thing leads to another
			((one.spot ?? one.past[0])?.job.next?.includes(spot.job.name) ? 0.9 : 0) -
			(past < 0 ? 0 : 1 - past * 0.3) -
			apart(at, from) * 0.015 +
			this.rand() * 0.6
		);
	}

	/** Everyone who works at this spot, waits for it or is on the way to it. */
	private at(spot: Spot) {
		return this.everyone.filter((one) =>
			[one.spot, one.wants, one.next?.spot, one.next?.wants].includes(spot)
		);
	}

	/** How likely it is that whoever leaves this spot goes to another island. */
	private urge(here: Spot) {
		if (!this.lines.length) return 0;
		const living = this.everyone.filter(
			({ trip, who }) => (trip?.over?.life ?? who.troop.life) === this
		).length;
		return (
			ROAMS.usual +
			(this.lent(here) ? ROAMS.lent : this.ready(here) ? ROAMS.item : 0) +
			ROAMS.each * (living - this.home)
		);
	}

	/** Something from another island that lies at this spot. */
	private lent({ job }: Spot) {
		return this.items.find((o) => !o.holder && o.lies === job.desk && o.troop !== this.troop);
	}

	/** Looks for a way to a free spot on another island, and takes something along. */
	private roam(one: Resident, here: Spot, t: number) {
		const line = this.lines[Math.floor(this.rand() * this.lines.length)];
		const { life } = line;
		// Nobody else may have the seat on the next flight
		const next = nextRide(line.port, SEAT, t);
		if (this.everyone.some(({ trip }) => trip?.ride?.leaves === next.leaves)) return;
		const free = life.troop.spots.filter((spot) => !spot.job.climb && !life.at(spot).length);
		let item = this.lent(here) ?? this.ready(here);
		/** The spots where someone could see to it. */
		let spots = free.filter(
			(spot) => item && (item.kind === 'book' ? life.place(item, spot) : !spot.job.store)
		);
		if (!spots.length) [item, spots] = [undefined, free];
		const entry = life.trails.points.get(`:${GATE}`)!;
		const best = spots
			.map((spot) => ({ spot, wish: life.wish(one, spot, entry) }))
			.sort((a, b) => b.wish - a.wish)
			.slice(0, 4);
		if (!best.length) return;
		const { spot } = best[Math.floor(this.rand() * best.length)];
		const trip = this.cross(one, t, spot, line);
		if (!trip) return;
		this.go(one, trip, spot, null);
		if (item) one.errand = { item, to: null, from: t };
	}

	private leave(one: Resident, t: number) {
		const { spot: here, holds } = one;
		if (here && !one.guest) {
			if (one.roams < this.urge(here) && t - one.until < ROAM) return this.roam(one, here, t);
			const item = this.ready(here);
			// Tries for a while, and then goes without
			if (item && t - one.until < 4 && this.visit(one, t, item)) return;
			if (this.rand() < one.lonely * 0.2 && this.visit(one, t)) return;
		}
		/** A book that someone left here. */
		const left = here && this.items.find((o) => !o.holder && o.lies === here.job.desk);
		const choices = this.troop.spots
			.filter((spot) => spot !== here && (holds?.kind !== 'book' || this.place(holds, spot)))
			.map((spot) => ({ spot, wish: this.wish(one, spot) }))
			.sort((a, b) => b.wish - a.wish)
			// Whoever stands around, is waited for or finds no way for long looks at everything there is
			.slice(0, !one.spot || one.guest || t - one.until > STUCK ? Infinity : 5);
		for (const { spot } of choices) {
			const there = this.at(spot).filter((o) => o !== one);
			if (!there.length) {
				// Leaves its place so that whoever asked can get there
				if (one.guest && !this.follows(one.guest.who, one.spot!, one, spot)) continue;
				const trip = this.plan(one, t, placeOf(spot), spot);
				if (!trip) continue;
				this.go(one, trip, spot, null);
				// Takes along what belongs there, or a banana for itself
				const own = here && this.ready(here);
				if (left && spot.job.store?.includes(left)) one.errand = { item: left, to: null, from: t };
				else if (own?.kind === 'banana') one.errand = { item: own, to: null, from: t };
				return;
			} else if (!holds && there.length === 1 && this.queue(one, there[0], spot, t)) return;
		}
	}

	/** Goes to ask for a spot that is taken, if the other one has been there for a while and could get away. */
	private queue(one: Resident, other: Resident, spot: Spot, t: number) {
		const { ask } = spot.job;
		if (!ask || other.trip || other.wants || other.guest || other.talk || other.busy) return false;
		if (other.until - t > 45 || this.rand() < 0.4) return false;
		const seat = placeOf(spot);
		const { x, z } = this.trails.points.get(`:${ask}`)!;
		const goal = { x, z, facing: bearing({ x, z }, seat) };
		const trip = this.plan(one, t, goal, null);
		if (!trip) return false;
		// The other one has to get out while this one stands there, and this one too if the answer is no
		const [before, stays, from] = [one.trip, one.stays, one.spot];
		one.trip = one.spot = null;
		one.stays = goal;
		const back = this.troop.spots.some(
			(to) => !this.at(to).length && this.plan(one, trip.end + ANSWERED, placeOf(to), to)
		);
		const out =
			back &&
			this.troop.spots.some(
				(to) =>
					!this.at(to).length &&
					this.follows(one, spot, other, to) &&
					this.plan(other, trip.end + ANSWERED, placeOf(to), to)
			);
		one.trip = before;
		one.stays = stays;
		one.spot = from;
		if (!out) return false;
		// Whoever is there stays until it is asked
		other.until = Math.max(other.until, trip.end + ANSWERED + 0.5);
		this.go(one, trip, null, spot);
		return true;
	}

	/** Goes to talk with someone who is at a spot nearby, or to give it something. */
	private visit(one: Resident, t: number, item?: Item) {
		const near = this.residents
			.filter(
				(o) =>
					o !== one &&
					o.spot?.job.ask &&
					this.listens(o) &&
					this.at(o.spot).length === 1 &&
					(!item || this.wants(o, item))
			)
			.map((o) => ({ o, far: apart(o.stays, one.stays) }))
			.sort((a, b) => a.far - b.far);
		// For a talk someone close by will do, but a present is worth a walk
		const some = near.slice(0, item ? undefined : 3);
		for (let tries = item ? 4 : 1; tries && some.length; tries--) {
			const [{ o: other }] = some.splice(Math.floor(this.rand() * some.length), 1);
			const spot = other.spot!;
			const seat = placeOf(spot);
			const { x, z } = this.trails.points.get(`:${spot.job.ask}`)!;
			const goal = { x, z, facing: bearing({ x, z }, seat) };
			const trip = this.plan(one, t, goal, null);
			if (!trip || !this.escapes(one, trip, goal, trip.end + LONGEST)) continue;
			other.until = Math.max(other.until, trip.end + 0.5);
			this.go(one, trip, null, spot, true);
			if (item) one.errand = { item, to: null, from: t };
			return true;
		}
		return false;
	}

	/** Whether someone at a spot could take this from a visitor there. */
	private wants({ spot, stays }: Resident, item: Item) {
		const { ask, desk } = spot!.job;
		if (item.kind === 'book' ? !desk || !this.place(item, spot!) : spot!.job.store) return false;
		const { x, z } = this.trails.points.get(`:${ask}`)!;
		const far = wrap(bearing(stays, { x, z }) - stays.facing);
		const turns = spot!.job.swivel ?? (spot!.stands ? 1 : 0);
		// The left hand doesn't reach far to the right
		const rest = far - Math.sign(far) * Math.min(turns, Math.max(0, Math.abs(far) - 0.5));
		return rest > -1.4 && rest < 0.7 && apart(stays, { x, z }) < 1.6;
	}

	/** Whether someone who goes to stand somewhere could get to a free spot from there at time `t`. */
	private escapes(one: Resident, trip: Trip, goal: Place, t: number) {
		const { stays, spot } = one;
		Object.assign(one, { trip: null, spot: null, stays: goal });
		const back = this.troop.spots.some(
			(to) => !this.at(to).length && this.plan(one, t, placeOf(to), to)
		);
		Object.assign(one, { trip: null, spot, stays });
		return back;
	}

	private listens(one: Resident) {
		return !one.trip && !one.wants && !one.guest && !one.talk && !one.busy && !one.spot?.job.deaf;
	}

	/** Lets two who work side by side talk now and then, if they can see each other without getting up. */
	private chat(t: number) {
		const free = this.residents.filter((o) => o.spot && this.listens(o) && o.until - t > LONGEST);
		for (const a of free)
			for (const b of free) {
				if (a === b || this.at(a.spot!).length > 1 || this.at(b.spot!).length > 1) continue;
				if (Math.min(a.lonely, b.lonely) < 0.4 || this.rand() > 0.02) continue;
				if (sees(a, b) && sees(b, a)) return this.talk(a, b, t, false);
			}
	}

	/** Lets `one` tell `other` about a spot that is free. */
	private talk(one: Resident, other: Resident, t: number, visit: boolean) {
		const { holds } = other;
		if (holds) {
			const gift = new Gift(t, holds);
			one.talk = { with: other, side: 0, talk: gift };
			other.talk = { with: one, side: 1, talk: gift };
			one.lonely = other.lonely = 0;
			one.until = Math.max(one.until, gift.end + 2);
			other.until = gift.end;
			return;
		}
		const free = this.troop.spots.filter((spot) => !this.at(spot).length);
		const first = Math.floor(this.rand() * free.length);
		const about =
			// Whoever came for the talk goes there next, so it needs a way
			(visit &&
				[...free.slice(first), ...free.slice(0, first)].find((spot) =>
					this.plan(other, t + LONGEST, placeOf(spot), spot)
				)) ||
			free[first];
		if (!about) return;
		// Arms that are over a rim come back and down first. Whoever visits says hello meanwhile
		const wait = !visit && [one, other].some((o) => o.spot?.job.rim) ? 1.5 : 0.5;
		const talk = new Talk(t, about, visit, this.rand, wait);
		one.talk = { with: other, side: 0, talk };
		other.talk = { with: one, side: 1, talk };
		other.hint = about;
		for (const o of [one, other]) {
			o.lonely = 0;
			o.until = Math.max(o.until, talk.end + 2);
		}
	}

	/** Whether someone who asks could get to a spot once the other one has moved on to another. */
	private follows(one: Resident, spot: Spot, other: Resident, to: Spot) {
		const { stays } = other;
		other.stays = placeOf(to);
		const way = this.way(one, `:${spot.job.ask}`, `:${spot.job.door}`);
		other.stays = stays;
		return !!way;
	}

	/** Asks for a spot, and takes it once the other one has gone. */
	private wait(one: Resident, t: number) {
		const spot = one.wants!;
		const long = one.ask(t);
		const other = this.residents.find((o) => o !== one && o.spot === spot);
		if (one.visits) {
			if (one.talk) return;
			if (!long && other && !other.trip) return this.talk(other, one, t, true);
			one.calm();
			one.until = t;
			return;
		}
		if (other && !other.trip) {
			if (!long) {
				const no = this.rand() < 0.2 || this.watched.includes(spot.job.name);
				other.guest = { from: t, who: one, at: one.stays, no };
				one.until = t;
			}
			const no = other.guest?.no;
			if (long === ANSWER && no) one.refused = true;
			if (long === ANSWERED) {
				other.until = no ? Math.max(other.until, t + 30) : t;
				if (no) one.until = t;
			}
		}
		if (one.refused && long >= ANSWERED) {
			if (long > ANSWERED + CROWDED) this.crowd(one, t);
			return this.leave(one, t);
		}
		if (!other) {
			const trip = this.plan(one, t, placeOf(spot), spot);
			if (trip) return this.go(one, trip, spot, null);
		}
		if (long < PATIENCE) return;
		if (other) other.guest = null;
		one.calm();
		one.until = t;
	}

	/** Makes up its mind. Whoever sits looks there first, and gets up a moment later. */
	private go(one: Resident, trip: Trip, spot: Spot | null, wants: Spot | null, visits = false) {
		one.trip = trip;
		one.next = { spot, wants, visits };
		if (!one.spot) this.depart(one, trip.start);
	}

	private depart(one: Resident, t: number) {
		const { who } = one;
		const { spot, wants, visits = false } = one.next!;
		one.from = who.stance();
		one.from.at.y = who.root.position.y;
		one.spot?.leave(t);
		one.next = one.guest = null;
		one.calm();
		one.spot = spot;
		one.wants = wants;
		one.visits = visits;
		if (spot) one.hint = null;
	}

	/** Whether anyone from another island touches this place at time `t`. */
	private pass(t: number, p: Place) {
		const { x, z } = this.middle;
		// Those who look for a way ask about the same moments again and again
		let there = this.ahead.get(t);
		if (!there) {
			if (this.ahead.size > 1000) this.ahead.clear();
			this.ahead.set(t, (there = this.passers(t)));
		}
		return there.some((q) => touch(p, { x: q.x - x, z: q.z - z, facing: q.facing }, true, WIDE));
	}

	/** The points on the shortest way. To the rocket and from it, that is on the side where nobody comes back, if it can. */
	private route(from: string, to: string, blocked: (a: string, b: string) => boolean) {
		const quiet =
			[from, to].includes(`:${GATE}`) &&
			this.trails.route(
				from,
				to,
				(a, b) => (this.taken.has(a) && this.taken.has(b)) || blocked(a, b)
			);
		return quiet || this.trails.route(from, to, blocked);
	}

	/** The way past everyone who stays where they are. It may be a bit longer than usual, or up to twice as long if `far`. */
	private way(one: Resident, from: string, to: string, far = false) {
		const { residents, trails } = this;
		const parked = residents.filter((o) => o !== one && !o.trip).map((o) => o.stays);
		const here: Place = { x: 0, z: 0, facing: 0 };
		const blocked = (a: string, b: string) => {
			const [p, q] = [trails.points.get(a)!, trails.points.get(b)!];
			if (this.stuck(p, q)) return true;
			const [dx, dz] = towards(p, q);
			const long = Math.hypot(dx, dz);
			// Only those who are anywhere near this piece have to be looked at closely
			const middle = { x: p.x + dx / 2, z: p.z + dz / 2 };
			const near = parked.filter((o) => apart(middle, o) < long / 2 + 2);
			for (let d = 0; near.length && d <= long; d += 0.15) {
				here.x = p.x + (dx * d) / long;
				here.z = p.z + (dz * d) / long;
				if (near.some((o) => touch(here, o))) return true;
			}
			return false;
		};
		const route = this.route(from, to, blocked);
		const way = route?.map((name) => trails.points.get(name)!);
		if (!way) return null;
		// Turning back on the way looks lost
		for (let i = 2; i < way.length; i++) {
			const [p, q, r] = way.slice(i - 2);
			const turn = bearing(q, r) - came(p, q);
			if (Math.abs(wrap(turn)) > BACK) return null;
		}
		const most = far ? 2 : 1.3;
		return length(way) < this.long(from, to) * most + 0.3 ? way : null;
	}

	private stops = new Map<Vector3, Map<Vector3, boolean>>();
	/** Whether someone who never moves is in the way between two points of the trails. Worked out once. */
	private stuck(p: Vector3, q: Vector3) {
		let from = this.stops.get(p);
		if (!from) this.stops.set(p, (from = new Map()));
		let is = from.get(q);
		if (is === undefined) {
			const [dx, dz] = towards(p, q);
			const n = Math.ceil(Math.hypot(dx, dz) / 0.15) || 1;
			is = Array.from({ length: n + 1 }, (_, i) => i / n).some((k) =>
				this.bump({ x: p.x + dx * k, z: p.z + dz * k, facing: 0 })
			);
			from.set(q, is);
		}
		return is;
	}

	/** Whether this place is taken by someone who never moves. */
	private bump(p: Place) {
		return this.fixtures.some((o) => touch(p, o, false, o.apart));
	}

	/** Looks for a way on which it meets nobody. */
	private plan(one: Resident, now: number, goal: Place, spot: Spot | null) {
		const t = now + notice(one);
		const origin = one.stays;
		const from = one.spot ? `:${one.spot.job.door}` : this.nearest(origin);
		const to = spot ? `:${spot.job.door}` : this.nearest(goal);
		// Nobody goes a long way round someone, unless there has been no other way for a while
		const way = this.way(one, from, to, now - one.until > (one.spot ? STUCK : 3));
		if (!way) return null;
		const ladders = { down: one.spot?.job.climb, up: spot?.job.climb };
		const trip = new Trip(t, origin, goal, way, one.who.size, ladders, this.land);
		return this.clear(one, trip, now, [...this.residents, ...this.coming()]) ? trip : null;
	}

	/** Looks for a way to a spot on another planet on which it meets nobody, and doesn't have to wait for the rocket. */
	private cross(one: Resident, now: number, spot: Spot, { life, port }: Line) {
		const { job } = one.spot!;
		// Too far away to be there in time, or much too early
		const start = now + notice(one) + HOP;
		const long = this.long(`:${job.door}`, `:${GATE}`);
		const waits = nextRide(port, SEAT, start + long / SPEED).boards - start - long / SPEED;
		if (waits > WAITS + 4 + long * 0.35) return null;
		const here = this.way(one, `:${job.door}`, `:${GATE}`, true);
		const there = here && life.way(one, `:${GATE}`, `:${spot.job.door}`, true);
		if (!there) return null;
		const [dx, dz] = this.to(life);
		const goal = placeOf(spot);
		const trip = new Trip(
			now + notice(one),
			one.stays,
			{ ...goal, x: goal.x + dx, z: goal.z + dz },
			here,
			one.who.size,
			{ down: job.climb },
			this.land,
			{ port, points: there.map(({ x, z }) => ({ x: x + dx, z: z + dz })) }
		);
		const { waits: left, ride } = trip;
		if (left > WAITS || this.everyone.some((o) => o.trip?.ride?.leaves === ride!.leaves))
			return null;
		// Half way there
		trip.over = { life, t: Math.ceil((ride!.leaves + ride!.lands) / 2 / BEAT) * BEAT };
		const all = [
			...this.residents,
			...this.coming(),
			...[...life.residents, ...life.coming()].map((o) => this.seen(life, o))
		];
		return this.clear(one, trip, now, all) ? trip : null;
	}

	/** Whether someone meets nobody on a trip, nor at its end. */
	private clear(one: Resident, trip: Trip, now: number, all: Seen[]) {
		const others = all.filter((o) => o !== one);
		const here: Place = { x: 0, z: 0, facing: 0 };
		const there: Place = { x: 0, z: 0, facing: 0 };
		const before = one.trip;
		one.trip = trip;
		const done = others.reduce(
			(s, o) => Math.max(s, o.trip ? o.trip.end + HOP : 0),
			trip.end + HOP
		);
		let clear = true;
		for (let i = 0, s = now; clear && s <= done; i++, s += LOOK) {
			one.where(s, here);
			const moving = s > trip.start && s < trip.end;
			clear = !(
				this.bump(here) ||
				others.some((o) => {
					o.where(s, there);
					return touch(here, there, moving && !!o.trip && s < o.trip.end);
				}) ||
				// These keep more room, so every other look will do
				(moving && i % 2 === 0 && this.pass(s, here))
			);
		}
		one.trip = before;
		return clear;
	}

	private direct = new Map<string, number>();
	/** How long the way is with nobody on it. */
	private long(a: string, b: string) {
		const key = `${a} ${b}`;
		let far = this.direct.get(key);
		if (far === undefined) {
			const way = this.route(a, b, () => false)!.map((name) => this.trails.points.get(name)!);
			far = length(way);
			this.direct.set(key, far);
		}
		return far;
	}

	private nearest({ x, z }: Place) {
		let best = '';
		let far = Infinity;
		for (const [name, p] of this.trails.points) {
			const d = apart(p, { x, z });
			if (d < far) [best, far] = [name, d];
		}
		return best;
	}

	private spare: Place = { x: 0, z: 0, facing: 0 };

	/** Poses everyone who is on the way, and moves tails out of the way of others. */
	move(t: number, lit = 1) {
		const { residents, spare } = this;
		for (const one of residents) {
			one.move(t);
			one.turn(t);
			one.hold(t);
			one.wonder(t - this.changed);
			one.steady(t);
			if (one.meal !== null) one.holds!.left = eating(t - one.meal).left;
		}
		for (const item of this.items) item.move(t, lit);
		const all = [
			...[...residents, ...this.coming()].map((one) => ({ ...one.where(t, spare) })),
			...this.passers(t).map((p) => ({ ...p, x: p.x - this.middle.x, z: p.z - this.middle.z }))
		];
		residents.forEach((one, i) => {
			const { who } = one;
			const me = all[i];
			one.near = Infinity;
			let near = 2;
			let side = 0;
			const fold: [number, number] = [0, 0];
			for (const o of all) {
				if (o === me) continue;
				const [ox, oz] = towards(me, o);
				const far = Math.hypot(ox, oz);
				if (Math.abs((o.y ?? 0) - (me.y ?? 0)) < OVER.body) one.near = Math.min(one.near, far);
				if (far > 2.4 || Math.abs((o.y ?? 0) - (me.y ?? 0)) > OVER.head) continue;
				const right = ox * Math.cos(me.facing) - oz * Math.sin(me.facing);
				const front = ox * Math.sin(me.facing) + oz * Math.cos(me.facing);
				if (front < 0.1 && far < near) [near, side] = [far, right];
				for (const k of [0, 1] as const) {
					const ear = tip(me, k);
					const gap = Math.min(
						apart(ear, o) - 0.42,
						...([0, 1] as const).map((j) => {
							return apart(ear, tip(o, j)) - 0.2;
						})
					);
					fold[k] = Math.max(fold[k], smooth((0.45 - gap) / 0.3));
				}
			}
			who.dodge(near < 2 ? side : null, fold);
			one.trail(t, near, all, me);
		});
	}
}

/** Seconds that a monkey looks where it is going before it gets up. */
const notice = ({ spot }: Resident) => (spot ? (spot.job.rim ? LONG_NOTICE : NOTICE) : 0);

/** The middle of an ear, seen from above. */
function tip({ x, z, facing }: Place, side: 0 | 1) {
	const s = side ? 0.62 : -0.62;
	return { x: x + Math.cos(facing) * s, z: z - Math.sin(facing) * s };
}

/** Whether someone at a spot can look at someone close by without getting up. */
function sees({ spot, stays }: Resident, { stays: to }: Resident) {
	const [x, z] = towards(stays, to);
	const turn = Math.abs(wrap(Math.atan2(x, z) - stays.facing));
	return stays.y === to.y && Math.hypot(x, z) < 2.5 && turn - (spot?.job.swivel ?? 0) < 1.35;
}

/** Where a monkey is while it works at a spot. */
export function placeOf({ job }: Spot): Place {
	const [x, y, z] = job.at;
	return { x, y: y > HIGH ? y : undefined, z, facing: job.facing };
}
