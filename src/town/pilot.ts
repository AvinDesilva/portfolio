import { Object3D } from 'three';
import type { Part, Size, Troop } from './crowd';
import { LEVEL, SPACE } from './globe';
import { ink } from './kit';
import { Monkey } from './monkey';

/** Seconds for one round, and how far it goes to the sides, and to the front and back. */
const LAP = 64;
const WIDE = 23;
const DEEP = 15;

/** A monkey that flies around both planets in a saucer. */
export function pilot(crew: Troop) {
	const who = new Monkey(crew, { fur: '#7a4a2c', top: ink.red, cap: ink.gold });
	const saucer = new Object3D();
	// The middle of space, so that turning the troop leads the saucer around the planets
	crew.node.position.z = SPACE;
	crew.node.add(saucer);
	saucer.add(who.root);
	who.root.position.set(0, 0.2, 0);
	who.sit(0.2);
	const hang = (part: Part, color: string, size: Size, at: Size) =>
		who.hang(part, saucer, color, size, at);
	hang('disc', '#8792aa', [0.7, 0.16, 0.7], [0, -0.2, 0]);
	hang('disc', '#dfe5f2', [1.3, 0.14, 1.3], [0, -0.06, 0]);
	hang('disc', '#aab6cc', [1, 0.12, 1], [0, 0.07, 0]);
	hang('disc', ink.red, [0.62, 0.1, 0.62], [0, 0.15, 0]);
	const lights = Array.from({ length: 8 }, (_, i) => {
		const a = (i / 8) * Math.PI * 2;
		const light = new Object3D();
		light.position.set(Math.sin(a) * 1.14, 0.03, Math.cos(a) * 1.14);
		saucer.add(light);
		who.hang('spark', light, i % 2 ? '#ffd766' : '#ff8d7a', [0.15, 0.13, 0.15]);
		return light;
	});
	who.banana(saucer, 0.2, [0.5, 0.2, 0.45], [0, 0.5, 0]);
	/** `size` is how big it is drawn. */
	return (t: number, size: number) => {
		const a = (t / LAP) * Math.PI * 2 + 2.4;
		saucer.position.set(
			Math.cos(a) * WIDE,
			LEVEL + 5.5 + Math.sin(a * 2) * 3 + Math.sin(t * 0.9) * 0.25,
			Math.sin(a) * DEEP
		);
		saucer.rotation.set(
			0.12,
			Math.atan2(-Math.sin(a) * WIDE, Math.cos(a) * DEEP),
			Math.sin(t * 1.1) * 0.12
		);
		saucer.scale.setScalar(Math.max(0.0001, size * 1.25));
		for (const [i, light] of lights.entries())
			light.scale.setScalar(0.55 + 0.45 * Math.max(0, Math.sin(t * 3 + i * 0.785)));
		who.work(0, -0.9 + Math.sin(t * 1.3) * 0.12, -0.5, 0.25);
		who.work(1, -0.9 - Math.sin(t * 1.3) * 0.12, -0.5, 0.25);
		who.look(0.4, 0, 0.6);
	};
}
