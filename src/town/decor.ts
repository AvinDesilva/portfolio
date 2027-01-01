import { ink, LIT, seeded, type Batch } from './kit';
import { banana, fern } from './plants';
import { FLOOR } from './sites';

const PALE = '#e9edf5';
const RED = '#ef5a4a';

/** A wooden floor with a rim, and a lantern at two of its corners: the two away from the middle path, `side` of it. */
export function deck(
	b: Batch,
	glow: Batch,
	[cx, cz, w, d]: [number, number, number, number],
	boards: string[],
	trim: string,
	side = -1
) {
	b.box(w + 0.16, FLOOR - 0.03, d + 0.16, ink.woodDeep, cx, 0, cz);
	const rows = Math.round(d / 0.5);
	for (let r = 0; r < rows; r++) {
		let x = -w / 2;
		let k = r;
		while (x < w / 2 - 0.01) {
			const long = Math.min(0.9 + ((k * 7) % 5) * 0.2, w / 2 - x);
			b.box(
				long - 0.03,
				0.035,
				d / rows - 0.03,
				boards[(k * 3 + r) % boards.length],
				cx + x + long / 2,
				FLOOR - 0.03,
				cz - d / 2 + (d / rows) * (r + 0.5)
			);
			x += long;
			k++;
		}
	}
	for (const s of [-1, 1]) {
		b.box(0.1, 0.09, d + 0.2, trim, cx + s * (w / 2 + 0.05), FLOOR - 0.06, cz);
		b.box(w + 0.2, 0.09, 0.1, trim, cx, FLOOR - 0.06, cz + s * (d / 2 + 0.05));
		const [x, z] = [cx + s * (w / 2 - 0.08), cz + side * (d / 2 - 0.08)];
		b.cyl(0.04, 0.06, 1.5, ink.bamboo, x, FLOOR, z, 6);
		b.cyl(0.03, 0.17, 0.13, trim, x, FLOOR + 1.78, z, 6);
		glow.cyl(0.13, 0.1, 0.27, LIT, x, FLOOR + 1.5, z, 6);
	}
}

/** Where the rocket stands: a round floor with stripes, steps to its doors, lights around it and a mast. */
export function launchpad(b: Batch, glow: Batch) {
	b.cyl(2.3, 2.42, FLOOR - 0.03, ink.stoneDark, 0, 0, 0, 14);
	b.cyl(2.22, 2.22, 0.03, '#8b93a8', 0, FLOOR - 0.03, 0, 14);
	b.cyl(1.5, 1.5, 0.012, ink.gold, 0, FLOOR, 0, 14);
	b.cyl(1.36, 1.36, 0.014, '#6d7488', 0, FLOOR, 0, 14);
	for (let i = 0; i < 14; i++) {
		const a = ((i + 0.5) / 14) * Math.PI * 2;
		const [x, z] = [Math.sin(a) * 2.1, Math.cos(a) * 2.1];
		b.box(0.2, 0.1, 0.2, i % 2 ? RED : PALE, x, FLOOR, z, [0, a, 0]);
		glow.box(0.11, 0.07, 0.11, i % 2 ? '#ffb347' : LIT, x, FLOOR + 0.1, z, [0, a, 0]);
	}
	// The mast that holds the hose, between a door and the back, where the lid of the rocket swings open
	const mast = (4.5 / 14) * Math.PI * 2;
	b.at(0, FLOOR, 0, mast, () => {
		for (const s of [-0.2, 0.2])
			for (const d of [-0.2, 0.2]) b.box(0.06, 3.1, 0.06, RED, s, 0, 1.85 + d);
		for (let i = 0; i < 6; i++)
			for (const s of [-1, 1]) {
				b.rod([s * 0.2, i * 0.5, 1.65], [s * 0.2, i * 0.5 + 0.5, 2.05], 0.022, PALE, 4);
				b.rod(
					[-0.2, i * 0.5, 1.85 + s * 0.2],
					[0.2, i * 0.5 + 0.5, 1.85 + s * 0.2],
					0.022,
					PALE,
					4
				);
			}
		b.box(0.5, 0.08, 0.5, ink.stoneDark, 0, 3.1, 1.85);
		b.rod([0, 2.2, 1.65], [0, 2.05, 1.47], 0.05, ink.steel, 5);
	});
	glow.at(0, FLOOR, 0, mast, () => glow.ball(0.11, '#ff7a5c', 0, 3.3, 1.85, 1));
}

