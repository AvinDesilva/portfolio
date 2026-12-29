import { CatmullRomCurve3 } from 'three';
import type { Troop } from './crowd';
import { smooth, spell } from './ease';
import { aboard, door, nextRide, type Aboard, type Port, type Ride } from './ferry';
import { bearing, far as apart, home, NORTH, out, places, R, towards, type Flat } from './globe';
import { ground, plans } from './islands/plan';
import { lasts, shuffled, turning, walked, wrap } from './gait';
import { ink } from './kit';
import { sitAboard, type Foresee, type Place } from './life';
import { Monkey, PACE, type Stance } from './monkey';
import { aroundPole, climb, lane as laneOf, put, ringAt, STEP, TURNS } from './sites';

/** Even steps along a way over a planet, worked out once. Finding a place on it then costs the same however long it is. */
export class Track {
	private spots: Flat[];
	/** Which way each step faces, on the map of its place. */
	private turns: number[];
	readonly long: number;
	constructor(points: Flat[], closed = false) {
		const x = points[0].x;
		const curve = new CatmullRomCurve3(
			points.map((p) => out(p)),
			closed,
			'centripetal'
		);
		curve.arcLengthDivisions = 600;
		this.long = curve.getLength() * R;
		const way = curve.getSpacedPoints(Math.ceil(this.long / 0.12));
		this.spots = way.map((p) => home(p.normalize(), x));
		const last = this.spots.length - 1;
		this.turns = this.spots.map((p, i) =>
			i < last ? bearing(p, this.spots[i + 1]) : bearing(this.spots[i - 1], p)
		);
	}

	/** How far along the way the point is that comes closest to this one, from 0 to 1. */
	nearest(p: Flat) {
		const far = this.spots.map((q) => apart(p, q));
		return far.indexOf(Math.min(...far)) / (far.length - 1);
	}

	/** Puts `to` at `u` of the way, from 0 to 1, and returns which way that faces. */
	at(u: number, to: Flat) {
		const k = u * (this.spots.length - 1);
		const i = Math.min(this.spots.length - 2, Math.floor(k));
		const [a, b] = [this.spots[i], this.spots[i + 1]];
		const f = k - i;
		const [dx, dz] = towards(a, b);
		to.x = a.x + dx * f;
		to.z = a.z + dz * f;
		// Turns little by little from one step to the next
		const c = this.spots[Math.min(this.spots.length - 1, i + 2)];
		const [ex, ez] = towards(a, c);
		const next = Math.atan2(ex - dx, ez - dz);
		const now = this.turns[i];
		return now + (ex === dx && ez === dz ? 0 : wrap(next - now)) * f;
	}
}

/** Something on its round that a walker stops for. All places are seen from the middle of the world. */
export interface Stop {
	at: [x: number, z: number];
	/** What it turns to. */
	face: [x: number, z: number];
	/** Seconds until it walks on. */
	stay: number;
	/** What it does there with its hands, if they are free. */
	act: (who: Monkey, t: number) => void;
}

export interface Walker {
	who: Monkey;
	/** The way around a planet, or the way over each of them if it goes on from one to the other. */
	round: Track | Record<Port, Track>;
	/** Seconds for one round with all stops, and how many of them it is ahead of the others. */
	lap: number;
	ahead: number;
	stops?: Stop[];
	/** Shows and hides what is carried. `t` is the time, and `over` goes from 0 at the workshop to 1 at the library. */
	carry?: (t: number, over: number) => void;
	/** Left out, the arms are free. */
	arms?: (who: Monkey, step: number, over: number, even: number) => void;
	/** Changes even steps into uneven ones, which must keep the same pace over time. */
	uneven?: (step: number) => number;
	/** How far the ears are up. */
	ears?: number;
}

/** One moment of a round. */
interface Moment extends Place {
	/** What the feet do, before they are made uneven and after, and how much they do it, from 0 to 1. */
	even: number;
	step: number;
	effort: number;
	/** The stop it stands at, and how much of that it does, from 0 to 1. */
	stop: Stop | null;
	much: number;
	/** How it sits in the rocket, if it does, and how far it is from the workshop to the library. */
	aboard: Aboard | null;
	over: number;
}

