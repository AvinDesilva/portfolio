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
	/** Points of the trail here, and the ways between them and to the points of `ring`. */
	points?: Record<string, [x: number, z: number]>;
	ways?: string[][];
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
function outside(site: Site, p: Flat) {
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
/** Where the two lanes around the middle are, and how far the paths around the poles are from them. */
export const LANE = 0.65;
export const AROUND = 3.3;
/** At which points the ways to the poles branch off. */
export const SPOKES = { north: [3, 5, 9, 11], south: [0, 4, 10] };

/** The point `i` of the way around the pole, `r` from it. */
export function aroundPole(pole: number, i: number, r: number): [x: number, z: number] {
	const a = (i / TURNS) * Math.PI * 2;
	return [Math.sin(a) * r, pole - Math.sign(pole) * Math.cos(a) * r];
}

/**
 * The trail that every planet has. Two lanes lead around its middle, `n0` to `n13` on the north side and `s0` to `s13`
 * on the south side, with a way around each pole, `top0` and `low0` to 13, and ways between them. `sites` add their own.
 */
export function trailOf(sites: Record<string, Site>): Trail {
	const points: Trail['points'] = {};
	const ways: string[][] = [];
	const middle = (i: number) => ((i + TURNS / 2) % TURNS) - TURNS / 2;
	for (let i = 0; i < TURNS; i++) {
		const next = (i + 1) % TURNS;
		points[`n${i}`] = [middle(i) * STEP, -LANE];
		points[`s${i}`] = [middle(i) * STEP, LANE];
		points[`top${i}`] = aroundPole(NORTH, i, AROUND);
		points[`low${i}`] = aroundPole(SOUTH, i, AROUND);
		ways.push([`n${next}`, `n${i}`, `s${i}`, `s${next}`]);
		ways.push([`top${i}`, `top${next}`], [`low${i}`, `low${next}`]);
	}
	for (const i of SPOKES.north) {
		points[`up${i}`] = aroundPole(NORTH, i, CAP);
		ways.push([`n${i}`, `up${i}`, `top${i}`]);
	}
	for (const i of SPOKES.south) {
		points[`down${i}`] = aroundPole(SOUTH, i, CAP);
		ways.push([`s${i}`, `down${i}`, `low${i}`]);
	}
	for (const site of Object.values(sites)) {
		for (const [name, [x, z]] of Object.entries(site.points ?? {})) points[name] = put(site, x, z);
		ways.push(...(site.ways ?? []));
	}
	return { points, ways };
}

/** The middle of every path that all planets have, in short steps, and how wide it is. */
export function* paths(): Generator<{ line: Flat[]; wide: number }> {
	const line = (n: number, at: (k: number) => [number, number]) =>
		Array.from({ length: n + 1 }, (_, i) => {
			const [x, z] = at(i / n);
			return { x, z };
		});
	yield { line: line(72, (k) => [(k - 0.5) * ROUND, 0]), wide: 2.4 };
	for (const pole of [NORTH, SOUTH]) {
		yield { line: line(42, (k) => aroundPole(pole, k * TURNS, AROUND)), wide: 1.1 };
		for (const i of pole < 0 ? SPOKES.north : SPOKES.south) {
			const x = (i > TURNS / 2 ? i - TURNS : i) * STEP;
			const side = Math.sign(pole);
			yield { line: line(6, (k) => [x, side * (1 + k * (SEAM - 1))]), wide: 1 };
			yield { line: line(6, (k) => aroundPole(pole, i, CAP - k * (CAP - AROUND))), wide: 1 };
		}
	}
}

let steps: Flat[] | null = null;
/** How far a place is from the middle of the nearest path, less half its width. */
export function offPath(p: Flat) {
	steps ??= [...paths()].flatMap(({ line, wide }) =>
		line.map((q) => ({ ...q, wide }) as Flat & { wide: number })
	);
	let least = Infinity;
	for (const q of steps as (Flat & { wide: number })[]) {
		least = Math.min(least, far(p, q) - q.wide / 2);
	}
	return least;
}

/** Places all over a planet, each on the map where it looks best. */
export function anywhere(rand: () => number): Flat {
	const up = rand() * 2 - 1;
	const x = (rand() - 0.5) * ROUND;
	const z = -Math.asin(up) * R;
	return Math.abs(z) < SEAM ? { x, z } : on({ x, z }, Math.sign(z));
}
