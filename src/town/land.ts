import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Vector3 } from 'three';
import { smooth } from './ease';
import { far, out, R, towards, type Flat } from './globe';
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
import { landAt, reliefOf } from './relief';
import { anywhere, clear, offPath, paths, type Laid } from './sites';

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
		if (!free(p, 0.6) || !clear([planet.sites.tree], p, 1.6)) continue;
		if (placed.some((q) => far(p, q) < (near < 0 ? 2 : 1.35))) continue;
		const mix = groves[near < 0 ? placed.length % groves.length : near];
		rooted(p, () => kinds[mix[placed.length % mix.length]](p.x, p.z));
		placed.push(p);
	}
	for (let i = 0, n = 0; i < 900 && n < 42; i++) {
		const p = anywhere(rand);
		if (!free(p, 0.35) || placed.some((q) => far(p, q) < 0.8)) continue;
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
	for (let i = 0; i < 420; i++) {
		const p = anywhere(rand);
		if (!free(p, 0.3)) continue;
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
		// Darker down in the hollows, and lighter up on the hills
		const lift = Math.min(1.22, Math.max(0.72, 0.92 + (land / r) * 5));
		c.set(dip > 0.012 ? tints[0] : n > 0.9 ? tints[2] : tints[1]).multiplyScalar(
			(dip > 0.012 ? 1 : lift) * (0.94 + rand() * 0.12)
		);
		for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
	}
	g.setAttribute('color', new BufferAttribute(colors, 3));
	g.setAttribute('stony', new BufferAttribute(new Float32Array(position.count), 1));
	g.deleteAttribute('uv');
	g.computeVertexNormals();
	return g;
}

/** How far apart the corners of a path are. */
const FINE = 0.24;
/** How far the banks of a path reach beyond its edges. */
const BESIDE = 0.4;

/** All paths of a planet and their banks, displaced by its height map and round already. */
export function trodden(planet: Laid) {
	const relief = reliefOf(planet);
	const at: number[] = [];
	const colors: number[] = [];
	const [sand, earth] = [new Color(ink.sand), new Color(ink.earth)];
	const tint = new Color();
	for (const { line, wide } of paths(planet)) {
		const sides = line.map((p, i) => {
			const [ax, az] = i ? towards(p, line[i - 1]).map((d) => -d) : towards(p, line[i + 1]);
			const [bx, bz] = i < line.length - 1 ? towards(p, line[i + 1]) : [ax, az];
			const [dx, dz] = [ax + bx, az + bz];
			const long = Math.hypot(dx, dz) || 1;
			return [-dz / long, dx / long];
		});
		const across = Math.ceil((wide + 2 * BESIDE) / FINE);
		const row = (p: Flat, [sx, sz]: number[]) =>
			Array.from({ length: across + 1 }, (_, k) => {
				const off = (k / across - 0.5) * (wide + 2 * BESIDE);
				const way = out({ x: p.x + sx * off, z: p.z + sz * off });
				const { edge, path } = relief(way);
				return { edge, way: way.multiplyScalar(R + path) };
			});
		let last = row(line[0], sides[0]);
		for (let i = 0; i < line.length - 1; i++) {
			const p = line[i];
			const [dx, dz] = towards(p, line[i + 1]);
			const [from, to] = [sides[i], sides[i + 1]];
			const n = Math.max(1, Math.round(Math.hypot(dx, dz) / FINE));
			for (let k = 1; k <= n; k++) {
				const u = k / n;
				const next = row(
					{ x: p.x + dx * u, z: p.z + dz * u },
					from.map((v, j) => v + (to[j] - v) * u)
				);
				for (let j = 0; j < across; j++) {
					const [a, b, c, d] = [last[j + 1], next[j + 1], next[j], last[j]];
					const edge = (a.edge + b.edge + c.edge + d.edge) / 4;
					if (edge > BESIDE) continue;
					for (const q of [a, b, c, a, c, d]) {
						at.push(q.way.x, q.way.y, q.way.z);
						// The sand runs out into the earth of the bank
						tint.lerpColors(sand, earth, smooth((q.edge + 0.25) / 0.45) * 0.7);
						colors.push(tint.r, tint.g, tint.b);
					}
				}
				last = next;
			}
		}
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
	g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
	g.setAttribute('stony', new BufferAttribute(new Float32Array(at.length / 3).fill(1), 1));
	g.computeVertexNormals();
	return g;
}

/** Whether nothing stands and nobody walks around here on a planet. */
export const freeOn = (planet: Laid) => (p: Flat, room: number) =>
	offPath(planet, p) > room && clear(Object.values(planet.sites), p, room);