/** Seconds between two flights from the same planet, and how many of them someone takes for both planets. */
const FLIGHTS = 60;
const LAPS = 3;

/**
 * Sends a monkey over a way with stops, in `lap` seconds. `find` puts the moment `time` seconds after its start into
 * `now`. A way that isn't closed begins and ends standing.
 */
function course(track: Track, lap: number, all: Stop[], closed: boolean) {
	const { long } = track;
	const p: Flat = { x: 0, z: 0 };
	const met = all
		.map((stop) => ({
			stop: stop as Stop | null,
			u: track.nearest({ x: stop.at[0], z: stop.at[1] })
		}))
		.sort((a, b) => a.u - b.u);
	if (!closed) met.unshift({ stop: null, u: 0 });
	/** Its stops in the order they come, each with the turn towards what is there and the walk after it. */
	const legs = met.map(({ stop, u }, i) => {
		const next = met[i + 1]?.u ?? (closed ? met[0].u + 1 : 1);
		const facing = track.at(u, p);
		const turn = stop ? wrap(bearing(p, { x: stop.face[0], z: stop.face[1] }) - facing) : 0;
		return { stop, u, x: p.x, z: p.z, facing, turn, far: (next - u) * long, stay: stop?.stay ?? 0 };
	});
	// As fast as it takes to be back in time
	const stays = legs.reduce((sum, { stay }) => sum + stay, 0);
	let speed = long / lap;
	for (let i = 0; i < 20 && legs.length; i++)
		speed *= legs.reduce((sum, { far }) => sum + lasts(far, speed), 0) / (lap - stays);

	return (time: number, now: Moment) => {
		let from = 0;
		let leg = legs[0];
		for (const one of legs) {
			leg = one;
			const whole = one.stay + lasts(one.far, speed);
			// Whoever is there early stays at the end
			if (time < from + whole || one === legs[legs.length - 1]) break;
			from += whole;
		}
		const { stop, turn, stay } = leg;
		const since = time - from;
		if (stop && since < stay) {
			// Turns to it, and at the end back to the way
			const spin = turning(turn);
			const back = since > stay / 2;
			const s = Math.min(spin.long, back ? stay - since : since);
			const k = smooth(s / spin.long);
			now.x = leg.x;
			now.z = leg.z;
			now.facing = leg.facing + turn * k;
			now.even = now.step = spin.steps * (back ? 1 - k : k);
			now.effort = shuffled(s, spin.long);
			now.stop = stop;
			now.much = smooth(((back ? stay - since : since) - spin.long) / 0.8);
			return;
		}
		const { gone, effort } = walked(Math.min(since - stay, lasts(leg.far, speed)), leg.far, speed);
		const u = leg.u + gone / long;
		now.facing = track.at(closed ? u % 1 : Math.min(1, u), now);
		now.even = now.step = gone / PACE;
		now.effort = effort;
	};
}

/**
 * Sends a monkey around a round, over and over. Where it is at any time follows from the time alone, so everyone
 * else can look out for it.
 */
