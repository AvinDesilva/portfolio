import { Vector3 } from 'three';
import { CAP, chart, far, NORTH, out, R, SOUTH, towards, type Flat } from './globe';
import { seeded } from './rand';
import {
	aroundPole,
	beside,
	LANE,
	outside,
	paths,
	put,
	ringAt,
	STEP,
	trailOf,
	TURNS,
	lane,
	WIDE,
	type Feature,
	type Laid,
	type Layout,
	type Site
} from './sites';

/**
 * Lays out a planet: it bends the paths, and finds a place for everything that has to be there. The page never runs
 * this. `npm run planets` does, and writes down what came out.
 */

/** What makes the layouts of two planets differ, apart from their seeds. */
export interface Style {
	/** How often the middle path swings to the north and back on its way around, and how far. */
	waves: number;
	swing: number;
	/** Where the two ways around the middle leave room for something between them, and how far each goes aside. */
	gaps: [at: number, wide: number][];
	/** How far the way around each pole is from it, and how much that changes. */
	top: [r: number, more: number];
	low: [r: number, more: number];
	/** At which points the ways to the poles leave the middle path, and how many further they get there. */
	up: Layout['up'];
	down: Layout['down'];
}

/** Furthest from the middle that something may be on the band, where it still looks right. */
const FAR = 5.8;
/** Room between two things. */
const GAP = 0.3;
/** Longest way from a door to the path. */
const LONG = 4.4;
/** How straight it leaves the front of its site: 1 is straight ahead. */
const STEEP = 0.72;
/** The same for a floor between the two ways, whose doors are so close to them that it goes aside. */
const ASIDE = 0.35;
const round = (n: number) => Math.round(n * 1000) / 1000;

/** The ground something takes, in its own measures. */
const ground = (f: Feature | Site): [number, number, number, number] =>
	('needs' in f && f.needs) ||
	f.deck ||
	f.takes || [f.from[0], f.from[1], 2 * (f.disc ?? 0), 2 * (f.disc ?? 0)];

/** Points all over the ground that a site takes, and on its rim. */
function* over(site: Site, step = 0.5) {
	const [cx, cz, w, d] = ground(site);
	const [n, m] = [Math.ceil(w / step), Math.ceil(d / step)];
	for (let i = 0; i <= n; i++)
		for (let k = 0; k <= m; k++) {
			const [x, z] = put(site, cx + (i / n - 0.5) * w, cz + (k / m - 0.5) * d);
			yield { x, z };
		}
}
/** The same site, but as big as the ground it needs. */
const whole = (site: Site): Site => ({ ...site, deck: undefined, takes: ground(site) });

/** How far the ground of a site reaches from its middle, and where that is. */
const middle = (site: Site) => {
	const [cx, cz, w, d] = ground(site);
	const [x, z] = put(site, cx, cz);
	return { x, z, reach: Math.hypot(w, d) / 2 };
};
const roomy = (site: Site, all: Site[]) => {
	const a = middle(site);
	const others = all.filter((o) => {
		const b = middle(o);
		// A little more, because the edges of the flat maps are stretched
		return far(a, b) < (a.reach + b.reach + GAP) * 1.4;
	});
	for (const p of over(site)) for (const o of others) if (outside(o, p) < GAP) return false;
	for (const o of others) for (const p of over(o)) if (outside(whole(site), p) < GAP) return false;
	return true;
};

function bent({ waves, swing, gaps, top, low, up, down }: Style, rand: () => number): Layout {
	const [a, b, c, d] = [rand(), rand(), rand(), rand()].map((n) => n * Math.PI * 2);
	const all = (at: (turn: number) => number) =>
		Array.from({ length: TURNS }, (_, i) => round(at((i / TURNS) * Math.PI * 2)));
	const egg =
		([r, more]: [number, number], from: number) =>
		(t: number) =>
			r + more * (0.5 + 0.35 * Math.sin(t + from) + 0.15 * Math.sin(2 * t + from * 3));
	return {
		bends: all(
			(t) =>
				swing *
				(0.7 * Math.sin(waves * t + a) +
					0.4 * Math.sin((waves - 1) * t + b) +
					0.15 * Math.sin((waves + 2) * t + c))
		),
		parts: Array.from({ length: TURNS }, (_, i) =>
			Math.max(LANE, ...gaps.map(([at, wide]) => (i === at || i === (at + 1) % TURNS ? wide : 0)))
		),
		top: all(egg(top, c)),
		low: all(egg(low, d)),
		up,
		down,
		sites: {},
		links: [],
		ahead: 0
	};
}

