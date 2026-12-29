import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';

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
/** Where the middle of each planet is in the picture of the shadows, which never moves. */
export const LEVEL = -7.6;
export const homes = {
	workshop: new Vector3(-12.2, LEVEL, 1),
	library: new Vector3(12.2, LEVEL, -1)
};
/** From here they would be side by side. */
export const LEVELLED = -Math.PI / 4 - Math.atan2(-homes.library.z, homes.library.x);
/** Where it is right now. */
export const hearts = { workshop: homes.workshop.clone(), library: homes.library.clone() };
/** How far the planets have gone round with the view and around the star. */
let spin = 0;
/** Turns something that is up in space along with the planets. */
export function along(p: Vector3) {
	const [c, s] = [Math.cos(spin), Math.sin(spin)];
	return p.set(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
}

/** The star that both planets go around. It is in the middle between them. */
export const star = new Vector3(0, LEVEL, 0);
/** How far each planet is from it. */
const YEAR = 12.24;
/** The way around the star, as it looks on the screen. */
export interface Orbit {
	/** How far around the planets are. At 0 they are side by side, with the workshop on the left. */
	round: number;
	/** How far they go to the sides, and up and down, so that the one in front never covers the other. */
	wide: number;
	high: number;
	/** How much higher the workshop is than the middle all the time, and the library lower. */
	apart: number;
}
/**
 * Where a planet is, seen from the star: to the right on the screen, up in the world, and away from you. Its height
 * makes up for the tilt of the view, so the way around looks the same from everywhere.
 */
export function seat(id: keyof typeof homes, orbit: Orbit, tilt: number, to = new Vector3()) {
	const side = id === 'workshop' ? 1 : -1;
	const [c, s] = [Math.cos(orbit.round), Math.sin(orbit.round)];
	const away = side * s * YEAR;
	const up = side * (orbit.apart + s * orbit.high);
	return to.set(-side * c * orbit.wide, (up - away * Math.sin(tilt)) / Math.cos(tilt), away);
}
/** Turns a place that is measured like that into one in the world, for a view turned this far. */
export function facing(turn: number, p: Vector3) {
	const a = FACE + turn;
	const [c, s] = [Math.cos(a), Math.sin(a)];
	return p.set(p.x * c - p.z * s, p.y, -p.x * s - p.z * c);
}

/** The way from each planet to the light of the star, and what the shadows were last drawn for. */
export const sunways = { workshop: new Vector3(0, 1, 0), library: new Vector3(0, 1, 0) };
export const turned = { workshop: new Matrix3(), library: new Matrix3() };
/** Where the light comes from in the picture of the shadows. Each planet is turned towards it there. */
export const SUN = new Vector3(-11, 24, 14).normalize();
const was = { workshop: new Vector3(), library: new Vector3() };
const [q, m] = [new Quaternion(), new Matrix4()];
/** Puts the shadows where the star casts them now, if they have moved by more than `step`. Then they have to be drawn. */
export function shade(step: number) {
	const ids = ['workshop', 'library'] as const;
	if (ids.every((id) => was[id].angleTo(sunways[id]) < step && was[id].lengthSq())) return false;
	for (const id of ids) {
		was[id].copy(sunways[id]);
		turned[id].setFromMatrix4(m.makeRotationFromQuaternion(q.setFromUnitVectors(sunways[id], SUN)));
	}
	return true;
}

/**
 * Puts the planets in their places around the star. Each also spins there when the view turns. `up` is how much higher
 * all of it is while it rises.
 */
export function pose(turn: number, tilt: number, orbit: Orbit, up = 0) {
	spin = turn - LEVELLED - orbit.round;
	star.set(0, LEVEL + up, 0);
	for (const id of ['workshop', 'library'] as const) {
		facing(turn, seat(id, orbit, tilt, hearts[id])).add(star);
		// The light comes a little from above and from your side too, or half of each planet would never be seen
		const way = sunways[id].subVectors(star, hearts[id]).setY(0).normalize();
		way.x += Math.sin(FACE + turn) * 0.12;
		way.z += Math.cos(FACE + turn) * 0.12;
		way.y = 0.42;
		way.normalize();
	}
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