/** A small round floor for the rocket of the hero, with a cross to aim at. */
export function touchdown(b: Batch, glow: Batch) {
	b.cyl(1.25, 1.34, FLOOR - 0.03, ink.stoneDark, 0, 0, 0, 10);
	b.cyl(1.18, 1.18, 0.03, '#8b93a8', 0, FLOOR - 0.03, 0, 10);
	for (const a of [Math.PI / 4, -Math.PI / 4])
		b.box(1.7, 0.012, 0.16, ink.gold, 0, FLOOR, 0, [0, a, 0]);
	for (let i = 0; i < 5; i++) {
		const a = ((i + 0.5) / 5) * Math.PI * 2;
		const [x, z] = [Math.sin(a) * 1.08, Math.cos(a) * 1.08];
		b.box(0.16, 0.08, 0.16, RED, x, FLOOR, z, [0, a, 0]);
		glow.box(0.1, 0.06, 0.1, '#ffb347', x, FLOOR + 0.08, z, [0, a, 0]);
	}
}

/** A dish that listens to the stars, on three legs. */
export function dish(b: Batch, glow: Batch) {
	for (let i = 0; i < 3; i++) {
		const a = (i / 3) * Math.PI * 2;
		b.rod([Math.sin(a) * 0.7, 0, Math.cos(a) * 0.7], [0, 1, 0], 0.06, PALE, 5);
	}
	b.at(0, 1.1, 0, 0.5, () => {
		b.cyl(1.05, 0.25, 0.4, PALE, 0, 0, 0.1, 10, [0.7, 0, 0]);
		b.cyl(0.92, 0.2, 0.3, '#aab6cc', 0, 0.12, 0.2, 10, [0.7, 0, 0]);
		b.rod([0, 0.15, 0.12], [0, 0.95, 0.8], 0.03, RED, 4);
	});
	glow.at(0, 1.1, 0, 0.5, () => glow.ball(0.1, '#ff7a5c', 0, 1, 0.84, 1));
	b.box(0.5, 0.55, 0.36, ink.steel, 1.05, 0, 0.55);
	glow.box(0.34, 0.2, 0.02, '#7fe0a0', 1.05, 0.25, 0.74);
}

/** A small car with fat wheels and bananas on its back. */
export function buggy(b: Batch, glow: Batch) {
	b.at(0, 0, 0, 0.35, () => {
		b.box(1.9, 0.16, 0.9, PALE, 0, 0.42, 0);
		b.box(0.5, 0.34, 0.8, RED, 0.72, 0.56, 0);
		b.box(0.5, 0.12, 0.7, ink.navy, -0.05, 0.58, 0);
		b.box(0.1, 0.55, 0.7, ink.navy, -0.3, 0.62, 0, [0, 0, 0.15]);
		b.rod([0.5, 0.85, 0], [0.24, 1.12, 0], 0.03, ink.steel, 4);
		for (const x of [-0.68, 0.68])
			for (const z of [-0.58, 0.58]) {
				b.cyl(0.36, 0.36, 0.26, ink.dark, x, 0.23, z, 9, [Math.PI / 2, 0, 0]);
				b.cyl(0.17, 0.17, 0.3, ink.gold, x, 0.21, z, 7, [Math.PI / 2, 0, 0]);
			}
		b.box(0.55, 0.3, 0.75, ink.woodTop, -0.7, 0.58, 0);
		for (let i = 0; i < 4; i++) b.banana(0.22, -0.7, 0.92, -0.25 + i * 0.17, [0, 0.4, 0]);
		b.rod([-0.92, 0.6, 0.35], [-0.92, 1.7, 0.35], 0.018, ink.steel, 4);
		b.box(0.36, 0.22, 0.02, ink.orange, -0.73, 1.46, 0.35);
	});
	glow.at(0, 0, 0, 0.35, () => {
		for (const z of [-0.26, 0.26]) glow.box(0.04, 0.14, 0.18, LIT, 0.98, 0.66, z);
	});
	// Its tracks
	for (const z of [-0.2, 1]) b.box(0.9, 0.012, 0.2, ink.earth, -1.5, 0.004, z - 0.1, [0, 0.35, 0]);
}

