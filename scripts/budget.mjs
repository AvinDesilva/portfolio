/**
 * Weighs every planet and animal, and fails when one is too heavy for a phone. Run with `npm run budget`.
 * It builds the shapes without a browser, so it takes about a second.
 */
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

const LIMITS = {
	/** Three-cornered faces of one planet without its animals. */
	island: 145_000,
	/** Animals that live on one planet, and the shapes they are all made of. */
	animals: 16,
	shapes: 750,
	/** Shapes of one animal and what it carries. */
	animal: 65,
	/** Faces of the saucer in the hero, with its pilot. */
	hero: 12_000,
	/** Faces of everything together, all animals included. */
	everything: 600_000
};

const vite = await createServer({
	server: { middlewareMode: true, hmr: false, watch: null },
	appType: 'custom',
	logLevel: 'error'
});
const load = (file) => vite.ssrLoadModule(`/src/town/${file}.ts`);
const problems = [];
const check = (what, is, most) => {
	if (is > most)
		problems.push(`${what}: ${is.toLocaleString('en')} is over ${most.toLocaleString('en')}`);
};

try {
	const { islands } = await load('islands/index');
	const { Batch } = await load('kit');
	const { Crowd, Troop } = await load('crowd');
	const { travellers } = await load('walkers');
	const { pelican } = await load('pelican');
	const { shuttle } = await load('shuttle');
	const { pilot } = await load('pilot');
	const { createHost } = await load('host');
	const { createLooks } = await load('looks');
	const { planets } = await load('space');
	const { MeshBasicMaterial, Quaternion, Vector3 } = await vite.ssrLoadModule('three');
	const page = await readFile('index.html', 'utf8');

	const crowd = new Crowd();
	const rows = [];
	let faces = 0;
	const weigh = (name, troop, triangles) => {
		const shapes = troop.hung.length;
		rows.push({ name, faces: Math.round(triangles), animals: troop.animals.length, shapes });
		for (const [i, animal] of troop.animals.entries()) {
			let own = 0;
			for (const [, { on }] of troop.hung)
				for (let o = on; o; o = o.parent) if (o === animal.root) own++;
			check(`${name}, animal ${i + 1}, shapes`, own, LIMITS.animal);
		}
		faces += triangles;
	};

	for (const island of islands) {
		const parts = {
			land: new Batch(),
			room: new Batch(),
			glow: new Batch(),
			water: new Batch()
		};
		const crew = crowd.add(new Troop(island.at));
		island.land(parts);
		island.furnish(parts, crew);
		parts.land.fine();
		parts.room.fine();
		const triangles = Object.values(parts).reduce((sum, part) => sum + part.triangles, 0);
		weigh(island.name, crew, triangles);
		check(`${island.name}, faces`, triangles, LIMITS.island);
		check(`${island.name}, animals`, crew.animals.length, LIMITS.animals);
		check(`${island.name}, shapes of its animals`, crew.hung.length, LIMITS.shapes);
		for (const id of [island.id, ...Object.keys(island.benches)])
			if (!page.includes(`id="${id}"`)) problems.push(`index.html has nothing with id="${id}"`);
	}
	const roamers = crowd.add(new Troop());
	travellers(roamers);
	pelican(roamers, new Vector3());
	pilot(roamers);
	const plain = new MeshBasicMaterial();
	const { ship } = shuttle(roamers, plain, { at: new Vector3(), turn: new Quaternion() });
	const balls = [planets(plain), ...ship.children];
	const round = balls.reduce(
		(sum, { geometry }) => sum + geometry.attributes.position.count / 3,
		0
	);
	weigh('Between the planets, and their ground', roamers, round);

	// The saucer of the hero is drawn by itself, with a crowd of its own
	const host = createHost(createLooks());
	let hosts = 0;
	host.scene.traverse(({ geometry, count = 1 }) => {
		if (geometry) hosts += (count * (geometry.index ?? geometry.attributes.position).count) / 3;
	});
	check('The saucer of the hero, faces', hosts, LIMITS.hero);
	console.log(`The saucer of the hero: ${Math.round(hosts).toLocaleString('en')} faces`);

	for (const mesh of crowd.build(new MeshBasicMaterial()).children) {
		const { index, attributes } = mesh.geometry;
		faces += (mesh.count * (index ?? attributes.position).count) / 3;
	}
	check('Everything, faces', faces, LIMITS.everything);
	console.table(rows);
	console.log(`Everything together: ${Math.round(faces).toLocaleString('en')} faces`);
} finally {
	await vite.close();
}

if (problems.length) {
	console.error(`Too heavy, or not finished:\n- ${problems.join('\n- ')}`);
	process.exit(1);
}
console.log('Within the budget.');
