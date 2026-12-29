import { Quaternion, Vector3 } from 'three';
import { smooth } from './ease';
import { FACE, hearts, inSpace, NORTH, out, places, R, round, type Flat } from './globe';
import { aroundPole, FLOOR } from './sites';

/** The planets with a launch site. The rocket goes from one to the other and back, always at the same times. */
export type Port = keyof typeof places;
/** Seconds from one launch at the same planet to the next one, and those that a flight takes. */
const CYCLE = 60;
const FLIGHT = 11;
/** When it leaves each planet. */
const LEAVES: Record<Port, number> = { workshop: 0, library: CYCLE / 2 };
const other = (port: Port): Port => (port === 'workshop' ? 'library' : 'workshop');
/** How high it flies over the higher one of the two launch sites. */
const HIGH = 4.6;
/** Seconds that someone takes to jump in or out. */
const HOP = 0.95;
/** Seconds before the launch when the one on each seat gets in, and after the landing when it gets out. */
const IN = [4.2, 3.1];
const OUT = [1.5, 2.5];
/** The seats are side by side. The first is for those who always travel, and the second for those who live here. */
const SEATS = [-0.42, 0.42];
/** How high the seats are above the ground of the launch site. */
const SEAT = 1.02;
/** How much smaller someone looks in there, so that two fit in. */
const SNUG = 0.8;

/** Where someone stands to get in, beside each seat: a point of the way around the top. */
export const DOORS = [10, 3];
/** How far that is from the rocket. */
const DOOR = 1.95;
export const door = (seat: number) => aroundPole(NORTH, DOORS[seat], DOOR);
/** The way the rocket is turned, so that its seats are towards the doors. */
const YAW = (DOORS[1] / 14) * Math.PI * 2 + FACE - Math.PI / 2;

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const upright = new Vector3(0, 1, 0);
const axis = new Vector3();
const [from, to] = [new Vector3(), new Vector3()];

/** Where the foot of the rocket is when it stands on a planet. */
const pad = (port: Port, at: Vector3) => at.copy(hearts[port]).add(axis.set(0, R + FLOOR, 0));

/** One moment of the rocket. */
export interface Moment {
	at: Vector3;
	/** How it leans, with its seats turned towards the doors. */
	turn: Quaternion;
	/** How strong its engine burns, and how far its lid is open, from 0 to 1. */
	burn: number;
	open: number;
}
const lean = new Quaternion();
const yaw = new Quaternion().setFromAxisAngle(upright, YAW);

/** Where the rocket is and what it does at any time. */
export function rocketAt(t: number, moment: Moment) {
	const time = ((t % CYCLE) + CYCLE) % CYCLE;
	const port: Port = time < LEAVES.library ? 'workshop' : 'library';
	const since = time - LEAVES[port];
	const u = Math.min(1, since / FLIGHT);
	pad(port, from);
	pad(other(port), to);
	const { at, turn } = moment;
	// Straight up at first, then over, and straight down again
	const across = smooth((u - 0.2) / 0.6);
	const top = Math.max(from.y, to.y) + HIGH;
	const up = u < 0.5 ? smooth(u / 0.5) ** 1.25 : smooth((1 - u) / 0.5) ** 1.25;
	at.lerpVectors(from, to, across);
	at.y = mix(u < 0.5 ? from.y : to.y, top, up);
	// Leans into the way at first, and against it to slow down
	axis.subVectors(to, from).setY(0).normalize();
	const by = Math.sin(smooth((u - 0.14) / 0.72) * Math.PI * 2) * 0.55;
	lean.setFromAxisAngle(axis.cross(upright).negate(), by);
	turn.copy(lean).multiply(yaw);
	const burns = smooth((since + 0.9) / 0.9) * smooth((FLIGHT - since) / 0.5);
	const starts = smooth((time - CYCLE + 0.9) / 0.9);
	const soon = port === 'library' ? starts : smooth((time - LEAVES.library + 0.9) / 0.9);
	moment.burn = Math.max(burns, soon);
	const left = CYCLE / 2 - since;
	moment.open = smooth((since - FLIGHT - 0.4) / 0.9) * smooth((left - 1.2) / 0.9);
	return moment;
}

/** Someone's flight: from where, on which seat, and when it gets in, flies off, lands and has got out. */
export interface Ride {
	port: Port;
	seat: number;
	boards: number;
	leaves: number;
	lands: number;
	ends: number;
}
/** The next flight from a planet for someone who stands at its door from `t` on. */
export function nextRide(port: Port, seat: number, t: number): Ride {
	const first = LEAVES[port] - IN[seat];
	const boards = first + Math.ceil((t - first) / CYCLE - 1e-6) * CYCLE;
	const leaves = boards + IN[seat];
	const lands = leaves + FLIGHT;
	return { port, seat, boards, leaves, lands, ends: lands + OUT[seat] + HOP };
}

/** Where someone on a ride is, on the map of space, and how it holds itself. */
export interface Aboard extends Flat {
	y: number;
	facing: number;
	/** How far it sits, from 0 to 1, how high it jumps, how it leans with the rocket, and how big it looks. */
	sits: number;
	leans: Quaternion;
	size: number;
}
const now: Moment = { at: new Vector3(), turn: new Quaternion(), burn: 0, open: 0 };
const stands = new Vector3();
export function aboard(t: number, ride: Ride): Aboard {
	const { seat, port, boards, lands, ends } = ride;
	rocketAt(t, now);
	const at = new Vector3(SEATS[seat], SEAT, 0).applyQuaternion(now.turn).add(now.at);
	const gets = Math.min(1, Math.max(0, (t - boards) / HOP));
	const off = Math.min(1, Math.max(0, (t - ends + HOP) / HOP));
	const k = Math.min(smooth(gets), 1 - smooth(off));
	const here = t < lands ? port : other(port);
	const [x, z] = door(seat);
	round({ x: places[here].x + x, z: places[here].z + z }, FLOOR, stands);
	at.lerpVectors(stands, at, k);
	const jump = t < lands ? gets : off;
	at.y += Math.sin(jump * Math.PI) * 0.95;
	// It faces the rocket at its door, and looks out to the front on its seat
	const outwards = (DOORS[seat] / 14) * Math.PI * 2 + FACE;
	const stood = t < lands ? outwards + Math.PI : outwards;
	const turn = Math.atan2(Math.sin(FACE - stood), Math.cos(FACE - stood));
	return {
		...inSpace(at),
		facing: stood + turn * k,
		sits: k,
		// As upright as the round ground is where it stands
		leans: new Quaternion().setFromUnitVectors(upright, out({ x, z }, axis)).slerp(lean, k),
		size: mix(1, SNUG, k)
	};
}
/** Which way someone faces on the map of the top before it gets in, and after it got out. */
export const faces = (seat: number, out: boolean) =>
	(DOORS[seat] / 14) * Math.PI * 2 + (out ? 0 : Math.PI);