function stroll(w: Walker) {
	const { who, round, lap, stops = [], uneven } = w;
	const now: Moment = {
		x: 0,
		z: 0,
		facing: 0,
		even: 0,
		step: 0,
		effort: 1,
		stop: null,
		much: 0,
		aboard: null,
		over: 0
	};
	const timed = (t: number, long: number) => (((t + w.ahead) % long) + long) % long;

	const around = (track: Track) => {
		if (stops.length) {
			const go = course(track, lap, stops, true);
			return (t: number) => go(timed(t, lap), now);
		}
		/** Without a stop: as many steps as the way needs, so the feet don't slide, and a whole number of them. */
		const steps = Math.round(track.long / PACE / HOBBLE) * HOBBLE;
		return (t: number) => {
			const time = timed(t, lap);
			now.even = (time / lap) * steps;
			now.step = uneven?.(now.even) ?? now.even;
			now.effort = 1;
			now.facing = track.at((time / lap + (now.step - now.even) / steps + 1) % 1, now);
		};
	};

	const travels = (tracks: Record<Port, Track>) => {
		const whole = FLIGHTS * LAPS;
		const rides = (['workshop', 'library'] as const).map((port) =>
			nextRide(port, 0, port === 'library' ? FLIGHTS : -9)
		);
		const [first, second] = rides;
		const go = {
			library: course(
				tracks.library,
				second.boards - first.ends - 0.9,
				stops.filter(({ at }) => at[0] > 0),
				false
			),
			workshop: course(
				tracks.workshop,
				first.boards + whole - second.ends - 0.9,
				stops.filter(({ at }) => at[0] < 0),
				false
			)
		};
		return (t: number) => {
			const time = first.boards + timed(t - first.boards, whole);
			const [ride, port]: [Ride, Port] =
				time < second.boards ? [first, 'library'] : [second, 'workshop'];
			const flying = smooth((time - ride.leaves) / (ride.lands - ride.leaves));
			now.over = port === 'library' ? flying : 1 - flying;
			now.effort = now.even = now.step = 0;
			if (time < ride.ends) {
				const by = t - time;
				now.aboard = aboard(t, {
					...ride,
					boards: ride.boards + by,
					leaves: ride.leaves + by,
					lands: ride.lands + by,
					ends: ride.ends + by
				});
				Object.assign(now, { x: now.aboard.x, z: now.aboard.z, facing: now.aboard.facing });
				return;
			}
			go[port](time - ride.ends, now);
		};
	};
	const step = round instanceof Track ? around(round) : travels(round);
	const find = (t: number): Moment => {
		now.stop = now.aboard = null;
		now.much = 0;
		step(t);
		return now;
	};

	const arms = (step: number, over: number, even: number) => {
		if (w.arms) return w.arms(who, step, over, even);
		who.swing(0, step);
		who.swing(1, step);
	};
	const act = (t: number) => {
		const { x, z, facing, step, even, effort, stop, much, aboard, over } = find(t);
		if (aboard) {
			sitAboard(who, aboard);
			w.carry?.(t, over);
			return;
		}
		who.root.scale.setScalar(who.size);
		/** How it stands with whatever it carries. */
		let still: Stance | null = null;
		if (effort < 1) {
			who.stand();
			if (w.arms) arms(0, over, 0);
			who.look(0, 0, w.ears);
			still = who.stance();
		}
		who.place(x, ground(x, z), z, facing);
		who.stride(step);
		who.head.rotation.set(-0.08, 0, 0);
		arms(step, over, even);
		if (still) {
			still.at.copy(who.root.position);
			still.facing = facing;
			who.ease(still, effort);
		}
		if (stop && much && !w.arms) {
			const before = who.stance();
			stop.act(who, t);
			who.ease(before, much);
		} else if (stop) who.head.rotation.x += 0.16 * much;
		w.carry?.(t, over);
	};
	/** Where it is at any time. */
	const where = (t: number): Place => {
		const { x, z, facing } = find(t);
		return { x, z, facing };
	};
	return Object.assign(act, { where });
}

/** Length of the walking stick below the hand. */
const STICK = 0.52;
/** Steps, in `stride` units, from one time the stick is put down to the next. */
const HOBBLE = Math.PI * 4;
/** The part of that time in which the stick is in the air. */
const AIR = 0.36;
/** How much the walk slows down while the stick is in the air, and speeds up on the pull. */
const SURGE = 0.6;
/** Where the tip is put down and where the hand is then, and how far the hand comes back on the pull. */
const [FRONT, REACH, PULL] = [0.52, 0.42, 0.4];

