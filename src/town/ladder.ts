import { smooth } from './ease';

/** The seconds of one pull: a hand reaches up, holds on so that it shows, the arms pull the body up, and a short rest. */
const REACH = 0.3;
const HOLD = 0.32;
const PULL = 0.42;
const REST = 0.12;
const CYCLE = REACH + HOLD + PULL + REST;
/** How many rungs one pull gets up at most, and how high above the feet the hand is then that did it. */
const RUNGS = 1.6;
const HANDS = 0.88;
/** How high above the ground the lowest rung is that hands hold on to. */
const FIRST = 0.88;
/** On the way down the last pull is a hop: it holds on once more, is in the air, and lands with soft knees. */
const LAST = 0.2;
const AIR = 0.42;
const LAND = 0.22;
/** How far up the hop starts off, as height in one flight. */
const LIFT = 0.7;

/** How many pulls it takes. */
const pulls = (high: number, rung: number) => Math.ceil(high / (rung * RUNGS));

/** How many seconds it takes to climb this high. */
export const climbing = (high: number, rung: number) => pulls(high, rung) * CYCLE;

/** How many seconds it takes to get down again, which ends with a hop. */
export const descending = (high: number, rung: number) =>
	climbing(high, rung) - (CYCLE - REST) + LAST + AIR + LAND;

/** One moment of the hop off a ladder. */
export interface Hop {
	/** How high it started. */
	from: number;
	/** How much of the flight is over, and how deep the knees bend, both from 0 to 1. */
	flown: number;
	dip: number;
}

/** Where the hands and the body are `time` seconds after someone started to climb down. */
export function downAt(time: number, high: number, rung: number): { hold: Hold; hop?: Hop } {
	const left = climbing(high, rung) - time;
	const hold = holdAt(Math.max(CYCLE - REST, left), high, rung);
	const after = CYCLE - REST - LAST - left;
	if (after <= 0) return { hold };
	const flown = Math.min(1, after / AIR);
	const from = hold.up;
	return {
		hold: { ...hold, up: from + LIFT * flown - (from + LIFT) * flown * flown },
		hop: { from, flown, dip: bump((after - AIR) / LAND) }
	};
}

/** One moment on a ladder. */
export interface Hold {
	/** How high the feet are. */
	up: number;
	/** How high each hand is, and how far it is away from the ladder, from 0 to 1. */
	hands: [high: number, off: number][];
	/** Which hand goes first, how much it is stretched up, and how loosely the legs hang meanwhile, from 0 to 1. */
	lead: 0 | 1;
	stretch: number;
	hang: number;
	/** How much the weight sinks into the arms just after the grab, from 0 to 1. */
	sink: number;
}

const bump = (k: number) => Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);

/** Where the hands and the body are after `time` seconds on a ladder that is climbed this high. */
export function holdAt(time: number, high: number, rung: number): Hold {
	const all = pulls(high, rung);
	const n = Math.min(all - 1, Math.floor(time / CYCLE));
	const at = time - n * CYCLE;
	const step = high / all;
	/** The rung that the hand of a pull holds on to. */
	const grip = (pull: number) => {
		const feet = Math.max(0, (pull + 1) * step);
		return FIRST + Math.round((feet + HANDS - FIRST) / rung) * rung;
	};
	const reach = smooth(at / REACH);
	const pulled = smooth((at - REACH - HOLD) / PULL);
	const lead = n % 2 ? 0 : 1;
	// The legs let go as the hand holds on, and come up again behind the body. At first they still stand on the ground
	const pulling = (at - REACH - HOLD) / PULL;
	const loose = n ? smooth((at - REACH) / HOLD) : smooth(pulling * 2);
	const moving: [number, number] = [grip(n - 2) + (grip(n) - grip(n - 2)) * reach, bump(reach)];
	const resting: [number, number] = [grip(n - 1), 0];
	return {
		up: (n + pulled) * step,
		hands: lead ? [resting, moving] : [moving, resting],
		lead,
		stretch: reach * (1 - pulled),
		hang: loose * (1 - smooth((pulling - 0.6) / 0.6)),
		sink: bump((at - REACH) / (HOLD * 0.8))
	};
}