/** Two wings that catch the light, and the batteries between them. */
export function panels(b: Batch, glow: Batch) {
	for (const x of [-1.05, 1.05]) {
		b.cyl(0.05, 0.08, 0.7, ink.steel, x, 0, 0, 6);
		b.at(x, 0.72, 0, 0, () => {
			b.box(1.55, 0.06, 1.15, PALE, 0, 0, 0, [0.5, 0, 0]);
			for (let i = 0; i < 4; i++)
				for (let k = 0; k < 3; k++) {
					const [u, v] = [-0.56 + i * 0.375, -0.35 + k * 0.35];
					b.box(
						0.34,
						0.03,
						0.31,
						i % 2 === k % 2 ? '#27409c' : '#3558c4',
						u,
						0.045 - v * 0.48,
						v * 0.88,
						[0.5, 0, 0]
					);
				}
		});
	}
	b.box(0.42, 0.5, 0.5, ink.orange, 0, 0, -0.1);
	for (let i = 0; i < 3; i++) glow.box(0.24, 0.06, 0.02, '#7fe0a0', 0, 0.12 + i * 0.12, 0.16);
	b.rod([-0.95, 0.3, 0], [-0.2, 0.2, 0], 0.025, ink.dark, 4);
	b.rod([0.95, 0.3, 0], [0.2, 0.2, 0], 0.025, ink.dark, 4);
}

/** A flag that somebody has put up, with a banana on it. */
export function flag(b: Batch, color: string) {
	b.ball(0.35, ink.stone, 0, 0, 0, 0, ink.stoneDark);
	b.cyl(0.035, 0.045, 2.2, PALE, 0, 0, 0, 6);
	b.ball(0.08, ink.gold, 0, 2.25, 0, 1);
	b.box(1.1, 0.7, 0.03, color, 0.57, 1.45, 0);
	b.box(1.1, 0.03, 0.04, PALE, 0.57, 2.14, 0);
	for (const z of [-0.05, 0.05]) b.banana(0.2, 0.57, 1.78, z, [Math.PI / 2, 0, 0]);
}

/** Crystals that shine, in a ring of stones. */
export function crystals(b: Batch, glow: Batch) {
	const rand = seeded(19);
	for (let i = 0; i < 10; i++) {
		const a = (i / 10) * Math.PI * 2;
		b.ball(
			0.2 + rand() * 0.14,
			ink.stone,
			Math.sin(a) * 1.35,
			0,
			Math.cos(a) * 1.1,
			0,
			ink.stoneDark
		);
	}
	for (const [x, z, h, r, color] of [
		[0, 0, 1.7, 0.3, '#8df3ff'],
		[-0.42, 0.18, 1.1, 0.22, '#58c8f0'],
		[0.4, 0.22, 1.2, 0.24, '#b7a2ff'],
		[0.2, -0.4, 0.9, 0.2, '#58c8f0'],
		[-0.32, -0.36, 0.75, 0.18, '#b7a2ff'],
		[0.75, -0.1, 0.55, 0.15, '#8df3ff']
	] as const) {
		const lean: [number, number, number] = [z * 0.5, 0, -x * 0.5];
		glow.cyl(r, r * 0.75, h * 0.7, color, x, -0.05, z, 5, lean);
		glow.cyl(0, r, h * 0.3, '#e6fbff', x * 1.55, h * 0.68, z * 1.55, 5, lean);
	}
}