/** The part of the way covered at `k` of the time: slow while the stick goes forward, fast on the pull. */
const covered = (k: number) => k - (SURGE * Math.sin((k - AIR / 2) * Math.PI * 2)) / (Math.PI * 2);
/** Lets both feet stand while the stick is put forward. */
const BOTH_DOWN = Math.PI / 2 - covered(AIR / 2) * HOBBLE;
const hobble = (even: number) => covered(even / HOBBLE) * HOBBLE + BOTH_DOWN;

/** The stick goes out in front, the monkey pulls itself up to it and past, and then picks it up behind. */
function leanOnStick(who: Monkey, step: number, _over: number, even: number) {
	const k = (even / HOBBLE) % 1;
	/** Ground covered while the stick stands, as the monkey measures it. */
	const way = ((covered(1) - covered(AIR)) * HOBBLE * PACE) / who.size;
	who.swing(0, step);
	if (k < AIR) {
		const q = k / AIR;
		const on = q * q * (3 - 2 * q);
		who.stick(
			1,
			FRONT - way * (1 - on),
			Math.sin(q * Math.PI) ** 2 * 0.14,
			REACH - PULL * (1 - on),
			STICK,
			0.03
		);
	} else {
		const gone = (covered(k) - covered(AIR)) / (covered(1) - covered(AIR));
		const pull = Math.sin(gone * Math.PI) ** 2;
		who.stick(1, FRONT - way * gone, 0, REACH - PULL * gone, STICK, 0.03 + pull * 0.09);
	}
}

/** A place on one of a planet's sites, seen from the middle of the world. */
const on = (port: Port, site: string, x: number, z: number): [number, number] => {
	const [px, pz] = put(plans[port].sites[site as never], x, z);
	return [places[port].x + px, pz];
};
/** A point of the southern lane, where those who go around walk: `by` further than where a site is. */
const lane = (port: Port, site: string, by = 0): [number, number] => {
	const { at } = plans[port].sites[site as never] as { at: [number, number] };
	const [x, z] = laneOf(plans[port].layout, at[0] / STEP + by, 1);
	return [places[port].x + x, z];
};

/** What there is to see and do on the way around the workshop's planet. */
const works: Stop[] = [
	{
		// Has a look at who wins
		at: lane('workshop', 'battle'),
		face: on('workshop', 'battle', -1.9, -1.05),
		stay: 14,
		act(who, t) {
			const point = spell(t, 7, 2.4);
			who.grab(1, 0.3, 0.1 + point * 0.35, 0.36 + point * 0.16);
			who.head.rotation.set(0.08, Math.sin(t * 0.7) * 0.25, 0);
			who.look(point * 0.35 * Math.max(0, Math.sin(t * 8)), 0, 0.6);
		}
	},
	{
		// Shades its eyes and looks for home among the stars
		at: lane('workshop', 'buggy'),
		face: on('workshop', 'buggy', 0, 0),
		stay: 14,
		act(who, t) {
			who.grab(1, 0.2, 0.6, 0.38, [1, -0.4, 0]);
			who.head.rotation.set(-0.3, Math.sin(t * 0.45) * 0.45, 0);
			who.look(0, 0, 0.8);
		}
	}
];
/** The same around the library's planet. */
const reads: Stop[] = [
	{
		// Shades its eyes and looks out for the pelican
		at: lane('library', 'pier', 0.3),
		face: on('library', 'pier', -1.2, -10.9),
		stay: 14,
		act(who, t) {
			who.grab(1, 0.2, 0.6, 0.38, [1, -0.4, 0]);
			who.head.rotation.set(-0.16, Math.sin(t * 0.45) * 0.45, 0);
			who.look(0, 0, 0.8);
		}
	},
	{
		// Has a look at how the bananas grow
		at: lane('library', 'garden'),
		face: on('library', 'garden', 0.1, 6.2),
		stay: 14,
		act(who, t) {
			const touch = spell(t, 7, 3.4, 1);
			who.grab(1, 0.2, 0.12 + touch * 0.12, 0.34 + touch * 0.18);
			who.body.rotation.x = touch * 0.12;
			who.head.rotation.set(0.24, Math.sin(t * 0.7) * 0.2, 0);
			who.look(0, 0, 0.4 + touch * 0.4);
		}
	}
];
/** What those who fly from planet to planet stop for on each of them. */
const sights: Stop[] = [
	{
		// Sees how the house comes along
		at: lane('workshop', 'canary'),
		face: on('workshop', 'canary', 1.35, 2.05),
		stay: 15,
		act: works[0].act
	},
	{
		at: lane('library', 'shelves'),
		face: on('library', 'shelves', -1.1, -3.5),
		stay: 15,
		act(who, t) {
			const point = spell(t, 8, 2.6);
			who.grab(1, 0.3, 0.1 + point * 0.48, 0.36 + point * 0.14);
			who.head.rotation.set(-0.3, Math.sin(t * 0.6) * 0.25, 0);
			who.look(point * 0.4 * Math.max(0, Math.sin(t * 8)), 0, 0.8);
		}
	}
];

