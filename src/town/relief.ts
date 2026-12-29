import {
	DataTexture,
	IcosahedronGeometry,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	Matrix3,
	RedFormat,
	Vector3
} from 'three';
import { smooth } from './ease';
import { chart, home, out, R, ROUND, type Flat } from './globe';
import { seeded } from './rand';
import { offPath, outside, type Laid } from './sites';

/**
 * How high the ground of a planet is: the height map that displaces its surface. It is worked out from the way out of
 * the planet's middle, so it goes on over the edges of the flat maps. Decks and other sites are on even ground, and
 * everything else has hills, which `floorOf` in `plan.ts` lets monkeys walk over.
 */

/** How many corners the height map has to each side, and how much ground it covers before it repeats. */
const SIDE = 256;
export const TILE = ROUND / 14;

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
 * The height map of everything too small for corners of its own, as bytes: lumps, and the
 * cracks between them. It goes on without a seam where it repeats.
 */
const heights = (() => {
	const map = new Uint8Array(SIDE * SIDE);
	const coarse = noise(21, 5);
	const middle = noise(22, 11);
	const fine = noise(23, 26);
	for (let k = 0; k < SIDE; k++)
		for (let i = 0; i < SIDE; i++) {
			const [u, v] = [i / SIDE, k / SIDE];
			const grain = fine(u * 26, v * 26, 0);
			// Lumps, with cracks between them
			const lumps = 0.5 + coarse(u * 5, v * 5, 0) * 0.35 + middle(u * 11, v * 11, 0) * 0.25;
			const crack = smooth(Math.abs(middle(u * 11, v * 11, 7.5)) / 0.12);
			const rock = (lumps + grain * 0.12) * (0.45 + 0.55 * crack);
			map[k * SIDE + i] = Math.min(1, Math.max(0, rock)) * 255;
		}
	return map;
})();
/** The same for the graphics card. */
export function heightMap() {
	const map = new DataTexture(heights, SIDE, SIDE, RedFormat);
	map.wrapS = map.wrapT = RepeatWrapping;
	map.magFilter = LinearFilter;
	map.minFilter = LinearMipmapLinearFilter;
	map.generateMipmaps = true;
	map.needsUpdate = true;
	return map;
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
	/** How high it is. */
	land: number;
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
		return (
			offPath(planet, p) > room && Object.values(planet.sites).every((s) => outside(s, p) > room)
		);
	});
	const find = (way: Vector3): Ground => {
		const { x, y, z } = way;
		const deep = dent(way);
		// Hills, with ridges on top of them, wherever nothing needs even ground
		const open = smooth((toSite(way, home(way)) - 0.12) / 0.85);
		const high = hills(x * 5, y * 5, z * 5);
		const ridge = 1 - Math.abs(hills(x * 11 + 7, y * 11, z * 11)) * 2;
		return { land: open * (0.06 + high * 0.32 + ridge * 0.1) - deep * R, dip: Math.max(0, deep) };
	};
	known.set(planet, find);
	return find;
}
/**
 * How often each edge of the 20-sided ball that a planet starts as is cut. Fewer cuts give larger facets, which should
 * show from afar. Feet and roots stay on them, because `landAt` measures the facets themselves.
 */
export const CUTS = 13;
const SIDES = (() => {
	const { position } = new IcosahedronGeometry(1, 0).attributes;
	return Array.from({ length: position.count / 3 }, (_, i) => {
		const ends = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, i * 3 + k));
		const [a, b, c] = ends;
		// Turns a way out of the middle into its share of each end
		const shares = new Matrix3().set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z).invert();
		return { ends, shares, mid: a.clone().add(b).add(c) };
	});
})();

/** Finds the facet of the ground on a way out of the middle, and says how high that is there. */
function facets(planet: Laid) {
	const relief = reliefOf(planet);
	const n = CUTS + 1;
	const corners = new Map<number, Vector3>();
	const corner = (side: number, a: number, b: number) => {
		const key = (side * 100 + a) * 100 + b;
		let at = corners.get(key);
		if (!at) {
			const [p, q, r] = SIDES[side].ends;
			at = new Vector3()
				.addScaledVector(p, a)
				.addScaledVector(q, b)
				.addScaledVector(r, n - a - b)
				.normalize();
			corners.set(key, at.multiplyScalar(R + relief(at).land));
		}
		return at;
	};
	const share = new Vector3();
	const [u, v] = [new Vector3(), new Vector3()];
	return (way: Vector3) => {
		let side = 0;
		for (let i = 1; i < SIDES.length; i++)
			if (SIDES[i].mid.dot(way) > SIDES[side].mid.dot(way)) side = i;
		share.copy(way).applyMatrix3(SIDES[side].shares);
		share.multiplyScalar(n / (share.x + share.y + share.z));
		const a = Math.min(n - 1, Math.max(0, Math.floor(share.x)));
		const b = Math.min(n - 1 - a, Math.max(0, Math.floor(share.y)));
		// Every other facet stands on its head
		const over = share.x - a + share.y - b > 1 && a + b < n - 1;
		const p = over ? corner(side, a + 1, b + 1) : corner(side, a, b);
		const q = corner(side, a + 1, b);
		const r = corner(side, a, b + 1);
		u.subVectors(q, p).cross(v.subVectors(r, p));
		return p.dot(u) / way.dot(u) - R;
	};
}

const measured = new WeakMap<Laid, ReturnType<typeof facets>>();
/** How high the land is at a place on the flat maps. It is even on every site. */
export function landAt(planet: Laid, p: Flat) {
	if (chart(p.z) > 5) return 0;
	if (Object.values(planet.sites).some((site) => outside(site, p) <= 0)) return 0;
	let find = measured.get(planet);
	if (!find) measured.set(planet, (find = facets(planet)));
	return find(out(p));
}
