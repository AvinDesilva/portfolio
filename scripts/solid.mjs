/** Finds out how close a monkey comes to furniture, for `trial.mjs` and `planets.mjs`. */

/** Closest that the middle of a walking monkey may get to anything solid between these heights. Its body is 0.28 wide on each side. */
export const CLEAR = { gap: 0.3, low: 0.33, high: 0.95 };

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
export function nearest(x, z, list) {
	let best = Infinity;
	for (const t of list)
		if (Math.abs(t[0] - x) < 5 && Math.abs(t[2] - z) < 5)
			best = Math.min(best, toTriangle(x, z, t));
	return best;
}

/** The triangles that `wanted` picks by their corners, colour and how far the wind bends them. */
export function triangles({ pos, col, count }, wanted) {
	const list = [];
	for (let i = 0; i < count; i += 3) {
		const t = pos.slice(i * 3, i * 3 + 9);
		const [r, g, b, still] = [0, 1, 2, 3].map((k) => col[i * 4 + k] / 65535);
		if (wanted(t, [r, g, b], still === 1)) list.push(t);
	}
	return list;
}

/**
 * Everything solid at the height of a monkey's body, over the hills that `land` gives. Leaves, which move in the wind,
 * give way.
 */
export const solids = (batch, land) =>
	triangles(batch, (t, _, still) => {
		if (!still) return false;
		const [low, high] = [Math.min(t[1], t[4], t[7]), Math.max(t[1], t[4], t[7])];
		if (high < CLEAR.low - 1 || low > CLEAR.high + 1) return false;
		const ground = land(t[0], t[2]);
		return high - ground > CLEAR.low && low - ground < CLEAR.high;
	});
