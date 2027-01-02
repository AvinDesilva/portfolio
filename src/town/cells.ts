import {
	BufferAttribute,
	BufferGeometry,
	Frustum,
	Matrix4,
	Mesh,
	Sphere,
	Vector3,
	type Camera,
	type DirectionalLight,
	type Material
} from 'three';
import type { Port } from './ferry';
import { hearts, out, R, sunway } from './globe';

/**
 * What stands on a planet is cut into patches, like the panels of a ball, so that only those in view are drawn. In the
 * picture of the shadows only those are drawn whose shadow can fall on a patch in view.
 */

/** How many patches there are around the middle, and how many rows of them from pole to pole. */
const AROUND = 20;
const ROWS = 10;
/** How many are in each row, and the number of its first one. */
const rows = Array.from({ length: ROWS }, (_, i) =>
	Math.max(3, Math.round(AROUND * Math.sin(((i + 0.5) / ROWS) * Math.PI)))
);
const firsts = rows.map((_, i) => rows.slice(0, i).reduce((a, b) => a + b, 0));
const COUNT = firsts[ROWS - 1] + rows[ROWS - 1];
/** Room for what sways in the wind, and for shadows that are drawn a moment before the light has come round. */
const ROOM = 0.35;
/** Whatever is behind a ball this big is out of sight: the ground with its hollows. */
const SOLID = R - 0.7;
/** How low the ground goes, and how high whoever walks on it is. */
const [LOW, HIGH] = [R - 0.7, R + 1.1];

/** The patch this way from the middle of the planet. */
function patch({ x, y, z }: Vector3) {
	const row = Math.min(
		ROWS - 1,
		Math.floor((Math.acos(Math.max(-1, Math.min(1, y))) / Math.PI) * ROWS)
	);
	const k = Math.floor((Math.atan2(x, z) / (Math.PI * 2) + 0.5) * rows[row]) % rows[row];
	// Every other row runs back, so neighbours follow one another and can be drawn in one go
	return firsts[row] + (row % 2 ? rows[row] - 1 - k : k);
}

/** The ground of every patch, the same on all planets. */
const grounds = (() => {
	const all = Array.from({ length: COUNT }, () => [] as Vector3[]);
	const [UP, ROUND] = [ROWS * 6, AROUND * 6];
	for (let i = 0; i <= UP; i++)
		for (let k = 0; k < ROUND; k++) {
			const a = (i / UP) * Math.PI;
			const way = new Vector3().setFromSphericalCoords(1, a, (k / ROUND) * Math.PI * 2);
			all[patch(way)].push(way);
		}
	return all.map((ways) => {
		const at = ways.reduce((sum, way) => sum.add(way), new Vector3());
		at.setLength((LOW + HIGH) / 2);
		const far = (way: Vector3) =>
			Math.max(...[LOW, HIGH].map((h) => at.distanceTo(way.clone().multiplyScalar(h))));
		// The places looked at are a little apart
		return { at, r: Math.max(...ways.map(far)) + 0.2 };
	});
})();

/** A ball around something. Its middle is measured from that of the planet. */
interface Around {
	at: Vector3;
	r: number;
}
interface Patch extends Around {
	/** Around its ground, and whoever walks there. Shadows fall on those too, also where nothing stands. */
	ground: Around;
	/** Whether it is in view, and whether its shadow may be. */
	seen: boolean;
	shades: boolean;
	/** Whether its shadow is in the picture of the shadows already. */
	shaded: boolean;
}

/** Draws only some patches of a mesh. `ends` says where each patch ends. */
function only(mesh: Mesh, ends: number[], patches: Patch[], which: 'seen' | 'shaded') {
	const { groups } = mesh.geometry;
	groups.length = 0;
	let from = 0;
	for (const [i, one] of patches.entries()) {
		const last = groups.at(-1);
		if (one[which] && ends[i] > from) {
			if (last && last.start + last.count === from) last.count = ends[i] - last.start;
			else groups.push({ start: from, count: ends[i] - from, materialIndex: 0 });
		}
		from = ends[i];
	}
}

