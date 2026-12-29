/**
 * Tries out what the monkeys do, without drawing it, and fails when something can't work. Run with `npm run trial`.
 * Every monkey tries every spot, every way is checked for furniture, and then the planets live for two hours.
 * It takes about twenty seconds.
 */
import { createServer } from 'vite';

/** Closest that the middle of a walking monkey may get to anything solid between these heights. Its body is 0.28 wide on each side. */
const CLEAR = { gap: 0.3, low: 0.33, high: 0.95 };
/** Closest that it may get to water, so its feet stay dry. */
const DRY = 0.25;
/** Furthest that a hand or the head may move in one picture while a monkey settles in, at 60 a second. */
const JUMP = 0.12;
const SETTLE = 1;
/** Seconds of life to play, and how many of them are watched picture by picture, at 30 a second. */
const LIFE = 7200;
const WATCHED = 300;
/** Furthest that a head may get from one picture to the next, and longest that a monkey may be bored, in seconds. */
const LEAP = 0.14;
const BORED = 420;
/** Fastest that a head may turn, for each second. */
const TURNS = 12;
/** The same for a hand on the way. */
const SWING = 12;
/** How thick an arm is, and how much of the time the arms of someone who walks may touch something. */
const ARM = 0.045;
const BRUSH = 0.02;
/** Furthest apart that two may stand to talk, how fast a hand may move meanwhile, and longest without any talk. */
const TALK = { apart: 2.6, hand: 9, quiet: 420 };
/** Furthest apart that two hands may be while something changes hands. */
const GIVE = 0.4;
/** Fewest that go from each island to the other one meanwhile, and longest that a borrowed book may be away. */
const VISITS = 20;
const AWAY = 2400;
/** From which difference in height on one is above another's head, or at least above its body. */
const OVER = { head: 1.7, body: 0.55 };
/** Closest that the middle of a tail may get to anything solid, and to the middle of its own head. */
const TAIL = { gap: 0.055, head: 0.42 };
/** Seconds of the pelican's visit that are watched, at 15 a second. */
const VISIT = [5, 19];

const vite = await createServer({
	server: { middlewareMode: true, hmr: false, ws: false, watch: null },
	appType: 'custom',
	logLevel: 'error'
});
const load = (file) => vite.ssrLoadModule(`/src/town/${file}.ts`);
const problems = [];
/** `ways`, `spots`, `pelican` or `life` tries only that part. */
const only = process.argv[2];
const part = (name) => !only || only === name;
const check = (fine, problem) => fine || problems.push(problem);

/** Distance on the ground from a point to a triangle, given as nine numbers. */
function toTriangle(x, z, [ax, , az, bx, , bz, cx, , cz]) {
	const sides = [
		[ax, az, bx, bz],
		[bx, bz, cx, cz],
		[cx, cz, ax, az]
	];
	const turns = sides.map(([x1, z1, x2, z2]) => (x2 - x1) * (z - z1) - (z2 - z1) * (x - x1));
	if (turns.every((t) => t > 0) || turns.every((t) => t < 0)) return 0;
	return Math.min(
		...sides.map(([x1, z1, x2, z2]) => {
			const [dx, dz] = [x2 - x1, z2 - z1];
			const long = dx * dx + dz * dz;
			const k = long ? Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / long)) : 0;
			return Math.hypot(x - x1 - dx * k, z - z1 - dz * k);
		})
	);
}

/** Distance on the ground to the nearest of these triangles, if any is near enough to matter. */
function nearest(x, z, list) {
	let best = Infinity;
	for (const t of list)
		if (Math.abs(t[0] - x) < 5 && Math.abs(t[2] - z) < 5)
			best = Math.min(best, toTriangle(x, z, t));
	return best;
}

/** The triangles that `wanted` picks by their corners, colour and how far the wind bends them. */
function triangles({ pos, col, count }, wanted) {
	const list = [];
	for (let i = 0; i < count; i += 3) {
		const t = pos.slice(i * 3, i * 3 + 9);
		const [r, g, b, still] = [0, 1, 2, 3].map((k) => col[i * 4 + k] / 65535);
		if (wanted(t, [r, g, b], still === 1)) list.push(t);
	}
	return list;
}

