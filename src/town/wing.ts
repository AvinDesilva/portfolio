import {
	BufferAttribute,
	BufferGeometry,
	Color,
	DynamicDrawUsage,
	Vector3,
	type Object3D
} from 'three';

/** From the shoulder to the tip, and how thick it is there. */
const LONG = 1.62;
const THICK = 0.055;
/** How many rings a wing is made of, and how many points go round each. The points come in pairs, above and below. */
const RINGS = 20;
const ROUND = 32;
/** Where the dark feathers begin, as part of its length. */
const DARK = 0.66;
/** How much of the dark part the front and the back edge lack, which makes the tip round. */
const TIP = { front: 0.55, back: 0.8 };
/** Where on the way from the front to the back edge the wing is longest. */
const LONGEST = 0.36;

/** Halfway from the front to the back edge at the shoulder. */
const MIDDLE = -0.025;

/** Along the wing: closer together at the tip, and with two rings where the colour changes. */
const rings = Array.from({ length: RINGS }, (_, i) => {
	const k = i / (RINGS - 1);
	return k + 0.18 * k * (1 - k);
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
 * worked out here, ring by ring, so there is no elbow to be seen and the tip trails behind.
 */
export class Wings {
	geometry = new BufferGeometry();
	private place = new BufferAttribute(new Float32Array(2 * RINGS * ROUND * 3), 3);

	/** `shoulders` are the left and the right one, seen from `on`. */
	constructor(
		public on: Object3D,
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
					if (side > 0) index.push(a, b, c, b, d, c);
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
		this.shoulders.forEach(({ joint, side }, w) => {
			joint.updateMatrix();
			for (let i = 0; i < RINGS; i++)
				for (let j = 0; j < ROUND; j++) {
					const around = (j / ROUND) * Math.PI * 2;
					const v = (1 - Math.cos(around)) / 2;
					const off = v < LONGEST ? 1 - v / LONGEST : (v - LONGEST) / (1 - LONGEST);
					const less = v < LONGEST ? TIP.front : TIP.back;
					const past = Math.max(0, rings[i] - DARK);
					const u = rings[i] - past * less * (1 - Math.sqrt(1 - Math.min(1, off) ** 2));
					const at = Math.min(STEPS - 1, Math.floor(u * STEPS));
					const [a, b, c] = [0, 1, 2].map((k) => {
						const from = line[at * 3 + k];
						return from + (line[at * 3 + 3 + k] - from) * (u * STEPS - at);
					});
					const thick = THICK * Math.sqrt(1 - u * 0.75) * (i === RINGS - 1 ? 0 : 1);
					const over = Math.sin(around) * thick;
					// Folded, the shoulder is round, because then it shows.
					const wide = 1 - fold * (1 - Math.sqrt(1 - (1 - Math.min(1, u / 0.3)) ** 2));
					p.set(
						side * (a - Math.sin(c) * over),
						b + Math.cos(c) * over,
						MIDDLE + (front(u) + (back(u) - front(u)) * v - MIDDLE) * wide
					).applyMatrix4(joint.matrix);
					this.place.setXYZ((w * RINGS + i) * ROUND + j, p.x, p.y, p.z);
				}
		});
		this.place.needsUpdate = true;
		this.geometry.computeVertexNormals();
	}
}
