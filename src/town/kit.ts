import {
	BoxGeometry,
	BufferAttribute,
	BufferGeometry,
	Color,
	CylinderGeometry,
	Euler,
	IcosahedronGeometry,
	Matrix3,
	Matrix4,
	Mesh,
	Quaternion,
	TorusGeometry,
	Vector3,
	type Material
} from 'three';
import { depth } from './bend';
import { bananaShape, ENDS, PEEL } from './banana';

type Turn = [number, number, number];
export type Point = [number, number, number];

const cache = new Map<string, BufferGeometry>();
function shape(key: string, make: () => BufferGeometry) {
	let g = cache.get(key);
	if (!g) {
		g = make();
		if (g.index) g = g.toNonIndexed();
		cache.set(key, g);
	}
	return g;
}

const one = new Vector3(1, 1, 1);
const unit = new BoxGeometry(1, 1, 1).toNonIndexed();

const tints = new Map<string, Color>();
/** Reads a colour. Each is worked out only once. */
function tint(color: string) {
	let c = tints.get(color);
	if (!c) tints.set(color, (c = new Color(color)));
	return c;
}

const grow = <T extends Float32Array | Int8Array | Uint16Array>(old: T, size: number): T => {
	const more = new (old.constructor as new (n: number) => T)(size);
	more.set(old);
	return more;
};

// Used again for every shape, because a room has thousands
const m = new Matrix4();
const nm = new Matrix3();
const spot = new Vector3();
const euler = new Euler();
const turned = new Quaternion();

const steps = (k: number) => Math.round(Math.min(1, Math.max(0, k)) * 255);

/**
 * Collects many small shapes and turns them into one mesh with a colour per corner,
 * so a whole room costs the graphics card a single draw.
 */
export class Batch {
	private count = 0;
	private pos = new Float32Array(3 * 16384);
	// Directions and colours are packed small: a phone has half as much to load and read.
	private norm = new Int8Array(4 * 16384);
	private col = new Uint16Array(4 * 16384);
	private base = new Matrix4();
	/** How far the wind bends the shapes that don't say so themselves. */
	private sway = 0;

	get empty() {
		return !this.count;
	}
	get triangles() {
		return this.count / 3;
	}

	/**
	 * Calls `visit` for points all over whatever stands still between two heights over the `ground`, at most `apart` from
	 * each other.
	 * Leaves and other things in the wind don't count.
	 */
	solid(
		low: number,
		high: number,
		apart: number,
		ground: (x: number, z: number) => number,
		visit: (x: number, z: number) => void
	) {
		const { pos, col, count } = this;
		for (let i = 0; i < count; i += 3) {
			const [a, b, c] = [i * 3, i * 3 + 3, i * 3 + 6];
			if (col[i * 4 + 3] < 65535 || col[i * 4 + 7] < 65535 || col[i * 4 + 11] < 65535) continue;
			const most = Math.max(pos[a + 1], pos[b + 1], pos[c + 1]);
			const least = Math.min(pos[a + 1], pos[b + 1], pos[c + 1]);
			// No hill or hollow is as much as 1
			if (most < low - 1 || least > high + 1) continue;
			const under = ground(pos[a], pos[a + 2]);
			if (most - under < low || least - under > high) continue;
			const [ya, yb, yc] = [a, b, c].map((p) => pos[p + 1] - under);
			const side = (p: number, q: number) =>
				Math.hypot(pos[p] - pos[q], pos[p + 1] - pos[q + 1], pos[p + 2] - pos[q + 2]);
			const n = Math.max(1, Math.ceil(Math.max(side(a, b), side(b, c), side(c, a)) / apart));
			for (let j = 0; j <= n; j++)
				for (let k = 0; k <= n - j; k++) {
					const [u, v] = [j / n, k / n];
					const y = ya + (yb - ya) * u + (yc - ya) * v;
					if (y < low || y > high) continue;
					visit(
						pos[a] + (pos[b] - pos[a]) * u + (pos[c] - pos[a]) * v,
						pos[a + 2] + (pos[b + 2] - pos[a + 2]) * u + (pos[c + 2] - pos[a + 2]) * v
					);
				}
		}
	}

	private fit(more: number) {
		const need = this.count + more;
		if (need * 3 <= this.pos.length) return;
		const size = Math.max(need, this.count * 2);
		this.pos = grow(this.pos, size * 3);
		this.norm = grow(this.norm, size * 4);
		this.col = grow(this.col, size * 4);
	}