/** Puts the middle of something's ground here, turned like this. */
function set(f: Feature, x: number, z: number, turn: number): Site {
	const [cx, cz] = ground(f);
	const { from } = f;
	const off = put({ from, at: [0, 0], turn }, cx, cz);
	return { ...f, at: [round(x - off[0]), round(z - off[1])], turn: round(turn) };
}

/** Tries one place for something. */
function guess(f: Feature, layout: Layout, rand: () => number): Site {
	const zone = f.near[Math.floor(rand() ** 1.6 * f.near.length)];
	const [, , w, d] = ground(f);
	const { base = 0 } = f;
	// How deep it is, away from the path
	const deep = Math.abs(Math.sin(base)) > 0.5 ? w : d;
	const hop = 0.12 + rand() ** 2 * 2.2;
	if (zone === 'between') {
		const wide = layout.parts.flatMap((n, i) => (n > LANE + 0.3 ? [i] : []));
		const i = wide[Math.floor(rand() * wide.length)];
		const u = (i > TURNS / 2 ? i - TURNS : i) + rand() - 0.5;
		const [x, z, slope] = lane(layout, u, (rand() - 0.5) * 0.4);
		return set(
			f,
			x,
			z,
			base - Math.atan(slope) + (rand() - 0.5) * 0.5 + (rand() < 0.5 ? Math.PI : 0)
		);
	}
	if (zone === 'north' || zone === 'south') {
		const side = zone === 'north' ? -1 : 1;
		const [from, to] = f.within ?? [-TURNS / 2, TURNS / 2];
		const u = from + rand() * (to - from);
		const [px, pz, slope] = lane(layout, u, side);
		const off = side * (WIDE / 2 + hop + deep / 2);
		const long = Math.hypot(1, slope);
		const [x, z] = [px - (off * slope) / long, pz + off / long];
		// Not in a row, but each a little turned, and long ones less
		const along =
			-Math.atan(slope) * (0.6 + rand() * 0.4) + ((rand() - 0.5) * 2.2) / (deep === w ? d : w);
		return set(f, x, z, base + along + (side > 0 ? Math.PI : 0));
	}
	const pole = zone === 'top' ? NORTH : SOUTH;
	const [from, to] = f.within ?? [0, TURNS];
	const i = from + rand() * (to - from);
	const r = ringAt(layout, pole, i) + 0.55 + hop + deep / 2;
	const a = (i / TURNS) * Math.PI * 2;
	const [x, z] = aroundPole(pole, i, r);
	return set(f, x, z, base + (pole < 0 ? a + Math.PI : -a));
}

/** The ways from the doors of a site to the points of the path beside it, or null if no door has one. */
function linked(site: Site, f: Feature, laid: Laid): Layout['links'] | null {
	const { points } = trailOf(laid);
	const links: Layout['links'] = [];
	const steep = f.near[0] === 'between' ? ASIDE : STEEP;
	for (const door of f.doors ?? []) {
		const [x, z] = put(site, ...site.points![door]);
		const from = { x, z };
		const back = behind(f, site.points![door]);
		const names = chart(site.at[1])
			? [site.at[1] < 0 ? 'top' : 'low']
			: [offSide(laid.layout, from) < 0 ? 'n' : 's'];
		const near = Array.from({ length: TURNS }, (_, i) => names[0] + i)
			.map((name) => {
				const to = { x: points[name][0], z: points[name][1] };
				return { name, to, long: far(from, to) };
			})
			.filter(({ long, to }) => long < LONG && open(from, to, site, laid.sites, back, steep))
			.sort((a, b) => a.long - b.long)
			.slice(0, 2);
		// Nobody could get to the back otherwise
		if (back && !near.length) return null;
		for (const { name } of near) links.push([door, name]);
	}
	return links.length || !f.doors ? links : null;
}
/** On which side of the middle path a place is. */
function offSide(layout: Layout, p: Flat) {
	return p.z - beside(layout, p.x / STEP)[1];
}
/** Whether a door is at the back of a floor that has a front and a back. */
function behind({ deck, base }: Feature, [, z]: [number, number]) {
	return !!deck && !base && z < deck[1] - deck[3] / 2;
}
/** Whether the straight way between two places crosses no other site, and leaves its own through the front, or the back. */
function open(
	from: Flat,
	to: Flat,
	own: Site,
	sites: Record<string, Site>,
	back: boolean,
	steep: number
) {
	const [dx, dz] = towards(from, to);
	const long = Math.hypot(dx, dz);
	const front = (own.turn ?? 0) - (own.base ?? 0) + (back ? Math.PI : 0);
	if ((dx * Math.sin(front) + dz * Math.cos(front)) / long < steep) return false;
	const beyond = outside(own, from) > 0.35;
	for (let k = 0; k <= 1; k += 0.05) {
		const p = { x: from.x + dx * k, z: from.z + dz * k };
		// Not back over its own floor either
		if (beyond && outside(own, p) < 0.35) return false;
		for (const other of Object.values(sites))
			if (other !== own && outside(whole(other), p) < 0.45) return false;
	}
	return true;
}

