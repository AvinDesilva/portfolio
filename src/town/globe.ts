import { Vector3 } from 'three';

/**
 * Every planet is drawn round, but thought of as flat: whoever lives there works, walks and looks around on three flat
 * maps. One is a band around the middle, and the others are the caps on top and below. The shader in `bend.ts` wraps
 * them around the planet, and the functions here do the same sums for whatever needs to know.
 *
 * On all maps x and z are as long as on the ground. The band goes round and round with x, and north is towards -z. The
 * middle of the top cap is at z = -100 and that of the lower one at z = 100. Whatever is up in space is at z = 1000.
 */

/** How big a planet is, and the way once around it. */
export const R = 7.6;
export const ROUND = R * Math.PI * 2;
/** Where the top and the lower cap are on the flat map. */
export const NORTH = -100;
export const SOUTH = 100;
/** How far north of a planet's middle the band ends, where the caps begin. Things look right on both maps there. */
export const SEAM = 4.6;
/** How far from the middle of its map a cap begins. */
export const CAP = ROUND / 4 - SEAM;
/** Up in space: seen from here, places are where they are drawn. */
export const SPACE = 1000;
/** The middle of the band's map faces the camera at first. */
export const FACE = Math.PI / 4;
/** How far apart the maps of two planets are. */
const APART = 400;

/** The middle of each planet's flat map. */
export const places = {
	workshop: new Vector3(-APART, 0, 0),
	library: new Vector3(APART, 0, 0)
};
/** Where the middle of each planet is as long as the view isn't turned. */
export const LEVEL = -7.6;
export const homes = {
	workshop: new Vector3(-10.9, LEVEL, 0.9),
	library: new Vector3(10.9, LEVEL, -0.9)
};
/** Where it is right now. */
export const hearts = { workshop: homes.workshop.clone(), library: homes.library.clone() };
/** How far the planets have gone round with the view. */
let spin = 0;
/** Turns something that is up in space along with the planets. */
export function along(p: Vector3) {
	const [c, s] = [Math.cos(spin), Math.sin(spin)];
	return p.set(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
}
/**
 * Puts the planets in their places. When the view turns, they go round with it, so each spins where it is on the screen
 * and never hides behind the other. The workshop floats higher than the library by `apart`, and both `up` higher.
 */
export function pose(turn: number, apart = 0, up = 0) {
	spin = turn;
	for (const [id, side] of [
		['workshop', 1],
		['library', -1]
	] as const)
		along(hearts[id].copy(homes[id])).y += (side * apart) / 2 + up;
}

/** A place on a flat map, seen from the middle of its planet's map or from that of the world. */
export interface Flat {
	x: number;
	z: number;
}

/** Where the flat map of the planet with this place begins. */
const planet = (x: number) => Math.round(x / APART) * APART;
/** Which map this is: -1 for the top, 0 for the band, 1 for the lower cap and 10 for space. */
export const chart = (z: number) => Math.round(z / 100);
/** Brings a way along the band to the shorter side. */
export const lap = (x: number) => x - Math.round(x / ROUND) * ROUND;

/** The way from the middle of a planet to a place on it, as long as 1. */
export function out({ x, z }: Flat, to = new Vector3()) {
	const c = chart(z);
	x -= planet(x);
	if (!c) {
		const [lon, lat] = [x / R + FACE, -z / R];
		return to.set(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
	}
	z -= c * 100;
	const a = Math.hypot(x, z) / R;
	const lon = Math.atan2(x, -c * z) + FACE;
	return to.set(Math.sin(lon) * Math.sin(a), -c * Math.cos(a), Math.cos(lon) * Math.sin(a));
}

/** Finds a place again on one of the maps, by the way there from the middle of the planet. `on` begins its map. */
function back(way: Vector3, c: number, on: number): Flat {
	const lon = Math.atan2(way.x, way.z) - FACE;
	const lat = Math.asin(Math.max(-1, Math.min(1, way.y)));
	if (!c) return { x: on + lap(lon * R), z: -lat * R };
	const r = (Math.PI / 2 + c * lat) * R;
	return { x: on + Math.sin(lon) * r, z: c * 100 - c * Math.cos(lon) * r };
}

const way = new Vector3();
/** The same place on another map. */
export function on(p: Flat, c: number): Flat {
	const own = chart(p.z);
	return own === c || own > 5 || c > 5 ? p : back(out(p, way), c, planet(p.x));
}
/** The place on the map where it looks best. */
export function home(way: Vector3, x = 0): Flat {
	const c = Math.abs(Math.asin(way.y)) * R < SEAM ? 0 : way.y > 0 ? -1 : 1;
	return back(way, c, planet(x));
}

/** The way from one place to another, on the map of the first one. It is endless to another planet, or into space. */
export function towards(a: Flat, b: Flat): [x: number, z: number] {
	const [from, to] = [chart(a.z), chart(b.z)];
	if (from === to && Math.abs(a.x - b.x) < 5) return [b.x - a.x, b.z - a.z];
	if (from > 5 || to > 5 || planet(a.x) !== planet(b.x)) return [0, 1e4];
	const { x, z } = on(b, from);
	return [from ? x - a.x : lap(x - a.x), z - a.z];
}
/** How far it is from one place to another. */
export function far(a: Flat, b: Flat) {
	const [x, z] = towards(a, b);
	return Math.hypot(x, z);
}
/** Which way it is from one place to another, as an angle on the map of the first one. */
export function bearing(a: Flat, b: Flat) {
	const [x, z] = towards(a, b);
	return Math.atan2(x, z);
}

/** Where something is drawn, whose place is on the flat map of the world, `y` above the ground. */
export function round({ x, z }: Flat, y: number, to = new Vector3()) {
	if (chart(z) > 5) return to.set(x - planet(x), y, z - SPACE);
	return out({ x, z }, to)
		.multiplyScalar(R + y)
		.add(x < 0 ? hearts.workshop : hearts.library);
}
/** The place on the map of space that is drawn here, seen from the middle of a planet's map. */
export const inSpace = ({ x, y, z }: Vector3) => ({ x, y, z: z + SPACE });