	/** Runs `make` with everything it adds moved to a spot, turned and scaled, such as one piece of furniture. */
	at(x: number, y: number, z: number, ry: number, make: () => void, size = 1) {
		const before = this.base.clone();
		this.base
			.multiply(new Matrix4().makeRotationY(ry).setPosition(x, y, z))
			.scale(new Vector3(size, size, size));
		make();
		this.base = before;
		return this;
	}

	/** Lets the wind move everything `make` adds, such as the fruit on a tree. `sway` is from 0 to 1. */
	swaying(sway: number, make: () => void) {
		const before = this.sway;
		this.sway = sway;
		make();
		this.sway = before;
		return this;
	}

	/** Runs `make`, and then lets `shape` move each corner of what it added, seen from the middle of the batch. */
	shaping(shape: (corner: Vector3) => void, make: () => void) {
		const from = this.count;
		make();
		for (let i = from * 3; i < this.count * 3; i += 3) {
			shape(spot.fromArray(this.pos, i));
			spot.toArray(this.pos, i);
		}
		return this;
	}

	/**
	 * `low` is an optional second colour that the shape fades to at its foot.
	 * With no `color`, the shape brings one for each of its corners.
	 */
	add(
		geo: BufferGeometry,
		color: string | null,
		x = 0,
		y = 0,
		z = 0,
		turn: Turn = [0, 0, 0],
		size: Vector3 = one,
		low?: string
	) {
		const g = geo.index ? geo.toNonIndexed() : geo;
		m.compose(spot.set(x, y, z), turned.setFromEuler(euler.set(...turn)), size).premultiply(
			this.base
		);
		const e = m.elements;
		const n = nm.getNormalMatrix(m).elements;
		const from = g.attributes.position.array;
		const facing = g.attributes.normal.array;
		const corners = g.attributes.position.count;
		const painted = color === null ? g.attributes.color.array : null;
		const sway = g.attributes.sway?.array;
		const still = steps(this.sway) * 256;
		const top = tint(color ?? '#ffffff');
		const foot = low ? tint(low) : top;
		if (low && !g.boundingBox) g.computeBoundingBox();
		const start = low ? g.boundingBox!.min.y : 0;
		const span = low ? g.boundingBox!.max.y - start || 1 : 1;
		this.fit(corners);
		const { pos, norm, col } = this;
		const flat = [top.r * 65535 + 0.5, top.g * 65535 + 0.5, top.b * 65535 + 0.5];
		for (let i = 0; i < corners; i++) {
			const j = i * 3;
			const p = (this.count + i) * 3;
			const q = (this.count + i) * 4;
			const vx = from[j];
			const vy = from[j + 1];
			const vz = from[j + 2];
			pos[p] = e[0] * vx + e[4] * vy + e[8] * vz + e[12];
			pos[p + 1] = e[1] * vx + e[5] * vy + e[9] * vz + e[13];
			pos[p + 2] = e[2] * vx + e[6] * vy + e[10] * vz + e[14];
			if (painted) {
				col[q] = painted[j] * 65535 + 0.5;
				col[q + 1] = painted[j + 1] * 65535 + 0.5;
				col[q + 2] = painted[j + 2] * 65535 + 0.5;
			} else if (low) {
				const k = (vy - start) / span;
				col[q] = (foot.r + (top.r - foot.r) * k) * 65535 + 0.5;
				col[q + 1] = (foot.g + (top.g - foot.g) * k) * 65535 + 0.5;
				col[q + 2] = (foot.b + (top.b - foot.b) * k) * 65535 + 0.5;
			} else {
				col[q] = flat[0];
				col[q + 1] = flat[1];
				col[q + 2] = flat[2];
			}
			// Nothing here is see-through, so the fourth number holds how far the wind bends this corner and how
			// loose it is, 256 steps each. `looks.ts` reads it back.
			col[q + 3] = 65535 - (sway ? steps(sway[i * 2]) * 256 + steps(sway[i * 2 + 1]) : still);
			const fx = facing[j];
			const fy = facing[j + 1];
			const fz = facing[j + 2];
			const nx = n[0] * fx + n[3] * fy + n[6] * fz;
			const ny = n[1] * fx + n[4] * fy + n[7] * fz;
			const nz = n[2] * fx + n[5] * fy + n[8] * fz;
			const long = 127 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
			norm[q] = Math.round(nx * long);
			norm[q + 1] = Math.round(ny * long);
			norm[q + 2] = Math.round(nz * long);
		}
		this.count += corners;
		return this;
	}