/** Whether places are off all paths. The same as `offPath`, but fast enough to try many. */
function offPaths(laid: Laid) {
	const steps = [...paths(laid)].flatMap(({ line, wide }) =>
		line.map((p) => ({ at: out(p), near: Math.cos((wide / 2 + 0.12) / R) }))
	);
	const v = new Vector3();
	return (p: Flat) => {
		out(p, v);
		return steps.every(({ at, near }) => at.dot(v) < near);
	};
}

/** Lays out a planet with all of `features`, or returns null if this seed leads nowhere. */
export function plan(features: Record<string, Feature>, style: Style, seed: number): Layout | null {
	const rand = seeded(seed);
	const layout = bent(style, rand);
	const land = { seed, craters: 0 };
	const bare: Laid = { layout: { ...layout }, sites: {}, land };
	const free = offPaths(bare);
	const sites: Record<string, Site> = {};
	const place = (id: string, site: Site) => {
		sites[id] = site;
		layout.sites[id] = { at: site.at, turn: site.turn ?? 0 };
	};
	const spin = round(rand() * Math.PI * 2);
	const [c, s] = [Math.cos(spin), Math.sin(spin)];
	for (const [id, f] of Object.entries(features)) {
		if (f.near[0] === 'middle of the top') place(id, { ...f, at: [0, NORTH], turn: 0 });
		// What is there belongs together, so it turns together
		if (f.near[0] === 'middle of the bottom')
			place(
				id,
				id === 'spring'
					? { ...f, at: [round(0.8 * c), round(SOUTH - 0.8 * s)], turn: round(spin + Math.PI) }
					: { ...f, at: [0, SOUTH], turn: spin }
			);
	}
	const size = (f: Feature) => {
		const [, , w, d] = ground(f);
		return w * d + (f.within ? 100 : 0) + (f.near.length < 2 ? 12 : 0);
	};
	const rest = Object.entries(features)
		.filter(([id]) => !sites[id])
		.sort((a, b) => size(b[1]) - size(a[1]));
	for (const [id, f] of rest) {
		let best: Site | null = null;
		let least = Infinity;
		for (let tries = 0; tries < 400; tries++) {
			const site = guess(f, layout, rand);
			const spots = [...over(site, 0.8)];
			const band = !chart(site.at[1]);
			const high = Math.max(...spots.map((p) => (band ? Math.abs(p.z) : 0)));
			if (high > FAR) continue;
			if (!band && spots.some((p) => far(p, { x: 0, z: chart(p.z) * 100 }) > CAP + 0.7)) continue;
			const score = high + rand() * 2.5;
			if (score > least) continue;
			if (!spots.every(free)) continue;
			if (!roomy(site, Object.values(sites))) continue;
			[best, least] = [site, score];
		}
		if (!best) return null;
		place(id, best);
	}
	const laid = { layout, sites, land };
	const links: Layout['links'] = [];
	for (const [id, f] of Object.entries(features)) {
		if (id === 'pad') continue;
		const own = id === 'pond' ? shore(sites[id], laid) : linked(sites[id], f, laid);
		if (!own) return null;
		links.push(...own);
	}
	return { ...layout, links };
}
/** The pond is inside the way around the bottom, so every way out of it is fine. */
function shore(site: Site, laid: Laid): Layout['links'] {
	const { points } = trailOf(laid);
	const [x, z] = put(site, ...site.points!.river);
	const long = (i: number) => far({ x, z }, { x: points[`low${i}`][0], z: points[`low${i}`][1] });
	return Array.from({ length: TURNS }, (_, i) => i)
		.sort((a, b) => long(a) - long(b))
		.slice(0, 2)
		.map((i) => ['river', `low${i}`]);
}