export function createCells(sun: DirectionalLight) {
	const planets: {
		id: Port;
		patches: Patch[];
		drawn: { mesh: Mesh; shade: Mesh; ends: number[] }[];
	}[] = [];
	const view = new Frustum();
	const lens = new Matrix4();
	const ball = new Sphere();
	const [ahead, light, way] = [new Vector3(), new Vector3(), new Vector3()];

	/** Whether the planet itself hides a patch from whoever looks along `along`, from far away. */
	const hidden = ({ at, r }: Around, along: Vector3) => {
		const deep = at.dot(along);
		return deep > r && Math.sqrt(Math.max(0, at.lengthSq() - deep * deep)) + r < SOLID;
	};
	/** Whether the shadow of one patch can reach another. `along` is the way the light goes. */
	const reaches = (from: Around, to: Around, along: Vector3) => {
		way.subVectors(to.at, from.at);
		const both = from.r + to.r;
		const far = way.dot(along);
		return far > -both && way.lengthSq() - far * far < both * both;
	};

	/** Whether any of this is in the picture. */
	const inView = (one: Around, heart: Vector3) => {
		ball.center.copy(heart).add(one.at);
		ball.radius = one.r;
		return view.intersectsSphere(ball) && !hidden(one, ahead);
	};

	return {
		/** Cuts up what stands on one planet. The middle of its map is at `middle`. */
		add(id: Port, middle: Vector3, meshes: Mesh[]) {
			// Plain numbers from here on, because there are hundreds of thousands of corners
			const low = new Float32Array(COUNT * 3).fill(Infinity);
			const high = new Float32Array(COUNT * 3).fill(-Infinity);
			const [p, c, mid] = [new Vector3(), new Vector3(), new Vector3()];
			const drawn = meshes.map((mesh) => {
				const { geometry } = mesh;
				const flat = geometry.attributes.position.array;
				const faces = flat.length / 9;
				const own = new Uint16Array(faces);
				const round = new Float32Array(flat.length);
				const ends = new Array<number>(COUNT).fill(0);
				for (let f = 0; f < faces; f++) {
					const first = f * 9;
					mid.set(0, 0, 0);
					for (let i = first; i < first + 9; i += 3) {
						p.set(flat[i] + middle.x, flat[i + 1] + middle.y, flat[i + 2] + middle.z);
						mid.add(out(p, c).multiplyScalar(R + p.y));
						round[i] = c.x;
						round[i + 1] = c.y;
						round[i + 2] = c.z;
					}
					const at = patch(mid.normalize());
					own[f] = at;
					ends[at] += 3;
					for (let i = 0; i < 9; i++) {
						const n = round[first + i];
						const k = at * 3 + (i % 3);
						if (n < low[k]) low[k] = n;
						if (n > high[k]) high[k] = n;
					}
				}
				for (let i = 1; i < COUNT; i++) ends[i] += ends[i - 1];
				// The faces of each patch come one after another. Most were neighbours before, so they move together.
				const next = ends.map((_, i) => (i ? ends[i - 1] : 0));
				const moves: [from: number, to: number, count: number][] = [];
				for (let f = 0, from = 0; f < faces; f++) {
					if (f + 1 < faces && own[f + 1] === own[f]) continue;
					const count = (f + 1) * 3 - from;
					moves.push([from, next[own[f]], count]);
					next[own[f]] += count;
					from += count;
				}
				for (const [name, a] of Object.entries(geometry.attributes)) {
					const { array, itemSize: n, normalized } = a as BufferAttribute;
					const sorted = array.slice();
					for (const [from, to, count] of moves)
						sorted.set(array.subarray(from * n, (from + count) * n), to * n);
					geometry.setAttribute(name, new BufferAttribute(sorted, n, normalized));
				}
				// The same shape again, which only the light sees
				const shade = new Mesh(new BufferGeometry(), mesh.material);
				for (const name in geometry.attributes)
					shade.geometry.setAttribute(name, geometry.attributes[name]);
				shade.customDepthMaterial = mesh.customDepthMaterial;
				shade.castShadow = shade.frustumCulled = true;
				shade.intersectsFrustum = (by: Frustum) => by === sun.shadow.getFrustum();
				mesh.castShadow = false;
				for (const one of [mesh, shade]) one.material = [one.material as Material];
				mesh.add(shade);
				return { mesh, shade, ends, own, round };
			});
			const patches = Array.from({ length: COUNT }, (_, i) => {
				const at = new Vector3();
				if (low[i * 3] <= high[i * 3])
					at.fromArray(low, i * 3)
						.add(p.fromArray(high, i * 3))
						.multiplyScalar(0.5);
				return { at, r: 0, ground: grounds[i], seen: true, shades: true, shaded: true };
			});
			for (const { own, round } of drawn)
				for (let f = 0; f < own.length; f++) {
					const one = patches[own[f]];
					const { x, y, z } = one.at;
					for (let i = f * 9; i < f * 9 + 9; i += 3) {
						const far = (round[i] - x) ** 2 + (round[i + 1] - y) ** 2 + (round[i + 2] - z) ** 2;
						if (far > one.r) one.r = far;
					}
				}
			for (const one of patches) one.r = Math.sqrt(one.r) + ROOM;
			for (const { mesh, shade, ends } of drawn) {
				only(mesh, ends, patches, 'seen');
				only(shade, ends, patches, 'shaded');
			}
			planets.push({
				id,
				patches,
				drawn: drawn.map(({ mesh, shade, ends }) => ({ mesh, shade, ends }))
			});
		},
		/**
		 * Finds out what is in view. It says whether the shadows have to be drawn again, which they always are when they have
		 * moved. `all` leaves nothing out.
		 */
		look(camera: Camera, moved: boolean, all: boolean) {
			view.setFromProjectionMatrix(
				lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
			);
			camera.getWorldDirection(ahead);
			light.copy(sunway).negate();
			let again = moved;
			for (const { id, patches, drawn } of planets) {
				let changed = false;
				for (const one of patches) {
					const seen = all || inView(one, hearts[id]);
					changed ||= seen !== one.seen;
					one.seen = seen;
				}
				if (changed) for (const { mesh, ends } of drawn) only(mesh, ends, patches, 'seen');
				// What the planet itself keeps in the dark needs no other shadow
				const lit: Around[] = [];
				for (const one of patches) {
					if (one.seen && !hidden(one, light)) lit.push(one);
					const { ground } = one;
					if (!hidden(ground, light) && inView(ground, hearts[id])) lit.push(ground);
				}
				for (const one of patches) {
					one.shades = all || (!hidden(one, light) && lit.some((to) => reaches(one, to, light)));
					again ||= one.shades && !one.shaded;
				}
			}
			if (again)
				for (const { patches, drawn } of planets) {
					for (const one of patches) one.shaded = one.shades;
					for (const { shade, ends } of drawn) only(shade, ends, patches, 'shaded');
				}
			return again;
		}
	};
}
