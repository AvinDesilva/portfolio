import {
	BufferAttribute,
	BufferGeometry,
	Color,
	Euler,
	Matrix4,
	Quaternion,
	SphereGeometry,
	Vector3
} from 'three';

/** How many points go round each ring, and how many rings are made from one slice to the next. */
const ROUND = 24;
const BETWEEN = 3;

/** One slice across a shape: how far along it is, how high its middle, half its width, and how far up and down. */
type Ring = [z: number, y: number, wide: number, up: number, down: number];

/** The head: round at the back, with a flat crown and a forehead that slopes into the bill. */
const skull: Ring[] = [
	[-0.25, 0.015, 0, 0, 0],
	[-0.22, 0.015, 0.085, 0.085, 0.085],
	[-0.15, 0.012, 0.148, 0.15, 0.145],
	[-0.06, 0.012, 0.176, 0.178, 0.165],
	[0.04, 0.012, 0.174, 0.17, 0.16],
	[0.12, 0.008, 0.15, 0.13, 0.135],
	[0.175, 0, 0.12, 0.092, 0.11],
	[0.215, -0.01, 0.07, 0.045, 0.08],
	[0.235, -0.015, 0, 0, 0]
];
/** The upper half of the bill, long and flat, which hooks down at the tip. */
const upper: Ring[] = [
	[0.12, 0.034, 0.096, 0.072, 0.03],
	[0.26, 0.024, 0.084, 0.058, 0.024],
	[0.45, 0.002, 0.064, 0.038, 0.018],
	[0.66, -0.028, 0.05, 0.03, 0.014],
	[0.82, -0.052, 0.052, 0.028, 0.013],
	[0.89, -0.063, 0.045, 0.028, 0.013]
];
/** A ridge along the top of it. */
const ridge: Ring[] = upper.map(([z, y, , up]) => [z + 0.012, y + up - 0.004, 0.016, 0.012, 0.01]);
const hook: Ring[] = [
	[0.872, -0.061, 0.046, 0.033, 0.015],
	[0.915, -0.073, 0.036, 0.033, 0.013],
	[0.946, -0.102, 0.022, 0.026, 0.012],
	[0.944, -0.136, 0, 0, 0]
];
/** The rim of the lower half, along both sides of the mouth. */
const jaw: Ring[] = upper.map(([z, y, wide, , down]) => [
	z,
	y - down - 0.004,
	wide * 1.02,
	0.01,
	0.014
]);
/** The pouch hangs under it, deepest near the face. */
const pouch: Ring[] = [
	[0.06, -0.02, 0, 0, 0],
	[0.14, -0.015, 0.092, 0.01, 0.135],
	[0.27, -0.018, 0.09, 0.01, 0.185],
	[0.4, -0.025, 0.074, 0.01, 0.17],
	[0.56, -0.042, 0.053, 0.01, 0.112],
	[0.72, -0.062, 0.042, 0.01, 0.06],
	[0.87, -0.082, 0.026, 0.008, 0.022],
	[0.9, -0.082, 0, 0, 0]
];

/** More rings between the slices, on a curve through them, so that no edge shows where one slice was. */
function soften(slices: Ring[]) {
	const rings: Ring[] = [];
	for (let i = 0; i < slices.length - 1; i++) {
		const four = [i - 1, i, i + 1, i + 2].map(
			(k) => slices[Math.max(0, Math.min(slices.length - 1, k))]
		);
		for (let step = 0; step < BETWEEN; step++) {
			const t = step / BETWEEN;
			rings.push(
				four[1].map((_, n) => {
					const [a, b, c, d] = four.map((ring) => ring[n]);
					const bend = 2 * a - 5 * b + 4 * c - d + (3 * b - 3 * c + d - a) * t;
					const value = b + 0.5 * t * (c - a + bend * t);
					// A width or a height never goes below nothing
					return n < 2 ? value : Math.max(0, value);
				}) as Ring
			);
		}
	}
	rings.push(slices[slices.length - 1]);
	return rings;
}

