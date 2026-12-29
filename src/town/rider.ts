import {
	AmbientLight,
	DirectionalLight,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshLambertMaterial,
	OrthographicCamera,
	Quaternion,
	Scene,
	SphereGeometry,
	Vector3
} from 'three';
import { Batch, ink } from './kit';
import { Creature, Crowd, Troop } from './crowd';
import { keeps, shines } from './glow';
import { Monkey } from './monkey';
import { smooth } from './ease';

/** The glass ball, seen from the monkey's body: where it hangs from straight arms, and where bent arms shake it. */
const LOW = new Vector3(0, -0.48, 0.35);
const UP = new Vector3(0, -0.14, 0.55);
/** How far each hand is from the middle of the ball. */
const HOLD = 0.53;

const pips: [number, number][][] = [
	[[0, 0]],
	[
		[-1, -1],
		[1, 1]
	],
	[
		[-1, -1],
		[0, 0],
		[1, 1]
	],
	[
		[-1, -1],
		[1, 1],
		[-1, 1],
		[1, -1]
	],
	[
		[-1, -1],
		[1, 1],
		[-1, 1],
		[1, -1],
		[0, 0]
	],
	[
		[-1, -1],
		[1, 1],
		[-1, 1],
		[1, -1],
		[-1, 0],
		[1, 0]
	]
];

function die(color: string, dot: string) {
	const b = new Batch();
	const r = 0.5;
	b.box(1, 1, 1, color, 0, -r, 0);
	const flat = Math.PI / 2;
	const faces: [(u: number, v: number) => [number, number, number], [number, number, number]][] = [
		[(u, v) => [u, v, r], [flat, 0, 0]],
		[(u, v) => [u, -r, v], [0, 0, 0]],
		[(u, v) => [r, u, v], [0, 0, flat]],
		[(u, v) => [-r, u, v], [0, 0, flat]],
		[(u, v) => [u, r, v], [0, 0, 0]],
		[(u, v) => [u, v, -r], [flat, 0, 0]]
	];
	faces.forEach(([at, turn], i) => {
		for (const [u, v] of pips[i]) {
			const [x, y, z] = at(u * 0.27, v * 0.27);
			b.cyl(0.11, 0.11, 0.03, i ? dot : ink.red, x, y - 0.015, z, 10, turn);
		}
	});
	return b;
}