/** A big telescope, and star maps beside it. */
export function telescope(b: Batch, glow: Batch) {
	b.cyl(0.75, 0.85, 0.16, ink.woodDark, 0, 0, 0, 9);
	for (let i = 0; i < 3; i++) {
		const a = (i / 3) * Math.PI * 2 + 0.4;
		b.rod([Math.sin(a) * 0.55, 0.14, Math.cos(a) * 0.55], [0, 1.1, 0], 0.05, ink.woodTop, 5);
	}
	const up: [number, number, number] = [0.95, 0, 0];
	b.at(0, 1.15, 0, 0.7, () => {
		b.cyl(0.24, 0.2, 1.5, PALE, 0, -0.55, 0.1, 9, up);
		b.cyl(0.28, 0.28, 0.24, ink.gold, 0, 0.35, 0.72, 9, up);
		b.cyl(0.1, 0.1, 0.35, ink.dark, 0, -0.62, -0.68, 7, up);
	});
	b.box(0.7, 0.42, 0.5, ink.woodTop, 1, 0, 0.6, [0, -0.4, 0]);
	b.box(0.6, 0.02, 0.42, '#22557f', 1, 0.42, 0.6, [0, -0.4, 0]);
	for (const [x, z] of [
		[0.9, 0.52],
		[1.1, 0.7],
		[1.05, 0.5],
		[0.85, 0.7]
	])
		glow.box(0.05, 0.012, 0.05, '#ffe27a', x, 0.44, z);
}

/** A saucer that came down some time ago. Plants grow on it. */
export function saucer(b: Batch, glow: Batch) {
	const rand = seeded(4);
	const lean: [number, number, number] = [0.22, 0, 0.3];
	b.cyl(1.5, 1.75, 0.02, ink.earth, 0, 0.004, 0, 12);
	b.cyl(0.8, 1.35, 0.3, '#aab6cc', 0, 0.42, 0, 12, lean);
	b.cyl(1.35, 0.7, 0.32, '#8792aa', 0, 0.12, 0, 12, lean);
	b.cyl(0.3, 0.72, 0.42, '#63d0c4', 0.12, 0.72, 0.09, 9, lean);
	for (let i = 0; i < 9; i++) {
		const a = (i / 9) * Math.PI * 2;
		const [x, z] = [Math.sin(a) * 1.18, Math.cos(a) * 1.18];
		glow.ball(0.09, i % 3 ? '#ffd766' : '#ff8d7a', x, 0.47 + x * 0.3 - z * 0.22, z, 1);
	}
	banana(b, -0.95, 0.75, 0.75, rand);
	fern(b, 0.9, 0.85, 0.6, rand);
	fern(b, -0.8, -0.8, 0.7, rand);
}

/** A round pond with stones around it. */
export function pond(b: Batch, x: number, z: number, r: number, rand: () => number) {
	for (const [more, y, color] of [
		[0.24, 0.02, ink.earth],
		[0.1, 0.034, ink.foam],
		[0, 0.044, ink.river]
	] as const)
		b.cyl(r + more, r + more, 0.004, color, x, y, z, 18);
	for (let i = 0; i < 13; i++) {
		const a = (i / 13) * Math.PI * 2;
		// Open where someone sits, and where the spring comes in
		if (Math.abs(Math.sin(a)) > 0.8) continue;
		const far = r + 0.22;
		b.ball(
			0.15 + rand() * 0.13,
			ink.stone,
			x + Math.sin(a) * far,
			0.02,
			z + Math.cos(a) * far,
			0,
			ink.stoneDark
		);
	}
	for (const [dx, dz, s] of [
		[0.4, 0.55, 0.24],
		[-0.35, -0.6, 0.2],
		[0.1, 0.85, 0.16]
	]) {
		b.cyl(s, s, 0.012, ink.leafLight, x + dx, 0.05, z + dz, 8);
		if (s > 0.2) b.cyl(0.09, 0.02, 0.1, '#ff9fc4', x + dx, 0.06, z + dz, 6);
	}
}

