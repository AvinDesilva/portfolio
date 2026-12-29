import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Vector3 } from 'three';
import { far, lap, type Flat } from './globe';
import { ink, LIT, seeded, type Batch } from './kit';
import {
	bamboo,
	banana,
	bigLeaf,
	bush,
	canopy,
	fern,
	flameTree,
	flowers,
	mushrooms,
	palm,
	treeFern
} from './plants';
import { landAt } from './relief';
import { anywhere, clear, offPath, STEP, TURNS, type Laid } from './sites';

type Tree = 'palm' | 'round' | 'banana' | 'treeFern' | 'flame' | 'bamboo' | 'tiers';
/** How the trees of a planet stand together. */
export interface Woods {
	/** The kinds that grow in each grove, how wide a grove is from its middle, and how many trees there are in all. */
	groves: Tree[][];
	wide: number;
	trees: number;
}

/**
 * Whatever grows on a planet: plants, stones and tufts wherever nothing else stands,
 * all the way round.
 */
export function wild(b: Batch, glow: Batch, planet: Laid, seed: number, woods: Woods) {
	const rand = seeded(seed);
	const free = freeOn(planet);
	const sites = Object.values(planet.sites);
	const placed: Flat[] = [];
	/** Lets something stand on the hill or in the crater that is there, a little way into the ground. */
	const rooted = (p: Flat, make: () => void) => {
		const y = landAt(planet, p) - 0.03;
		b.at(0, y, 0, 0, () => glow.at(0, y, 0, 0, make));
	};
	const { groves, wide, trees } = woods;
	const kinds = {
		palm: (x: number, z: number) => palm(b, x, z, 1.7 + rand() * 0.9, rand),
		round: (x: number, z: number) => canopy(b, x, z, 0.65, rand, 0, 'round'),
		banana: (x: number, z: number) => banana(b, x, z, 0.9, rand),
		treeFern: (x: number, z: number) => treeFern(b, x, z, 0.9 + rand() * 0.4, rand),
		flame: (x: number, z: number) => flameTree(b, x, z, 0.62, rand),
		bamboo: (x: number, z: number) => bamboo(b, x, z, 1.7 + rand() * 0.4, rand),
		tiers: (x: number, z: number) => canopy(b, x, z, 0.65, rand, 0, 'tiers')
	};
	// Each grove has a middle and kinds of its own, far from the others. The rest stands alone.
	const middles: Flat[] = [];
	for (let tries = 0; tries < 600 && middles.length < groves.length; tries++) {
		const p = anywhere(rand);
		if (free(p, 0.7) && middles.every((q) => far(p, q) > 6 - tries / 150)) middles.push(p);
	}
	for (let tries = 0; tries < 2500 && placed.length < trees; tries++) {
		const p = anywhere(rand);
		const near = middles.findIndex((q) => far(p, q) < wide);
		if (near < 0 && placed.length % 4) continue;
		if (!free(p, 0.3) || !clear([planet.sites.tree], p, 1.6)) continue;
		if (placed.some((q) => far(p, q) < (near < 0 ? 2 : 1.35))) continue;
		const mix = groves[near < 0 ? placed.length % groves.length : near];
		rooted(p, () => kinds[mix[placed.length % mix.length]](p.x, p.z));
		placed.push(p);
	}
	for (let i = 0, n = 0; i < 1400 && n < 48; i++) {
		const p = anywhere(rand);
		if (!free(p, 0.1) || !clear(sites, p, 0.35) || placed.some((q) => far(p, q) < 0.8)) continue;
		const { x, z } = p;
		const grow = () => {
			if (n % 4 === 3) mushrooms(glow, b, x, z);
			else if (n % 4 === 1) bush(b, x, z, 0.6 + rand() * 0.3, rand);
			else if (n % 8 === 2) flowers(b, x, z, 0.9 + rand() * 0.4, rand);
			else if (n % 8 === 4) bigLeaf(b, x, z, 0.55 + rand() * 0.25, rand);
			else if (n % 8 === 0) b.ball(0.18 + rand() * 0.2, ink.stone, x, 0.04, z, 0, ink.stoneDark);
			else fern(b, x, z, 0.7 + rand() * 0.4, rand);
		};
		rooted(p, grow);
		placed.push(p);
		n++;
	}
	// Flowers and pebbles that nobody trips over, most of all where they walk, so that no bare ways show
	for (let i = 0, n = 0; i < 1400 && n < 48; i++) {
		const p = anywhere(rand);
		if (!clear(sites, p, 0.3) || (offPath(planet, p) > 0.1 && i % 3)) continue;
		if (placed.some((q) => far(p, q) < 0.7)) continue;
		const { x, z } = p;
		rooted(p, () => {
			if (n % 3 === 0) return flowers(b, x, z, 0.5 + rand() * 0.1, rand);
			for (let k = 0; k < 3; k++) {
				const [dx, dz] = [rand() * 0.6 - 0.3, rand() * 0.6 - 0.3];
				b.ball(0.06 + rand() * 0.07, ink.stone, x + dx, 0.03, z + dz, 0, ink.stoneDark);
			}
		});
		placed.push(p);
		n++;
	}
	// A paper lantern floats just above every place that `looks.ts` lets the light of a lamp come from
	const lamps: [x: number, y: number, z: number][] = [
		[0, 3, -100],
		[0, 3, 100]
	];
	for (let i = 0; i < TURNS; i++) lamps.push([lap(i * STEP), 2.6, i % 2 ? 2.9 : -2.9]);
	// Except where rockets and the pelican come down, which have lights of their own
	const down = [planet.sites.pad, planet.sites.pier].filter(Boolean);
	for (const [x, y, z] of lamps) {
		if (!clear(down, { x, z }, 0.4)) continue;
		glow.ball(0.17, LIT, x, y + 0.5, z, 1);
		for (const s of [-1, 1]) b.cyl(0.08, 0.08, 0.05, ink.woodDark, x, y + s * 0.17 + 0.475, z, 6);
	}
	// Grass everywhere
	for (let i = 0; i < 640; i++) {
		const p = anywhere(rand);
		if (!clear(sites, p, 0.3)) continue;
		const [high, a, c] = [0.12 + rand() * 0.16, rand() * 0.5 - 0.25, rand() * 0.5 - 0.25];
		const color = i % 3 ? ink.grassDark : ink.grassLight;
		rooted(p, () => b.cyl(0, 0.035, high + 0.03, color, p.x, 0, p.z, 3, [a, 0, c]));
	}
}