/** Everything solid at the height of a monkey's body. Leaves, which move in the wind, give way. */
const solids = (batch) =>
	triangles(
		batch,
		(t, _, still) =>
			still && Math.max(t[1], t[4], t[7]) > CLEAR.low && Math.min(t[1], t[4], t[7]) < CLEAR.high
	);

/** Everything that doesn't move in the wind, to see what a tail goes through. */
const firm = (batch, { Box3, Triangle, Vector3 }) =>
	triangles(batch, (_, __, still) => still).map((t) => {
		const corners = [0, 3, 6].map((k) => new Vector3(...t.slice(k, k + 3)));
		return Object.assign(new Triangle(...corners), { box: new Box3().setFromPoints(corners) });
	});

/** Makes everyone as big as they are drawn. */
const grow = ({ animals }) => animals.forEach((one) => one.root.scale.setScalar(one.size));

/** Whether two stances are the same, number by number. */
const like = (a, b) => {
	const flat = (s) => [
		...s.turns.flatMap((q) => q.toArray()),
		...[s.at, s.body, s.clothes].flatMap((v) => v.toArray()),
		...[s.facing, s.tail, s.mouth, s.drowsy]
	];
	const other = flat(b);
	return flat(a).every((n, i) => Math.abs(n - other[i]) < 1e-6);
};

/** Whether `o` hangs on `root`, however many joints are between them. */
const partOf = (o, root) => !!o && (o === root || partOf(o.parent, root));

/**
 * Watches the pelican bring its books. Nothing of it may go through the monkey who takes them, except the parcel
 * between its hands, and its wings and beak may not go through the dock or its lanterns.
 */
async function watchPelican(THREE) {
	const { islands } = await load('islands/index');
	const { landing } = await load('bend');
	const { SOUTH } = await load('globe');
	const { FLOOR } = await load('sites');
	const { Crowd, Troop } = await load('crowd');
	const { Batch } = await load('kit');
	const { pelican } = await load('pelican');
	const { Box3, Matrix4, MeshBasicMaterial, PerspectiveCamera, Vector3 } = THREE;
	const { at, land, furnish } = islands.find(({ id }) => id === 'library');
	const parts = { land: new Batch(), room: new Batch(), glow: new Batch(), water: new Batch() };
	land(parts);
	furnish(parts, new Troop(at));
	const spot = new Vector3(landing.x, FLOOR, landing.z);
	/** It lands on a map of its own, with this place in the middle. */
	const own = new Vector3(at.x, FLOOR, 2 * SOUTH);
	const upright = new Vector3(0, 1, 0);
	const solid = [parts.room, parts.land, parts.glow]
		.flatMap((batch) => firm(batch, THREE))
		.filter(({ box }) => box.distanceToPoint(spot) < 4);

	const crowd = new Crowd();
	const post = crowd.add(new Troop());
	const { act, legs, parcel, skins } = pelican(post, own);
	post.act = act;
	grow(post);
	const [bird, keeper] = post.animals;
	crowd.build(new MeshBasicMaterial());
	/** Points all over a shape. A box has only corners, so it gets some in between. */
	const points = new Map();
	const sizes = new Map();
	for (const { part, mesh } of crowd.drawn) {
		const { position } = mesh.geometry.attributes;
		const list = [];
		if (part === 'box')
			for (let i = 0; i < 9 * 3 * 7; i++)
				list.push(
					new Vector3((i % 9) / 8, (Math.floor(i / 9) % 3) / 2, Math.floor(i / 27) / 6).addScalar(
						-0.5
					)
				);
		else
			for (let i = 0; i < position.count; i++)
				list.push(new Vector3().fromBufferAttribute(position, i));
		points.set(part, list);
		const box = new Box3().setFromPoints(list);
		sizes.set(part, [box.getCenter(new Vector3()), box.getSize(new Vector3()).multiplyScalar(0.5)]);
	}
	const flies = post.hung.filter(([, { on }]) => partOf(on, bird.root));
	const waits = post.hung.filter(
		([part, { on }]) => partOf(on, keeper.root) && !/tail|shade|box/.test(part)
	);
	const placed = ({ on, at }) => new Matrix4().multiplyMatrices(on.matrixWorld, at);
	const camera = new PerspectiveCamera();
	const close = new Vector3();
	for (let t = VISIT[0]; t < VISIT[1]; t += 1 / 15) {
		crowd.update(t, 1, camera);
		const bodies = waits.map(([part, hung]) => [part, hung, placed(hung).invert()]);
		/** What bends, and the head, each as points. */
		const soft = skins.map(({ on, geometry }, i) => {
			const { position } = geometry.attributes;
			const list = Array.from({ length: position.count }, (_, k) =>
				new Vector3().fromBufferAttribute(position, k)
			);
			return [['wings', 'head'][i], { on, at: new Matrix4() }, list];
		});
		for (const [part, hung, bends] of [...flies, ...soft]) {
			const m = placed(hung);
			if (m.getMaxScaleOnAxis() < 0.001) continue;
			const now = (bends ?? points.get(part)).map((p) => p.clone().applyMatrix4(m));
			const carried = partOf(hung.on, parcel);
			for (const [name, { on }, inverse] of bodies) {
				const arm = [...keeper.arms, ...keeper.elbows, ...keeper.hands].includes(on);
				if (carried && arm) continue;
				const [middle, half] = sizes.get(name);
				const through = now.some(
					(p) => close.copy(p).applyMatrix4(inverse).sub(middle).divide(half).length() < 1
				);
				check(
					!through,
					`The pelican's ${part} goes through the monkey's ${name} at ${t.toFixed(1)}`
				);
			}
			// Its feet stand on the dock
			if (legs.some((leg) => partOf(hung.on, leg))) continue;
			const here = now.map((p) => p.sub(own).applyAxisAngle(upright, landing.turn).add(spot));
			const box = new Box3().setFromPoints(here).expandByScalar(0.02);
			const near = solid.filter((one) => one.box.intersectsBox(box));
			const touches = here.some((p) =>
				near.some(
					(one) =>
						one.box.distanceToPoint(p) < 0.02 &&
						one.closestPointToPoint(p, close).distanceTo(p) < 0.02
				)
			);
			check(!touches, `The pelican's ${part} goes through the dock at ${t.toFixed(1)}`);
		}
	}
}

