import { BufferAttribute, Color, IcosahedronGeometry, Vector3 } from 'three';
import { far, home, R, towards, type Flat } from './globe';
import { ink, seeded, type Batch } from './kit';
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
import { anywhere, clear, offPath, paths, type Laid } from './sites';

/** A flat strip along a line on the flat maps, `y` above the ground. */
function strip(b: Batch, line: Flat[], wide: number, y: number, color: string) {
	const sides = line.map((p, i) => {
		const [ax, az] = i ? towards(p, line[i - 1]).map((d) => -d) : towards(p, line[i + 1]);
		const [bx, bz] = i < line.length - 1 ? towards(p, line[i + 1]) : [ax, az];
		const [dx, dz] = [ax + bx, az + bz];
		const long = Math.hypot(dx, dz) || 1;
		return [(-dz / long) * (wide / 2), (dx / long) * (wide / 2)];
	});
	for (let i = 0; i < line.length - 1; i++) {
		const p = line[i];
		const [dx, dz] = towards(p, line[i + 1]);
		const q = { x: p.x + dx, z: p.z + dz };
		const [[ax, az], [bx, bz]] = [sides[i], sides[i + 1]];
		b.quad(
			[p.x + ax, y, p.z + az],
			[q.x + bx, y, q.z + bz],
			[q.x - bx, y, q.z - bz],
			[p.x - ax, y, p.z - az],
			color
		);
	}
}

type Tree = 'palm' | 'round' | 'banana' | 'treeFern' | 'flame' | 'bamboo' | 'tiers';
/** How the trees of a planet stand together. */
export interface Woods {
	/** The kinds that grow in each grove, how wide a grove is from its middle, and how many trees there are in all. */
	groves: Tree[][];
	wide: number;
	trees: number;
}

/**
 * Whatever grows on a planet: paths where monkeys walk, and plants, stones and tufts wherever nothing else stands,
 * all the way round.
 */
export function wild(b: Batch, glow: Batch, planet: Laid, seed: number, woods: Woods) {
	const rand = seeded(seed);
	for (const { line, wide } of paths(planet)) {
		strip(b, line, wide + 0.24, 0.022, ink.earth);
		strip(b, line, wide, 0.034, ink.sand);
	}
	const free = freeOn(planet);
	const placed: Flat[] = [];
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
		if (!free(p, 0.6) || !clear([planet.sites.tree], p, 1.6)) continue;
		if (placed.some((q) => far(p, q) < (near < 0 ? 2 : 1.35))) continue;
		const mix = groves[near < 0 ? placed.length % groves.length : near];
		kinds[mix[placed.length % mix.length]](p.x, p.z);
		placed.push(p);
	}
	for (let i = 0, n = 0; i < 900 && n < 42; i++) {
		const p = anywhere(rand);
		if (!free(p, 0.35) || placed.some((q) => far(p, q) < 0.8)) continue;
		const { x, z } = p;
		if (n % 4 === 3) mushrooms(glow, b, x, z);
		else if (n % 4 === 1) bush(b, x, z, 0.6 + rand() * 0.3, rand);
		else if (n % 8 === 2) flowers(b, x, z, 0.9 + rand() * 0.4, rand);
		else if (n % 8 === 4) bigLeaf(b, x, z, 0.55 + rand() * 0.25, rand);
		else if (n % 8 === 0) b.ball(0.18 + rand() * 0.2, ink.stone, x, 0.04, z, 0, ink.stoneDark);
		else fern(b, x, z, 0.7 + rand() * 0.4, rand);
		placed.push(p);
		n++;
	}
	for (let i = 0; i < 420; i++) {
		const p = anywhere(rand);
		if (!free(p, 0.3)) continue;
		b.cyl(0, 0.035, 0.12 + rand() * 0.16, i % 3 ? ink.grassDark : ink.grassLight, p.x, 0, p.z, 3, [
			rand() * 0.5 - 0.25,
			0,
			rand() * 0.5 - 0.25
		]);
	}
}

/** Round ground with a few flat colours. `tints` go from the bottom of a crater to the brightest patches. */
export function globe(
	r: number,
	detail: number,
	seed: number,
	tints: string[],
	craters: number,
	free: (p: Flat, room: number) => boolean = () => true
) {
	const g = new IcosahedronGeometry(r, detail);
	const { position } = g.attributes;
	const colors = new Float32Array(position.count * 3);
	const rand = seeded(seed);
	const holes: { at: Vector3; wide: number }[] = [];
	for (let tries = 0; tries < 600 && holes.length < craters; tries++) {
		const way = new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
		const wide = 0.1 + rand() * 0.14;
		if (!free(home(way), wide * R * 0.9)) continue;
		if (holes.some((h) => h.at.angleTo(way) < h.wide + wide)) continue;
		holes.push({ at: way, wide });
	}
	const c = new Color();
	const v = new Vector3();
	const mid = new Vector3();
	for (let i = 0; i < position.count; i += 3) {
		mid.set(0, 0, 0);
		for (let k = 0; k < 3; k++) {
			v.fromBufferAttribute(position, i + k);
			const way = v.clone().normalize();
			let dip = 0;
			for (const h of holes) {
				const a = way.angleTo(h.at) / h.wide;
				if (a < 1) dip = Math.max(dip, (1 - a * a) * h.wide * 0.3);
				else if (a < 1.3 && !dip) dip = -0.012;
			}
			v.multiplyScalar(1 - dip);
			position.setXYZ(i + k, v.x, v.y, v.z);
			mid.add(way);
		}
		mid.normalize();
		const inHole = holes.some((h) => mid.angleTo(h.at) < h.wide * 0.85);
		const n =
			Math.sin(mid.x * 5 + seed) +
			Math.sin(mid.y * 6 + mid.z * 4) +
			Math.sin(mid.z * 7 - mid.x * 3);
		c.set(inHole ? tints[0] : n > 0.9 ? tints[2] : tints[1]).multiplyScalar(0.92 + rand() * 0.16);
		for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
	}
	g.setAttribute('color', new BufferAttribute(colors, 3));
	g.computeVertexNormals();
	return g;
}

/** Whether nothing stands and nobody walks around here on a planet. */
export const freeOn = (planet: Laid) => (p: Flat, room: number) =>
	offPath(planet, p) > room && clear(Object.values(planet.sites), p, room);