/**
 * Round ground with a few flat colours, displaced by `high`: how far it is up at a place, and how deep in a crater.
 * `tints` go from the bottom of a crater to the brightest patches.
 */
export function globe(
	r: number,
	detail: number,
	seed: number,
	tints: string[],
	relief: (way: Vector3) => { land: number; dip: number }
) {
	const g: BufferGeometry = new IcosahedronGeometry(r, detail);
	const { position } = g.attributes;
	const colors = new Float32Array(position.count * 3);
	const rand = seeded(seed);
	const c = new Color();
	const v = new Vector3();
	const mid = new Vector3();
	// Corners that faces share are worked out once
	const known = new Map<string, { land: number; dip: number }>();
	for (let i = 0; i < position.count; i += 3) {
		mid.set(0, 0, 0);
		let [dip, land] = [0, 0];
		for (let k = 0; k < 3; k++) {
			v.fromBufferAttribute(position, i + k).normalize();
			const key = v
				.toArray()
				.map((n) => Math.round(n * 1e4))
				.join();
			let here = known.get(key);
			if (!here) known.set(key, (here = relief(v)));
			mid.add(v);
			dip += here.dip / 3;
			land += here.land / 3;
			v.multiplyScalar(r + here.land);
			position.setXYZ(i + k, v.x, v.y, v.z);
		}
		mid.normalize();
		const n =
			Math.sin(mid.x * 5 + seed) +
			Math.sin(mid.y * 6 + mid.z * 4) +
			Math.sin(mid.z * 7 - mid.x * 3);
		// Darker down in the hollows and lighter up on the hills, in flat steps, so that each facet shows
		const lift = Math.min(1.35, Math.max(0.65, 0.86 + Math.round((land / r) * 55) * 0.15));
		c.set(dip > 0.012 ? tints[0] : n > 0.9 ? tints[2] : tints[1]).multiplyScalar(
			(dip > 0.012 ? 1 : lift) * (0.86 + rand() * 0.28)
		);
		for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
	}
	g.setAttribute('color', new BufferAttribute(colors, 3));
	g.deleteAttribute('uv');
	g.computeVertexNormals();
	return g;
}

/** Whether nothing stands and nobody walks around here on a planet. */
export const freeOn = (planet: Laid) => (p: Flat, room: number) =>
	offPath(planet, p) > room && clear(Object.values(planet.sites), p, room);
