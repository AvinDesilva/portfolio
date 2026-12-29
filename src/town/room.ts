import type { Batch } from './kit';

import { chart, lap, ROUND } from './globe';

/** Size of one field of a map. */
const CELL = 0.1;
/** Between these heights something is in the way of arms and tails. */
const LOW = 0.24;
const HIGH = 1.2;
/** The band goes once around, and a little further at both ends. Each cap is a square around its pole. */
const BESIDE = 2;
const SIZES = {
	band: { x: ROUND / 2 + BESIDE, z: 7.5 },
	cap: { x: 10, z: 10 }
};
const MOST = 10;

/** One flat map of a planet, with its middle at `z`. */
class Sheet {
	private wide: number;
	private deep: number;
	/** How far it is from the middle of each field to something solid. */
	private far: Float32Array;

	constructor(private size: { x: number; z: number }) {
		this.wide = Math.ceil((2 * size.x) / CELL);
		this.deep = Math.ceil((2 * size.z) / CELL);
		this.far = new Float32Array(this.wide * this.deep).fill(MOST);
	}

	private field(x: number, z: number) {
		const i = Math.floor((x + this.size.x) / CELL);
		const k = Math.floor((z + this.size.z) / CELL);
		return i < 0 || k < 0 || i >= this.wide || k >= this.deep ? -1 : k * this.wide + i;
	}

	fill(x: number, z: number) {
		const i = this.field(x, z);
		if (i >= 0) this.far[i] = 0;
	}

	/** Hands on the shortest distance from field to field, once there and once back. */
	spread() {
		const { far, wide } = this;
		const [near, slant] = [CELL, CELL * Math.SQRT2];
		const go = (from: number, to: number, step: number) => {
			const [back, up] = [-step, -step * wide];
			for (let i = from; i !== to; i += step) {
				const x = i % wide;
				if (x === 0 || x === wide - 1) continue;
				far[i] = Math.min(
					far[i],
					(far[i + back] ?? MOST) + near,
					(far[i + up] ?? MOST) + near,
					(far[i + up + 1] ?? MOST) + slant,
					(far[i + up - 1] ?? MOST) + slant
				);
			}
		};
		go(0, far.length, 1);
		go(far.length - 1, -1, -1);
	}

	gap(x: number, z: number) {
		const i = this.field(x, z);
		return i < 0 ? MOST : this.far[i];
	}
}

/** Knows how much room there is around any place on a planet, from the furniture and plants that were built there. */
export class Room {
	/** The top, the band and the lower cap. */
	private sheets = [new Sheet(SIZES.cap), new Sheet(SIZES.band), new Sheet(SIZES.cap)];

	/** `ground` is how high the hills are at a place. */
	constructor(ground: (x: number, z: number) => number, ...batches: Batch[]) {
		for (const batch of batches)
			batch.solid(LOW, HIGH, CELL, ground, (x, z) => {
				const c = chart(z);
				const sheet = this.sheets[c + 1];
				if (!sheet) return;
				sheet.fill(x, z - c * 100);
				if (c) return;
				const here = lap(x);
				for (const by of [-ROUND, 0, ROUND]) sheet.fill(here + by, z);
			});
		for (const sheet of this.sheets) sheet.spread();
	}

	/** How far it is from here to anything solid. */
	gap(x: number, z: number) {
		const c = chart(z);
		return this.sheets[c + 1]?.gap(c ? x : lap(x), z - c * 100) ?? MOST;
	}

	/** How far something as `wide` as this to each side gets from here in a direction, at most `most`. */
	free(x: number, z: number, dx: number, dz: number, most: number, wide = CELL) {
		let d = 0;
		while (d < most) {
			const gap = this.gap(x + dx * d, z + dz * d);
			if (gap < wide) return d;
			d += Math.max(CELL / 2, gap - wide);
		}
		return most;
	}
}