/** Ground that is kept for something new: a fence with stripes, and a box of material inside. No two look the same. */
export function plot(b: Batch, glow: Batch, id: 'plot1' | 'plot2' | 'plot3') {
	const kind = Number(id.slice(4));
	const [w, d] = [2.9, 2.2];
	b.box(w, 0.05, d, ink.earth, 0, 0, 0);
	b.box(w - 0.5, 0.02, d - 0.5, ink.sand, 0, 0.05, 0);
	// Stripes all around, with a gap at the front
	for (const [x, z, long, turn] of [
		[0, -d / 2, w, 0],
		[-w / 2, 0, d, Math.PI / 2],
		[w / 2, 0, d, Math.PI / 2],
		[-w / 2 + 0.45, d / 2, 0.9, 0],
		[w / 2 - 0.45, d / 2, 0.9, 0]
	])
		b.at(x, 0, z, turn, () => {
			for (const s of [-1, 1]) b.box(0.09, 0.62, 0.09, ink.woodDark, (s * long) / 2, 0, 0);
			const n = Math.round(long / 0.3);
			for (let i = 0; i < n; i++)
				b.box(
					long / n,
					0.16,
					0.05,
					i % 2 ? PALE : ink.orange,
					((i + 0.5) / n - 0.5) * long,
					0.4,
					0
				);
		});
	for (const s of [-1, 1]) glow.ball(0.09, '#ffb347', (s * w) / 2, 0.7, d / 2, 1);
	// The sign: a hammer on yellow
	b.box(0.07, 0.95, 0.07, ink.woodDark, w / 2 - 0.35, 0, -d / 2 + 0.1);
	b.box(0.75, 0.5, 0.06, ink.gold, w / 2 - 0.35, 0.85, -d / 2 + 0.12);
	b.box(0.07, 0.3, 0.03, ink.dark, w / 2 - 0.35, 0.93, -d / 2 + 0.16);
	b.box(0.3, 0.11, 0.03, ink.dark, w / 2 - 0.35, 1.16, -d / 2 + 0.16);
	const cone = (x: number, z: number) => {
		b.box(0.3, 0.04, 0.3, RED, x, 0.05, z);
		b.cyl(0.03, 0.12, 0.38, RED, x, 0.08, z, 7);
		b.cyl(0.075, 0.095, 0.09, PALE, x, 0.2, z, 7);
	};
	const box = (x: number, y: number, z: number, size: number, turn: number) =>
		b.at(x, y, z, turn, () => {
			b.box(size, size * 0.8, size, ink.woodTop, 0, 0, 0);
			for (const s of [-1, 1]) {
				b.box(size + 0.05, 0.08, size + 0.05, ink.woodDark, 0, s < 0 ? 0 : size * 0.72, 0);
				b.box(0.1, size * 0.8, size + 0.04, ink.gold, (s * size) / 3.4, 0, 0);
			}
		});
	if (kind === 1) {
		// The first corner of a wall, and stones for the rest
		box(-0.75, 0.07, -0.35, 0.75, 0.2);
		box(-0.7, 0.68, -0.38, 0.48, 0.7);
		for (let i = 0; i < 7; i++)
			b.box(
				0.36,
				0.17,
				0.2,
				i % 2 ? RED : ink.orange,
				0.15 + (i % 4) * 0.38 - (i > 3 ? -0.18 : 0),
				0.07 + (i > 3 ? 0.18 : 0),
				0.2
			);
		cone(0.2, 0.75);
	} else if (kind === 2) {
		// A frame that waits for its walls
		for (const x of [-0.85, 0.35])
			for (const z of [-0.6, 0.35]) b.box(0.1, 1.25, 0.1, ink.woodLight, x, 0.05, z);
		for (const z of [-0.6, 0.35]) b.box(1.35, 0.1, 0.1, ink.woodTop, -0.25, 1.28, z);
		b.rod([-0.85, 0.1, -0.6], [0.35, 1.2, -0.6], 0.04, ink.woodTop, 4);
		box(0.85, 0.07, 0.3, 0.55, -0.3);
		cone(-0.75, 0.8);
	} else {
		// Sand, pipes and one big box
		b.cyl(0, 0.6, 0.55, ink.sandLight, -0.7, 0.05, -0.2, 7);
		b.rod([-0.45, 0.45, 0.1], [-0.2, 1.1, 0.3], 0.025, ink.woodTop, 4);
		for (let i = 0; i < 3; i++)
			b.rod(
				[0.05, 0.17 + (i > 1 ? 0.2 : 0), -0.7 + (i % 2) * 0.24 + (i > 1 ? 0.12 : 0)],
				[1, 0.17 + (i > 1 ? 0.2 : 0), -0.7 + (i % 2) * 0.24 + (i > 1 ? 0.12 : 0)],
				0.11,
				ink.steelLight,
				7
			);
		box(0.55, 0.07, 0.3, 0.7, 0.35);
		cone(-0.45, 0.8);
	}
}