	/** One banana about twice `size` long. Unturned, it lies on its back with its middle at the given spot. */
	banana(size: number, x: number, y: number, z: number, turn?: Turn, color = PEEL) {
		for (const part of ['peel', 'ends'] as const)
			this.add(
				shape(`banana ${part}`, () => bananaShape(part)),
				part === 'peel' ? color : ENDS,
				x,
				y,
				z,
				turn,
				new Vector3(size, size, size)
			);
		return this;
	}

	/** A flat four-cornered patch, listed anticlockwise as seen from its front. */
	quad(a: Point, b: Point, c: Point, d: Point, color: string, low?: string) {
		const g = new BufferGeometry();
		g.setAttribute(
			'position',
			new BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]), 3)
		);
		g.computeVertexNormals();
		return this.add(g, color, 0, 0, 0, [0, 0, 0], one, low);
	}

	/** A box standing on `y`. */
	box(
		w: number,
		h: number,
		d: number,
		color: string,
		x: number,
		y: number,
		z: number,
		turn?: Turn
	) {
		return this.add(unit, color, x, y + h / 2, z, turn, new Vector3(w, h, d));
	}

	/** A cylinder, cone or prism standing on `y`. */
	cyl(
		top: number,
		bottom: number,
		h: number,
		color: string,
		x: number,
		y: number,
		z: number,
		sides = 12,
		turn?: Turn,
		low?: string
	) {
		const g = shape(
			`c${top},${bottom},${sides}`,
			() => new CylinderGeometry(top, bottom, 1, sides)
		);
		return this.add(g, color, x, y + h / 2, z, turn, new Vector3(1, h, 1), low);
	}

	ball(r: number, color: string, x: number, y: number, z: number, detail = 2, low?: string) {
		const g = shape(`b${detail}`, () => new IcosahedronGeometry(1, detail));
		return this.add(g, color, x, y, z, [0, 0, 0], new Vector3(r, r, r), low);
	}

	ring(
		r: number,
		thick: number,
		color: string,
		x: number,
		y: number,
		z: number,
		turn?: Turn,
		arc = 7
	) {
		const g = shape(
			`r${r},${thick},${arc}`,
			() => new TorusGeometry(r, thick, 5, 10, Math.min(arc, Math.PI * 2))
		);
		return this.add(g, color, x, y, z, turn);
	}

	/** A straight pole or rope from one point to another. */
	rod(from: Point, to: Point, thick: number, color: string, sides = 5, end = thick) {
		const a = new Vector3(...from);
		const way = new Vector3(...to).sub(a);
		const long = way.length();
		const turn = new Euler().setFromQuaternion(
			new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.clone().normalize())
		);
		const g = shape(`c${end},${thick},${sides}`, () => new CylinderGeometry(end, thick, 1, sides));
		a.addScaledVector(way, 0.5);
		return this.add(g, color, a.x, a.y, a.z, [turn.x, turn.y, turn.z], new Vector3(1, long, 1));
	}

	/** Moves the faces that pass `test` into a batch of their own. It gets the 9 numbers of the 3 corners, from `i` on. */
	take(test: (corners: Float32Array, i: number) => boolean) {
		const out = new Batch();
		out.fit(this.count);
		let kept = 0;
		for (let i = 0; i < this.count; i += 3) {
			const goes = test(this.pos, i * 3);
			const to = goes ? out : this;
			const at = goes ? out.count : kept;
			for (let k = 0; k < 9; k++) to.pos[at * 3 + k] = this.pos[i * 3 + k];
			for (let k = 0; k < 12; k++) {
				to.norm[at * 4 + k] = this.norm[i * 4 + k];
				to.col[at * 4 + k] = this.col[i * 4 + k];
			}
			if (goes) out.count += 3;
			else kept += 3;
		}
		this.count = kept;
		return out;
	}

	/**
	 * Cuts every face that is long on the ground into shorter ones, because only corners follow the round ground. An
	 * edge that two faces share is cut at the same place in both.
	 */
	fine(most = 0.95) {
		const old = this.count;
		const { pos, norm, col } = this;
		const done = new Batch();
		type Corner = { p: number[]; n: number[]; c: number[] };
		const read = (i: number): Corner => ({
			p: [...pos.subarray(i * 3, i * 3 + 3)],
			n: [...norm.subarray(i * 4, i * 4 + 4)],
			c: [...col.subarray(i * 4, i * 4 + 4)]
		});
		const mid = (a: Corner, b: Corner): Corner => {
			const half = (p: number[], q: number[]) => p.map((v, k) => (v + q[k]) / 2);
			return { p: half(a.p, b.p), n: half(a.n, b.n), c: half(a.c, b.c) };
		};
		const long = (a: Corner, b: Corner) => Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]);
		const put = (corners: Corner[]) => {
			done.fit(3);
			for (const { p, n, c } of corners) {
				done.pos.set(p, done.count * 3);
				done.norm.set(n, done.count * 4);
				done.col.set(c, done.count * 4);
				done.count++;
			}
		};
		const cut = (a: Corner, b: Corner, c: Corner) => {
			const [ab, bc, ca] = [long(a, b), long(b, c), long(c, a)];
			const far = Math.max(ab, bc, ca);
			if (far <= most) return put([a, b, c]);
			if (far === ab) {
				const m = mid(a, b);
				cut(a, m, c);
				cut(m, b, c);
			} else if (far === bc) {
				const m = mid(b, c);
				cut(a, b, m);
				cut(a, m, c);
			} else {
				const m = mid(c, a);
				cut(a, b, m);
				cut(m, b, c);
			}
		};
		for (let i = 0; i < old; i += 3) {
			const flat = (j: number, k: number) =>
				Math.hypot(pos[j * 3] - pos[k * 3], pos[j * 3 + 2] - pos[k * 3 + 2]);
			if (Math.max(flat(i, i + 1), flat(i + 1, i + 2), flat(i + 2, i)) > most)
				cut(read(i), read(i + 1), read(i + 2));
			else {
				done.fit(3);
				done.pos.set(pos.subarray(i * 3, i * 3 + 9), done.count * 3);
				done.norm.set(norm.subarray(i * 4, i * 4 + 12), done.count * 4);
				done.col.set(col.subarray(i * 4, i * 4 + 12), done.count * 4);
				done.count += 3;
			}
		}
		[this.pos, this.norm, this.col, this.count] = [done.pos, done.norm, done.col, done.count];
		return this;
	}

	/** Makes the mesh and empties the batch. */
	build(material: Material, shadows = true) {
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(this.pos.slice(0, this.count * 3), 3));
		g.setAttribute('normal', new BufferAttribute(this.norm.slice(0, this.count * 4), 4, true));
		g.setAttribute('color', new BufferAttribute(this.col.slice(0, this.count * 4), 4, true));
		this.count = 0;
		this.pos = new Float32Array(0);
		this.norm = new Int8Array(0);
		this.col = new Uint16Array(0);
		const mesh = new Mesh(g, material);
		mesh.castShadow = mesh.receiveShadow = shadows;
		mesh.frustumCulled = false;
		mesh.customDepthMaterial = depth;
		return mesh;
	}
}

