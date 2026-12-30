import type { Troop } from './crowd';
import { CAP, far, NORTH, on, R, ROUND, SEAM, SOUTH, towards, type Flat } from './globe';
import type { Batch } from './kit';
import type { Trail } from './spots';

/** Height of the boards of a deck. */
export const FLOOR = 0.18;

/** A place on a planet where some things stand together. They are measured from a point of their own, `from`. */
export interface Site {
	/** This point of its own measures comes to lie at `at` on the planet's flat map, turned by `turn`. */
	from: [x: number, z: number];
	at: [x: number, z: number];
	turn?: number;
	/** The wooden floor it has, by its middle and size. */
	deck?: [x: number, z: number, w: number, d: number];
	/** Half the width of its floor, if that is round, with `from` in its middle. */
	disc?: number;
	/** How much ground it takes without a floor. */
	takes?: [x: number, z: number, w: number, d: number];
	/** Points of the trail here, and the ways between them. A layout links them to the ways around. */
	points?: Record<string, [x: number, z: number]>;
	ways?: string[][];
	/** The turn that brings its front, which is the side of the nearest way, towards the south. */
	base?: number;
}

/** What a planet has to have. The generator finds a place for it, which makes it a site. */
export interface Feature extends Omit<Site, 'at' | 'turn'> {
	/** Where it may be: between the two ways around the middle, beside them, outside of the way around a pole, or in the middle of that. */
	near: Zone[];
	/** Between which points of the middle path, or of the way around a pole, it has to be, if it matters. */
	within?: [from: number, to: number];
	/** How much ground it takes, if that is more than its floor. */
	needs?: [x: number, z: number, w: number, d: number];
	/** The points from which ways lead to the path. */
	doors?: string[];
}
export type Zone =
	'between' | 'north' | 'south' | 'top' | 'low' | 'middle of the top' | 'middle of the bottom';

/** How one planet is laid out. `npm run planets` makes these. */
export interface Layout {
	/** How far south the middle of the two ways around the planet is at each point, and how far each is from there. */
	bends: number[];
	parts: number[];
	/** How far the way around each pole is from it, at each of its points. */
	top: number[];
	low: number[];
	/**
	 * The ways from the middle to the top and to the bottom: at which point they begin, and how many further they end.
	 * Whoever comes with the rocket goes down the first one to the top and up the second. The second has to get there at
	 * point 2 at the latest, because those who live here get in at point 3 and need the way beyond it.
	 */
	up: [from: number, by: number][];
	down: [from: number, by: number][];
	sites: Record<string, { at: [x: number, z: number]; turn: number }>;
	/** Ways from the sites to the paths. */
	links: [door: string, to: string][];
	/** How many seconds those who go around are ahead of the rocket, so that they keep away from who comes with it. */
	ahead: number;
}
/** A planet with everything in its place. */
export interface Laid {
	layout: Layout;
	sites: Record<string, Site>;
	/** What its hills and craters grow from, and how many craters there are. */
	land: { seed: number; craters: number };
}

/** Where a point of a site is on the planet's flat map. */
export function put({ from, at, turn = 0 }: Site, x: number, z: number): [x: number, z: number] {
	const [dx, dz] = [x - from[0], z - from[1]];
	const [c, s] = [Math.cos(turn), Math.sin(turn)];
	return [at[0] + dx * c + dz * s, at[1] - dx * s + dz * c];
}
/** Where a place on the planet's flat map is on a site. It is far away on another map. */
function own({ from, at, turn = 0 }: Site, p: Flat): [x: number, z: number] {
	const [dx, dz] = towards({ x: at[0], z: at[1] }, p);
	const [c, s] = [Math.cos(turn), Math.sin(turn)];
	return [from[0] + dx * c - dz * s, from[1] + dx * s + dz * c];
}

/** Turns a direction or the way something lies along with a site. */
export const turned = (turn: number, { turn: by = 0 }: Site) => turn + by;

/** Builds what `make` adds to these batches, and the animals' things, on a site. */
export function build<T>(site: Site, batches: Batch[], crew: Troop | null, make: () => T) {
	const all = [...batches];
	let made!: T;
	const next = (): void => {
		const b = all.pop();
		if (!b) {
			if (crew) crew.on(site, () => (made = make()));
			else made = make();
			return;
		}
		b.at(site.at[0], 0, site.at[1], site.turn ?? 0, () =>
			b.at(-site.from[0], 0, -site.from[1], 0, next)
		);
	};
	next();
	return made;
}