/** Once around the middle of a planet, on the southern lane. */
const round = (port: Port) =>
	new Track(
		Array.from({ length: TURNS }, (_, i) => {
			const [x, z] = laneOf(plans[port].layout, i > TURNS / 2 ? i - TURNS : i, 1);
			return { x: places[port].x + x, z };
		}),
		true
	);
/** From the rocket down to the middle, past the front and up to the rocket again. */
const outing = (port: Port) => {
	const { layout } = plans[port];
	const at = ([x, z]: number[]) => ({ x: places[port].x + x, z });
	/** On the way around the top, or `out` from it. */
	const top = (i: number, out = 0) => at(aroundPole(NORTH, i, ringAt(layout, NORTH, i) + out));
	const near = (i: number) => at(aroundPole(NORTH, i, 2.65));
	const [go, back] = layout.up;
	const [west, east] = [go[0] - TURNS, back[0]];
	const [w, e] = [west + go[1], east + back[1]];
	/** Leaves the northern lane for the southern one, and comes back to it at the end. */
	const cross = (i: number) => {
		const k = Math.min(i - west, east - i);
		return at(laneOf(layout, i, 1 - 2 * smooth((0.8 - k) / 0.7)));
	};
	const front = [];
	for (let i = west + 2; i <= east - 2; i++) front.push(i);
	const over = [];
	for (let i = Math.ceil(e) - 1; i > -3; i--) over.push(i);
	const start = at(door(0));
	return new Track([
		start,
		near(w < -3.5 ? -4 : -3.6),
		...(w > -2.5 ? [top(-3)] : []),
		top(w - (w < -3.5 ? 0 : 0.15)),
		top(w, 0.9),
		at(climb(layout, NORTH, go, 0.6)),
		...[0.04, 0.3, 0.8, 1.5].map((k) => cross(west + k)),
		...front.map(cross),
		...[1.5, 0.8, 0.3, 0.04].map((k) => cross(east - k)),
		at(climb(layout, NORTH, back, 0.6)),
		top(e, 0.9),
		top(e - 0.2, 0.05),
		...over.map((i) => top(i)),
		near(-3),
		near(-3.7),
		start
	]);
};

/** Seconds for one round, and how far apart those are who go the same way. */
const LAP = 120;
/** How many seconds those who go around are ahead of the rocket, so that nobody meets who comes from it. */
const AHEAD = { workshop: plans.workshop.layout.ahead, library: plans.library.layout.ahead };

