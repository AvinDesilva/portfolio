import {
	BufferAttribute,
	BufferGeometry,
	Color,
	DynamicDrawUsage,
	Vector3,
	type Object3D
} from 'three';
import { smooth } from './ease';

/** From the shoulder to the tip, and how thick it is there. */
const LONG = 1.62;
const THICK = 0.055;
/** How much thicker it is at the shoulder. */
const FLESH = 0.12;
const TURN = Math.PI * 2;
/** How many rings a wing is made of, and how many points go round each. The points come in pairs, above and below. */
const RINGS = 26;
const ROUND = 32;
/** Where the dark feathers begin, as part of its length. */
const DARK = 0.66;
/** How much of the dark part the front and the back edge lack, which makes the tip round. */
const TIP = { front: 0.55, back: 0.8 };
/** Where on the way from the front to the back edge the wing is longest. */
const LONGEST = 0.36;

/** Up to where along it a wing is still part of the shoulder, and how many of the rings that takes. */
const SHOULDER = 0.3;
const ROOTS = 11;
/**
 * The patch of the body that a wing grows out of, as if the body were a ball of size 1: its middle, and how far it
 * reaches up and to the front.
 */
const PATCH = { y: 0.26, z: 0.08, high: 0.5, long: 0.66 };

/** How deep a wing starts under the surface of the body. */
const SUNK = 0.96;

/** Along the wing: closer together at the shoulder and the tip, and with two rings where the colour changes. */
const rings = Array.from({ length: RINGS }, (_, i) => {
	if (i < ROOTS) return (SHOULDER * i) / (ROOTS - 1);
	const k = (i - ROOTS + 1) / (RINGS - ROOTS);
	return SHOULDER + (1 - SHOULDER) * (k + 0.18 * k * (1 - k));
});
const edge = rings.findIndex((u) => u > DARK);
rings[edge - 1] = DARK - 0.004;
rings[edge] = DARK + 0.004;

/** The front and the back edge of a wing at `u` along it, seen from the shoulder. */
const front = (u: number) =>
	0.22 + 0.1 * Math.sin(Math.min(1, u * 1.15) * Math.PI) - 0.24 * u ** 2.4;
const back = (u: number) => -0.27 - 0.05 * Math.sin(u * Math.PI) + 0.06 * u ** 2;

/** Steps in which the line along a wing is worked out. */
const STEPS = 30;
const line = new Float32Array((STEPS + 1) * 3);
const p = new Vector3();
const root = new Vector3();
const through = new Vector3();
const ACROSS = new Vector3(1, 0, 0);

/** The body that wings grow out of: a ball, stretched to a size and leaning back. */
export interface Trunk {
	size: [number, number, number];
	lean: number;
}

/** How a wing is bent at one moment. */
export interface Bend {
	/** Where in its beat it is, in radians: 0 with the wings all the way up. */
	phase: number;
	/** How strongly it beats. */
	power: number;
	/** From 0 for spread to 1 for folded. */
	fold: number;
}

/**
 * Two wings in one soft skin. Each hangs on a joint at its shoulder, which turns all of it. What bends inside of it is
 * worked out here, ring by ring, so there is no elbow to be seen and the tip trails behind. The first ring stays on the
 * body and catches the same light, so there is no seam either.
 */
export class Wings {
	geometry = new BufferGeometry();
	private place = new BufferAttribute(new Float32Array(2 * RINGS * ROUND * 3), 3);

	private folded = false;

	/** `shoulders` are the left and the right one, seen from `on`. */
	constructor(
		public on: Object3D,
		private trunk: Trunk,
		private shoulders: { joint: Object3D; side: number }[],
		light: string,
		dark: string
	) {
		const colors = new Float32Array(this.place.array.length);
		const index: number[] = [];
		const [pale, deep] = [new Color(light), new Color(dark)];
		shoulders.forEach(({ side }, w) => {
			for (let i = 0; i < RINGS; i++)
				for (let j = 0; j < ROUND; j++) {
					const a = (w * RINGS + i) * ROUND + j;
					(rings[i] < DARK ? pale : deep).toArray(colors, a * 3);
					if (i === RINGS - 1) continue;
					const b = (w * RINGS + i) * ROUND + ((j + 1) % ROUND);
					const [c, d] = [a + ROUND, b + ROUND];
					// The other wing is a mirror image, so its faces go round the other way.
					if (side < 0) index.push(a, b, c, b, d, c);
					else index.push(a, c, b, b, c, d);
				}
		});
		this.place.setUsage(DynamicDrawUsage);
		this.geometry.setAttribute('position', this.place);
		this.geometry.setAttribute('color', new BufferAttribute(colors, 3));
		this.geometry.setIndex(index);
	}

