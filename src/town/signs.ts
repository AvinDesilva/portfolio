import {
	CanvasTexture,
	Group,
	Mesh,
	MeshBasicMaterial,
	NearestFilter,
	PlaneGeometry,
	SRGBColorSpace,
	Vector3,
	type Camera,
	type Material
} from 'three';
import type { Port } from './ferry';
import { hearts, R, SPACE } from './globe';
import { keeps } from './glow';
import { Batch, ink, LIT } from './kit';

const WIDE = 5.2;
const TALL = 1.25;
/** How far below the middle of its planet a board hangs. */
const LOW = R + 2.7;

/** How far in front of the middle of its planet, so no plant covers it. How near something is doesn't show otherwise. */
const NEAR = 14;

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
 * The name of a planet on a wooden board that hangs below it from two vines. It faces you however the view is turned, as
 * the planet spins above it. It hides what is right behind it, so it is only there while all planets are shown.
 */
export function sign(
	id: Port,
	name: string,
	paint: string,
	looks: { board: Material; glow: Material },
	ready: () => void
) {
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
		// Vines, up into the ground of the planet
		const top = LOW - Math.sqrt(R ** 2 - x ** 2) + 0.5;
		let from = [x, TALL / 2 - 0.2, 0] as [number, number, number];
		for (let i = 1; i <= 7; i++) {
			const y = TALL / 2 - 0.2 + ((top - TALL / 2 + 0.2) * i) / 7;
			const to: typeof from = [x + Math.sin(i * 1.8) * 0.07, y, Math.cos(i * 1.8) * 0.07];
			b.rod(from, to, 0.05, ink.leafDark, 5);
			if (i % 2) b.ball(0.13, ink.leaf, to[0] + s * 0.1, to[1] - 0.06, to[2], 0);
			from = to;
		}
		const end = x + s * 0.36;
		b.box(0.46, 0.07, 0.07, ink.woodDark, x + s * 0.2, TALL / 2 - 0.24, 0.03);
		b.cyl(0.05, 0.2, 0.12, ink.bamboo, end, TALL / 2 - 0.42, 0.05, 6);
		shine.cyl(0.14, 0.11, 0.28, LIT, end, TALL / 2 - 0.7, 0.05, 6);
	}
	const words = new Mesh(new PlaneGeometry(4.6, 1.15), painted(name, ready));
	words.frustumCulled = false;
	const wood = b.build(looks.board, false);
	const lamps = shine.build(looks.glow, false);
	const board = new Group();
	board.add(wood, lamps);
	const down = new Vector3();
	return {
		board,
		words,
		/** Hangs it below its planet, as seen by this camera. */
		turn(camera: Camera, size: number) {
			down.set(0, -LOW, NEAR).applyQuaternion(camera.quaternion).add(hearts[id]);
			board.visible = words.visible = size > 0.01;
			for (const one of [board, words]) {
				one.position.copy(down);
				one.quaternion.copy(camera.quaternion);
				one.scale.setScalar(size);
			}
			board.position.z += SPACE;
			// Drawn by a plain material, which knows nothing of the flat maps
			words.translateZ(0.12);
		}
	};
}