export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

export { seeded } from './rand';

/** For lanterns and fireflies: `looks.ts` gives whatever has exactly this colour the one of the lamps, which the dice change. */
export const LIT = '#ffffff';

export const ink = {
	// The island: moonlit blues, with earth and sand to warm them
	grass: '#10b4d2',
	grassLight: '#36cfe4',
	grassDark: '#0b94bf',
	rim: '#117a9c',
	rimEdge: '#0a4f78',
	rock: '#0a3a56',
	rockDeep: '#052339',
	earth: '#5a4517',
	sand: '#b3a262',
	sandLight: '#cbbb7c',
	river: '#0b5688',
	foam: '#38d3ee',
	white: '#dff6fb',
	// Leaves
	leaf: '#0a7d68',
	leafLight: '#17a27c',
	leafDark: '#06504f',
	lime: '#5fae5a',
	bark: '#5a4632',
	barkDark: '#3a2f2a',
	fruit: '#f2a72e',
	flower: '#ff7a5c',
	stone: '#3f7f8c',
	stoneDark: '#2a6072',
	// Rooms
	wall: '#d2ccc0',
	wood: '#a8633a',
	woodTop: '#c47a48',
	woodDark: '#6f3b22',
	woodDeep: '#4f2a1a',
	woodLight: '#e6b272',
	bamboo: '#c9a95c',
	grain: '#8c4e2c',
	steel: '#3d566b',
	steelLight: '#5f7f96',
	orange: '#ef9a34',
	red: '#c93a3f',
	navy: '#27405c',
	paper: '#f7efd9',
	gold: '#f0bf45',
	dark: '#1b2a35'
};