	/** Bends both wings. The joints have to be in place. */
	bend({ phase, power, fold }: Bend) {
		// Nothing bends while they stay folded.
		if (fold === 1 && this.folded) return;
		this.folded = fold === 1;
		// The line along the middle of a wing: how far out, how high, and which way it goes there
		let [x, y, angle] = [0, 0, 0];
		for (let i = 0; i <= STEPS; i++) {
			line.set([x, y, angle], i * 3);
			const u = i / STEPS;
			// A stroke starts at the shoulder and runs out to the tip, which bends the most.
			const wave = Math.sin(phase - u * 1.1) * 0.95 - 0.2;
			angle += (wave * power * (1 - fold) * (0.35 + 1.3 * u) - fold * 0.35) / STEPS;
			x += (Math.cos(angle) * LONG) / STEPS;
			y += (Math.sin(angle) * LONG) / STEPS;
		}
		const { size, lean } = this.trunk;
		/** The point of a wing at `u` along it and `around` it. */
		const skin = (to: Vector3, joint: Object3D, side: number, u: number, around: number) => {
			const at = Math.min(STEPS - 1, Math.floor(u * STEPS));
			const past = u * STEPS - at;
			const between = (k: number) =>
				line[at * 3 + k] + (line[at * 3 + 3 + k] - line[at * 3 + k]) * past;
			const [a, b, c] = [between(0), between(1), between(2)];
			const thick = u === 1 ? 0 : THICK * Math.sqrt(1 - u * 0.75) + FLESH * (1 - u) ** 5;
			const over = Math.sin(around) * thick;
			const v = (1 - Math.cos(around)) / 2;
			return to
				.set(
					side * (a - Math.sin(c) * over),
					b + Math.cos(c) * over,
					front(u) + (back(u) - front(u)) * v
				)
				.applyMatrix4(joint.matrix);
		};
		/** Keeps a point of the skin outside the body, its outer side a bit further than the inner one. */
		const clear = (to: Vector3, around: number, k: number) => {
			to.applyAxisAngle(ACROSS, -lean).set(to.x / size[0], to.y / size[1], to.z / size[2]);
			const least = SUNK + (1.07 + Math.sin(around) * 0.05 - SUNK) * smooth(k * 2.5);
			const far = to.length();
			if (far < least) to.multiplyScalar(least / far);
			return to.set(to.x * size[0], to.y * size[1], to.z * size[2]).applyAxisAngle(ACROSS, lean);
		};
		const { place } = this;
		const eachRoot = (what: (i: number, k: number, joint: Object3D, side: number) => void) =>
			this.shoulders.forEach(({ joint, side }, w) => {
				for (let i = 0; i < ROOTS; i++)
					for (let j = 0; j < ROUND; j++) {
						const around = (j / ROUND) * TURN;
						// Folded, the front edge is below, and so is where it grows from.
						const from = around - (fold * Math.PI) / 2;
						root.set(
							0,
							PATCH.y + PATCH.high * Math.sin(from),
							PATCH.z + PATCH.long * Math.cos(from)
						);
						root.x = side * Math.sqrt(Math.max(0, 1 - root.lengthSq()));
						what((w * RINGS + i) * ROUND + j, i / (ROOTS - 1), joint, side);
					}
			});
		this.shoulders.forEach(({ joint, side }, w) => {
			joint.updateMatrix();
			for (let i = ROOTS; i < RINGS; i++)
				for (let j = 0; j < ROUND; j++) {
					const around = (j / ROUND) * TURN;
					const v = (1 - Math.cos(around)) / 2;
					const off = v < LONGEST ? 1 - v / LONGEST : (v - LONGEST) / (1 - LONGEST);
					const less = v < LONGEST ? TIP.front : TIP.back;
					const past = Math.max(0, rings[i] - DARK);
					const u = rings[i] - past * less * (1 - Math.sqrt(1 - Math.min(1, off) ** 2));
					clear(skin(p, joint, side, u, around), around, 1);
					place.setXYZ((w * RINGS + i) * ROUND + j, p.x, p.y, p.z);
				}
		});
		// The shoulder leaves the body along its side and curves out into the wing.
		eachRoot((n, k, joint, side) => {
			const around = ((n % ROUND) / ROUND) * TURN;
			// Just under the surface, so that no gap opens where the ball of the body is flat
			root.multiplyScalar(SUNK);
			root.set(root.x * size[0], root.y * size[1], root.z * size[2]).applyAxisAngle(ACROSS, lean);
			skin(through, joint, side, SHOULDER * 0.4, around);
			skin(p, joint, side, SHOULDER, around).multiplyScalar(k * k);
			p.addScaledVector(root, (1 - k) ** 2).addScaledVector(through, 2 * k * (1 - k));
			clear(p, around, k);
			place.setXYZ(n, p.x, p.y, p.z);
		});
		place.needsUpdate = true;
		this.geometry.computeVertexNormals();
		const light = this.geometry.attributes.normal;
		eachRoot((n, k) => {
			root.set(root.x / size[0], root.y / size[1], root.z / size[2]).normalize();
			root.applyAxisAngle(ACROSS, lean);
			p.fromBufferAttribute(light, n)
				.lerp(root, (1 - k) ** 2)
				.normalize();
			light.setXYZ(n, p.x, p.y, p.z);
		});
	}
}