/** How far beyond the edge of a site a place is. Inside, it is less than nothing. */
export function outside(site: Site, p: Flat) {
	const [x, z] = own(site, p);
	if (site.disc) return Math.hypot(x - site.from[0], z - site.from[1]) - site.disc;
	const [cx, cz, w, d] = site.deck ?? site.takes ?? [0, 0, -1e4, -1e4];
	return Math.max(Math.abs(x - cx) - w / 2, Math.abs(z - cz) - d / 2);
}

/** Height of the ground, or of the deck that is there. */
export const floors = (sites: Site[]) => (x: number, z: number) => {
	let high = 0;
	for (const site of sites) {
		if (!(site.deck || site.disc) || Math.abs(site.at[1] - z) > 8) continue;
		const beyond = outside(site, { x, z });
		high = Math.max(high, Math.min(1, (0.4 - beyond) / 0.3));
	}
	return 0.03 + (FLOOR - 0.03) * high;
};

/** Whether a place is at least `room` away from everything on these sites. */
export const clear = (sites: Site[], p: Flat, room: number) =>
	sites.every((site) => outside(site, p) > room);

/** How many points there are on the way once around, and how far apart they are. */
export const TURNS = 14;
export const STEP = ROUND / TURNS;
/** How close the two ways around the middle come to each other. Someone can go across there. */
export const LANE = 0.65;
/** How much room those need who walk. */
export const WIDE = 1.1;

const middle = (i: number) => ((i + TURNS / 2) % TURNS) - TURNS / 2;
/** A smooth line through values at every point once around: its height at `u`, and how steep it is there. */
function smoothed(values: number[], u: number): [number, number] {
	const i = Math.floor(u);
	const k = u - i;
	const [a, b, c, d] = [-1, 0, 1, 2].map((n) => values[(((i + n) % TURNS) + TURNS) % TURNS]);
	const [p, q, r] = [(c - a) / 2, a - 2.5 * b + 2 * c - d / 2, (d - a) / 2 + 1.5 * (b - c)];
	return [b + k * (p + k * (q + k * r)), p + k * (2 * q + 3 * k * r)];
}
/** A place beside the middle path at point `u`, `off` south of its middle, and how steep the path is there. */
export function beside(
	{ bends }: Layout,
	u: number,
	off = 0
): [x: number, z: number, slope: number] {
	const [z, steep] = smoothed(bends, u);
	const slope = steep / STEP;
	const long = Math.hypot(1, slope);
	return [u * STEP - (off * slope) / long, z + off / long, slope];
}

/** A place on the way around the middle: -1 for the northern one, 1 for the southern one, or in between. */
export const lane = (layout: Layout, u: number, side: number) =>
	beside(layout, u, side * smoothed(layout.parts, u)[0]);

/** The point `i` of the way around the pole, `r` from it. */
export function aroundPole(pole: number, i: number, r: number): [x: number, z: number] {
	const a = (i / TURNS) * Math.PI * 2;
	return [Math.sin(a) * r, pole - Math.sign(pole) * Math.cos(a) * r];
}
/** How far the way around a pole is from it at point `u`. */
export const ringAt = (layout: Layout, pole: number, u: number) =>
	smoothed(pole < 0 ? layout.top : layout.low, u)[0];

/** Where a way to a pole crosses from the band to the cap: at which point, and where that is on the band. */
const crossing = (
	pole: number,
	[from, by]: [number, number]
): [i: number, x: number, z: number] => {
	const i = middle(from) + by / 2;
	return [i, i * STEP, Math.sign(pole) * SEAM];
};
/** A place on the way from the middle path up to the seam, `k` from 0 to 1. */
export function climb(layout: Layout, pole: number, way: [number, number], k: number) {
	const [x, z] = lane(layout, middle(way[0]), Math.sign(pole));
	const [, toX, toZ] = crossing(pole, way);
	return [x + (toX - x) * k, z + (toZ - z) * k] as [x: number, z: number];
}

/**
 * The trail of a planet, which nobody sees. Two lanes lead around its middle, `n0` to `n13` on the north side and `s0` to `s13` on the
 * south side, with a way around each pole, `top0` and `low0` to 13, and ways between them. Its sites add their own.
 */
