import {
	CanvasTexture,
	Group,
	Matrix4,
	Mesh,
	MeshBasicMaterial,
	NearestFilter,
	PlaneGeometry,
	SRGBColorSpace,
	Vector3,
	type Camera,
	type Material
} from 'three';
import { out, round, SPACE, type Flat } from './globe';
import { keeps } from './glow';
import { ground } from './islands/plan';
import { Batch, ink, LIT } from './kit';

const WIDE = 4.7;
const TALL = 1.2;
/** How high the middle of the board is above the ground, so that monkeys pass below it. */
const HIGH = 3.3;
/** The least that the top of the board points up on the screen, so that it leans but never hangs upside down. */
const UPRIGHT = 0.4;

/** The name, painted on the wood. `ready` is called when the page's font has loaded. */
function painted(name: string, ready: () => void) {
	const c = document.createElement('canvas');
	c.width = 256;
	c.height = 64;
	const g = c.getContext('2d')!;
	const map = new CanvasTexture(c);
	map.colorSpace = SRGBColorSpace;
	map.magFilter = NearestFilter;
	const write = () => {
		g.clearRect(0, 0, c.width, c.height);
		g.font = '600 50px "Pixelify Sans Variable", "Trebuchet MS", sans-serif';
		g.textAlign = 'center';
		g.fillStyle = '#2b140b';
		g.fillText(name, 128, 51, 248);
		g.fillStyle = '#ffe9b8';
		g.fillText(name, 128, 48, 248);
		map.needsUpdate = true;
	};
	write();
	document.fonts.load('600 50px "Pixelify Sans Variable"', name).then(() => {
		write();
		ready();
	});
	return keeps(new MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}

/**
 * The name of a planet on a wooden board. Its post is planted in the ground at `at`, a place on the flat map, and goes
 * around with the planet. The board turns and tips on its post, so that the name always faces you.
 */
export function sign(
	at: Flat,
	name: string,
	paint: string,
	looks: { board: Material; glow: Material },
	ready: () => void
) {
	// Stones and earth hold the post
	const foot = new Batch();
	foot.cyl(0.13, 0.18, HIGH + 0.75, ink.woodDark, 0, -0.4, 0, 7);
	foot.cyl(0.02, 0.2, 0.22, paint, 0, HIGH + 0.35, 0, 7);
	foot.cyl(0.3, 0.62, 0.24, ink.earth, 0, -0.08, 0, 8);
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * Math.PI * 2;
		foot.ball(0.15 + (i % 3) * 0.03, ink.stone, Math.sin(a) * 0.5, 0.05, Math.cos(a) * 0.5, 0);
	}
	const b = new Batch();
	const shine = new Batch();
	for (let i = 0; i < 3; i++)
		b.box(
			WIDE + [0.1, 0.22, 0][i],
			TALL / 3 - 0.03,
			0.12,
			['#8a4b2b', '#9c5a34', '#8a4b2b'][i],
			0,
			(i * TALL) / 3 - TALL / 2,
			0
		);
	for (const y of [-TALL / 2 - 0.09, TALL / 2 - 0.05])
		b.box(WIDE + 0.3, 0.13, 0.2, paint, 0, y, 0.01);
	for (const s of [-1, 1]) {
		const x = s * (WIDE / 2 + 0.05);
		b.box(0.15, TALL + 0.1, 0.22, paint, x, -TALL / 2 - 0.05, 0.01);
		const end = x + s * 0.36;
		b.box(0.46, 0.07, 0.07, ink.woodDark, x + s * 0.2, TALL / 2 - 0.24, 0.03);
		b.cyl(0.05, 0.2, 0.12, ink.bamboo, end, TALL / 2 - 0.42, 0.05, 6);
		shine.cyl(0.14, 0.11, 0.28, LIT, end, TALL / 2 - 0.7, 0.05, 6);
	}
	const words = new Mesh(new PlaneGeometry(4.4, 1.1), painted(name, ready));
	words.frustumCulled = false;
	const wood = b.build(looks.board, false);
	const lamps = shine.build(looks.glow, false);
	const post = foot.build(looks.board, false);
	const board = new Group();
	board.add(wood, lamps);
	const up = out(at);
	post.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), up);
	const [side, over, front, turn] = [new Vector3(), new Vector3(), new Vector3(), new Matrix4()];
	return {
		parts: [post, board, words],
		/** Puts it where its place on the planet is now, and turns the board to this camera. */
		turn(camera: Camera) {
			const high = ground(at.x, at.z);
			round(at, high, post.position).z += SPACE;
			front.set(0, 0, 1).applyQuaternion(camera.quaternion);
			// Leans the way the post does, as far as it can be seen from here
			over.set(0, 1, 0).applyQuaternion(camera.quaternion);
			over.multiplyScalar(Math.max(0, UPRIGHT - up.dot(over))).add(up);
			side.crossVectors(over, front).normalize();
			over.crossVectors(front, side);
			board.quaternion.setFromRotationMatrix(turn.makeBasis(side, over, front));
			words.quaternion.copy(board.quaternion);
			// In front of the post
			round(at, high + HIGH, words.position).addScaledVector(front, 0.26);
			board.position.copy(words.position).z += SPACE;
			// Drawn by a plain material, which knows nothing of the flat maps
			words.translateZ(0.12);
		}
	};
}
