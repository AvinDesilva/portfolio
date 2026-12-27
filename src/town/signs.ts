import {
	CanvasTexture,
	InstancedMesh,
	Matrix4,
	MeshBasicMaterial,
	PlaneGeometry,
	SRGBColorSpace,
	Vector3
} from 'three';
import { ink, LIT, seeded, type Batch } from './kit';
import { rim } from './land';
import { bough, strongVine } from './plants';

const WIDE = 5.6;
const TALL = 1.6;
/** Height of the middle of a board: just under the grass, against the cliff. */
const MIDDLE = -1.5;

/** Where a sign hangs, seen from the middle of its island, and which way it faces. */
export type Hook = [x: number, z: number, turn: number];

/** The name, cut into the wood and painted. `ready` is called when the page's font has loaded. */
function painted(name: string, ready: () => void) {
	const c = document.createElement('canvas');
	c.width = 1024;
	c.height = 256;
	const g = c.getContext('2d')!;
	const map = new CanvasTexture(c);
	map.colorSpace = SRGBColorSpace;
	map.anisotropy = 8;
	const write = () => {
		g.clearRect(0, 0, c.width, c.height);
		g.font = '750 208px "Gabarito Variable", "Trebuchet MS", sans-serif';
		g.textAlign = 'center';
		g.textBaseline = 'alphabetic';
		g.fillStyle = '#2b140b';
		g.fillText(name, 512, 192, 980);
		g.fillStyle = '#ffe9b8';
		g.fillText(name, 512, 184, 980);
		map.needsUpdate = true;
	};
	write();
	document.fonts.load('750 100px "Gabarito Variable"', name).then(() => {
		write();
		ready();
	});
	return new MeshBasicMaterial({ map, transparent: true, depthWrite: false });
}

/** How far inside the cliff the boughs begin, where there is grass all around the island. */
const ROOTED = 1.05;
/** Thickness of the boughs. */
const BOUGH = 0.12;

/** How far behind a sign the grass is firm enough for a bough, `side` along it. */
function firm([x, z, turn]: Hook, side: number) {
	const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
	let back = 0;
	for (; back < 6; back += 0.05) {
		const [px, pz] = [x + cos * side - sin * back, z - sin * side - cos * back];
		if (rim(Math.atan2(pz, px)) - Math.hypot(px, pz) > ROOTED) break;
	}
	return back;
}

/** A bough from the grass out over one end of a sign, and the vines that hold the board there. */
function holdUp(b: Batch, hook: Hook, s: number) {
	const post = s * (WIDE / 2 + 0.06);
	const head = MIDDLE + TALL / 2;
	const foot = MIDDLE - TALL / 2;
	const back = firm(hook, post);
	bough(
		b,
		[
			new Vector3(post - s * 0.25, -0.12, -back),
			new Vector3(post - s * 0.2, 0.05, -back + 0.35),
			new Vector3(post - s * 0.05, 0.13, -back * 0.45),
			new Vector3(post, 0.1, 0),
			new Vector3(post + s * 0.06, 0.2, 0.4)
		],
		BOUGH
	);
	/** A point on the way round the bough, or round the post at the end of the frame. */
	const over = (a: number, z: number) =>
		new Vector3(post + s * Math.sin(a) * 0.17, 0.1 + Math.cos(a) * 0.17, z);
	const round = (a: number, y: number) =>
		new Vector3(post + s * Math.sin(a) * 0.17, y, 0.01 + Math.cos(a) * 0.2);
	// One winds along the bough, down around the post, and hangs on below the board
	const long: Vector3[] = [];
	for (let i = 0; i <= 8; i++) long.push(over(i * 1.4, -0.75 + i * 0.09));
	const turns = 11;
	for (let i = 0; i <= turns; i++)
		long.push(round(0.5 + i * 1.25, head + 0.12 - (i / turns) * (TALL + 0.2)));
	const end = long[long.length - 1];
	for (let i = 1; i <= 4; i++)
		long.push(new Vector3(end.x + Math.sin(i * 1.7) * 0.05, end.y - i * 0.24, end.z * 0.8));
	strongVine(b, long, 0.042, 0.12, foot);
	// Two more go straight from the bough to the frame and are tied around both
	for (const x of [-0.07, 0.09]) {
		const line = [];
		for (let i = 0; i <= 5; i++) line.push(over(1 + i * 1.05, x * 1.6));
		line.push(new Vector3(post + x, -0.25, 0.12), new Vector3(post + x, head + 0.12, 0.14));
		line.push(new Vector3(post + x, head - 0.12, 0.15), new Vector3(post + x, head - 0.2, 0.05));
		strongVine(b, line, 0.045, 1, foot);
	}
}