export function trailOf({ layout, sites }: Laid): Trail {
	const points: Trail['points'] = {};
	const ways: string[][] = [];
	const at = (i: number, side: number) =>
		lane(layout, middle(i), side).slice(0, 2) as [number, number];
	for (let i = 0; i < TURNS; i++) {
		const next = (i + 1) % TURNS;
		points[`n${i}`] = at(i, -1);
		points[`s${i}`] = at(i, 1);
		points[`top${i}`] = aroundPole(NORTH, i, layout.top[i]);
		points[`low${i}`] = aroundPole(SOUTH, i, layout.low[i]);
		ways.push([`n${next}`, `n${i}`], [`s${i}`, `s${next}`]);
		// Something may stand between them where they are far apart
		if (layout.parts[i] < LANE + 0.3) ways.push([`n${i}`, `s${i}`]);
		ways.push([`top${i}`, `top${next}`], [`low${i}`, `low${next}`]);
	}
	for (const [pole, list, name] of [
		[NORTH, layout.up, ['n', 'up', 'top']],
		[SOUTH, layout.down, ['s', 'down', 'low']]
	] as const)
		for (const way of list) {
			const [from, by] = way;
			points[name[1] + from] = aroundPole(pole, crossing(pole, way)[0], CAP);
			ways.push([name[0] + from, name[1] + from, name[2] + ((from + by + TURNS) % TURNS)]);
		}
	for (const site of Object.values(sites)) {
		for (const [name, [x, z]] of Object.entries(site.points ?? {})) points[name] = put(site, x, z);
		ways.push(...(site.ways ?? []));
	}
	ways.push(...layout.links);
	return { points, ways };
}

/**
 * The points around the top where those who always travel come back to the rocket: from one after the point where
 * their way gets there, round to the rocket's door.
 */
export function returns({ up }: Layout): string[] {
	const [from, by] = up[1];
	const names: string[] = [];
	for (let i = middle(from) + by + 1; i >= -3; i--) names.push(`top${(i + TURNS) % TURNS}`);
	return names;
}

/** A line in short steps. */
const line = (n: number, at: (k: number) => [number, number, ...number[]]) =>
	Array.from({ length: n + 1 }, (_, i): Flat => {
		const [x, z] = at(i / n);
		return { x, z };
	});
const between = ([x, z]: [number, number], [toX, toZ]: [number, number]) => {
	const [dx, dz] = towards({ x, z }, { x: toX, z: toZ });
	return line(6, (k) => [x + dx * k, z + dz * k]);
};

/** Every way on a planet where someone walks, in short steps, and how much room it needs. */
export function* paths(planet: Laid): Generator<{ line: Flat[]; wide: number }> {
	const { layout } = planet;
	for (const side of [-1, 1])
		yield { line: line(84, (k) => lane(layout, (k - 0.5) * TURNS, side)), wide: WIDE };
	for (const [pole, list] of [
		[NORTH, layout.up],
		[SOUTH, layout.down]
	] as const) {
		const ring = (k: number) => aroundPole(pole, k * TURNS, ringAt(layout, pole, k * TURNS));
		yield { line: line(42, ring), wide: WIDE };
		for (const way of list) {
			const [i] = crossing(pole, way);
			const to = way[0] + way[1];
			yield { line: line(6, (k) => climb(layout, pole, way, k)), wide: 1 };
			yield {
				line: between(aroundPole(pole, i, CAP), aroundPole(pole, to, ringAt(layout, pole, to))),
				wide: 1
			};
		}
	}
	// Trodden by those who go to work
	if (!layout.links.length) return;
	const { points } = trailOf(planet);
	for (const [door, to] of layout.links)
		yield { line: between(points[door], points[to]), wide: 0.7 };
}

const known = new WeakMap<Laid, (Flat & { wide: number })[]>();
/** How far a place is from the middle of the nearest path, less half its width. */
export function offPath(planet: Laid, p: Flat) {
	let steps = known.get(planet);
	if (!steps) {
		steps = [...paths(planet)].flatMap(({ line, wide }) => line.map((q) => ({ ...q, wide })));
		known.set(planet, steps);
	}
	let least = Infinity;
	for (const q of steps) least = Math.min(least, far(p, q) - q.wide / 2);
	return least;
}

/** Places all over a planet, each on the map where it looks best. */
export function anywhere(rand: () => number): Flat {
	const up = rand() * 2 - 1;
	const x = (rand() - 0.5) * ROUND;
	const z = -Math.asin(up) * R;
	return Math.abs(z) < SEAM ? { x, z } : on({ x, z }, Math.sign(z));
}