/** Colours of the bird's bill, from the face to the tip. */
const BILL = '#f2a03a';
const POUCH = '#f8c25a';
const RIDGE = '#e07f2c';
const HOOK = '#d9542b';
const MOUTH = '#a9551f';
const FACE = '#f6b54c';

/**
 * The whole head of a pelican, seen from where it joins the neck: skull, bill, pouch, eyes and crest in one skin
 * with a colour for each point, so that all of it takes one draw.
 */
export function headShape(white: string) {
	const at: number[] = [];
	const colors: number[] = [];
	const index: number[] = [];
	const color = new Color();
	const point = new Vector3();
	const add = (p: Vector3) => {
		at.push(p.x, p.y, p.z);
		colors.push(color.r, color.g, color.b);
	};
	const loft = (slices: Ring[], paint: string) => {
		const rings = soften(slices);
		const first = at.length / 3;
		color.set(paint);
		for (const [z, y, wide, up, down] of rings)
			for (let j = 0; j < ROUND; j++) {
				const a = (j / ROUND) * Math.PI * 2;
				const high = Math.cos(a);
				add(point.set(Math.sin(a) * wide, y + high * (high > 0 ? up : down), z));
			}
		for (let i = 0; i < rings.length - 1; i++)
			for (let j = 0; j < ROUND; j++) {
				const a = first + i * ROUND + j;
				const b = first + i * ROUND + ((j + 1) % ROUND);
				index.push(a, a + ROUND, b, b, a + ROUND, b + ROUND);
			}
	};
	const ball = new SphereGeometry(1, 16, 12);
	/** An egg shape of half the sizes given. */
	const egg = (paint: string, size: number[], where: number[], turn = [0, 0, 0]) => {
		const first = at.length / 3;
		color.set(paint);
		const place = new Matrix4().compose(
			new Vector3(...where),
			new Quaternion().setFromEuler(new Euler(...(turn as [number, number, number]))),
			new Vector3(...size)
		);
		const { position } = ball.attributes;
		for (let i = 0; i < position.count; i++)
			add(point.fromBufferAttribute(position, i).applyMatrix4(place));
		for (const i of ball.index!.array) index.push(first + i);
	};
	loft(skull, white);
	loft(upper, BILL);
	loft(ridge, RIDGE);
	loft(hook, HOOK);
	loft(jaw, MOUTH);
	loft(pouch, POUCH);
	for (const s of [-1, 1]) {
		// A patch of bare skin that runs from the bill round the eye
		egg(FACE, [0.028, 0.062, 0.115], [s * 0.148, 0.042, 0.085], [0.12, s * -0.12, 0]);
		egg('#8a4a14', [0.02, 0.052, 0.05], [s * 0.168, 0.056, 0.062]);
		egg('#17100a', [0.012, 0.037, 0.035], [s * 0.183, 0.056, 0.066]);
		egg('#ffffff', [0.006, 0.013, 0.013], [s * 0.194, 0.073, 0.08]);
		egg('#ffffff', [0.004, 0.006, 0.006], [s * 0.195, 0.042, 0.052]);
		// A soft brow, raised well clear of the eye, so that it never frowns
		egg(white, [0.03, 0.016, 0.055], [s * 0.152, 0.128, 0.055], [-0.14, 0, s * -0.5]);
		// A nostril
		egg(MOUTH, [0.006, 0.007, 0.035], [s * 0.05, 0.051, 0.33], [0.12, s * -0.08, 0]);
	}
	// A crest of soft feathers, swept back
	for (const [x, lift, long] of [
		[0, 0.55, 0.13],
		[-0.035, 0.3, 0.1],
		[0.035, 0.2, 0.09]
	])
		egg(
			'#f7d36b',
			[0.022, 0.026, long],
			[x, 0.168 + lift * 0.07, -0.13 - long * 0.4],
			[lift, 0, 0]
		);
	ball.dispose();

	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
	g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
	g.setIndex(index);
	g.computeVertexNormals();
	return g;
}