/** The monkeys that go around the planets, and from one to the other. */
export function travellers(crew: Troop, ahead = AHEAD) {
	/** Both hands under something held at height `y`. */
	const under = (y: number) => (who: Monkey) => {
		who.grab(0, -0.14, y, 0.41);
		who.grab(1, 0.14, y, 0.41);
	};
	const lantern = under(0.1);
	// Carries planks to the library's side and brings an idea back, from one half of the mind to the other.
	const courier = new Monkey(crew, { fur: '#8c5230', top: ink.gold });
	const idea = courier.joint(courier.body, 0, 0.3, 0.46);
	courier.hang('ball', idea, '#ffe9a0', [1, 1, 1]);
	// The planks lie on its shoulder, clear of the ear.
	const plank = courier.joint(courier.body, 0.33, 0.335, 0.1);
	courier.hang('box', plank, ink.woodLight, [0.2, 0.042, 1.3], [0, -0.023, 0.05]);
	courier.hang('box', plank, ink.woodTop, [0.19, 0.042, 1.3], [0, 0.023, -0.05]);
	const porter = new Monkey(crew, { fur: '#4a3226', top: '#3b8f96', cap: ink.red });
	for (let i = 0; i < 4; i++)
		porter.hang(
			'box',
			porter.body,
			['#b8434a', '#e8b144', '#27597c', '#3f8a5c'][i],
			[0.36, 0.075, 0.26],
			[0, 0.16 + i * 0.08, 0.4],
			[0, i * 0.35 - 0.4, 0]
		);

	const stroller = new Monkey(crew, { fur: '#c07a3a', face: '#ffc79c', mane: ink.orange });

	const guard = new Monkey(crew, { fur: '#5e3d2a', bib: '#3f8a5c', top: ink.gold, cap: '#3f8a5c' });
	const baker = new Monkey(crew, { fur: '#c07a3a', face: '#ffc79c', top: ink.paper });
	// It lies in the palms, so the hands are as high as its lower half
	baker.banana(baker.body, 0.27, [0, 0.2, 0.42]);
	const runner = new Monkey(crew, { fur: '#3f3a3a', face: '#eba578', top: ink.red });
	const elder = new Monkey(crew, { fur: '#8f8478', mane: '#f1ece0', top: '#27597c' });
	elder.hang(
		'disc',
		elder.hands[1],
		ink.woodLight,
		[0.028, STICK + 0.16, 0.028],
		[0, 0.08 - STICK / 2, 0]
	);
	elder.hang('dot', elder.hands[1], ink.woodTop, [0.05, 0.05, 0.05], [0, 0.17, 0]);

	// Everyone who goes the same way takes the same time for it, so nobody catches up with anyone. One of those who fly
	// is on every flight.
	const rounds = { workshop: round('workshop'), library: round('library') };
	const fly = {
		round: { workshop: outing('workshop'), library: outing('library') },
		lap: FLIGHTS * LAPS,
		stops: sights
	};
	const walkers: Walker[] = [
		{ round: rounds.workshop, lap: LAP, who: guard, ahead: ahead.workshop, stops: works },
		{
			round: rounds.workshop,
			lap: LAP,
			who: baker,
			ahead: ahead.workshop + LAP / 2,
			stops: works,
			arms: under(0.155)
		},
		{ round: rounds.library, lap: LAP, who: runner, ahead: ahead.library, stops: reads },
		// Takes its time instead of stopping
		{
			round: rounds.library,
			lap: LAP,
			who: elder,
			ahead: ahead.library + LAP / 2,
			uneven: hobble,
			arms: leanOnStick,
			ears: -0.4
		},
		{
			...fly,
			who: courier,
			ahead: 0,
			// Off the planks
			ears: 0.7,
			arms(who, step, over) {
				who.swing(0, step);
				who.grab(1, 0.33, 0.2, 0.36);
				if (!over) return;
				who.keep();
				lantern(who);
				who.mix(over);
			},
			carry(t, over) {
				// The planks are gone before the idea lights up
				idea.scale.setScalar(Math.max(0.0001, (over * 2 - 1) * (0.19 + Math.sin(t * 3) * 0.02)));
				plank.scale.setScalar(Math.max(0.0001, 1 - over * 6));
			}
		},
		{ ...fly, who: porter, ahead: FLIGHTS, arms: under(0.02) },
		{ ...fly, who: stroller, ahead: FLIGHTS * 2 }
	];
	const acts = walkers.map(stroll);
	const foresee: Foresee = (t) => acts.map((act) => act.where(t));
	const walk = (t: number) => {
		for (const act of acts) act(t);
	};
	return Object.assign(walk, { foresee });
}
