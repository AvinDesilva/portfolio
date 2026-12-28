import { BufferAttribute, BufferGeometry } from 'three';

/** Three toes, how far the outer ones are turned out, and how far the skin goes past them on each side. */
const TOES = 3;
const OUT = 0.56;
const PAST = 0.07;
/** How long a toe is, and how far the skin between two of them reaches. */
const LONG = 0.36;
const SKIN = 0.27;
/** How thick a toe is at the heel, and the skin all over. */
const THICK = 0.07;
const THIN = 0.022;
const ACROSS = 24;
const ALONG = 5;

/** One webbed foot of a water bird: the heel is at 0, the sole lies flat at 0 and the toes point to +z. */
export function footShape() {
	const at: number[] = [];
	const index: number[] = [];
	for (let i = 0; i <= ALONG; i++)
		for (let j = 0; j <= ACROSS; j++) {
			const across = (j / ACROSS) * 2 - 1;
			const angle = across * (OUT + PAST);
			// 1 on a toe and 0 halfway to the next one
			const toe = Math.min(1, Math.abs(angle) / OUT) * (TOES - 1) * Math.PI;
			const on = Math.max(0, 0.5 + 0.5 * Math.cos(toe));
			const k = i / ALONG;
			const far = -0.05 + (SKIN + (LONG - SKIN) * on ** 1.5 + 0.05) * k;
			const high = THIN + (THICK - THIN) * on ** 2 * (1 - k * 0.6);
			// The rim and both sides end thin
			const rim = i === ALONG || Math.abs(across) === 1 ? 0.35 : 1;
			at.push(Math.sin(angle) * (far + 0.05), high * rim, Math.cos(angle) * (far + 0.05) - 0.05);
		}
	const top = at.length / 3;
	for (let i = 0; i < top; i++) at.push(at[i * 3], 0, at[i * 3 + 2]);
	const side = ACROSS + 1;
	const face = (a: number, b: number, c: number, d: number) => index.push(a, b, c, b, d, c);
	for (let i = 0; i < ALONG; i++)
		for (let j = 0; j < ACROSS; j++) {
			const a = i * side + j;
			face(a, a + side, a + 1, a + side + 1);
			face(top + a, top + a + 1, top + a + side, top + a + side + 1);
		}
	for (let j = 0; j < ACROSS; j++) {
		const a = ALONG * side + j;
		face(a, top + a, a + 1, top + a + 1);
	}
	for (let i = 0; i < ALONG; i++) {
		const [a, b] = [i * side, i * side + ACROSS];
		face(a, top + a, a + side, top + a + side);
		face(b, b + side, top + b, top + b + side);
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
	g.setIndex(index);
	g.computeVertexNormals();
	return g;
}
