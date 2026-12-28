import { CatmullRomCurve3, Euler, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { Creature, type Troop } from './crowd';
import { smooth } from './ease';
import { ink } from './kit';
import { Monkey, PACE } from './monkey';
import { type Trunk, Wings } from './wing';

/** Seconds from one delivery to the next, and when the bird lands and leaves again. */
const ROUND = 36;
const LANDS = 8;
const LEAVES = 16;
const AWAY = 24;
/** When the parcel changes hands. */
const GIVES = LANDS + 3.2;
/** How big it is drawn. */
const SIZE = 1.25;
/** Which way it faces on the dock: to the keeper. */
const FACING = -0.32;
/**
 * And which way once it has turned round to leave. It waddles there on the dock: first in from the end, where the
 * lanterns are in the way of its turning, and then round.
 */
const OUT = 2.9;
const ABOUT = { from: LEAVES - 3.7, long: 2.3, steps: 9 };
const IN = 1.15;
/** How far the keeper walks back to make room for that, and when. */
const ROOM = 1.6;
const BACK = { from: ABOUT.from - 0.6, long: 1.9 };
/** How far to each side of its middle a foot is put down. */
const APART = 0.17;
/** From the middle of the body to the top of a leg, and how long a leg is down to the sole. */
const HIP = { x: 0.15, y: -0.26, z: -0.02 };
const LEG = 0.45;
/** Beats of the wings in a second as it climbs. */
const BEAT = 1.35;
/** Where in a beat it goes up fastest: late on the way down, once the wings have pushed. */
const PUSH = Math.PI * 0.65;
const TURN = Math.PI * 2;
/** The round body. The wings grow out of it. */
const TRUNK: Trunk = { size: [0.36, 0.34, 0.58], lean: -0.2 };

/** From 0 to 1, starting at `from` and taking `long`. */
const ramp = (t: number, from: number, long: number) => smooth((t - from) / long);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** How many times the wings have beaten. At a whole number they are all the way up. */
const beats = (t: number) =>
	t < (LANDS + LEAVES) / 2
		? t * 0.95 + Math.max(0, t - LANDS + 2.4) ** 2 * 0.2
		: Math.max(0, t - LEAVES) * BEAT;

/** How far it has got after `n` beats of climbing: a lot with each push, next to nothing as the wings go up again. */
function pushed(n: number) {
	const strength = mix(1.08, 0.4, ramp(n, 2, 5));
	const at = n * TURN - PUSH;
	return Math.max(0, n + (strength / TURN) * (Math.sin(at) + Math.sin(PUSH)));
}

/** How much there is to see of the bird at time `t`, from 0 to 1: as it comes in, and as it leaves. */
export function passing(time: number) {
	const t = time % ROUND;
	return {
		comes: smooth((t - 3) * 1.2) * (1 - smooth((t - LANDS - 1) * 1.2)),
		here: smooth((t - LANDS) * 1.2) * (1 - smooth((t - LEAVES) * 1.2)),
		leaves: smooth((t - LEAVES) * 1.2) * (1 - smooth((t - LEAVES - 4) * 1.2))
	};
}

/** A pelican that flies books in to `spot`, and the monkey who takes them. */
export function pelican(crew: Troop, spot: Vector3) {
	const it = new Creature(crew);
	const bird = it.root;
	const joint = it.joint.bind(it);
	const hang = it.hang.bind(it);
	const white = '#f6efe0';
	const beak = '#f2a03a';
	const body = joint(bird, 0, 0.72, 0);
	hang('skull', body, white, TRUNK.size, [0, 0, 0], [TRUNK.lean, 0, 0]);
	const tail = joint(body, 0, 0.03, -0.5);
	hang('box', tail, ink.steel, [0.3, 0.06, 0.4], [0, -0.01, -0.16], [0.15, 0, 0]);
	const neck = joint(body, 0, 0.16, 0.42);
	hang('limb', neck, white, [0.2, 0.36, 0.2], [0, 0.42, 0.14], [0.35, 0, 0]);
	const head = joint(neck, 0, 0.62, 0.16);
	hang('ball', head, white, [0.2, 0.2, 0.22]);
	hang('bead', head, '#f7d36b', [0.13, 0.1, 0.14], [0, 0.13, -0.08]);
	for (const s of [-1, 1]) {
		hang('bead', head, white, [0.05, 0.06, 0.05], [s * 0.15, 0.05, 0.1]);
		hang('bead', head, ink.dark, [0.034, 0.045, 0.03], [s * 0.175, 0.055, 0.125]);
	}
	// The long beak with its pouch, where the books ride
	hang('box', head, beak, [0.15, 0.05, 0.78], [0, -0.02, 0.52], [0.16, 0, 0]);
	hang('ball', head, '#f7bd5c', [0.12, 0.17, 0.36], [0, -0.13, 0.42], [0.16, 0, 0]);
	const books = (on: Object3D) => {
		for (let i = 0; i < 3; i++)
			hang(
				'box',
				on,
				[ink.red, '#27597c', ink.gold][i],
				[0.4, 0.085, 0.3],
				[0, i * 0.09 - 0.09, 0],
				[0, i * 0.25 - 0.25, 0]
			);
		hang('box', on, ink.sandLight, [0.05, 0.29, 0.33]);
	};
	/** Hangs from the tip of the beak by its strap, and stays level. */
	const parcel = joint(head, 0, -0.13, 0.74);
	const load = joint(parcel, 0, -0.27, 0);
	hang('box', parcel, ink.sandLight, [0.05, 0.2, 0.03], [0, -0.06, 0]);
	books(load);
	const wings = [-1, 1].map((s) => {
		const inner = joint(body, s * 0.26, 0.16, 0.08);
		/** Points it back along the side with its front edge down, `rise` higher at the tip. */
		const back = (rise: number) => {
			const along = new Vector3(s * 0.02, rise, -1).normalize().multiplyScalar(s);
			const out = new Vector3(s, 0.35, 0);
			out.addScaledVector(along, -out.dot(along)).normalize();
			return new Quaternion().setFromRotationMatrix(
				new Matrix4().makeBasis(along, out, along.clone().cross(out))
			);
		};
		return { inner, s, folded: back(-0.1), lifted: back(6) };
	});
	const skin = new Wings(
		body,
		TRUNK,
		wings.map(({ inner, s }) => ({ joint: inner, side: s })),
		white,
		ink.steel
	);
	crew.soft.push(skin);
	const legs = [-1, 1].map((s) => {
		const leg = joint(body, s * HIP.x, HIP.y, HIP.z);
		hang('limb', leg, beak, [0.06, 0.28, 0.06]);
		const foot = joint(leg, 0, -LEG, 0);
		hang('webbed', foot, beak, [1, 1, 1], [0, 0, 0], [0, s * 0.18, 0]);
		return { leg, foot, s };
	});

	const path = (points: [number, number, number][]) =>
		new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z).add(spot)));
	// Comes down from above the lanterns, and goes straight up again before it turns away.
	const arrive = path([
		[-26, 13, -20],
		[-15, 7.5, -17],
		[-5, 4.2, -10.5],
		[-0.9, 2.5, -4.2],
		[0, 1, -0.7],
		[0, 0, 0]
	]);
	const depart = path([
		[0, 0, 0],
		[0, 1.5, -0.35],
		[0.5, 3, -1.3],
		[2.8, 5, -3.8],
		[8.5, 8.2, -7.5],
		[18, 12.5, -10],
		[30, 17, -10]
	]);
	/** How far in from the end of the dock it is, and which way it faces, after `u` of its waddle. */
	const walked = (u: number) => IN * smooth(u / 0.6);
	const turned = (u: number) => mix(FACING, OUT, smooth((u - 0.35) / 0.65));
	const down = new Vector3(0, -1, 0);
	const upright = new Vector3(0, 1, 0);
	const sole = new Vector3();
	const next = new Vector3();
	const toes = new Quaternion();
	const turnedLeg = new Quaternion();
	/** Where the foot on side `s` goes when it is put down after `k` steps, and which way it points. */
	const print = (to: Vector3, k: number, s: number) => {
		const u = Math.min(1, Math.max(0, k / ABOUT.steps));
		to.set(s * APART * SIZE, 0, 0).applyAxisAngle(upright, turned(u));
		to.x += spot.x;
		to.y += spot.y;
		to.z += spot.z + walked(u);
		return turned(u);
	};
	/** Puts the feet where they are after `gone` steps, as much as `k` says. */
	const walk = (gone: number, k: number) => {
		const now = Math.floor(gone);
		for (const { leg, foot, s } of legs) {
			// The left foot takes the first step and every other one after that, and the right foot the rest.
			const first = s < 0 ? 0 : 1;
			const mine = (now - first) % 2 === 0;
			let yaw = print(sole, mine ? Math.max(0, now - 1) : now, s);
			if (mine && gone < ABOUT.steps + 1) {
				const part = smooth(gone - now);
				yaw = mix(yaw, print(next, now + 1, s), part);
				sole.lerp(next, part);
				sole.y += Math.sin((gone - now) * Math.PI) * 0.1;
			}
			bird.parent!.localToWorld(sole);
			body.updateWorldMatrix(true, false);
			body.worldToLocal(sole).sub(leg.position);
			const length = sole.length();
			leg.quaternion.slerp(turnedLeg.setFromUnitVectors(down, sole.normalize()), k);
			leg.scale.y = mix(leg.scale.y, length / LEG, k);
			body.getWorldQuaternion(toes).multiply(leg.quaternion).invert();
			toes.multiply(turnedLeg.setFromAxisAngle(upright, yaw));
			foot.quaternion.slerp(toes, k);
		}
	};
	const most = pushed((AWAY - LEAVES) * BEAT);
	const spread = new Quaternion();
	const over = new Quaternion();
	const stroke = new Euler(0, 0, 0, 'ZYX');
	const way = new Vector3();
	bird.rotation.order = 'YXZ';

	/** Puts the bird where it is at `t` seconds into its round. */
	const pose = (t: number) => {
		const leaving = t > (LANDS + LEAVES) / 2;
		const n = beats(t);
		const phase = n * TURN;
		/** Slows down in the air with its body upright, to land. */
		const flare = ramp(t, LANDS - 2.1, 1.3);
		/** Gathers itself, and then rears up with its wings high. */
		const crouch = ramp(t, LEAVES - 1.6, 0.55) * (1 - ramp(t, LEAVES - 1.05, 0.5));
		const rear = ramp(t, LEAVES - 1.05, 0.75);
		/** From 1 for the first strokes to 0 once it is on its way. */
		const strong = leaving ? 1 - ramp(n, 2.5, 4) : 0;
		const stands = ramp(t, LANDS - 0.3, 0.5) * (1 - ramp(t, LEAVES + 0.05, 0.6));
		/** How many of its steps round it has taken. One more than the way takes, to bring the other foot along. */
		const gone = Math.min(
			ABOUT.steps + 1,
			Math.max(0, ((t - ABOUT.from) / ABOUT.long) * ABOUT.steps)
		);
		/** Which foot is in the air, -1 or 1, and how high: 0 between two steps. */
		const swings = Math.floor(gone) % 2 ? 1 : -1;
		const lifted = gone < ABOUT.steps + 1 ? Math.sin((gone % 1) * Math.PI) : 0;
		/** 1 while it is on its feet to do that, with its tail up to clear the lantern. */
		const up = ramp(t, ABOUT.from - 0.5, 0.6) * (1 - ramp(t, ABOUT.from + ABOUT.long - 0.2, 0.6));
		const sits = ramp(t, LANDS + 0.1, 0.9) * (1 - rear) * (1 - up);

		// Where it is
		const route = leaving ? depart : arrive;
		const k = leaving ? (pushed(n) / most) ** 1.5 : smooth(t / LANDS) ** 0.9;
		route.getPointAt(Math.min(1, k), bird.position);
		route.getTangentAt(Math.min(1, k), way);
		const heading = Math.atan2(way.x, way.z);
		if (leaving) bird.position.z += walked(gone / ABOUT.steps) * (1 - ramp(n, 0.5, 2));
		const turn = leaving ? ramp(n, 1.3, 2.8) : 1 - ramp(t, LANDS - 1.8, 1.6);
		// While it goes straight up, the way it goes says nothing about where to look.
		const far = leaving ? Math.max(heading, 1.2) : heading;
		const stood = leaving ? turned(gone / ABOUT.steps) : FACING;
		bird.rotation.set(0, mix(stood, far, turn), leaving ? -0.5 * Math.sin(turn * Math.PI) : 0);

		// The wings lift the body on their way down, and it sinks a little as they go up.
		const glide = leaving ? 0 : ramp(t, 2.6, 0.7) * (1 - ramp(t, 4.4, 0.7));
		const power =
			(leaving
				? mix(0.66, 1.05, strong)
				: mix(0.62, 0.48, flare) * (1 - ramp(t, LANDS - 0.1, 0.4))) *
			(1 - glide * 0.9);
		const aloft = 1 - stands;
		const lift = -Math.cos(phase - PUSH + Math.PI / 2) * power * 0.12 * aloft;

		const breath = Math.sin(t * 1.9) * 0.02 * sits;
		const pitch =
			(leaving ? mix(-0.12, -0.95, strong) * rear : mix(-0.05, -0.62, flare) * (1 - sits)) +
			sits * -0.24 +
			crouch * 0.22 +
			up * 0.25 +
			Math.sin(phase) * power * 0.1 * aloft;
		body.rotation.x = pitch;
		// Holds its tail up, clear of the dock, as it leans back
		tail.rotation.x = Math.max(0, -pitch) * 1.4;
		// It rolls over the foot that stays down.
		body.rotation.z = swings * lifted * 0.09;
		// Legs give way on landing and before the jump, and stretch as it rears up.
		const dip = ramp(t, LANDS - 0.05, 0.25) * (1 - ramp(t, LANDS + 0.2, 0.5));
		const long = 1 - dip * 0.25 - crouch * 0.4 + rear * stands * 0.12 + breath;
		const [sin, cos] = [Math.sin(pitch), Math.cos(pitch)];
		// Turned about its feet while it stands, and about its middle in the air
		body.position.set(
			-swings * lifted * 0.03,
			mix(0.72 + lift, LEG * long - (HIP.y * cos - HIP.z * sin), stands) + lifted * 0.025,
			-(HIP.y * sin + HIP.z * cos) * stands
		);
		const reaching = leaving ? 0 : flare;
		for (const { leg, foot } of legs) {
			const trails = mix(1.25, -pitch - 0.35, reaching);
			leg.rotation.x = mix(trails, -pitch, stands);
			leg.scale.y = long;
			leg.rotation.z = 0;
			// In the air the feet tilt back with the toes trailing, and come up again to land on.
			const tilt = mix(0.75 + Math.sin(phase - 1) * power * 0.12, -0.15, reaching);
			foot.rotation.set(mix(tilt, 0, stands), 0, 0);
		}
		// On the dock each foot stays where it was put down until it takes its next step.
		const planted = ramp(t, ABOUT.from - 0.4, 0.4) * (1 - ramp(t, LEAVES + 0.05, 0.35));
		if (planted) walk(gone, planted);

		// Wings: on the way down the front edge goes down too. `Wings` bends them.
		const fold = ramp(t, LANDS + 0.35, 0.9) * (1 - ramp(t, LEAVES - 1.15, 0.8));
		const down = Math.sin(phase);
		const height =
			(leaving ? mix(0.15, 0.3, strong) : mix(0.14, 0.85, flare)) + Math.cos(phase) * power;
		for (const { inner, s, folded, lifted } of wings) {
			spread.setFromEuler(
				stroke.set(down * 0.28 * power, s * (0.1 - down * 0.2 * power), s * height)
			);
			// Folds up over the lanterns, not through them
			over.copy(lifted).slerp(folded, fold);
			inner.quaternion.copy(spread).slerp(lifted, fold).slerp(over, fold);
			inner.position.x = s * mix(0.26, 0.38, fold);
			inner.position.z = mix(0.08, -0.06, smooth(fold * 2.5));
			inner.scale.z = 1 - Math.sin(fold * Math.PI) * 0.3;
			inner.scale.x = mix(1, 0.62, fold);
		}
		if (t < AWAY) skin.bend({ phase, power, fold });

		// The long neck: bows to hand the parcel over, draws in before the jump and stretches as it rears up.
		const bow = ramp(t, LANDS + 0.7, 1.3) * (1 - ramp(t, GIVES + 0.2, 1));
		const curious = ramp(t, GIVES + 1.1, 0.6) * (1 - ramp(t, LEAVES - 1.9, 0.5));
		const flying = 1 - Math.max(sits, crouch);
		neck.rotation.x =
			flying * mix(0.35, 0.5, strong * rear) + sits * -0.1 - crouch * 0.42 + bow * 0.18 - up * 0.9;
		/** How far down the beak points. */
		const nod =
			flying * mix(0.1, -0.22, strong * rear) +
			sits * (0.42 + Math.sin(t * 1.7) * 0.03) +
			crouch * 0.3 +
			bow * 0.38 +
			curious * (Math.sin(t * 2.3) * 0.08 - 0.25);
		head.rotation.set(nod - pitch - neck.rotation.x, curious * Math.sin(t * 1.5) * 0.45, 0);
		parcel.rotation.x = -nod + Math.sin(phase - 0.9) * 0.14 * power * aloft;
		parcel.scale.setScalar(t > GIVES ? 0.0001 : 1);
		// Off stage it shrinks to nothing, because all birds and monkeys are drawn together.
		bird.scale.setScalar(t < AWAY ? SIZE * smooth(Math.min(t, AWAY - t) * 1.2) + 0.0001 : 0.0001);
	};

	const keeper = new Monkey(crew, { fur: '#a2673a', top: '#3b8f96', cap: ink.navy });
	keeper.place(spot.x - 0.55, spot.y, spot.z + 1.65, FACING + Math.PI);
	const held = joint(keeper.body);
	books(held);
	const chest = new Vector3(0, 0.12, 0.55);
	/** Where something of the bird is, seen from the keeper's body. Both live in the same troop. */
	const seen = (o: Object3D, to: Vector3) => {
		bird.updateWorldMatrix(true, true);
		keeper.body.updateWorldMatrix(true, false);
		return keeper.body.worldToLocal(o.getWorldPosition(to));
	};
	// Where the parcel is as it changes hands
	keeper.root.scale.setScalar(keeper.size);
	pose(GIVES);
	const offered = seen(load, new Vector3());
	const at = new Vector3();
	const eyes = new Vector3();

	const act = (time: number) => {
		const t = time % ROUND;
		pose(t);
		const given = t > GIVES;
		/** From 0 in the air to 1 on the dock, so that nobody jumps from one pose to the next. */
		const here = ramp(t, LANDS - 0.4, 0.8) * (1 - ramp(t, LEAVES, 0.8));
		const wave = ramp(t, 2, 0.6) * (1 - ramp(t, LANDS - 0.9, 0.6));
		const hold = ramp(t, GIVES - 1, 0.7) * (1 - ramp(t, ROUND - 5, 0.7));
		// Leans away from the wind of the wings
		const gust = ramp(t, LEAVES - 1.2, 0.6) * (1 - ramp(t, LEAVES + 1.6, 1.4));
		keeper.body.rotation.x = gust * -0.4;
		// Steps back as the bird turns round, and comes up again once it has gone.
		const off = ramp(t, BACK.from, BACK.long) * (1 - ramp(t, AWAY - 2, 1.6));
		keeper.root.position.z = spot.z + 1.65 + off * ROOM;
		keeper.stride((-off * ROOM) / PACE);
		keeper.body.position.y -= gust * 0.22;

		// It takes the parcel from the beak and pulls it in.
		at.copy(offered).lerp(chest, ramp(t, GIVES, 0.8));
		held.position.copy(at);
		held.scale.setScalar(given && t < ROUND - 5 ? 1 : 0.0001);
		const [arm, elbow] = [0.2, -1.75];
		keeper.reach(0, arm, elbow, -0.1);
		keeper.reach(1, arm, elbow, 0.1);
		if (hold || wave) {
			keeper.keep();
			if (hold) {
				keeper.grab(0, at.x - 0.23, at.y - 0.08, at.z - 0.03);
				keeper.grab(1, at.x + 0.23, at.y - 0.08, at.z - 0.03);
			}
			// Waves beside the ear, not through it
			else keeper.grab(1, 0.8 + Math.sin(t * 8) * 0.08, 0.7, 0.4, [1, -0.5, 0.2]);
			keeper.mix(hold || wave);
		}
		// Calls out while it waves, and watches the bird come and go
		keeper.look(wave * 0.8, 0, Math.max(wave, here) * 0.7 - gust * 0.9);
		const watch = ramp(t, 1.5, 1) * (1 - ramp(t, AWAY - 3, 1.5));
		seen(head, eyes).sub(keeper.head.position);
		const side = Math.max(-0.8, Math.min(0.8, Math.atan2(eyes.x, eyes.z)));
		const up = Math.max(-0.2, Math.min(0.5, Math.atan2(eyes.y, Math.hypot(eyes.x, eyes.z)) - 0.1));
		keeper.head.rotation.set(
			mix(-0.25, -up, watch),
			mix(Math.sin(time * 0.8) * 0.11, side, watch),
			0
		);
	};
	// The parts are for `npm run trial`
	return { act, legs: legs.map(({ leg }) => leg), parcel, skin };
}