try {
	const { islands, neighbours } = await load('islands/index');
	const { Batch, ink } = await load('kit');
	const { tailLine, Troop } = await load('crowd');
	const { Monkey } = await load('monkey');
	const { placeOf, touch } = await load('life');
	const { travellers } = await load('walkers');
	const { far: apart, chart, round, towards } = await load('globe');
	const { Trails } = await load('spots');
	const { Room } = await load('room');
	const THREE = await vite.ssrLoadModule('three');
	const { Color, Vector3 } = THREE;
	if (part('pelican')) await watchPelican(THREE);
	const walk = travellers(new Troop());
	const rows = [];

	for (const island of islands) {
		const parts = {
			land: new Batch(),
			room: new Batch(),
			glow: new Batch(),
			water: new Batch()
		};
		const crew = new Troop(island.at);
		island.land(parts);
		island.furnish(parts, crew);
		grow(crew);

		// The ways
		const river = new Color(ink.river);
		const water = triangles(
			parts.land,
			(t, [r, g, b]) =>
				Math.abs(r - river.r) + Math.abs(g - river.g) + Math.abs(b - river.b) < 0.001
		);
		const solid = [...solids(parts.room), ...solids(parts.land)];
		const { points, ways } = island.trail;
		let tightest = Infinity;
		for (const way of part('ways') ? ways : [])
			for (let i = 1; i < way.length; i++) {
				const [a, b] = [points[way[i - 1]], points[way[i]]];
				const [start, end] = [a, b].map(([x, z]) => ({ x, z }));
				const [dx, dz] = towards(start, end);
				const long = Math.hypot(dx, dz);
				let gap = Infinity;
				let dry = Infinity;
				for (let d = 0; d <= long; d += 0.1) {
					const x = a[0] + (dx * d) / long;
					const z = a[1] + (dz * d) / long;
					gap = Math.min(gap, nearest(x, z, solid));
					dry = Math.min(dry, nearest(x, z, water));
				}
				tightest = Math.min(tightest, gap);
				check(
					dry >= DRY,
					`${island.name}, ${way[i - 1]} to ${way[i]}: ${dry.toFixed(2)} from the water`
				);
				check(
					gap >= CLEAR.gap,
					`${island.name}, ${way[i - 1]} to ${way[i]}: only ${gap.toFixed(2)} from something solid`
				);
			}

		// The rounds of those who come through
		const seen = new Set();
		for (let t = 0; part('ways') && t < 300; t += 0.25)
			walk.foresee(t).forEach((p, i) => {
				const [x, z] = [p.x - island.at.x, p.z - island.at.z];
				const key = `${x.toFixed(1)}, ${z.toFixed(1)}`;
				if (Math.abs(x) > 30 || seen.has(key) || p.y !== undefined) return;
				seen.add(key);
				const fine = nearest(x, z, solid) >= CLEAR.gap && nearest(x, z, water) >= DRY;
				check(fine, `${island.name}: walker ${i + 1} touches something at ${key}`);
			});

		// The spots
		const doors = [];
		const firmly = [...firm(parts.room, THREE), ...firm(parts.land, THREE)];
		const feet = new Vector3(island.at.x, 0, island.at.z);
		const monkeys = crew.spots.map((spot) => spot.who).filter(Boolean);
		const everything = () => {
			crew.node.updateMatrixWorld(true);
			return crew.hung.map(([, { on, at }]) => on.matrixWorld.clone().multiply(at));
		};
		for (const spot of crew.spots) spot.leave();
		const plain = new Monkey(new Troop(), { fur: '#fff' }).stance();
		for (const spot of crew.spots) {
			const { name, door, tool } = spot.job;
			doors.push(door);
			if (!part('spots')) continue;
			const lies = tool?.node.parent;
			// Every kind of tail, over all that it can swing here
			const [, low, high] = spot.job.tail ?? [];
			for (const kind of ['tailHook', 'tailCoil', 'tailWave']) {
				const who = monkeys[0];
				spot.take(who);
				spot.move(20);
				let gap = Infinity;
				let head = Infinity;
				const at = new Vector3(...spot.job.at);
				const near = firmly.filter((t) => t.box.distanceToPoint(at) < 2.5);
				for (let k = 0; k <= 6; k++) {
					const [from, to] = [low ?? -1.2, high ?? 1.2];
					who.tail.rotation.y = from + ((to - from) * k) / 6;
					who.root.updateWorldMatrix(true, true);
					const skull = who.head.localToWorld(new Vector3(0, 0.25, 0)).sub(feet);
					// The first bit is inside the body
					for (const p of tailLine(kind).getSpacedPoints(24).slice(5)) {
						p.multiply(new Vector3(1, 1.25, 1.1))
							.applyMatrix4(who.tail.matrixWorld)
							.sub(feet);
						head = Math.min(head, p.distanceTo(skull));
						const close = new Vector3();
						for (const t of near)
							if (t.box.distanceToPoint(p) < gap)
								gap = Math.min(gap, t.closestPointToPoint(p, close).distanceTo(p));
					}
				}
				spot.leave();
				check(
					gap > TAIL.gap,
					`${island.name}, ${name}: ${kind} goes ${gap.toFixed(2)} from something`
				);
				check(
					head > TAIL.head,
					`${island.name}, ${name}: ${kind} is ${head.toFixed(2)} from the head`
				);
			}
			for (const who of monkeys) {
				// Whatever it did before must not show in what it does here.
				who.stand().place(0, 0, 0);
				spot.take(who);
				spot.move(20);
				const fresh = everything();
				spot.leave();
				for (const before of crew.spots) {
					if (before === spot) continue;
					before.take(who);
					before.move(7);
					before.leave();
					const stood = who.stand().place(0, 0, 0).stance();
					check(like(stood, plain), `${island.name}: stands oddly after ${before.job.name}`);
					spot.take(who, SETTLE, 18 - SETTLE);
					let last = null;
					let from = null;
					for (let i = 0; i <= SETTLE * 60 + 1; i++) {
						spot.move(18 - SETTLE + (i - 1) / 60);
						who.root.updateMatrixWorld(true);
						// Seen from its own feet, because the walk between two spots isn't tried here
						const now = [...who.hands, who.head].map((o) =>
							who.root.worldToLocal(o.getWorldPosition(new Vector3()))
						);
						from ??= now;
						if (last)
							check(
								now.every((p, k) => p.distanceTo(last[k]) < JUMP),
								`${island.name}, ${name}: jumps after ${before.job.name}`
							);
						last = now;
					}
					spot.move(20);
					const same = everything().every((m, i) =>
						m.elements.every((n, k) => Math.abs(n - fresh[i].elements[k]) < 1e-3)
					);
					check(same, `${island.name}, ${name}: still shows some of ${before.job.name}`);
					spot.leave();
					check(tool?.node.parent === lies, `${island.name}, ${name}: the tool went along`);
				}
			}
		}
		// From each spot to each other one, and to the launch site
		const network = new Trails([{ id: '', at: new Vector3(), trail: island.trail }]);
		for (const from of [...doors, 'pad3'])
			for (const to of [...doors, 'pad3'])
				check(network.route(`:${from}`, `:${to}`), `${island.name}: no way from ${from} to ${to}`);
		rows.push({
			name: island.name,
			spots: crew.spots.length,
			points: Object.keys(points).length,
			'tightest way': +tightest.toFixed(2)
		});
	}

	console.table(rows);

	// The life on each planet, with the walkers coming through
	const days = [];
	let meet = Infinity;
	// The longest of their rounds takes 180 seconds, and by 900 everything has come round again
	for (let t = 0; t < 900; t += 0.5) {
		const all = walk.foresee(t);
		all.forEach((a, i) => {
			for (const b of all.slice(0, i))
				meet = Math.min(meet, a.y === undefined && b.y === undefined ? apart(a, b) : meet);
		});
	}
	check(meet > 1.6, `Two walkers get as close as ${meet.toFixed(2)}`);
	const stages = (part('life') ? islands : []).map((island) => {
		const parts = { land: new Batch(), room: new Batch(), glow: new Batch(), water: new Batch() };
		const crew = new Troop(island.at);
		island.land(parts);
		const live = island.furnish(parts, crew);
		grow(crew);
		crew.life.room = new Room(parts.room, parts.land);
		crew.life.meet(walk.foresee);
		for (const spot of crew.spots) {
			const p = placeOf(spot);
			for (const other of crew.spots)
				check(
					other === spot || !touch(p, placeOf(other)),
					`${island.name}: ${spot.job.name} is too close to ${other.job.name}`
				);
		}
		return {
			island,
			crew,
			live,
			life: crew.life,
			firm: [...firm(parts.room, THREE), ...firm(parts.land, THREE)],
			used: new Set(),
			trips: new Set(),
			talks: new Set(),
			gifts: new Set(),
			visits: new Set(),
			brought: { banana: 0, book: 0 },
			talked: 0,
			quiet: 0,
			swaps: 0,
			bored: 0,
			closest: Infinity
		};
	});
	if (stages.length) neighbours(stages.map(({ crew }) => crew));
	const names = new Map(
		stages.flatMap(({ island, life }) =>
			life.residents.map((one, i) => [one, `${island.name}'s monkey ${i + 1}`])
		)
	);
	const things = stages.flatMap(({ life }) => [...life.items]);
	/** Since when a borrowed book has been away, and the longest of these times. */
	const away = new Map();
	let longest = 0;
	const watch = (t) => {
		stages[0].life.think(t);
		const everyone = [];
		for (const stage of stages) {
			const { island, life, crew } = stage;
			const { residents } = life;
			for (const one of residents) {
				const name = names.get(one);
				const place = one.where(t, { x: 0, z: 0, facing: 0 });
				everyone.push({
					stage,
					name,
					y: place.y ?? 0,
					rides: chart(place.z) > 5,
					x: place.x + island.at.x,
					z: place.z
				});
				check(one.who.troop === crew, `${name} is drawn somewhere else at ${t.toFixed(1)}`);
				if (one.spot && !one.trip) stage.used.add(one.spot.job.name);
				if (one.trip && !stage.trips.has(one.trip)) {
					stage.trips.add(one.trip);
					if (one.wants ?? one.next?.wants) stage.swaps++;
					if (one.trip.over) {
						stage.visits.add(one.trip);
						if (one.errand) stage.brought[one.errand.item.kind]++;
					}
				}
				if (one.talk) {
					const { talk, with: other } = one.talk;
					(talk.item ? stage.gifts : stage.talks).add(talk);
					stage.quiet = Math.max(stage.quiet, t - stage.talked);
					stage.talked = t;
					const together = other.talk?.talk === talk;
					check(together, `${name} talks to no one at ${t.toFixed(1)}`);
					const { x, z } = one.stays;
					const gap = apart({ x, z }, other.stays);
					check(
						gap < TALK.apart,
						`${island.name}: two talk ${gap.toFixed(2)} apart at ${t.toFixed(1)}`
					);
				}
				if (!one.trip) stage.bored = Math.max(stage.bored, t - one.until);
			}
			const taken = residents.map((one) => one.spot).filter(Boolean);
			check(new Set(taken).size === taken.length, `${island.name}: two at one spot`);
		}
		everyone.forEach((a, i) => {
			for (const b of everyone.slice(0, i)) {
				const over = Math.abs(a.y - b.y);
				if (over > OVER.head) continue;
				if (a.rides || b.rides) continue;
				const far = apart(a, b);
				if (over < OVER.body) a.stage.closest = Math.min(a.stage.closest, far);
				check(
					far > (over < OVER.body ? 0.9 : 0.7),
					`${b.name} walks into ${a.name} at ${t.toFixed(1)}`
				);
			}
		});
		for (const w of walk.foresee(t))
			for (const p of everyone)
				check(
					p.rides ||
						w.y !== undefined ||
						p.y > OVER.head ||
						apart(p, w) > (p.y > OVER.body ? 0.7 : 1.1),
					`${p.name} is in the way of a walker at ${t.toFixed(1)}, ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`
				);
		for (const item of things) {
			const at = stages.filter(({ life }) => life.items.includes(item));
			const having = stages.flatMap(({ life }) => life.residents.filter((o) => o.holds === item));
			const fine =
				at.length === 1 &&
				(item.holder
					? having.length === 1 && having[0].who === item.holder && item.holder.troop === at[0].crew
					: !having.length && partOf(item.node, at[0].crew.node));
			check(fine, `A ${item.kind} is lost at ${t.toFixed(1)}`);
			if (at[0]?.crew === item.troop) away.delete(item);
			else if (!away.has(item)) away.set(item, t);
			else longest = Math.max(longest, t - away.get(item));
		}
	};
	const last = new Map();
	const held = new Map();
	const looked = new Map();
	/** How often an arm of someone who walks was looked at, and how often it went through something. */
	const arms = { seen: 0, through: 0 };
	let t = 2;
	for (let i = 0; stages.length && t < WATCHED; t += 1 / 30, i++) {
		watch(t);
		for (const { crew, life, live } of stages) {
			live(t, 1);
			for (const spot of crew.spots) spot.move(t);
			life.move(t);
			crew.node.updateMatrixWorld(true);
		}
		for (const { island, life, firm } of stages)
			for (const one of life.residents) {
				const { who, talk } = one;
				const name = names.get(one);
				const head = who.head.getWorldPosition(new Vector3());
				const flies = chart(head.z) > 5;
				// As it is drawn, because it may go on from the edge of one map to another
				round(head, head.y, head);
				const far = last.has(one) ? head.distanceTo(last.get(one)) : 0;
				check(
					far < (flies ? 2.5 * LEAP : LEAP),
					`${name} jumps by ${far.toFixed(2)} at ${t.toFixed(1)}`
				);
				last.set(one, head);
				// Which way its face and its ears are, as drawn
				const turned = [new Vector3(0, 0, 0.1), new Vector3(0.1, 0, 0)].map((way) => {
					const p = who.head.localToWorld(way);
					return round(p, p.y, p).sub(head).normalize();
				});
				const quick = looked.has(one)
					? Math.max(...turned.map((way, k) => way.angleTo(looked.get(one)[k]))) * 30
					: 0;
				check(quick < TURNS, `${name} snaps its head round at ${t.toFixed(1)}`);
				looked.set(one, turned);
				const now = who.hands.map((hand) => {
					const p = hand.getWorldPosition(new Vector3());
					return round(p, p.y, p);
				});
				if (i % 15 === 0 && one.trip && t > one.trip.walks) {
					const feet = who.root.position;
					const near = firm.filter((t) => t.box.distanceToPoint(feet) < 1.2);
					const close = new Vector3();
					for (const s of [0, 1]) {
						const [elbow, hand] = [who.elbows[s], who.hands[s]].map((o) =>
							o.getWorldPosition(new Vector3()).sub(island.at)
						);
						for (const p of [hand, hand.clone().lerp(elbow, 0.5), elbow]) {
							arms.seen++;
							const hit = (t) => t.closestPointToPoint(p, close).distanceTo(p) < ARM;
							if (near.some((t) => t.box.distanceToPoint(p) < ARM && hit(t))) arms.through++;
						}
					}
				}
				const { spot } = one;
				if (talk && spot?.job.rim && !spot.job.tool && t - talk.talk.from > 2)
					check(spot.down === 1, `${name} keeps its arms up while it talks at ${t.toFixed(1)}`);
				const given = talk?.talk.item && t - talk.talk.from;
				if (given > 3.4 && given < 4) {
					const other = talk.with.who.hands[0].getWorldPosition(new Vector3());
					const gap = now[0].distanceTo(round(other, other.y, other));
					check(
						gap < GIVE,
						`${name}: hands stay ${gap.toFixed(2)} apart to give something at ${t.toFixed(1)}`
					);
				}
				const before = held.get(one);
				const fast = before && Math.max(...now.map((p, k) => p.distanceTo(before[k]))) * 30;
				check(
					!talk || !fast || fast < TALK.hand,
					`${name} swings a hand at ${fast?.toFixed(1)} a second at ${t.toFixed(1)}`
				);
				const walks = one.trip && t > one.trip.walks;
				check(
					!walks || flies || !fast || fast < SWING,
					`${name} snaps its arm at ${fast?.toFixed(1)} a second at ${t.toFixed(1)}`
				);
				held.set(one, now);
			}
	}
	check(
		!arms.seen || arms.through < arms.seen * BRUSH,
		`Arms go through things ${arms.through} of ${arms.seen} times`
	);
	for (; stages.length && t < LIFE; t += 0.5) watch(t);
	for (const { island, crew, used, gifts, visits, brought, quiet, bored } of stages) {
		check(gifts.size, `${island.name}: nobody gives anything away`);
		check(visits.size > VISITS, `${island.name}: only ${visits.size} fly to the other planet`);
		check(brought.banana + brought.book, `${island.name}: nobody takes anything along`);
		check(quiet < TALK.quiet, `${island.name}: nobody talks for ${quiet.toFixed(0)} seconds`);
		check(bored < BORED, `${island.name}: someone waits ${bored.toFixed(0)} seconds to get away`);
		for (const { job } of crew.spots)
			check(used.has(job.name), `${island.name}: nobody ever goes to ${job.name}`);
	}
	check(longest < AWAY, `A book is away for ${longest.toFixed(0)} seconds`);
	// While someone looks at a project, a monkey comes to it and stays
	for (const { island, life } of stages)
		for (const [bench, { spots }] of Object.entries(island.benches)) {
			life.watch(spots);
			for (const from = t; t < from + 200; t += 0.25) {
				watch(t);
				const there = spots.every((name) =>
					life.residents.some((one) => one.spot?.job.name === name && !one.trip)
				);
				check(there || t < from + 100, `${island.name}: nobody is at ${bench} at ${t.toFixed(1)}`);
			}
			life.watch([]);
		}
	for (const stage of stages)
		days.push({
			name: stage.island.name,
			monkeys: stage.life.residents.length,
			trips: stage.trips.size,
			'to a taken spot': stage.swaps,
			talks: stage.talks.size,
			gifts: stage.gifts.size,
			'to the other planet': stage.visits.size,
			'bananas taken': stage.brought.banana,
			'books taken': stage.brought.book,
			'longest quiet': Math.round(stage.quiet),
			closest: +stage.closest.toFixed(2),
			'longest bored': Math.round(stage.bored)
		});
	console.table(days);
} finally {
	await vite.close();
}

if (problems.length) {
	const once = [...new Set(problems)];
	console.error(`Doesn't work yet:\n- ${once.join('\n- ')}`);
	process.exit(1);
}
console.log('Every spot and way works, and nobody bumps into anyone.');