/** The macaw that flies in the corner with a monkey, who holds a glass ball with the dice in it. */
export function createRider() {
	const scene = new Scene();
	const camera = new OrthographicCamera(-1.95, 1.95, 2.05, -1.85, 0.1, 40);
	camera.position.set(9, 6.5, 9);
	camera.lookAt(0, 0, 0);
	const sun = new DirectionalLight('#fff3dc', 2.4);
	sun.position.set(-3, 9, 7);
	scene.add(new AmbientLight('#cfe6ff', 1.6), sun);

	const crowd = new Crowd();
	const crew = crowd.add(new Troop());
	const flock = crew.node;
	const macaw = new Creature(crew);
	const bird = macaw.root;
	const hang = macaw.hang.bind(macaw);
	hang('ball', bird, ink.red, [0.27, 0.26, 0.48], [0, 0, 0], [-0.25, 0, 0]);
	hang('ball', bird, '#ff6a4d', [0.2, 0.18, 0.3], [0, -0.09, 0.16], [-0.25, 0, 0]);
	hang('ball', bird, ink.red, [0.22, 0.22, 0.23], [0, 0.24, 0.46]);
	hang('ball', bird, ink.paper, [0.17, 0.12, 0.13], [0, 0.23, 0.56]);
	hang('ball', bird, ink.dark, [0.09, 0.14, 0.17], [0, 0.17, 0.72], [0.5, 0, 0]);
	for (const s of [-1, 1])
		hang('ball', bird, ink.dark, [0.025, 0.04, 0.04], [s * 0.17, 0.28, 0.56]);
	for (const [i, c] of [ink.red, '#2c7de0', ink.gold, '#2c7de0', ink.red].entries())
		hang(
			'box',
			bird,
			c,
			[0.08, 0.03, 0.95 - Math.abs(i - 2) * 0.13],
			[(i - 2) * 0.07, -0.12, -0.8],
			[0.14, (i - 2) * -0.08, 0]
		);
	const wings = [-1, 1].map((s) => {
		const inner = macaw.joint(bird, s * 0.18, 0.12, 0.06);
		const outer = macaw.joint(inner, s * 0.55);
		hang('box', inner, ink.red, [0.58, 0.06, 0.32], [s * 0.27, 0, 0.08]);
		hang('box', inner, ink.gold, [0.56, 0.045, 0.2], [s * 0.28, -0.005, -0.15]);
		hang('box', inner, '#2c7de0', [0.54, 0.035, 0.2], [s * 0.29, -0.01, -0.32]);
		hang('box', outer, ink.red, [0.36, 0.05, 0.2], [s * 0.15, 0, 0.1]);
		for (let i = 0; i < 5; i++)
			hang(
				'box',
				outer,
				i < 1 ? ink.gold : '#2c7de0',
				[0.56 - i * 0.05, 0.03, 0.11],
				[s * (0.27 - i * 0.03), -0.005 * i, 0.02 - i * 0.1],
				[0, s * (i * 0.13), 0]
			);
		return { inner, outer, s };
	});
	// Claws on the monkey's shoulder straps
	for (const s of [-1, 1])
		hang('limb', bird, ink.gold, [0.065, 0.5, 0.065], [s * 0.2, -0.14, 0.05]);

	const monkey = new Monkey(crew, { fur: '#7a4a2c', bib: ink.navy, top: ink.gold });
	monkey.root.position.set(0, -1.32, 0.05);
	const held = new Vector3();
	monkey.look(0.9, 0, 0.5);

	const ball = new Group();
	const dice = [die(ink.paper, ink.dark), die(ink.red, ink.paper)].map((b, i) => {
		const mesh = b.build(shines(new MeshLambertMaterial({ vertexColors: true })), false);
		mesh.scale.setScalar(i ? 0.33 : 0.38);
		ball.add(mesh);
		return {
			mesh,
			from: new Quaternion(),
			to: new Quaternion().setFromAxisAngle(new Vector3(0.3, 1, 0.2).normalize(), 0.5 + i)
		};
	});
	const clear = new MeshLambertMaterial({
		color: '#c9f6ff',
		transparent: true,
		depthWrite: false
	});
	// Clear where you look straight through it. Only the rim shows, as on a real glass ball.
	clear.onBeforeCompile = (shader) => {
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <opaque_fragment>',
			`#include <opaque_fragment>
			gl_FragColor.a = 0.05 + 0.5 * pow(1.0 - abs(normal.z), 2.5);`
		);
	};
	const glass = new Mesh(new SphereGeometry(0.58, 40, 28), keeps(clear));
	const shine = new Mesh(
		new SphereGeometry(0.075, 12, 8),
		keeps(
			new MeshBasicMaterial({
				color: '#ffffff',
				transparent: true,
				opacity: 0.35,
				depthWrite: false
			})
		)
	);
	// Up and to the left, as the camera sees it
	shine.position.set(0.05, 0.4, 0.42);
	const aura = new Mesh(
		new SphereGeometry(0.66, 20, 14),
		keeps(
			new MeshBasicMaterial({
				color: '#8df0ff',
				transparent: true,
				opacity: 0.03,
				depthWrite: false
			})
		)
	);
	ball.add(glass, shine, aura);
	scene.add(ball, crowd.build(shines(new MeshLambertMaterial())));
	crowd.rise(() => 1);

	let toss = 1;
	return {
		scene,
		camera,
		get rolling() {
			return toss < 1;
		},
		roll(calm: boolean) {
			for (const d of dice) {
				d.from.copy(d.mesh.quaternion);
				d.to.setFromAxisAngle(
					new Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).normalize(),
					Math.random() * 6
				);
			}
			toss = calm ? 1 : 0;
			if (calm) for (const d of dice) d.mesh.quaternion.copy(d.to);
		},
		animate(t: number, dt: number) {
			toss = Math.min(1, toss + dt * 0.9);
			const shake = 1 - toss;
			const beat = t * 7;
			const flap = Math.sin(beat);
			for (const { inner, outer, s } of wings) {
				inner.rotation.z = s * (0.2 + flap * 0.62);
				outer.rotation.z = s * (-0.1 + Math.sin(beat - 0.9) * 0.55);
			}
			const lift = -flap * 0.05;
			flock.position.set(0, lift + 0.4, 0);
			flock.rotation.set(
				0,
				0.74 + Math.sin(t * 0.6) * 0.12,
				Math.sin(t * 1.1) * 0.05 + Math.sin(t * 34) * shake * 0.05
			);
			bird.position.set(0, 0.74, -0.05);
			monkey.root.rotation.x = 0.06 + Math.sin(t * 1.6) * 0.033;
			for (const s of [0, 1] as const) {
				// Trailing behind, clear of the ball
				monkey.hips[s].rotation.x = 1.15 + Math.sin(t * 2.2 + s * 2.6) * 0.15;
				monkey.knees[s].rotation.x = 0.5 + Math.sin(t * 2.2 + s * 2.6 + 1) * 0.17;
			}
			monkey.head.rotation.set(0.12, Math.sin(t * 0.8) * 0.14, 0);
			// The arms bend to bring the ball up, shake it, and let it down again.
			const bent = smooth(Math.min(1, toss * 5, shake * 3));
			held.lerpVectors(LOW, UP, bent);
			held.x += Math.sin(t * 23) * 0.09 * bent;
			held.y += Math.sin(t * 31) * 0.07 * bent;
			for (const s of [0, 1] as const) {
				const out = s ? 1 : -1;
				monkey.grab(s, held.x + out * HOLD, held.y, held.z, [out, 0, -0.4]);
			}
			crowd.update(t, 1, camera);

			monkey.body.localToWorld(ball.position.copy(held));
			dice.forEach((d, i) => {
				const spin = t * (5 + i) + i * 2.4;
				const a = 2.4 * i + 0.5;
				d.mesh.position
					.set(Math.sin(a) * 0.22, -0.2 + i * 0.06, Math.cos(a) * 0.22)
					.lerp(
						new Vector3(
							Math.sin(spin * 1.9),
							Math.cos(spin * 2.3),
							Math.sin(spin * 1.3)
						).multiplyScalar(0.24),
						Math.min(1, shake * 1.6)
					);
				d.mesh.quaternion.slerpQuaternions(d.from, d.to, toss);
				d.mesh.rotateX(shake * shake * 20);
				d.mesh.rotateY(shake * shake * 14);
			});
			aura.material.opacity = 0.03 + shake * 0.15;
			aura.scale.setScalar(1 + shake * 0.12);
		}
	};
}