/** Wooden boards that hang on vines over the cliff, one for each side an island is seen from. */
export function hangSigns(
	b: Batch,
	glow: Batch,
	{ name, paint, signs }: { name: string; paint: string; signs: Hook[] }
) {
	const rand = seeded(name.length * 7);
	for (const hook of signs) {
		const [x, z, turn] = hook;
		b.at(x, 0, z, turn, () => {
			const foot = MIDDLE - TALL / 2;
			// Three planks on two battens, in a painted frame
			for (let i = 0; i < 3; i++)
				b.box(
					WIDE + rand() * 0.24,
					TALL / 3 - 0.03,
					0.12,
					[ink.wood, '#9c5a34', ink.wood][i],
					(rand() - 0.5) * 0.12,
					foot + (i * TALL) / 3,
					0
				);
			for (const y of [foot - 0.08, foot + TALL - 0.06])
				b.box(WIDE + 0.36, 0.14, 0.2, paint, 0, y, 0.01);
			for (const s of [-1, 1]) {
				b.box(0.16, TALL + 0.1, 0.22, paint, s * (WIDE / 2 + 0.06), foot - 0.05, 0.01);
				for (const y of [foot - 0.01, foot + TALL + 0.01])
					b.ball(0.07, ink.gold, s * (WIDE / 2 + 0.06), y, 0.13, 1);
				holdUp(b, hook, s);
				// A lantern at each end lights it
				const end = s * (WIDE / 2 + 0.42);
				b.box(0.5, 0.07, 0.07, ink.woodDark, s * (WIDE / 2 + 0.26), foot + TALL - 0.2, 0.05);
				b.cyl(0.05, 0.2, 0.12, ink.bamboo, end, foot + TALL - 0.42, 0.05, 8);
				glow.cyl(0.14, 0.11, 0.28, LIT, end, foot + TALL - 0.7, 0.05, 8);
				b.cyl(0.14, 0.14, 0.04, ink.bamboo, end, foot + TALL - 0.74, 0.05, 8);
			}
		});
	}
}

/** The words on all boards of an island, in one draw. `ready` is called when the page's font has loaded. */
export function lettering({ name, signs }: { name: string; signs: Hook[] }, ready: () => void) {
	const mesh = new InstancedMesh(
		new PlaneGeometry(WIDE * 0.9, (WIDE * 0.9) / 4),
		painted(name, ready),
		signs.length
	);
	signs.forEach(([x, z, turn], i) =>
		mesh.setMatrixAt(
			i,
			new Matrix4()
				.makeRotationY(turn)
				.setPosition(x + Math.sin(turn) * 0.075, MIDDLE, z + Math.cos(turn) * 0.075)
		)
	);
	return mesh;
}

/** Larger than the boards, so that a finger finds them. */
export function signTargets(b: Batch, hooks: Hook[]) {
	for (const [x, z, turn] of hooks)
		b.at(x, 0, z, turn, () =>
			b.box(WIDE + 1, TALL + 0.9, 0.5, '#fff', 0, MIDDLE - TALL / 2 - 0.4, 0)
		);
	return b;
}
