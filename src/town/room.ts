import type { Batch } from './kit';

/** Size of one field of the map, and how far it reaches from the middle of an island. */
const CELL = 0.1;
const REACH = 10;
const WIDE = Math.ceil((2 * REACH) / CELL);
/** Between these heights something is in the way of arms and tails. */
const LOW = 0.24;
const HIGH = 1.2;

/** Knows how much room there is around any place on an island, from the furniture and walls that were built there. */
export class Room {
	/** How far it is from the middle of each field to something solid. */
	private far = new Float32Array(WIDE * WIDE).fill(REACH);

	constructor(...batches: Batch[]) {
		const { far } = this;
		for (const batch of batches)
			batch.solid(LOW, HIGH, CELL, (x, z) => {
				const i = field(x, z);
				if (i >= 0) far[i] = 0;
			});
		// Hands on the shortest distance from field to field, once there and once back
		const [near, slant] = [CELL, CELL * Math.SQRT2];
		const spread = (from: number, to: number, step: number) => {
			const [back, up] = [-step, -step * WIDE];
			for (let i = from; i !== to; i += step) {
				const x = i % WIDE;
				if (x === 0 || x === WIDE - 1) continue;
				far[i] = Math.min(
					far[i],
					(far[i + back] ?? REACH) + near,
					(far[i + up] ?? REACH) + near,
					(far[i + up + 1] ?? REACH) + slant,
					(far[i + up - 1] ?? REACH) + slant
				);
			}
		};
		spread(0, far.length, 1);
		spread(far.length - 1, -1, -1);
	}

	/** How far it is from here to anything solid. */
	gap(x: number, z: number) {
		const i = field(x, z);
		return i < 0 ? REACH : this.far[i];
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

function field(x: number, z: number) {
	const [i, k] = [Math.floor((x + REACH) / CELL), Math.floor((z + REACH) / CELL)];
	return i < 0 || k < 0 || i >= WIDE || k >= WIDE ? -1 : k * WIDE + i;
}
