import {
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGFormat,
	Vector3
} from 'three';
import { smooth } from './ease';
import { chart, home, out, R, ROUND, type Flat } from './globe';
import { seeded } from './rand';
import { outside, paths, type Laid } from './sites';

/**
 * How high the ground of a planet is: the height map that displaces its surface and its paths. It is worked out from the
 * way out of the planet's middle, so it goes on over the edges of the flat maps. Whoever walks, sits or works is on even
 * ground, so only the open land between the paths and sites has hills.
 */

/** How deep the paths lie in the ground, and how high and wide their banks are. */
const BANK = { high: 0.13, wide: 0.42 };
/** How many corners the height map has to each side, and how much ground it covers before it repeats. */
const SIDE = 256;
export const TILE = ROUND / 14;
/** How many stones of a path lie side by side on it. */
const STONES = 6;

/** A random number from -1 to 1 for each corner of a grid. */
function dice(x: number, y: number, z: number, seed: number) {
	let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ seed;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 2147483647.5 - 1;
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Smooth random hills, from -1 to 1, that are the same on every visit. They repeat after `every`, if that is given. */
export const noise =
	(seed: number, every = 1 << 20) =>
	(x: number, y: number, z: number) => {
		const i = Math.floor(x);
		const j = Math.floor(y);
		const k = Math.floor(z);
		const u = smooth(x - i);
		const v = smooth(y - j);
		const w = smooth(z - k);
		const [i0, i1] = every > 9999 ? [i, i + 1] : [i % every, (i + 1) % every];
		const [j0, j1] = every > 9999 ? [j, j + 1] : [j % every, (j + 1) % every];
		return mix(
			mix(
				mix(dice(i0, j0, k, seed), dice(i1, j0, k, seed), u),
				mix(dice(i0, j1, k, seed), dice(i1, j1, k, seed), u),
				v
			),
			mix(
				mix(dice(i0, j0, k + 1, seed), dice(i1, j0, k + 1, seed), u),
				mix(dice(i0, j1, k + 1, seed), dice(i1, j1, k + 1, seed), u),
				v
			),
			w
		);
	};

/**
 * The height map of everything too small for corners of its own, as bytes: first the stones of a path, and then the
 * cracked ground. It goes on without a seam where it repeats.
 */
const heights = (() => {
	const map = new Uint8Array(SIDE * SIDE * 2);
	const coarse = noise(21, 5);
	const middle = noise(22, 11);
	const fine = noise(23, 26);
	for (let k = 0; k < SIDE; k++)
		for (let i = 0; i < SIDE; i++) {
			const [u, v] = [i / SIDE, k / SIDE];
			// Every stone fills the ground that is nearest to its middle
			const [x, y] = [u * STONES, v * STONES];
			let [first, second, own] = [9, 9, 0];
			for (let a = -1; a < 2; a++)
				for (let b = -1; b < 2; b++) {
					const [p, q] = [Math.floor(x) + a, Math.floor(y) + b];
					const [pp, qq] = [(p + STONES) % STONES, (q + STONES) % STONES];
					const far = Math.hypot(
						p + 0.5 + dice(pp, qq, 1, 5) * 0.32 - x,
						q + 0.5 + dice(pp, qq, 2, 5) * 0.32 - y
					);
					if (far < first) [second, first, own] = [first, far, dice(pp, qq, 3, 5)];
					else if (far < second) second = far;
				}
			const grain = fine(u * 26, v * 26, 0);
			const dome = smooth((second - first) / 0.5);
			// Worn down in places, where sand has covered the stones
			const worn = smooth(0.55 + coarse(u * 5, v * 5, 3.5) * 0.9);
			const stone = 0.5 + (dome * (0.8 + own * 0.25) - 0.5) * (0.25 + 0.75 * worn) + grain * 0.1;
			// Lumps, with cracks between them
			const lumps = 0.5 + coarse(u * 5, v * 5, 0) * 0.35 + middle(u * 11, v * 11, 0) * 0.25;
			const crack = smooth(Math.abs(middle(u * 11, v * 11, 7.5)) / 0.12);
			const rock = (lumps + grain * 0.12) * (0.45 + 0.55 * crack);
			const at = (k * SIDE + i) * 2;
			map[at] = Math.min(1, Math.max(0, stone)) * 255;
			map[at + 1] = Math.min(1, Math.max(0, rock)) * 255;
		}
	return map;
})();
/** The same for the graphics card. */
export function heightMap() {
	const map = new DataTexture(heights, SIDE, SIDE, RGFormat);
	map.wrapS = map.wrapT = RepeatWrapping;
	map.magFilter = LinearFilter;
	map.minFilter = LinearMipmapLinearFilter;
	map.generateMipmaps = true;
	map.needsUpdate = true;
	return map;
}
/** How high the stones of a path are at a place, from 0 to 1. */
function stoneAt({ x, z }: Flat) {
	const c = chart(z) * 100;
	const wrap = (n: number) => Math.floor((n / TILE - Math.floor(n / TILE)) * SIDE) % SIDE;
	return heights[(wrap(z - c) * SIDE + wrap(x)) * 2] / 255;
}

/** Craters all over a ball. `wide` is the angle from the middle of one to its rim. */
export function craters(
	seed: number,
	count: number,
	free: (way: Vector3, wide: number) => boolean
) {
	const rand = seeded(seed);
	const holes: { at: Vector3; wide: number }[] = [];
	for (let tries = 0; tries < 600 && holes.length < count; tries++) {
		const way = new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
		const wide = 0.1 + rand() * 0.14;
		if (holes.some((h) => h.at.angleTo(way) < h.wide + wide) || !free(way, wide)) continue;
		holes.push({ at: way, wide });
	}
	/** How deep it is here, as a part of the ball's size: less than nothing on a rim. */
	return (way: Vector3) => {
		let dip = 0;
		for (const h of holes) {
			const a = way.angleTo(h.at) / h.wide;
			if (a < 1) dip = Math.max(dip, (1 - a * a) * h.wide * 0.3 - 0.016 * a * a);
			else if (a < 1.45 && !dip) dip = -0.016 * (1 - smooth((a - 1) / 0.45));
		}
		return dip;
	};
}

/** What the ground is like at one place. */
export interface Ground {
	/** How high it is, and the surface of a path there. */
	land: number;
	path: number;
	/** How far it is from the edge of the nearest path. On a path, it is less than nothing. */
	edge: number;
	/** How deep it is in a crater. */
	dip: number;
}

const known = new WeakMap<Laid, (p: Vector3) => Ground>();
/** The height map of a planet. It takes the way from the planet's middle, as long as 1. */
export function reliefOf(planet: Laid) {
	const before = known.get(planet);
	if (before) return before;
	const { seed, craters: count } = planet.land;
	const hills = noise(seed);
	/** Pieces of the paths: where each begins, the way to its end, and half its width. */
	const list: number[] = [];
	const [a, b] = [new Vector3(), new Vector3()];
	for (const { line, wide } of paths(planet))
		for (let i = 1; i < line.length; i++) {
			out(line[i - 1], a).multiplyScalar(R);
			out(line[i], b).multiplyScalar(R).sub(a);
			list.push(a.x, a.y, a.z, b.x, b.y, b.z, 1 / Math.max(1e-6, b.lengthSq()), wide / 2);
		}
	const pieces = new Float64Array(list);
	/** How far it is from the edge of the nearest path. */
	const toPath = (way: Vector3) => {
		const x = way.x * R;
		const y = way.y * R;
		const z = way.z * R;
		let least = Infinity;
		for (let i = 0; i < pieces.length; i += 8) {
			let dx = x - pieces[i];
			let dy = y - pieces[i + 1];
			let dz = z - pieces[i + 2];
			// Too far away to be the nearest: no piece is as long as 1
			const most = least + pieces[i + 7] + 1;
			if (dx * dx + dy * dy + dz * dz > most * most) continue;
			const ex = pieces[i + 3];
			const ey = pieces[i + 4];
			const ez = pieces[i + 5];
			const k = Math.min(1, Math.max(0, (dx * ex + dy * ey + dz * ez) * pieces[i + 6]));
			dx -= ex * k;
			dy -= ey * k;
			dz -= ez * k;
			least = Math.min(least, Math.sqrt(dx * dx + dy * dy + dz * dz) - pieces[i + 7]);
		}
		return least;
	};
	const sites = Object.values(planet.sites).map((site) => {
		const [x, z] = site.at;
		const [, , w, d] = site.deck ?? site.takes ?? [0, 0, 5, 5];
		const off = site.deck ?? site.takes ?? [...site.from, 0, 0];
		const reach = Math.hypot(w, d) / 2 + Math.hypot(off[0] - site.from[0], off[1] - site.from[1]);
		return { site, at: out({ x, z }), near: Math.cos(Math.min(3, (reach * 1.3 + 1.2) / R)) };
	});
	/** How far it is to the nearest site, if that is closer than one step. */
	const toSite = (way: Vector3, p: Flat) => {
		let least = 1;
		for (const { site, at, near } of sites)
			if (at.dot(way) > near) least = Math.min(least, outside(site, p));
		return least;
	};
	const dent = craters(seed, count, (way, wide) => {
		const room = wide * R * 1.1;
		const p = home(way);
		return toPath(way) > room && Object.values(planet.sites).every((s) => outside(s, p) > room);
	});
	const find = (way: Vector3): Ground => {
		const edge = toPath(way);
		const p = home(way);
		const site = toSite(way, p);
		const { x, y, z } = way;
		const dip = Math.max(0, dent(way));
		const rim = Math.max(0, -dent(way));
		// Hills, with ridges on top of them, wherever there is room
		const open = smooth((Math.min(edge, site) - 0.12) / 0.85);
		const high = hills(x * 5, y * 5, z * 5);
		const ridge = 1 - Math.abs(hills(x * 11 + 7, y * 11, z * 11)) * 2;
		let land = open * (0.16 + high * 0.32 + ridge * 0.13) + (rim - dip) * R;
		// Its bank, if nothing stands there
		const bank = smooth((site - 0.03) / 0.3);
		if (edge < BANK.wide + 0.3)
			land = Math.max(land, bank * BANK.high * (1 - smooth((edge - 0.2) / BANK.wide)));
		// Out of sight below a path
		if (edge < 0.12) land = -0.14;
		const worn = 0.01 + stoneAt(p) * 0.025;
		// Up its bank, and down again behind that
		const up = smooth((edge + 0.12) / 0.26) * (1 - smooth((edge - 0.16) / 0.22));
		const path =
			edge < -0.12
				? worn
				: worn * (1 - smooth((edge + 0.12) / 0.2)) +
					up * (0.02 + bank * BANK.high) -
					smooth((edge - 0.2) / 0.2) * 0.1;
		return { land, path, edge, dip };
	};
	known.set(planet, find);
	return find;
}
/** How high the land is at a place on the flat maps. */
export const landAt = (planet: Laid, p: Flat) =>
	chart(p.z) > 5 ? 0 : reliefOf(planet)(out(p)).land;
