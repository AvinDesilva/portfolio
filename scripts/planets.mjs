/**
 * Lays out the planets: where their paths bend, and where everything on them stands. Run with `npm run planets` after a
 * change to `features.ts`, or with a planet and a number for another layout: `npm run planets -- library 12`.
 * It takes the first number from there on that leaves room for everything, and writes the layouts to `layouts.json`.
 * Run `npm run trial` afterwards, because only that knows what stands on each site.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { format, resolveConfig } from 'prettier';
import { createServer } from 'vite';
import { CLEAR, nearest, solids } from './solid.mjs';

const FILE = 'src/town/islands/layouts.json';
/** How the planets differ. A new planet needs a line here. */
const STYLES = {
	// Two wide swings, and a small way around the top. Nobody sees these ways, but everything stands beside them
	workshop: {
		waves: 2,
		swing: 1.7,
		gaps: [
			[4, 2.1],
			[8, 2.1]
		],
		top: [3.1, 0.9],
		low: [3.2, 1.6],
		up: [
			[11, 0],
			[3, -1],
			[7, 1],
			[5, 0]
		],
		down: [
			[1, 1],
			[8, -1]
		]
	},
	// Shorter bends
	library: {
		waves: 3,
		swing: 1.2,
		gaps: [[8, 2.1]],
		top: [3.1, 0.6],
		low: [3.2, 0.4],
		up: [
			[10, 1],
			[4, 0],
			[7, -1]
		],
		down: [
			[0, -1],
			[6, 1]
		]
	}
};
const MOST = 4000;

/** Takes away the ways from doors that lead too close to furniture, which only shows once everything is built. */
async function prune(layouts) {
	const { islands } = await vite.ssrLoadModule('/src/town/islands/index.ts');
	const { Batch } = await vite.ssrLoadModule('/src/town/kit.ts');
	const { Troop } = await vite.ssrLoadModule('/src/town/crowd.ts');
	const { towards } = await vite.ssrLoadModule('/src/town/globe.ts');
	const { landAt } = await vite.ssrLoadModule('/src/town/relief.ts');
	const { plans } = await vite.ssrLoadModule('/src/town/islands/plan.ts');
	for (const { id, at, land, furnish, trail } of islands) {
		const parts = { land: new Batch(), room: new Batch(), glow: new Batch(), water: new Batch() };
		land(parts);
		furnish(parts, new Troop(at));
		const hills = (x, z) => landAt(plans[id], { x, z });
		const solid = [...solids(parts.room, hills), ...solids(parts.land, hills)];
		const fine = ([door, to]) => {
			const [[x, z], end] = [trail.points[door], trail.points[to]];
			const [dx, dz] = towards({ x, z }, { x: end[0], z: end[1] });
			const n = Math.ceil(Math.hypot(dx, dz) / 0.1);
			for (let i = 0; i <= n; i++)
				if (nearest(x + (dx * i) / n, z + (dz * i) / n, solid) < CLEAR.gap) return false;
			return true;
		};
		const { links } = layouts[id];
		layouts[id].links = links.filter(fine);
		console.log(
			`${id}: ${links.length - layouts[id].links.length} ways were too close to something`
		);
	}
}

/** Finds out how far those who walk around have to be ahead, to stay away from those who come with the rocket. */
async function space(layouts) {
	const { travellers } = await vite.ssrLoadModule('/src/town/walkers.ts');
	const { Troop } = await vite.ssrLoadModule('/src/town/crowd.ts');
	const { far } = await vite.ssrLoadModule('/src/town/globe.ts');
	const most = { workshop: 0, library: 0 };
	for (let ahead = 0; ahead < 60; ahead += 2) {
		const walk = travellers(new Troop(), { workshop: ahead, library: ahead });
		const least = { workshop: Infinity, library: Infinity };
		for (let t = 0; t < 360; t += 0.5) {
			const all = walk.foresee(t);
			for (const [i, a] of all.slice(0, 4).entries())
				for (const b of all.slice(4)) {
					const id = i < 2 ? 'workshop' : 'library';
					if (b.y === undefined) least[id] = Math.min(least[id], far(a, b));
				}
		}
		for (const id in least)
			if (least[id] > most[id]) [most[id], layouts[id].ahead] = [least[id], ahead];
	}
	for (const id in most) console.log(`${id}: walkers stay ${most[id].toFixed(1)} apart`);
}
const write = async (layouts) =>
	writeFile(
		FILE,
		await format(JSON.stringify(layouts), { ...(await resolveConfig(FILE)), parser: 'json' })
	);

const vite = await createServer({
	server: { middlewareMode: true, hmr: false, ws: false, watch: null },
	appType: 'custom',
	logLevel: 'error'
});
try {
	const { plan } = await vite.ssrLoadModule('/src/town/planner.ts');
	const { features } = await vite.ssrLoadModule('/src/town/islands/features.ts');
	const layouts = JSON.parse(await readFile(FILE, 'utf8'));
	const [only, from] = process.argv.slice(2);
	if (only && !STYLES[only]) throw new Error(`There is no planet called ${only}`);
	for (const id of only ? [only] : Object.keys(STYLES)) {
		const first = Number(from ?? layouts[id]?.seed ?? 1);
		let seed = first;
		let layout = null;
		while (!(layout = plan(features[id], STYLES[id], seed)) && seed < first + MOST) seed++;
		if (!layout) throw new Error(`No room for everything on the ${id}. Take something away`);
		layouts[id] = { seed, ...layout };
		console.log(`${id}: number ${seed}`);
	}
	await write(layouts);
	await prune(layouts);
	await space(layouts);
	await write(layouts);
} finally {
	await vite.close();
}
